import { Schema, model } from 'mongoose';

const reviewSchema = new Schema({
  order: { type: Schema.Types.ObjectId, ref: 'Order', required: true, unique: true },
  buyer: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  farmer: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  rating: { type: Number, required: true, min: 1, max: 5 },
  comment: { type: String, trim: true, maxlength: 1000 }
}, { timestamps: true, versionKey: false });

export const Review = model('Review', reviewSchema);
