import { Schema, model } from 'mongoose';

const notificationSchema = new Schema({
  user: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  kind: { type: String, enum: ['order', 'payment', 'delivery', 'message', 'admin'], required: true },
  title: { type: String, required: true, maxlength: 120 },
  body: { type: String, required: true, maxlength: 500 },
  relatedOrder: { type: Schema.Types.ObjectId, ref: 'Order' },
  readAt: Date
}, { timestamps: true, versionKey: false });

notificationSchema.index({ user: 1, createdAt: -1 });
export const Notification = model('Notification', notificationSchema);
