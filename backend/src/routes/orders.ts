import { Router } from 'express';
import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { runInTransaction, withSession } from '../db.js';
import { HttpError } from '../errors.js';
import { Order, type OrderStatus } from '../models/Order.js';
import { Payment } from '../models/Payment.js';
import { Product } from '../models/Product.js';
import { User } from '../models/User.js';
import { Delivery } from '../models/Delivery.js';
import { Review } from '../models/Review.js';
import { authenticate, authorize, type AuthenticatedRequest } from '../middleware/auth.js';
import { notifyUser } from '../notifications.js';
import { getCommissionRate } from '../settings.js';
import { calculateTransportSplit, computeOrderWeightKg, estimateCorridorDistanceKm, getMinAllowedDistanceKm } from '../transport.js';

export const ordersRouter = Router();

const createOrderSchema = z.object({
  productId: z.string().regex(/^[a-f\d]{24}$/i),
  quantity: z.coerce.number().int().positive(),
  deliveryRegion: z.string().trim().min(2).max(100),
  deliveryZone: z.string().trim().max(100).optional(),
  deliveryAddress: z.string().trim().min(3).max(500),
  distanceKm: z.coerce.number().min(50, 'Minimum distance is 50 km').max(5000).optional(),
  paymentMethod: z.enum(['cash_on_delivery', 'manual_transfer']).default('cash_on_delivery'),
  paymentReference: z.string().trim().max(500).optional(),
  requestedDeliveryDate: z.coerce.date().optional()
});
const checkoutSchema = z.object({
  items: z.array(z.object({
    productId: z.string().regex(/^[a-f\d]{24}$/i),
    quantity: z.coerce.number().int().positive(),
    distanceKm: z.coerce.number().min(50, 'Minimum distance is 50 km').max(5000).optional()
  })).min(1).max(30),
  deliveryRegion: z.string().trim().min(2).max(100),
  deliveryZone: z.string().trim().max(100).optional(),
  deliveryAddress: z.string().trim().min(3).max(500),
  paymentMethod: z.enum(['cash_on_delivery', 'manual_transfer']).default('cash_on_delivery'),
  paymentReference: z.string().trim().max(500).optional(),
  requestedDeliveryDate: z.coerce.date().optional()
}).refine(data => new Set(data.items.map(item => item.productId.toLowerCase())).size === data.items.length, 'Each product can appear only once in the cart');

function resolveOrderTransportFromListing(
  product: { name: string; unit?: string; region?: string; zone?: string; woreda?: string; transportRatePerKm?: number; buyerTransportPercent?: number },
  quantity: number,
  destination: { region: string; zone?: string; address: string },
  submittedDistanceKm?: number
) {
  const estimatedKm = estimateCorridorDistanceKm(
    { region: product.region, zone: product.zone, woreda: product.woreda },
    destination
  );
  const minAllowedKm = getMinAllowedDistanceKm(estimatedKm);
  const chosenDistanceKm = submittedDistanceKm !== undefined ? submittedDistanceKm : estimatedKm;
  if (chosenDistanceKm < minAllowedKm) {
    throw new HttpError(
      400,
      `${product.name}: entered distance (${chosenDistanceKm} km) is too low for ${product.woreda || product.region} → ${destination.region}. Estimated ~${estimatedKm} km (minimum allowed: ${minAllowedKm} km).`
    );
  }
  const weightKg = computeOrderWeightKg(quantity, product.unit);
  return calculateTransportSplit({
    weightKg,
    distanceKm: chosenDistanceKm,
    ratePerKm: product.transportRatePerKm ?? 18,
    buyerTransportPercent: product.buyerTransportPercent ?? 50
  });
}

ordersRouter.use(authenticate);

ordersRouter.get('/', async (req: AuthenticatedRequest, res) => {
  const user = req.user;
  if (!user) throw new HttpError(401, 'Sign in to continue');
  const filter = user.role === 'admin'
    ? {}
    : user.role === 'farmer'
      ? { farmer: user.id }
      : user.role === 'transporter'
        ? { transporter: user.id }
        : { buyer: user.id };
  const ordersQuery = Order.find(filter).sort({ createdAt: -1 }).limit(200);
  if (user.role === 'buyer') ordersQuery.select('+handoverPin');
  const orders = await ordersQuery.populate('buyer', 'fullName phoneNumber').populate('farmer', 'fullName phoneNumber farmName').populate('product', 'name imageUrls').populate('transporter', 'fullName phoneNumber vehicleType').lean();
  const deliveries = await Delivery.find({ order: { $in: orders.map(order => order._id) } }).select('order status weightKg distanceKm ratePerKm offeredFee buyerSharePercent buyerTransportFee farmerTransportFee feeStatus proofNote handoverPinHash transporter').populate('transporter', 'fullName phoneNumber vehicleType').lean();
  const deliveryByOrder = new Map(deliveries.map(delivery => [delivery.order.toString(), {
    _id: delivery._id,
    order: delivery.order,
    status: delivery.status,
    weightKg: delivery.weightKg,
    distanceKm: delivery.distanceKm,
    ratePerKm: delivery.ratePerKm,
    offeredFee: delivery.offeredFee,
    buyerSharePercent: delivery.buyerSharePercent,
    buyerTransportFee: delivery.buyerTransportFee,
    farmerTransportFee: delivery.farmerTransportFee,
    feeStatus: delivery.feeStatus,
    proofNote: delivery.proofNote,
    hasHandoverPin: Boolean(delivery.handoverPinHash),
    transporter: delivery.transporter
  }]));
  const reviewedOrders = user.role === 'buyer' ? await Review.find({ buyer: user.id, order: { $in: orders.map(order => order._id) } }).select('order').lean() : [];
  const reviewedIds = new Set(reviewedOrders.map(review => review.order.toString()));
  const showCommission = user.role === 'admin' || user.role === 'farmer';
  const items = orders.map(order => {
    const base = { ...order, delivery: deliveryByOrder.get(order._id.toString()) ?? null, reviewed: reviewedIds.has(order._id.toString()) };
    if (showCommission) return base;
    const { commissionRate: _cr, commissionAmount: _ca, farmerEarnings: _fe, ...withoutCommission } = base;
    return withoutCommission;
  });
  res.json({ items });
});

ordersRouter.post('/', authorize('buyer'), async (req: AuthenticatedRequest, res) => {
  if (req.user?.accountStatus !== 'verified') throw new HttpError(403, 'Your buyer account must be verified before placing orders');
  const data = createOrderSchema.parse(req.body);
  const product = await Product.findOne({ _id: data.productId, status: 'active' });
  if (!product) throw new HttpError(404, 'This product is no longer available');
  if (data.quantity < product.minimumOrder) throw new HttpError(400, `Minimum order is ${product.minimumOrder} ${product.unit}`);
  if (data.quantity > product.quantityAvailable) throw new HttpError(409, 'Requested amount is greater than the listed quantity');
  const commissionRate = await getCommissionRate();
  const subtotal = Math.round(data.quantity * product.pricePerUnit * 100) / 100;
  const commissionAmount = Math.round(subtotal * commissionRate * 100) / 100;
  const transportSplit = resolveOrderTransportFromListing(
    product,
    data.quantity,
    { region: data.deliveryRegion, zone: data.deliveryZone, address: data.deliveryAddress },
    data.distanceKm
  );
  const payableAmount = Math.round((subtotal + transportSplit.buyerFee) * 100) / 100;
  const hasSubmittedProof = data.paymentMethod === 'manual_transfer' && Boolean(data.paymentReference && data.paymentReference.length >= 3);
  const order = await Order.create({
    buyer: req.user!.id,
    farmer: product.farmer,
    product: product.id,
    productName: product.name,
    category: product.category,
    quantity: data.quantity,
    unit: product.unit,
    unitPrice: product.pricePerUnit,
    subtotal,
    commissionRate,
    commissionAmount,
    farmerEarnings: Math.round((subtotal - commissionAmount) * 100) / 100,
    deliveryRegion: data.deliveryRegion,
    deliveryZone: data.deliveryZone,
    deliveryAddress: data.deliveryAddress,
    requestedDeliveryDate: data.requestedDeliveryDate,
    weightKg: transportSplit.weightKg,
    deliveryDistanceKm: transportSplit.distanceKm,
    deliveryRatePerKm: transportSplit.ratePerKm,
    deliveryFee: transportSplit.totalFee,
    buyerTransportPercent: transportSplit.buyerPercent,
    buyerTransportFee: transportSplit.buyerFee,
    farmerTransportFee: transportSplit.farmerFee,
    status: 'requested',
    paymentMethod: data.paymentMethod,
    paymentStatus: hasSubmittedProof ? 'submitted' : 'unpaid'
  });
  if (hasSubmittedProof) {
    await Payment.create({
      order: order._id,
      buyer: req.user!.id,
      method: 'manual_transfer',
      amount: payableAmount,
      proofUrl: data.paymentReference,
      status: 'submitted'
    });
  }
  await notifyUser(product.farmer.toString(), 'order', 'New order request', `${data.quantity} ${product.unit} of ${product.name} was requested.`, order.id);
  res.status(201).json({ item: order });
});

ordersRouter.post('/checkout', authorize('buyer'), async (req: AuthenticatedRequest, res) => {
  if (req.user?.accountStatus !== 'verified') throw new HttpError(403, 'Your buyer account must be verified before placing orders');
  const data = checkoutSchema.parse(req.body);
  const commissionRate = await getCommissionRate();
  const hasSubmittedProof = data.paymentMethod === 'manual_transfer' && Boolean(data.paymentReference && data.paymentReference.length >= 3);
  const createdOrders = await runInTransaction(async (session) => {
    const orders: InstanceType<typeof Order>[] = [];
    for (const item of data.items) {
      const product = await Product.findOne({ _id: item.productId, status: 'active' }).session(session ?? null);
      if (!product) throw new HttpError(409, 'A product in your cart is no longer available');
      if (item.quantity < product.minimumOrder) throw new HttpError(400, `${product.name}: minimum order is ${product.minimumOrder} ${product.unit}`);
      if (item.quantity > product.quantityAvailable) throw new HttpError(409, `${product.name}: requested quantity is greater than available stock`);
      const subtotal = Math.round(item.quantity * product.pricePerUnit * 100) / 100;
      const commissionAmount = Math.round(subtotal * commissionRate * 100) / 100;
      const transportSplit = resolveOrderTransportFromListing(
        product,
        item.quantity,
        { region: data.deliveryRegion, zone: data.deliveryZone, address: data.deliveryAddress },
        item.distanceKm
      );
      const payableAmount = Math.round((subtotal + transportSplit.buyerFee) * 100) / 100;
      const created = await Order.create([{
        buyer: req.user!.id,
        farmer: product.farmer,
        product: product.id,
        productName: product.name,
        category: product.category,
        quantity: item.quantity,
        unit: product.unit,
        unitPrice: product.pricePerUnit,
        subtotal,
        commissionRate,
        commissionAmount,
        farmerEarnings: Math.round((subtotal - commissionAmount) * 100) / 100,
        deliveryRegion: data.deliveryRegion,
        deliveryZone: data.deliveryZone,
        deliveryAddress: data.deliveryAddress,
        requestedDeliveryDate: data.requestedDeliveryDate,
        weightKg: transportSplit.weightKg,
        deliveryDistanceKm: transportSplit.distanceKm,
        deliveryRatePerKm: transportSplit.ratePerKm,
        deliveryFee: transportSplit.totalFee,
        buyerTransportPercent: transportSplit.buyerPercent,
        buyerTransportFee: transportSplit.buyerFee,
        farmerTransportFee: transportSplit.farmerFee,
        status: 'requested',
        paymentMethod: data.paymentMethod,
        paymentStatus: hasSubmittedProof ? 'submitted' : 'unpaid'
      }], withSession(session));
      const order = created[0];
      if (!order) throw new HttpError(500, 'The order could not be created');
      if (hasSubmittedProof) {
        await Payment.create([{
          order: order._id,
          buyer: req.user!.id,
          method: 'manual_transfer',
          amount: payableAmount,
          proofUrl: data.paymentReference,
          status: 'submitted'
        }], withSession(session));
      }
      orders.push(order);
    }
    return orders;
  });
  await Promise.all(createdOrders.map(order => notifyUser(order.farmer.toString(), 'order', 'New order request', `${order.quantity} ${order.unit} of ${order.productName} was requested.`, order.id)));
  res.status(201).json({ items: createdOrders });
});

ordersRouter.patch('/:id/decision', authorize('farmer'), async (req: AuthenticatedRequest, res) => {
  const { decision } = z.object({ decision: z.enum(['accept', 'reject']) }).parse(req.body);
  const result = await runInTransaction(async (session) => {
    const order = await Order.findOne({ _id: req.params.id, farmer: req.user?.id, status: 'requested' }).session(session ?? null);
    if (!order) throw new HttpError(404, 'Pending order not found');
    if (decision === 'reject') {
      order.status = 'rejected';
      await order.save(withSession(session));
      return order;
    }
    const product = await Product.findOneAndUpdate(
      { _id: order.product, status: 'active', quantityAvailable: { $gte: order.quantity } },
      { $inc: { quantityAvailable: -order.quantity } },
      { new: true, ...withSession(session) }
    );
    if (!product) throw new HttpError(409, 'There is not enough stock to accept this order');
    order.status = 'accepted';
    await order.save(withSession(session));
    return order;
  });
  await notifyUser(result.buyer.toString(), 'order', decision === 'accept' ? 'Order accepted' : 'Order declined', `Your order for ${result.productName} was ${decision === 'accept' ? 'accepted' : 'declined'}.`, result.id);
  res.json({ item: result });
});

const allowedTransitions: Partial<Record<OrderStatus, OrderStatus[]>> = {
  accepted: ['processing', 'ready_for_pickup'],
  processing: ['ready_for_pickup']
};

ordersRouter.patch('/:id/status', authorize('farmer'), async (req: AuthenticatedRequest, res) => {
  const { status, distanceKm, ratePerKm, buyerTransportPercent, deliveryFee } = z.object({
    status: z.enum(['processing', 'ready_for_pickup']),
    distanceKm: z.coerce.number().min(0).max(5000).optional(),
    ratePerKm: z.coerce.number().min(0).max(5000).optional(),
    buyerTransportPercent: z.coerce.number().min(0).max(100).optional(),
    deliveryFee: z.coerce.number().min(0).max(500000).optional()
  }).parse(req.body);

  if (status === 'ready_for_pickup' && deliveryFee === undefined) {
    if (!distanceKm || distanceKm < 50 || ratePerKm === undefined || ratePerKm <= 0) {
      throw new HttpError(400, 'Enter distance (at least 50 km) and rate per 100 kg·km greater than 0 to list this pickup job');
    }
  }

  const { order, issuedPin, splitSummary } = await runInTransaction(async (session) => {
    const target = await Order.findOne({ _id: req.params.id, farmer: req.user?.id }).select('+handoverPin').session(session ?? null);
    if (!target) throw new HttpError(404, 'Order not found');
    if (!allowedTransitions[target.status as OrderStatus]?.includes(status)) throw new HttpError(409, `Cannot move an order from ${target.status} to ${status}`);
    let pin: string | undefined;
    const orderWeightKg = target.weightKg && target.weightKg > 0 ? target.weightKg : computeOrderWeightKg(target.quantity, target.unit);
    let split = calculateTransportSplit({
      weightKg: orderWeightKg,
      distanceKm: target.deliveryDistanceKm ?? 0,
      ratePerKm: target.deliveryRatePerKm ?? 0,
      buyerTransportPercent: target.buyerTransportPercent ?? 50,
      overrideTotalFee: target.deliveryFee ?? 0
    });
    if (status === 'ready_for_pickup') {
      const farmer = await User.findById(target.farmer).select('address woreda region').session(session ?? null);
      const pickupAddress = farmer?.address || [farmer?.woreda, farmer?.region].filter(Boolean).join(', ');
      if (!pickupAddress) throw new HttpError(409, 'Add a pickup address to your profile before requesting transport');
      pin = target.handoverPin || String(crypto.randomInt(1000, 10000));
      target.handoverPin = pin;
      const handoverPinHash = await bcrypt.hash(pin, 8);
      split = calculateTransportSplit({
        weightKg: orderWeightKg,
        distanceKm: distanceKm ?? target.deliveryDistanceKm ?? 0,
        ratePerKm: ratePerKm ?? target.deliveryRatePerKm ?? 0,
        buyerTransportPercent: target.buyerTransportPercent ?? buyerTransportPercent ?? 50,
        overrideTotalFee:
          distanceKm && ratePerKm !== undefined
            ? undefined
            : deliveryFee ?? target.deliveryFee ?? 0
      });
      target.weightKg = split.weightKg;
      target.deliveryDistanceKm = split.distanceKm;
      target.deliveryRatePerKm = split.ratePerKm;
      target.deliveryFee = split.totalFee;
      target.buyerTransportPercent = split.buyerPercent;
      target.buyerTransportFee = split.buyerFee;
      target.farmerTransportFee = split.farmerFee;
      await Delivery.findOneAndUpdate({ order: target.id }, {
        order: target.id,
        farmer: target.farmer,
        pickupAddress,
        dropoffAddress: target.deliveryAddress,
        region: target.deliveryRegion,
        weightKg: split.weightKg,
        distanceKm: split.distanceKm,
        ratePerKm: split.ratePerKm,
        offeredFee: split.totalFee,
        buyerSharePercent: split.buyerPercent,
        buyerTransportFee: split.buyerFee,
        farmerTransportFee: split.farmerFee,
        feeStatus: split.totalFee > 0 ? 'offered' : 'none',
        handoverPinHash,
        status: 'available'
      }, { upsert: true, new: true, setDefaultsOnInsert: true, ...withSession(session) });
    }
    target.status = status;
    await target.save(withSession(session));
    return { order: target, issuedPin: pin, splitSummary: split };
  });

  if (status === 'ready_for_pickup') {
    const feeDetails = splitSummary.totalFee > 0
      ? ` Transport extra: ${splitSummary.totalFee.toLocaleString()} ETB (${splitSummary.weightKg} kg · ${splitSummary.distanceKm} km × ${splitSummary.ratePerKm} ETB/100kg·km) · Your ${splitSummary.buyerPercent}% share: ${splitSummary.buyerFee.toLocaleString()} ETB.`
      : '';
    await notifyUser(
      order.buyer.toString(),
      'order',
      'Ready for pickup · Handover PIN issued',
      `Your ${order.productName} order is listed for transporter pickup.${feeDetails}${issuedPin ? ` Your 4-digit handover PIN is ${issuedPin}.` : ''}`,
      order.id
    );
    const matchingTransporters = await User.find({
      role: 'transporter',
      accountStatus: 'verified'
    }).select('_id').limit(100).lean();
    await Promise.all(
      matchingTransporters.map(transporter =>
        notifyUser(
          transporter._id.toString(),
          'delivery',
          `New pickup job in ${order.deliveryRegion}`,
          `${order.quantity} ${order.unit} of ${order.productName} (${splitSummary.distanceKm} km · ${splitSummary.totalFee.toLocaleString()} ETB transport fee) is waiting for pickup.`,
          order.id
        )
      )
    );
  } else {
    await notifyUser(
      order.buyer.toString(),
      'order',
      'Order status updated',
      `Your ${order.productName} order is now ${status.replaceAll('_', ' ')}.`,
      order.id
    );
  }
  res.json({ item: order });
});

ordersRouter.post('/:id/cancel', authorize('buyer'), async (req: AuthenticatedRequest, res) => {
  const result = await runInTransaction(async (session) => {
    const order = await Order.findOne({ _id: req.params.id, buyer: req.user?.id, status: 'requested' }).session(session ?? null);
    if (!order) throw new HttpError(404, 'Cancelable order not found');
    order.status = 'cancelled';
    await order.save(withSession(session));
    return order;
  });
  await notifyUser(result.farmer.toString(), 'order', 'Order cancelled', `The buyer cancelled the request for ${result.productName}.`, result.id);
  res.json({ item: result });
});

ordersRouter.post('/:id/dispute', async (req: AuthenticatedRequest, res) => {
  const { reason } = z.object({ reason: z.string().trim().min(10).max(1000) }).parse(req.body);
  const user = req.user;
  if (!user || !['buyer', 'farmer'].includes(user.role)) throw new HttpError(403, 'Only order participants can dispute an order');
  const order = await runInTransaction(async (session) => {
    const target = await Order.findOne({ _id: req.params.id, $or: [{ buyer: user.id }, { farmer: user.id }], status: { $in: ['accepted', 'processing', 'ready_for_pickup', 'in_transit', 'delivered'] } }).session(session ?? null);
    if (!target) throw new HttpError(404, 'Order not found or not eligible for dispute');
    target.disputePreviousStatus = target.status;
    target.status = 'disputed';
    target.disputeReason = reason;
    await target.save(withSession(session));
    return target;
  });
  const admins = await User.find({ role: 'admin' }).select('_id').lean();
  await Promise.all(admins.map(admin => notifyUser(admin._id.toString(), 'admin', 'Order dispute opened', `A dispute was opened for ${order.productName}.`, order.id)));
  res.json({ item: order });
});

ordersRouter.post('/:id/confirm-delivery', authorize('buyer'), async (req: AuthenticatedRequest, res) => {
  const order = await Order.findOneAndUpdate({ _id: req.params.id, buyer: req.user?.id, status: 'delivered', paymentStatus: 'verified' }, { status: 'completed' }, { new: true });
  if (!order) {
    const deliveredOrder = await Order.findOne({ _id: req.params.id, buyer: req.user?.id, status: 'delivered' }).select('paymentStatus');
    if (!deliveredOrder) throw new HttpError(404, 'Delivered order not found');
    throw new HttpError(409, 'Payment must be verified before you can complete this order');
  }
  await notifyUser(order.farmer.toString(), 'order', 'Delivery confirmed', `The buyer confirmed delivery of ${order.productName}.`, order.id);
  res.json({ item: order });
});
