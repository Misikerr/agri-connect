import { Schema, model } from 'mongoose';

const deliverySchema = new Schema({
  order: { type: Schema.Types.ObjectId, ref: 'Order', required: true, unique: true },
  farmer: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  transporter: { type: Schema.Types.ObjectId, ref: 'User', index: true },
  pickupAddress: { type: String, required: true },
  dropoffAddress: { type: String, required: true },
  region: { type: String, required: true, index: true },
  weightKg: { type: Number, min: 0, default: 0 },
  distanceKm: { type: Number, min: 0, default: 0 },
  ratePerKm: { type: Number, min: 0, default: 0 },
  offeredFee: { type: Number, min: 0, default: 0 },
  buyerSharePercent: { type: Number, min: 0, max: 100, default: 50 },
  buyerTransportFee: { type: Number, min: 0, default: 0 },
  farmerTransportFee: { type: Number, min: 0, default: 0 },
  feeStatus: { type: String, enum: ['none', 'offered', 'quoted', 'accepted'], default: 'none' },
  handoverPinHash: { type: String, select: false },
  proofNote: { type: String, trim: true, maxlength: 500 },
  status: { type: String, enum: ['available', 'assigned', 'picked_up', 'in_transit', 'delivered', 'cancelled'], default: 'available', index: true },
  acceptedAt: Date,
  pickedUpAt: Date,
  deliveredAt: Date
}, { timestamps: true, versionKey: false });

export const Delivery = model('Delivery', deliverySchema);
