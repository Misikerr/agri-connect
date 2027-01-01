import { Types } from 'mongoose';
import { AdminAuditLog } from './models/AdminAuditLog.js';

export async function recordAdminAction(actorId: string, action: string, resource: string, resourceId: string, details?: Record<string, string | number | boolean | undefined>) {
  try {
    await AdminAuditLog.create({ actor: new Types.ObjectId(actorId), action, resource, resourceId, details });
  } catch (error) {
    console.error('Could not persist admin audit event', error);
  }
}
