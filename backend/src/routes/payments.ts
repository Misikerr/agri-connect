import { Router } from 'express';
import { z } from 'zod';
import { runInTransaction, withSession } from '../db.js';
import { HttpError } from '../errors.js';
import { Order } from '../models/Order.js';
import { Payment } from '../models/Payment.js';
import { authenticate, authorize, type AuthenticatedRequest } from '../middleware/auth.js';
import { notifyUser } from '../notifications.js';
import { User } from '../models/User.js';

export const paymentsRouter = Router();
paymentsRouter.use(authenticate);

paymentsRouter.post('/orders/:orderId', authorize('buyer'), async (req: AuthenticatedRequest, res) => {
  const data = z.object({ method: z.enum(['cash_on_delivery', 'manual_transfer']), proofUrl: z.string().trim().min(3).max(500).optional() }).parse(req.body);
  if (data.method === 'manual_transfer' && !data.proofUrl) throw new HttpError(400, 'Provide a payment reference or receipt URL for manual verification');
  const { payment, productName, orderId } = await runInTransaction(async (session) => {
    const order = await Order.findOne({ _id: req.params.orderId, buyer: req.user?.id }).session(session ?? null);
    if (!order) throw new HttpError(404, 'Order not found');
    if (!['accepted', 'processing', 'ready_for_pickup', 'in_transit', 'delivered'].includes(order.status)) throw new HttpError(409, 'Payment can only be recorded after the farmer accepts the order');
    if (data.method === 'cash_on_delivery' && order.status !== 'delivered') throw new HttpError(409, 'Cash-on-delivery can be recorded after delivery is confirmed');
    const previous = await Payment.findOne({ order: order.id }).session(session ?? null);
    if (previous && previous.status !== 'rejected') throw new HttpError(409, 'A payment record for this order is already being reviewed or settled');
    const payableAmount = Math.round((order.subtotal + (order.buyerTransportFee ?? 0)) * 100) / 100;
    let savedPayment;
    if (previous) {
      previous.method = data.method;
      previous.amount = payableAmount;
      previous.proofUrl = data.proofUrl;
      previous.status = 'submitted';
      previous.reviewerNote = undefined;
      previous.verifiedBy = undefined;
      previous.verifiedAt = undefined;
      previous.refundReference = undefined;
      previous.refundedBy = undefined;
      previous.refundedAt = undefined;
      savedPayment = await previous.save(withSession(session));
    } else {
      const created = await Payment.create([{ order: order.id, buyer: req.user!.id, method: data.method, amount: payableAmount, proofUrl: data.proofUrl, status: 'submitted' }], withSession(session));
      savedPayment = created[0];
      if (!savedPayment) throw new HttpError(500, 'The payment record could not be created');
    }
    order.paymentStatus = 'submitted';
    await order.save(withSession(session));
    return { payment: savedPayment, productName: order.productName, orderId: order.id };
  });
  const admins = await User.find({ role: 'admin' }).select('_id').lean();
  await Promise.all(admins.map(admin => notifyUser(admin._id.toString(), 'payment', 'Payment awaiting review', `A payment record for ${productName} is ready for verification.`, orderId)));
  res.status(201).json({ item: payment, message: 'Payment record submitted; an administrator must verify settlement' });
});

paymentsRouter.get('/mine', authorize('buyer', 'admin'), async (req: AuthenticatedRequest, res) => {
  const items = req.user?.role === 'admin'
    ? await Payment.find().sort({ createdAt: -1 }).populate('buyer', 'fullName phoneNumber').populate('order', 'productName subtotal status').lean()
    : await Payment.find({ buyer: req.user?.id }).sort({ createdAt: -1 }).populate('order', 'productName subtotal status').lean();
  res.json({ items });
});
