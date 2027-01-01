import { Router } from 'express';
import { z } from 'zod';
import { HttpError } from '../errors.js';
import { Order } from '../models/Order.js';
import { Review } from '../models/Review.js';
import { authenticate, authorize, type AuthenticatedRequest } from '../middleware/auth.js';
import { notifyUser } from '../notifications.js';

export const reviewsRouter = Router();

reviewsRouter.get('/farmers/:farmerId', async (req, res) => {
  const items = await Review.find({ farmer: req.params.farmerId }).sort({ createdAt: -1 }).populate('buyer', 'fullName').lean();
  const average = items.length ? items.reduce((sum, review) => sum + review.rating, 0) / items.length : null;
  res.json({ items, count: items.length, averageRating: average === null ? null : Math.round(average * 10) / 10 });
});

reviewsRouter.post('/', authenticate, authorize('buyer'), async (req: AuthenticatedRequest, res) => {
  const data = z.object({ orderId: z.string().regex(/^[a-f\d]{24}$/i), rating: z.coerce.number().int().min(1).max(5), comment: z.string().trim().max(1000).optional() }).parse(req.body);
  const order = await Order.findOne({ _id: data.orderId, buyer: req.user?.id, status: 'completed' });
  if (!order) throw new HttpError(404, 'Completed order not found');
  const review = await Review.create({ order: order.id, buyer: order.buyer, farmer: order.farmer, rating: data.rating, comment: data.comment });
  await notifyUser(order.farmer.toString(), 'order', 'New order review', `A buyer rated ${order.productName} ${data.rating} out of 5.`, order.id);
  res.status(201).json({ item: review });
});
