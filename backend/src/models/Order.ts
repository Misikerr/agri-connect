import { Schema, model, Types } from 'mongoose';

export type OrderStatus = 'requested' | 'accepted' | 'processing' | 'ready_for_pickup' | 'in_transit' | 'delivered' | 'completed' | 'rejected' | 'cancelled' | 'disputed';
export type PaymentStatus = 'unpaid' | 'submitted' | 'verified' | 'refunded';
export type PreferredPaymentMethod = 'cash_on_delivery' | 'manual_transfer';

export interface OrderRecord {
  buyer: Types.ObjectId;
  farmer: Types.ObjectId;
  product: Types.ObjectId;
  productName: string;
  category: string;
  quantity: number;
  unit: string;
  unitPrice: number;
  subtotal: number;
  commissionRate: number;
  commissionAmount: number;
  farmerEarnings: number;
  deliveryRegion: string;
  deliveryZone?: string;
  deliveryAddress: string;
  requestedDeliveryDate?: Date;
  status: OrderStatus;
  paymentMethod?: PreferredPaymentMethod;
  paymentStatus: PaymentStatus;
  weightKg?: number;
  deliveryDistanceKm?: number;
  deliveryRatePerKm?: number;
  deliveryFee?: number;
  buyerTransportPercent?: number;
  buyerTransportFee?: number;
  farmerTransportFee?: number;
  handoverPin?: string;
  transporter?: Types.ObjectId;
  disputeReason?: string;
  disputePreviousStatus?: OrderStatus;
  inventoryRestored?: boolean;
}

const orderSchema = new Schema<OrderRecord>({
  buyer: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  farmer: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  product: { type: Schema.Types.ObjectId, ref: 'Product', required: true },
  productName: { type: String, required: true },
  category: { type: String, required: true, index: true },
  quantity: { type: Number, required: true, min: 1 },
  unit: { type: String, required: true },
  unitPrice: { type: Number, required: true, min: 0 },
  subtotal: { type: Number, required: true, min: 0 },
  commissionRate: { type: Number, required: true, min: 0, max: 0.5 },
  commissionAmount: { type: Number, required: true, min: 0 },
  farmerEarnings: { type: Number, required: true, min: 0 },
  deliveryRegion: { type: String, required: true },
  deliveryZone: { type: String, trim: true },
  deliveryAddress: { type: String, required: true },
  requestedDeliveryDate: Date,
  status: { type: String, enum: ['requested', 'accepted', 'processing', 'ready_for_pickup', 'in_transit', 'delivered', 'completed', 'rejected', 'cancelled', 'disputed'], default: 'requested', index: true },
  paymentMethod: { type: String, enum: ['cash_on_delivery', 'manual_transfer'], default: 'cash_on_delivery' },
  paymentStatus: { type: String, enum: ['unpaid', 'submitted', 'verified', 'refunded'], default: 'unpaid' },
  weightKg: { type: Number, min: 0, default: 0 },
  deliveryDistanceKm: { type: Number, min: 0, default: 0 },
  deliveryRatePerKm: { type: Number, min: 0, default: 0 },
  deliveryFee: { type: Number, min: 0, default: 0 },
  buyerTransportPercent: { type: Number, min: 0, max: 100, default: 50 },
  buyerTransportFee: { type: Number, min: 0, default: 0 },
  farmerTransportFee: { type: Number, min: 0, default: 0 },
  handoverPin: { type: String, select: false },
  transporter: { type: Schema.Types.ObjectId, ref: 'User' },
  disputeReason: String,
  disputePreviousStatus: { type: String, enum: ['requested', 'accepted', 'processing', 'ready_for_pickup', 'in_transit', 'delivered', 'completed', 'rejected', 'cancelled', 'disputed'] },
  inventoryRestored: { type: Boolean, default: false }
}, { timestamps: true, versionKey: false });

export const Order = model<OrderRecord>('Order', orderSchema);
