import { Schema, model, Types } from 'mongoose';

export type ProductStatus = 'pending' | 'active' | 'rejected' | 'draft';

export interface ProductRecord {
  farmer: Types.ObjectId;
  name: string;
  category: string;
  description: string;
  pricePerUnit: number;
  quantityAvailable: number;
  unit: string;
  minimumOrder: number;
  region: string;
  zone?: string;
  woreda?: string;
  harvestDate?: Date;
  grade?: string;
  imageUrls: string[];
  transportRatePerKm: number;
  buyerTransportPercent: number;
  status: ProductStatus;
}

const productSchema = new Schema<ProductRecord>({
  farmer: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  name: { type: String, required: true, trim: true, maxlength: 100 },
  category: { type: String, required: true, trim: true, index: true },
  description: { type: String, required: true, trim: true, maxlength: 3000 },
  pricePerUnit: { type: Number, required: true, min: 0 },
  quantityAvailable: { type: Number, required: true, min: 0 },
  unit: { type: String, required: true, trim: true },
  minimumOrder: { type: Number, required: true, min: 1 },
  region: { type: String, required: true, trim: true, index: true },
  zone: { type: String, trim: true },
  woreda: { type: String, trim: true },
  harvestDate: Date,
  grade: { type: String, trim: true },
  imageUrls: [{ type: String }],
  transportRatePerKm: { type: Number, min: 0, default: 18 },
  buyerTransportPercent: { type: Number, min: 0, max: 100, default: 50 },
  status: { type: String, enum: ['pending', 'active', 'rejected', 'draft'], default: 'pending', index: true }
}, { timestamps: true, versionKey: false });

productSchema.index({ name: 'text', description: 'text', category: 'text' });
export const Product = model<ProductRecord>('Product', productSchema);
