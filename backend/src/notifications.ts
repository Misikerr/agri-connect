import { Notification } from './models/Notification.js';

export async function notifyUser(userId: string, kind: 'order' | 'payment' | 'delivery' | 'message' | 'admin', title: string, body: string, relatedOrder?: string) {
  try {
    await Notification.create({ user: userId, kind, title, body, relatedOrder });
  } catch (error) {
    console.error('Could not persist notification', error);
  }
}
