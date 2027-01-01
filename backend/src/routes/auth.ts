import { Router } from 'express';
import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { User } from '../models/User.js';
import { config } from '../config.js';
import { HttpError } from '../errors.js';
import { authenticate, type AuthenticatedRequest } from '../middleware/auth.js';

export const authRouter = Router();

const docRefSchema = z.string().trim().max(500).refine(value => {
  if (!value) return true;
  if (/^\/uploads\/[a-zA-Z0-9._-]+$/.test(value)) return true;
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}, 'Document must be a valid upload path or http(s) URL');

const registrationSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  phoneNumber: z.string().trim().min(7).max(24),
  email: z.email().optional().or(z.literal('')),
  password: z.string().min(4).max(128),
  role: z.enum(['farmer', 'buyer', 'transporter']),
  region: z.string().trim().max(100).optional(),
  zone: z.string().trim().max(100).optional(),
  woreda: z.string().trim().max(100).optional(),
  address: z.string().trim().max(500).optional(),
  businessName: z.string().trim().max(120).optional(),
  farmName: z.string().trim().max(120).optional(),
  vehicleType: z.string().trim().max(80).optional(),
  vehicleCapacity: z.coerce.number().positive().optional(),
  operatingAreas: z.array(z.string().trim().max(100)).max(20).optional(),
  verificationDocUrl: docRefSchema.optional().or(z.literal('')),
  verificationDocLabel: z.string().trim().max(120).optional()
});

const loginSchema = z.object({ login: z.string().trim().min(3), password: z.string().min(1).max(128) });
const forgotPasswordSchema = z.object({
  login: z.string().trim().min(3),
  fullName: z.string().trim().min(2).max(120)
});
const resetPasswordSchema = z.object({
  login: z.string().trim().min(3),
  code: z.string().trim().regex(/^\d{6}$/, 'Enter the 6-digit recovery code'),
  newPassword: z.string().min(4).max(128)
});

function buildLoginLookup(rawLogin: string) {
  const loginValue = rawLogin.trim();
  return loginValue.includes('@')
    ? { email: loginValue.toLowerCase() }
    : { phoneNumber: { $in: getPhoneLookupCandidates(loginValue) } };
}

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

function serializeUser(user: { id?: unknown; _id?: unknown; fullName: string; phoneNumber: string; email?: string; role: string; accountStatus: string; region?: string; zone?: string; woreda?: string; address?: string; businessName?: string; farmName?: string; vehicleType?: string; vehicleCapacity?: number; operatingAreas?: string[]; verificationDocUrl?: string; verificationDocLabel?: string }) {
  return { id: String(user.id || user._id), fullName: user.fullName, phoneNumber: user.phoneNumber, email: user.email, role: user.role, accountStatus: user.accountStatus, region: user.region, zone: user.zone, woreda: user.woreda, address: user.address, businessName: user.businessName, farmName: user.farmName, vehicleType: user.vehicleType, vehicleCapacity: user.vehicleCapacity, operatingAreas: user.operatingAreas, verificationDocUrl: user.verificationDocUrl, verificationDocLabel: user.verificationDocLabel };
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
  const user = await User.create({ ...data, phoneNumber, email: data.email || undefined, verificationDocUrl: data.verificationDocUrl || undefined, passwordHash, accountStatus });
  res.status(201).json({ token: createAccessToken(user), user: serializeUser(user) });
});

authRouter.post('/login', async (req, res) => {
  const data = loginSchema.parse(req.body);
  const user = await User.findOne(buildLoginLookup(data.login)).select('+passwordHash');
  if (!user || !(await bcrypt.compare(data.password, user.passwordHash))) throw new HttpError(401, 'Phone, email, or password is incorrect');
  if (user.accountStatus === 'suspended') throw new HttpError(403, 'This account has been suspended');
  res.json({ token: createAccessToken(user), user: serializeUser(user) });
});

authRouter.post('/forgot-password', async (req, res) => {
  const data = forgotPasswordSchema.parse(req.body);
  const user = await User.findOne(buildLoginLookup(data.login));
  if (!user || user.fullName.trim().toLowerCase() !== data.fullName.trim().toLowerCase()) {
    throw new HttpError(404, 'No matching account found for that phone/email and full name');
  }
  if (user.accountStatus === 'suspended') throw new HttpError(403, 'This account has been suspended');

  const code = String(crypto.randomInt(100000, 1000000));
  user.resetCodeHash = await bcrypt.hash(code, 10);
  user.resetCodeExpiresAt = new Date(Date.now() + 15 * 60 * 1000);
  user.resetCodeAttempts = 0;
  await user.save();

  res.json({
    ok: true,
    message: config.AUTO_VERIFY_ACCOUNTS
      ? 'Recovery code generated. Enter it below within 15 minutes.'
      : 'If your account details match, a recovery code has been issued. Contact an administrator if needed.',
    ...(config.AUTO_VERIFY_ACCOUNTS ? { resetCode: code } : {})
  });
});

authRouter.post('/reset-password', async (req, res) => {
  const data = resetPasswordSchema.parse(req.body);
  const user = await User.findOne(buildLoginLookup(data.login)).select('+resetCodeHash +resetCodeExpiresAt +resetCodeAttempts');
  if (!user || !user.resetCodeHash || !user.resetCodeExpiresAt) {
    throw new HttpError(400, 'Request a recovery code first');
  }
  if (user.resetCodeExpiresAt.getTime() < Date.now()) {
    throw new HttpError(400, 'Recovery code expired. Request a new code');
  }
  if ((user.resetCodeAttempts ?? 0) >= 5) {
    user.resetCodeHash = undefined;
    user.resetCodeExpiresAt = undefined;
    await user.save();
    throw new HttpError(429, 'Too many wrong attempts. Request a new recovery code');
  }

  const valid = await bcrypt.compare(data.code, user.resetCodeHash);
  if (!valid) {
    user.resetCodeAttempts = (user.resetCodeAttempts ?? 0) + 1;
    if (user.resetCodeAttempts >= 5) {
      user.resetCodeHash = undefined;
      user.resetCodeExpiresAt = undefined;
    }
    await user.save();
    throw new HttpError(400, 'Invalid recovery code');
  }

  user.passwordHash = await bcrypt.hash(data.newPassword, 12);
  user.resetCodeHash = undefined;
  user.resetCodeExpiresAt = undefined;
  user.resetCodeAttempts = 0;
  await user.save();
  res.json({ ok: true, message: 'Password updated. You can now sign in.' });
});

authRouter.get('/me', authenticate, async (req: AuthenticatedRequest, res) => {
  const user = await User.findById(req.user?.id);
  if (!user) throw new HttpError(404, 'Account not found');
  res.json({ user: serializeUser(user) });
});

authRouter.patch('/me', authenticate, async (req: AuthenticatedRequest, res) => {
  const data = z.object({ fullName: z.string().trim().min(2).max(120).optional(), email: z.email().optional().or(z.literal('')), region: z.string().trim().max(100).optional(), zone: z.string().trim().max(100).optional(), woreda: z.string().trim().max(100).optional(), address: z.string().trim().max(500).optional(), farmName: z.string().trim().max(120).optional(), businessName: z.string().trim().max(120).optional(), vehicleType: z.string().trim().max(80).optional(), vehicleCapacity: z.coerce.number().positive().optional(), operatingAreas: z.array(z.string().trim().max(100)).max(20).optional(), verificationDocUrl: docRefSchema.optional().or(z.literal('')), verificationDocLabel: z.string().trim().max(120).optional() }).parse(req.body);
  const user = await User.findByIdAndUpdate(req.user?.id, { ...data, email: data.email || undefined, verificationDocUrl: data.verificationDocUrl || undefined }, { new: true, runValidators: true });
  if (!user) throw new HttpError(404, 'Account not found');
  res.json({ user: serializeUser(user) });
});
