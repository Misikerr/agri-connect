import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { User } from '../models/User.js';
import { config } from '../config.js';
import { HttpError } from '../errors.js';
import { authenticate, type AuthenticatedRequest } from '../middleware/auth.js';

export const authRouter = Router();

const registrationSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  phoneNumber: z.string().trim().min(7).max(24),
  email: z.email().optional().or(z.literal('')),
  password: z.string().min(8).max(128),
  role: z.enum(['farmer', 'buyer', 'transporter']),
  region: z.string().trim().max(100).optional(),
  zone: z.string().trim().max(100).optional(),
  woreda: z.string().trim().max(100).optional(),
  address: z.string().trim().max(500).optional(),
  businessName: z.string().trim().max(120).optional(),
  farmName: z.string().trim().max(120).optional(),
  vehicleType: z.string().trim().max(80).optional(),
  vehicleCapacity: z.coerce.number().positive().optional(),
  operatingAreas: z.array(z.string().trim().max(100)).max(20).optional()
});

const loginSchema = z.object({ login: z.string().trim().min(3), password: z.string().min(1).max(128) });

function compactPhoneInput(raw: string) {
  return raw.trim().replace(/[\s\-()]/g, '');
}

/** Normalize Ethiopian 09/07 and 251 phone formats to +251... for consistent storage. */
function normalizePhoneNumber(raw: string) {
  const compact = compactPhoneInput(raw);
  if (/^0[79]\d{8}$/.test(compact)) return `+251${compact.slice(1)}`;
  if (/^251[79]\d{8}$/.test(compact)) return `+${compact}`;
  if (/^\+2510[79]\d{8}$/.test(compact)) return `+251${compact.slice(5)}`;
  return compact;
}

/** Return equivalent Ethiopian phone formats so login works with either 09... or +2519... */
function getPhoneLookupCandidates(raw: string) {
  const trimmed = raw.trim();
  const compact = compactPhoneInput(raw);
  const normalized = normalizePhoneNumber(raw);
  const candidates = new Set([trimmed, compact, normalized]);

  const e164Match = /^\+251([79]\d{8})$/.exec(normalized);
  if (e164Match) {
    candidates.add(`0${e164Match[1]}`);
    candidates.add(`251${e164Match[1]}`);
  }
  return [...candidates].filter(Boolean);
}

function serializeUser(user: { id?: unknown; _id?: unknown; fullName: string; phoneNumber: string; email?: string; role: string; accountStatus: string; region?: string; zone?: string; woreda?: string; address?: string; businessName?: string; farmName?: string; vehicleType?: string; vehicleCapacity?: number; operatingAreas?: string[] }) {
  return { id: String(user.id || user._id), fullName: user.fullName, phoneNumber: user.phoneNumber, email: user.email, role: user.role, accountStatus: user.accountStatus, region: user.region, zone: user.zone, woreda: user.woreda, address: user.address, businessName: user.businessName, farmName: user.farmName, vehicleType: user.vehicleType, vehicleCapacity: user.vehicleCapacity, operatingAreas: user.operatingAreas };
}

function createAccessToken(user: { id?: unknown; _id?: unknown; role: string }) {
  return jwt.sign({ sub: String(user.id || user._id), role: user.role }, config.JWT_SECRET, { expiresIn: config.JWT_EXPIRES_IN as jwt.SignOptions['expiresIn'] });
}

authRouter.post('/register', async (req, res) => {
  const data = registrationSchema.parse(req.body);
  const phoneNumber = normalizePhoneNumber(data.phoneNumber);
  if (phoneNumber.length < 7) throw new HttpError(400, 'Enter a valid phone number');
  const passwordHash = await bcrypt.hash(data.password, 12);
  const accountStatus = config.AUTO_VERIFY_ACCOUNTS ? 'verified' : 'pending';
  const user = await User.create({ ...data, phoneNumber, email: data.email || undefined, passwordHash, accountStatus });
  res.status(201).json({ token: createAccessToken(user), user: serializeUser(user) });
});

authRouter.post('/login', async (req, res) => {
  const data = loginSchema.parse(req.body);
  const loginValue = data.login.trim();
  const lookup = loginValue.includes('@')
    ? { email: loginValue.toLowerCase() }
    : { phoneNumber: { $in: getPhoneLookupCandidates(loginValue) } };
  const user = await User.findOne(lookup).select('+passwordHash');
  if (!user || !(await bcrypt.compare(data.password, user.passwordHash))) throw new HttpError(401, 'Phone, email, or password is incorrect');
  if (user.accountStatus === 'suspended') throw new HttpError(403, 'This account has been suspended');
  res.json({ token: createAccessToken(user), user: serializeUser(user) });
});

authRouter.get('/me', authenticate, async (req: AuthenticatedRequest, res) => {
  const user = await User.findById(req.user?.id);
  if (!user) throw new HttpError(404, 'Account not found');
  res.json({ user: serializeUser(user) });
});

authRouter.patch('/me', authenticate, async (req: AuthenticatedRequest, res) => {
  const data = z.object({ fullName: z.string().trim().min(2).max(120).optional(), email: z.email().optional().or(z.literal('')), region: z.string().trim().max(100).optional(), zone: z.string().trim().max(100).optional(), woreda: z.string().trim().max(100).optional(), address: z.string().trim().max(500).optional(), farmName: z.string().trim().max(120).optional(), businessName: z.string().trim().max(120).optional(), vehicleType: z.string().trim().max(80).optional(), vehicleCapacity: z.coerce.number().positive().optional(), operatingAreas: z.array(z.string().trim().max(100)).max(20).optional() }).parse(req.body);
  const user = await User.findByIdAndUpdate(req.user?.id, { ...data, email: data.email || undefined }, { new: true, runValidators: true });
  if (!user) throw new HttpError(404, 'Account not found');
  res.json({ user: serializeUser(user) });
});
