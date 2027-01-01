import { Router } from 'express';
import { z } from 'zod';
import { HttpError } from '../errors.js';
import { Message } from '../models/Message.js';
import { Order } from '../models/Order.js';
import { authenticate, type AuthenticatedRequest } from '../middleware/auth.js';
import { notifyUser } from '../notifications.js';

export const messagesRouter = Router();
messagesRouter.use(authenticate);

messagesRouter.get('/:orderId', async (req: AuthenticatedRequest, res) => {
  const order = await Order.findOne({ _id: req.params.orderId, $or: [{ buyer: req.user?.id }, { farmer: req.user?.id }] }).select('_id');
  if (!order) throw new HttpError(404, 'Order not found');
  const items = await Message.find({ order: order.id }).sort({ createdAt: 1 }).populate('sender', 'fullName role').lean();
  res.json({ items });
});

messagesRouter.post('/:orderId', async (req: AuthenticatedRequest, res) => {
  const { body } = z.object({ body: z.string().trim().min(1).max(2000) }).parse(req.body);
  const order = await Order.findOne({ _id: req.params.orderId, $or: [{ buyer: req.user?.id }, { farmer: req.user?.id }] });
  if (!order) throw new HttpError(404, 'Order not found');
  const recipient = order.buyer.toString() === req.user?.id ? order.farmer : order.buyer;
  const message = await Message.create({ order: order.id, sender: req.user!.id, recipient, body });
  await notifyUser(recipient.toString(), 'message', 'New order message', `You have a new message about ${order.productName}.`, order.id);
  res.status(201).json({ item: message });
});
