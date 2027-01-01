import { Router } from 'express';
import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { Types } from 'mongoose';
import { z } from 'zod';
import { runInTransaction, withSession } from '../db.js';
import { HttpError } from '../errors.js';
import { Order } from '../models/Order.js';
import { Payment } from '../models/Payment.js';
import { Product } from '../models/Product.js';
import { Delivery } from '../models/Delivery.js';
import { User } from '../models/User.js';
import { authenticate, authorize, type AuthenticatedRequest } from '../middleware/auth.js';
import { notifyUser } from '../notifications.js';
import { AdminAuditLog } from '../models/AdminAuditLog.js';
import { recordAdminAction } from '../audit.js';
import { getCommissionRate, setCommissionRate } from '../settings.js';

export const adminRouter = Router();
adminRouter.use(authenticate, authorize('admin'));

adminRouter.get('/overview', async (_req, res) => {
  const [users, farmers, buyers, transporters, products, activeOrders, completedOrders, completedCommission, pendingUsers, pendingProducts, disputes] = await Promise.all([
    User.countDocuments(),
    User.countDocuments({ role: 'farmer' }),
    User.countDocuments({ role: 'buyer' }),
    User.countDocuments({ role: 'transporter' }),
    Product.countDocuments(),
    Order.countDocuments({ status: { $in: ['requested', 'accepted', 'processing', 'ready_for_pickup', 'in_transit', 'delivered'] } }),
    Order.countDocuments({ status: 'completed' }),
    Order.aggregate([{ $match: { status: 'completed' } }, { $group: { _id: null, total: { $sum: '$commissionAmount' } } }]),
    User.countDocuments({ role: { $ne: 'admin' }, accountStatus: 'pending' }),
    Product.countDocuments({ status: 'pending' }),
    Order.countDocuments({ status: 'disputed' })
  ]);
  res.json({ users, farmers, buyers, transporters, products, activeOrders, completedOrders, commissionTotal: completedCommission[0]?.total ?? 0, pendingVerifications: pendingUsers, pendingProducts, disputes });
});

adminRouter.get('/settings', async (_req, res) => {
  res.json({ commissionRate: await getCommissionRate() });
});

adminRouter.patch('/settings/commission', async (req: AuthenticatedRequest, res) => {
  const { commissionRate } = z.object({ commissionRate: z.coerce.number().min(0).max(0.5) }).parse(req.body);
  const setting = await setCommissionRate(commissionRate, req.user!.id);
  if (!setting) throw new HttpError(500, 'Commission setting could not be saved');
  await recordAdminAction(req.user!.id, 'commission_rate_changed', 'platform_setting', 'platform', { commissionRate });
  res.json({ commissionRate: setting.commissionRate });
});

adminRouter.get('/users', async (req, res) => {
  const { role, accountStatus, q } = z.object({
    role: z.enum(['farmer', 'buyer', 'transporter', 'admin']).optional(),
    accountStatus: z.enum(['pending', 'verified', 'suspended']).optional(),
    q: z.string().trim().max(100).optional()
  }).parse(req.query);
  const query: Record<string, unknown> = {};
  if (role) query.role = role;
  if (accountStatus) query.accountStatus = accountStatus;
  if (q) {
    const regex = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    query.$or = [
      { fullName: regex },
      { phoneNumber: regex },
      { email: regex },
      { farmName: regex },
      { businessName: regex },
      { region: regex }
    ];
  }
  const items = await User.find(query).select('-passwordHash').sort({ createdAt: -1 }).limit(200).lean();
  res.json({ items });
});

adminRouter.patch('/users/:id/status', async (req: AuthenticatedRequest, res) => {
  const { accountStatus } = z.object({ accountStatus: z.enum(['pending', 'verified', 'suspended']) }).parse(req.body);
  const target = await User.findOne({ _id: req.params.id, role: { $ne: 'admin' } }).select('role');
  if (!target) throw new HttpError(404, 'Non-admin account not found');
  if (accountStatus === 'suspended') {
    const activeStatuses = ['requested', 'accepted', 'processing', 'ready_for_pickup', 'in_transit', 'delivered', 'disputed'];
    const roleFilter = target.role === 'buyer' ? { buyer: target.id } : target.role === 'farmer' ? { farmer: target.id } : target.role === 'transporter' ? { transporter: target.id } : {};
    const openOrders = await Order.countDocuments({ ...roleFilter, status: { $in: activeStatuses } });
    const openDeliveries = target.role === 'transporter' ? await Delivery.countDocuments({ transporter: target.id, status: { $in: ['assigned', 'picked_up', 'in_transit'] } }) : 0;
    if (openOrders + openDeliveries > 0) throw new HttpError(409, 'Resolve or reassign this account’s active orders and deliveries before suspending it');
  }
  const user = await User.findOneAndUpdate({ _id: target.id, role: { $ne: 'admin' } }, { accountStatus }, { new: true }).select('-passwordHash');
  if (!user) throw new HttpError(404, 'Non-admin account not found');
  const deactivatedListings = user.role === 'farmer' && accountStatus !== 'verified'
    ? (await Product.updateMany({ farmer: user.id, status: 'active' }, { status: 'draft' })).modifiedCount
    : 0;
  await recordAdminAction(req.user!.id, 'account_status_changed', 'user', user.id, { accountStatus, deactivatedListings });
  await notifyUser(user.id, 'admin', `Account ${accountStatus}`, `Your Agri Connect account status is now ${accountStatus}.${deactivatedListings ? ` ${deactivatedListings} active listings were taken off the marketplace.` : ''}`);
  res.json({ user });
});

adminRouter.post('/users/:id/reset-code', async (req: AuthenticatedRequest, res) => {
  const target = await User.findOne({ _id: req.params.id, role: { $ne: 'admin' } });
  if (!target) throw new HttpError(404, 'Non-admin account not found');
  const code = String(crypto.randomInt(100000, 1000000));
  target.resetCodeHash = await bcrypt.hash(code, 10);
  target.resetCodeExpiresAt = new Date(Date.now() + 15 * 60 * 1000);
  target.resetCodeAttempts = 0;
  await target.save();
  await recordAdminAction(req.user!.id, 'password_reset_code_issued', 'user', target.id, {});
  res.json({ ok: true, resetCode: code, expiresInMinutes: 15 });
});

adminRouter.get('/products', async (req, res) => {
  const { status } = z.object({ status: z.enum(['pending', 'active', 'rejected', 'draft']).optional() }).parse(req.query);
  const items = await Product.find(status ? { status } : {}).sort({ createdAt: -1 }).limit(200).populate('farmer', 'fullName phoneNumber farmName region').lean();
  res.json({ items });
});

adminRouter.patch('/products/:id/moderation', async (req: AuthenticatedRequest, res) => {
  const { status } = z.object({ status: z.enum(['active', 'rejected']) }).parse(req.body);
  const existing = await Product.findById(req.params.id).select('farmer');
  if (!existing) throw new HttpError(404, 'Product not found');
  if (status === 'active') {
    const farmer = await User.findById(existing.farmer).select('accountStatus');
    if (farmer?.accountStatus !== 'verified') throw new HttpError(409, 'The farmer account must be verified before activating a listing');
  }
  const item = await Product.findOneAndUpdate({ _id: req.params.id, status: { $in: ['pending', 'active', 'rejected'] } }, { status }, { new: true });
  if (!item) throw new HttpError(404, 'Product not found');
  await recordAdminAction(req.user!.id, 'product_moderated', 'product', item.id, { status });
  await notifyUser(item.farmer.toString(), 'admin', `Product ${status}`, `Your listing “${item.name}” was ${status} by an administrator.`);
  res.json({ item });
});

adminRouter.get('/payments', async (_req, res) => {
  const items = await Payment.find().sort({ createdAt: -1 }).limit(200).populate('buyer', 'fullName phoneNumber').populate('order', 'productName subtotal status paymentStatus').lean();
  res.json({ items });
});

adminRouter.patch('/payments/:id/review', async (req: AuthenticatedRequest, res) => {
  const data = z.object({ status: z.enum(['verified', 'rejected']), reviewerNote: z.string().trim().max(1000).optional() }).parse(req.body);
  const { payment, buyerId, productName, orderId } = await runInTransaction(async (session) => {
    const target = await Payment.findOne({ _id: req.params.id, status: 'submitted' }).session(session ?? null);
    if (!target) throw new HttpError(404, 'Payment awaiting review not found');
    const order = await Order.findById(target.order).session(session ?? null);
    if (!order || ['cancelled', 'rejected'].includes(order.status)) throw new HttpError(409, 'Payment cannot be reviewed for a cancelled order');
    target.status = data.status;
    target.reviewerNote = data.reviewerNote;
    target.verifiedBy = data.status === 'verified' && req.user?.id ? new Types.ObjectId(req.user.id) : undefined;
    target.verifiedAt = data.status === 'verified' ? new Date() : undefined;
    order.paymentStatus = data.status === 'verified' ? 'verified' : 'unpaid';
    await target.save(withSession(session));
    await order.save(withSession(session));
    return { payment: target, buyerId: order.buyer.toString(), productName: order.productName, orderId: order.id };
  });
  await notifyUser(buyerId, 'payment', `Payment ${data.status}`, `Your payment for ${productName} was ${data.status}.`, orderId);
  await recordAdminAction(req.user!.id, `payment_${data.status}`, 'payment', payment.id, { orderId });
  res.json({ item: payment });
});

adminRouter.patch('/payments/:id/refund', async (req: AuthenticatedRequest, res) => {
  const { refundReference, reviewerNote } = z.object({ refundReference: z.string().trim().min(3).max(240), reviewerNote: z.string().trim().max(1000).optional() }).parse(req.body);
  const { payment, buyerId, productName, orderId } = await runInTransaction(async (session) => {
    const target = await Payment.findOne({ _id: req.params.id, status: 'verified' }).session(session ?? null);
    if (!target) throw new HttpError(404, 'Verified payment record not found');
    const order = await Order.findOne({ _id: target.order, status: 'disputed' }).session(session ?? null);
    if (!order) throw new HttpError(409, 'Refund recording is currently available only for a disputed order');
    target.status = 'refunded';
    target.refundReference = refundReference;
    target.refundedBy = req.user?.id ? new Types.ObjectId(req.user.id) : undefined;
    target.refundedAt = new Date();
    target.reviewerNote = reviewerNote;
    order.paymentStatus = 'refunded';
    await target.save(withSession(session));
    await order.save(withSession(session));
    return { payment: target, buyerId: order.buyer.toString(), productName: order.productName, orderId: order.id };
  });
  await notifyUser(buyerId, 'payment', 'Refund recorded', `An administrator recorded a refund for ${productName}.`, orderId);
  await recordAdminAction(req.user!.id, 'payment_refund_recorded', 'payment', payment.id, { orderId, refundReference });
  res.json({ item: payment, message: 'Refund recorded. The transfer itself must be completed through the configured payment provider or bank.' });
});

adminRouter.get('/disputes', async (_req, res) => {
  const items = await Order.find({ status: 'disputed' }).sort({ updatedAt: -1 }).populate('buyer', 'fullName phoneNumber').populate('farmer', 'fullName phoneNumber').lean();
  res.json({ items });
});

adminRouter.patch('/disputes/:id/resolve', async (req: AuthenticatedRequest, res) => {
  const { resolution } = z.object({ resolution: z.enum(['complete_order', 'cancel_order', 'resume_order']) }).parse(req.body);
  const { order, transporterId, stockReturned, preDisputeStatus } = await runInTransaction(async (session) => {
    const target = await Order.findOne({ _id: req.params.id, status: 'disputed' }).session(session ?? null);
    if (!target) throw new HttpError(404, 'Open dispute not found');
    const savedPreviousStatus = target.disputePreviousStatus ?? '';
    let assignedTransporterId = '';
    let restored = false;
    if (resolution === 'cancel_order') {
      if (target.paymentStatus === 'verified') throw new HttpError(409, 'Record the buyer refund before cancelling this paid order');
      if (target.paymentStatus === 'submitted') {
        await Payment.findOneAndUpdate({ order: target.id, status: 'submitted' }, { status: 'rejected', reviewerNote: 'Order cancelled after dispute resolution' }, withSession(session));
        target.paymentStatus = 'unpaid';
      }
      const stockIsStillAtFarm = ['accepted', 'processing', 'ready_for_pickup'].includes(target.disputePreviousStatus ?? '');
      if (stockIsStillAtFarm && !target.inventoryRestored) {
        await Product.findByIdAndUpdate(target.product, { $inc: { quantityAvailable: target.quantity } }, withSession(session));
        target.inventoryRestored = true;
        restored = true;
      }
      const delivery = await Delivery.findOneAndUpdate({ order: target.id, status: { $in: ['available', 'assigned', 'picked_up', 'in_transit'] } }, { status: 'cancelled' }, { new: true, ...withSession(session) });
      if (delivery?.transporter) assignedTransporterId = delivery.transporter.toString();
      target.status = 'cancelled';
    } else if (resolution === 'complete_order') {
      if (target.disputePreviousStatus !== 'delivered') throw new HttpError(409, 'Only a delivered order can be resolved as completed');
      if (target.paymentStatus === 'refunded') throw new HttpError(409, 'A refunded order cannot be completed');
      if (target.paymentStatus !== 'verified') throw new HttpError(409, 'Payment must be verified before an order can be completed');
      target.status = 'completed';
    } else {
      if (!target.disputePreviousStatus) throw new HttpError(409, 'This dispute has no saved status to resume');
      if (target.paymentStatus === 'refunded') throw new HttpError(409, 'A refunded order cannot be resumed');
      target.status = target.disputePreviousStatus;
      target.disputePreviousStatus = undefined;
      target.disputeReason = undefined;
    }
    await target.save(withSession(session));
    return { order: target, transporterId: assignedTransporterId, stockReturned: restored, preDisputeStatus: savedPreviousStatus };
  });
  await recordAdminAction(req.user!.id, `dispute_${resolution}`, 'order', order.id, { paymentStatus: order.paymentStatus, previousStatus: preDisputeStatus, stockReturned });
  await Promise.all([
    notifyUser(order.buyer.toString(), 'admin', 'Dispute updated', `The dispute for ${order.productName} was resolved: ${resolution.replaceAll('_', ' ')}.`, order.id),
    notifyUser(order.farmer.toString(), 'admin', 'Dispute updated', `The dispute for ${order.productName} was resolved: ${resolution.replaceAll('_', ' ')}.`, order.id),
    ...(transporterId ? [notifyUser(transporterId, 'delivery', 'Delivery cancelled', `The delivery for ${order.productName} was cancelled by an administrator.`, order.id)] : [])
  ]);
  res.json({ item: order });
});

adminRouter.get('/audit', async (req, res) => {
  const { limit } = z.object({ limit: z.coerce.number().int().min(1).max(100).default(30) }).parse(req.query);
  const items = await AdminAuditLog.find().sort({ createdAt: -1 }).limit(limit).populate('actor', 'fullName').lean();
  res.json({ items });
});
