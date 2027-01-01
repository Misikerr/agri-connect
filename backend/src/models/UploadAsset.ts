import { Schema, model } from 'mongoose';

export interface UploadAssetRecord {
  filename: string;
  mimeType: string;
  size: number;
  data: Buffer;
}

const uploadAssetSchema = new Schema<UploadAssetRecord>({
  filename: { type: String, required: true, unique: true, index: true },
  mimeType: { type: String, required: true },
  size: { type: Number, required: true },
  data: { type: Buffer, required: true }
}, { timestamps: true, versionKey: false });

export const UploadAsset = model<UploadAssetRecord>('UploadAsset', uploadAssetSchema);
