import { Router } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { runInTransaction, withSession } from '../db.js';
import { HttpError } from '../errors.js';
import { Delivery } from '../models/Delivery.js';
import { Order } from '../models/Order.js';
import { User } from '../models/User.js';
import { authenticate, authorize, type AuthenticatedRequest } from '../middleware/auth.js';
import { notifyUser } from '../notifications.js';

export const deliveriesRouter = Router();
deliveriesRouter.use(authenticate);

deliveriesRouter.get('/available', authorize('transporter'), async (req: AuthenticatedRequest, res) => {
  const transporter = await User.findById(req.user?.id).select('region operatingAreas').lean();
  const regions = [...new Set([transporter?.region, ...(transporter?.operatingAreas ?? [])].filter((area): area is string => Boolean(area?.trim())))];
  if (!regions.length) { res.json({ items: [] }); return; }
  const escapeRegex = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const items = await Delivery.find({ status: 'available', region: { $in: regions.map(region => new RegExp(`^${escapeRegex(region)}$`, 'i')) } }).sort({ createdAt: 1 }).populate({ path: 'order', select: 'productName quantity unit subtotal deliveryAddress deliveryRegion requestedDeliveryDate buyer', populate: { path: 'buyer', select: 'fullName phoneNumber businessName' } }).populate('farmer', 'fullName phoneNumber farmName').lean();
  res.json({ items });
});

deliveriesRouter.get('/mine', authorize('transporter'), async (req: AuthenticatedRequest, res) => {
  const items = await Delivery.find({ transporter: req.user?.id }).sort({ updatedAt: -1 }).populate({ path: 'order', select: 'productName quantity unit subtotal deliveryAddress deliveryRegion status buyer', populate: { path: 'buyer', select: 'fullName phoneNumber businessName' } }).populate('farmer', 'fullName phoneNumber farmName').lean();
  res.json({ items });
});

deliveriesRouter.post('/:id/claim', authorize('transporter'), async (req: AuthenticatedRequest, res) => {
  if (req.user?.accountStatus !== 'verified') throw new HttpError(403, 'Your transporter profile must be verified before claiming deliveries');
  const delivery = await runInTransaction(async (session) => {
    const claimed = await Delivery.findOneAndUpdate(
      { _id: req.params.id, status: 'available' },
      { status: 'assigned', transporter: req.user!.id, acceptedAt: new Date() },
      { new: true, ...withSession(session) }
    );
    if (!claimed) throw new HttpError(409, 'This delivery has already been assigned');
    const order = await Order.findOne({ _id: claimed.order, status: 'ready_for_pickup' }).session(session ?? null);
    if (!order) {
      if (!session) {
        await Delivery.findByIdAndUpdate(claimed.id, { status: 'available', $unset: { transporter: 1, acceptedAt: 1 } });
      }
      throw new HttpError(409, 'The order is no longer ready for pickup');
    }
    order.transporter = new mongoose.Types.ObjectId(req.user!.id);
    await order.save(withSession(session));
    return claimed;
  });
  await notifyUser(delivery.farmer.toString(), 'delivery', 'Transporter assigned', 'A transporter accepted the delivery for this order.', delivery.order.toString());
  res.json({ item: delivery });
});

deliveriesRouter.patch('/:id/status', authorize('transporter'), async (req: AuthenticatedRequest, res) => {
  const { status } = z.object({ status: z.enum(['picked_up', 'in_transit', 'delivered']) }).parse(req.body);
  const transitions: Record<string, Array<'picked_up' | 'in_transit' | 'delivered'>> = {
    assigned: ['picked_up', 'in_transit'],
    picked_up: ['in_transit', 'delivered'],
    in_transit: ['delivered']
  };
  const { delivery, buyerId, productName, orderId } = await runInTransaction(async (session) => {
    const target = await Delivery.findOne({ _id: req.params.id, transporter: req.user?.id }).session(session ?? null);
    if (!target) throw new HttpError(404, 'Delivery not found');
    if (!transitions[target.status]?.includes(status)) throw new HttpError(409, `Cannot move delivery from ${target.status} to ${status}`);
    const expectedOrderStatus = target.status === 'assigned' ? 'ready_for_pickup' : 'in_transit';
    const order = await Order.findOne({ _id: target.order, transporter: req.user?.id, status: expectedOrderStatus }).session(session ?? null);
    if (!order) throw new HttpError(409, 'The order status changed or is disputed; contact an administrator before advancing this delivery');
    target.status = status;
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
