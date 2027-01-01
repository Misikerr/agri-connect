import { Router } from 'express';
import { HttpError } from '../errors.js';
import { Notification } from '../models/Notification.js';
import { authenticate, type AuthenticatedRequest } from '../middleware/auth.js';

export const notificationsRouter = Router();
notificationsRouter.use(authenticate);

notificationsRouter.get('/', async (req: AuthenticatedRequest, res) => {
  const items = await Notification.find({ user: req.user?.id }).sort({ createdAt: -1 }).limit(100).lean();
  const unread = await Notification.countDocuments({ user: req.user?.id, readAt: { $exists: false } });
  res.json({ items, unread });
});

notificationsRouter.patch('/:id/read', async (req: AuthenticatedRequest, res) => {
  const item = await Notification.findOneAndUpdate({ _id: req.params.id, user: req.user?.id, readAt: { $exists: false } }, { readAt: new Date() }, { new: true });
  if (!item) throw new HttpError(404, 'Unread notification not found');
  res.json({ item });
});

notificationsRouter.post('/read-all', async (req: AuthenticatedRequest, res) => {
  await Notification.updateMany({ user: req.user?.id, readAt: { $exists: false } }, { readAt: new Date() });
  res.json({ ok: true });
});
