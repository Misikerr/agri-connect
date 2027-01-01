import { Schema, model, Types } from 'mongoose';

export type PaymentMethod = 'cash_on_delivery' | 'manual_transfer';
export type PaymentRecordStatus = 'submitted' | 'verified' | 'rejected' | 'refunded';

export interface PaymentRecord {
  order: Types.ObjectId;
  buyer: Types.ObjectId;
  method: PaymentMethod;
  amount: number;
  proofUrl?: string;
  status: PaymentRecordStatus;
  verifiedBy?: Types.ObjectId;
  verifiedAt?: Date;
  reviewerNote?: string;
  refundReference?: string;
  refundedBy?: Types.ObjectId;
  refundedAt?: Date;
}

const paymentSchema = new Schema<PaymentRecord>({
  order: { type: Schema.Types.ObjectId, ref: 'Order', required: true, unique: true },
  buyer: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  method: { type: String, enum: ['cash_on_delivery', 'manual_transfer'], required: true },
  amount: { type: Number, required: true, min: 0 },
  proofUrl: { type: String },
  status: { type: String, enum: ['submitted', 'verified', 'rejected', 'refunded'], default: 'submitted' },
  verifiedBy: { type: Schema.Types.ObjectId, ref: 'User' },
  verifiedAt: Date,
  reviewerNote: { type: String, maxlength: 1000 },
  refundReference: { type: String, maxlength: 240 },
  refundedBy: { type: Schema.Types.ObjectId, ref: 'User' },
  refundedAt: Date
}, { timestamps: true, versionKey: false });

export const Payment = model<PaymentRecord>('Payment', paymentSchema);
