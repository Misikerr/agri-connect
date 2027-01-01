import { Schema, model, Types } from 'mongoose';

export interface AdminAuditLogRecord {
  actor: Types.ObjectId;
  action: string;
  resource: string;
  resourceId: string;
  details?: Record<string, string | number | boolean | undefined>;
}

const adminAuditLogSchema = new Schema<AdminAuditLogRecord>({
  actor: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  action: { type: String, required: true, maxlength: 80 },
  resource: { type: String, required: true, maxlength: 80 },
  resourceId: { type: String, required: true, maxlength: 120 },
  details: { type: Schema.Types.Mixed }
}, { timestamps: true, versionKey: false });

adminAuditLogSchema.index({ createdAt: -1 });
export const AdminAuditLog = model<AdminAuditLogRecord>('AdminAuditLog', adminAuditLogSchema);
