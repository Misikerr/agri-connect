import { Types } from 'mongoose';
import { config } from './config.js';
import { PlatformSetting } from './models/PlatformSetting.js';

export async function getCommissionRate() {
  const setting = await PlatformSetting.findOneAndUpdate(
    { key: 'platform' },
    { $setOnInsert: { commissionRate: config.COMMISSION_RATE } },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  ).select('commissionRate').lean();
  return setting?.commissionRate ?? config.COMMISSION_RATE;
}

export async function setCommissionRate(rate: number, adminId: string) {
  return PlatformSetting.findOneAndUpdate(
    { key: 'platform' },
    { $set: { commissionRate: rate, updatedBy: new Types.ObjectId(adminId) }, $setOnInsert: { key: 'platform' } },
    { upsert: true, new: true, runValidators: true, setDefaultsOnInsert: true }
  ).select('commissionRate updatedBy updatedAt').lean();
}
