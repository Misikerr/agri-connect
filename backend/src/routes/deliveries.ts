import { Router } from 'express';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { runInTransaction, withSession } from '../db.js';
import { HttpError } from '../errors.js';
import { Delivery } from '../models/Delivery.js';
import { Order } from '../models/Order.js';
import { User } from '../models/User.js';
import { authenticate, authorize, type AuthenticatedRequest } from '../middleware/auth.js';
import { notifyUser } from '../notifications.js';
import { calculateTransportSplit, computeOrderWeightKg } from '../transport.js';

export const deliveriesRouter = Router();
deliveriesRouter.use(authenticate);

deliveriesRouter.get('/available', authorize('transporter'), async (req: AuthenticatedRequest, res) => {
  const rawItems = await Delivery.find({
    $or: [
      { status: 'available' },
      { status: { $in: ['assigned', 'picked_up', 'in_transit'] }, transporter: { $ne: req.user?.id } }
    ]
  })
    .sort({ createdAt: -1 })
    .limit(100)
    .populate({
      path: 'order',
      select: 'productName quantity unit subtotal weightKg deliveryDistanceKm deliveryRatePerKm deliveryFee buyerTransportPercent buyerTransportFee farmerTransportFee deliveryAddress deliveryRegion requestedDeliveryDate buyer',
      populate: { path: 'buyer', select: 'fullName phoneNumber businessName' }
    })
    .populate('farmer', 'fullName phoneNumber farmName')
    .lean();

  const items = rawItems.map(item => {
    const isClosed = item.status !== 'available';
    if (!isClosed) return { ...item, isClosed: false };
    const orderObj = item.order as unknown as Record<string, unknown> | undefined;
    const buyerObj = orderObj?.buyer as Record<string, unknown> | undefined;
    const farmerObj = item.farmer as unknown as Record<string, unknown> | undefined;
    return {
      ...item,
      isClosed: true,
      order: orderObj
        ? { ...orderObj, buyer: buyerObj ? { fullName: buyerObj.fullName, businessName: buyerObj.businessName } : undefined }
        : orderObj,
      farmer: farmerObj ? { fullName: farmerObj.fullName, farmName: farmerObj.farmName } : farmerObj
    };
  });

  items.sort((a, b) => Number(a.isClosed) - Number(b.isClosed));
  res.json({ items });
});

deliveriesRouter.get('/mine', authorize('transporter'), async (req: AuthenticatedRequest, res) => {
  const rawItems = await Delivery.find({ transporter: req.user?.id }).select('+handoverPinHash').sort({ updatedAt: -1 }).populate({ path: 'order', select: 'productName quantity unit subtotal weightKg deliveryDistanceKm deliveryRatePerKm deliveryFee buyerTransportPercent buyerTransportFee farmerTransportFee deliveryAddress deliveryRegion status buyer', populate: { path: 'buyer', select: 'fullName phoneNumber businessName' } }).populate('farmer', 'fullName phoneNumber farmName').lean();
  const items = rawItems.map(({ handoverPinHash, ...rest }) => ({ ...rest, requiresHandoverPin: Boolean(handoverPinHash) }));
  res.json({ items });
});

deliveriesRouter.post('/:id/claim', authorize('transporter'), async (req: AuthenticatedRequest, res) => {
  if (req.user?.accountStatus !== 'verified') throw new HttpError(403, 'Your transporter profile must be verified before claiming deliveries');
  const { deliveryFee } = z.object({ deliveryFee: z.coerce.number().min(0).max(500000).optional() }).parse(req.body ?? {});
  const { delivery, buyerId, productName, split } = await runInTransaction(async (session) => {
    const existing = await Delivery.findOne({ _id: req.params.id, status: 'available' }).session(session ?? null);
    if (!existing) throw new HttpError(409, 'This delivery has already been assigned');

    const order = await Order.findOne({ _id: existing.order, status: 'ready_for_pickup' }).session(session ?? null);
    if (!order) {
      throw new HttpError(409, 'The order is no longer ready for pickup');
    }

    const orderWeightKg = existing.weightKg && existing.weightKg > 0
      ? existing.weightKg
      : order.weightKg && order.weightKg > 0
        ? order.weightKg
        : computeOrderWeightKg(order.quantity, order.unit);
    const nextSplit = calculateTransportSplit({
      weightKg: orderWeightKg,
      distanceKm: existing.distanceKm ?? order.deliveryDistanceKm ?? 0,
      ratePerKm: existing.ratePerKm ?? order.deliveryRatePerKm ?? 0,
      buyerTransportPercent: existing.buyerSharePercent ?? order.buyerTransportPercent ?? 50,
      overrideTotalFee: deliveryFee !== undefined ? deliveryFee : (existing.offeredFee || order.deliveryFee || 0)
    });

    const claimed = await Delivery.findOneAndUpdate(
      { _id: existing._id, status: 'available' },
      {
        status: 'assigned',
        transporter: req.user!.id,
        acceptedAt: new Date(),
        offeredFee: nextSplit.totalFee,
        buyerSharePercent: nextSplit.buyerPercent,
        buyerTransportFee: nextSplit.buyerFee,
        farmerTransportFee: nextSplit.farmerFee,
        feeStatus: deliveryFee !== undefined && deliveryFee !== existing.offeredFee ? 'quoted' : 'accepted'
      },
      { new: true, ...withSession(session) }
    );
    if (!claimed) throw new HttpError(409, 'This delivery has already been assigned');

    order.transporter = new mongoose.Types.ObjectId(req.user!.id);
    order.deliveryFee = nextSplit.totalFee;
    order.buyerTransportPercent = nextSplit.buyerPercent;
    order.buyerTransportFee = nextSplit.buyerFee;
    order.farmerTransportFee = nextSplit.farmerFee;
    await order.save(withSession(session));
    return { delivery: claimed, buyerId: order.buyer.toString(), productName: order.productName, split: nextSplit };
  });
  const transporterUser = await User.findById(req.user?.id).select('fullName phoneNumber vehicleType').lean();
  const transporterNote = transporterUser
    ? `${transporterUser.fullName}${transporterUser.vehicleType ? ` (${transporterUser.vehicleType})` : ''}${transporterUser.phoneNumber ? ` · ${transporterUser.phoneNumber}` : ''}`
    : 'A transporter';
  const feeNote = split.totalFee > 0
    ? ` Total transport: ${split.totalFee.toLocaleString()} ETB (Buyer ${split.buyerPercent}%: ${split.buyerFee.toLocaleString()} ETB · Farmer ${split.farmerPercent}%: ${split.farmerFee.toLocaleString()} ETB).`
    : '';
  await notifyUser(
    delivery.farmer.toString(),
    'delivery',
    'Transporter agreed to pickup',
    `${transporterNote} agreed to pick up ${productName}.${feeNote}`,
    delivery.order.toString()
  );
  await notifyUser(
    buyerId,
    'delivery',
    'Transporter assigned to your order',
    `${transporterNote} agreed to deliver ${productName}.${feeNote} Share your 4-digit handover PIN only when the produce arrives.`,
    delivery.order.toString()
  );
  res.json({ item: delivery });
});

deliveriesRouter.patch('/:id/fee', authorize('transporter'), async (req: AuthenticatedRequest, res) => {
  const { deliveryFee } = z.object({ deliveryFee: z.coerce.number().min(0).max(500000) }).parse(req.body);
  const { delivery, buyerId, productName, split } = await runInTransaction(async (session) => {
    const target = await Delivery.findOne({ _id: req.params.id, transporter: req.user?.id, status: 'assigned' }).session(session ?? null);
    if (!target) throw new HttpError(404, 'Assigned delivery awaiting pickup not found');
    const nextSplit = calculateTransportSplit({
      weightKg: target.weightKg && target.weightKg > 0 ? target.weightKg : 100,
      distanceKm: target.distanceKm ?? 0,
      ratePerKm: target.ratePerKm ?? 0,
      buyerTransportPercent: target.buyerSharePercent ?? 50,
      overrideTotalFee: deliveryFee
    });
    target.offeredFee = nextSplit.totalFee;
    target.buyerTransportFee = nextSplit.buyerFee;
    target.farmerTransportFee = nextSplit.farmerFee;
    target.feeStatus = nextSplit.totalFee > 0 ? 'quoted' : 'none';
    await target.save(withSession(session));
    const order = await Order.findByIdAndUpdate(
      target.order,
      {
        deliveryFee: nextSplit.totalFee,
        buyerTransportPercent: nextSplit.buyerPercent,
        buyerTransportFee: nextSplit.buyerFee,
        farmerTransportFee: nextSplit.farmerFee
      },
      { new: true, ...withSession(session) }
    );
    return { delivery: target, buyerId: order?.buyer.toString() ?? '', productName: order?.productName ?? 'order', split: nextSplit };
  });
  if (buyerId) {
    await notifyUser(
      buyerId,
      'delivery',
      'Delivery fee updated',
      `Transporter set total transport for ${productName} to ${split.totalFee.toLocaleString()} ETB (your ${split.buyerPercent}% share: ${split.buyerFee.toLocaleString()} ETB).`,
      delivery.order.toString()
    );
  }
  res.json({ item: delivery });
});

deliveriesRouter.patch('/:id/status', authorize('transporter'), async (req: AuthenticatedRequest, res) => {
  const { status, handoverPin, proofNote } = z.object({
    status: z.enum(['picked_up', 'in_transit', 'delivered']),
    handoverPin: z.string().trim().regex(/^\d{4}$/, 'Enter the 4-digit handover PIN from the buyer').optional(),
    proofNote: z.string().trim().max(500).optional()
  }).parse(req.body);
  const transitions: Record<string, Array<'picked_up' | 'in_transit' | 'delivered'>> = {
    assigned: ['picked_up', 'in_transit'],
    picked_up: ['in_transit', 'delivered'],
    in_transit: ['delivered']
  };
  const { delivery, buyerId, productName, orderId } = await runInTransaction(async (session) => {
    const target = await Delivery.findOne({ _id: req.params.id, transporter: req.user?.id }).select('+handoverPinHash').session(session ?? null);
    if (!target) throw new HttpError(404, 'Delivery not found');
    if (!transitions[target.status]?.includes(status)) throw new HttpError(409, `Cannot move delivery from ${target.status} to ${status}`);
    if (status === 'delivered' && target.handoverPinHash) {
      if (!handoverPin) throw new HttpError(400, 'Enter the 4-digit buyer handover PIN to confirm delivery');
      const matches = await bcrypt.compare(handoverPin, target.handoverPinHash);
      if (!matches) throw new HttpError(400, 'Invalid 4-digit handover PIN. Ask the buyer for their delivery PIN.');
    }
    const expectedOrderStatus = target.status === 'assigned' ? 'ready_for_pickup' : 'in_transit';
    const order = await Order.findOne({ _id: target.order, transporter: req.user?.id, status: expectedOrderStatus }).session(session ?? null);
    if (!order) throw new HttpError(409, 'The order status changed or is disputed; contact an administrator before advancing this delivery');
    target.status = status;
    if (proofNote) target.proofNote = proofNote;
    if (status === 'picked_up' || (status === 'in_transit' && !target.pickedUpAt)) target.pickedUpAt = new Date();
    if (status === 'delivered') target.deliveredAt = new Date();
    if (status === 'picked_up' || status === 'in_transit') order.status = 'in_transit';
    if (status === 'delivered') order.status = 'delivered';
    await target.save(withSession(session));
    await order.save(withSession(session));
    return { delivery: target, buyerId: order.buyer.toString(), productName: order.productName, orderId: order.id };
  });
  await notifyUser(buyerId, 'delivery', 'Delivery updated', `${productName} delivery is now ${status.replaceAll('_', ' ')}.`, orderId);
  res.json({ item: delivery });
});
