import { Schema, model, Types } from 'mongoose';

export interface PlatformSettingRecord {
  key: 'platform';
  commissionRate: number;
  updatedBy?: Types.ObjectId;
}

const platformSettingSchema = new Schema<PlatformSettingRecord>({
  key: { type: String, required: true, unique: true, default: 'platform' },
  commissionRate: { type: Number, required: true, min: 0, max: 0.5 },
  updatedBy: { type: Schema.Types.ObjectId, ref: 'User' }
}, { timestamps: true, versionKey: false });

export const PlatformSetting = model<PlatformSettingRecord>('PlatformSetting', platformSettingSchema);
