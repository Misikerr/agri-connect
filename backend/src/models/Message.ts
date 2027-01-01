import { Schema, model } from 'mongoose';

const messageSchema = new Schema({
  order: { type: Schema.Types.ObjectId, ref: 'Order', required: true, index: true },
  sender: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  recipient: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  body: { type: String, required: true, trim: true, maxlength: 2000 },
  readAt: Date
}, { timestamps: true, versionKey: false });

export const Message = model('Message', messageSchema);
