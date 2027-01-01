import { Schema, model } from 'mongoose';

export type UserRole = 'farmer' | 'buyer' | 'transporter' | 'admin';
export type AccountStatus = 'pending' | 'verified' | 'suspended';

export interface UserRecord {
  fullName: string;
  phoneNumber: string;
  email?: string;
  passwordHash: string;
  role: UserRole;
  accountStatus: AccountStatus;
  region?: string;
  zone?: string;
  woreda?: string;
  address?: string;
  businessName?: string;
  farmName?: string;
  vehicleType?: string;
  vehicleCapacity?: number;
  operatingAreas?: string[];
  verificationDocUrl?: string;
  verificationDocLabel?: string;
  resetCodeHash?: string;
  resetCodeExpiresAt?: Date;
  resetCodeAttempts?: number;
}

const userSchema = new Schema<UserRecord>({
  fullName: { type: String, required: true, trim: true, maxlength: 120 },
  phoneNumber: { type: String, required: true, unique: true, trim: true, index: true },
  email: { type: String, lowercase: true, trim: true, sparse: true, unique: true },
  passwordHash: { type: String, required: true, select: false },
  role: { type: String, enum: ['farmer', 'buyer', 'transporter', 'admin'], required: true },
  accountStatus: { type: String, enum: ['pending', 'verified', 'suspended'], default: 'pending' },
  region: { type: String, trim: true },
  zone: { type: String, trim: true },
  woreda: { type: String, trim: true },
  address: { type: String, trim: true, maxlength: 500 },
  businessName: { type: String, trim: true },
  farmName: { type: String, trim: true },
  vehicleType: { type: String, trim: true },
  vehicleCapacity: { type: Number, min: 0 },
  operatingAreas: [{ type: String, trim: true }],
  verificationDocUrl: { type: String, trim: true },
  verificationDocLabel: { type: String, trim: true, maxlength: 120 },
  resetCodeHash: { type: String, select: false },
  resetCodeExpiresAt: { type: Date, select: false },
  resetCodeAttempts: { type: Number, default: 0, select: false }
}, { timestamps: true, versionKey: false });

export const User = model<UserRecord>('User', userSchema);
