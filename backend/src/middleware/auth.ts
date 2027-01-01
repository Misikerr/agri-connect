import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { User, type UserRole } from '../models/User.js';
import { HttpError } from '../errors.js';

export interface AuthenticatedRequest extends Request {
  user?: { id: string; role: UserRole; accountStatus: string };
}

export async function authenticate(req: AuthenticatedRequest, _res: Response, next: NextFunction) {
  try {
    const header = req.header('authorization');
    if (!header?.startsWith('Bearer ')) throw new HttpError(401, 'Sign in to continue');
    const secret = process.env.JWT_SECRET;
    if (!secret) throw new HttpError(500, 'Authentication is not configured');
    const payload = jwt.verify(header.slice(7), secret);
    if (typeof payload === 'string' || !payload.sub) throw new HttpError(401, 'Invalid access token');

    const user = await User.findById(payload.sub).select('_id role accountStatus');
    if (!user || user.accountStatus === 'suspended') throw new HttpError(401, 'This account cannot access the marketplace');
    req.user = { id: user.id, role: user.role, accountStatus: user.accountStatus };
    next();
  } catch (error) {
    next(error instanceof jwt.JsonWebTokenError ? new HttpError(401, 'Invalid or expired access token') : error);
  }
}

export function authorize(...roles: UserRole[]) {
  return (req: AuthenticatedRequest, _res: Response, next: NextFunction) => {
    if (!req.user || !roles.includes(req.user.role)) return next(new HttpError(403, 'You do not have access to this action'));
    next();
  };
}
