import { Router } from 'express';
import { z } from 'zod';
import { config } from '../config.js';
import { Product } from '../models/Product.js';
import { User } from '../models/User.js';
import { HttpError } from '../errors.js';
import { authenticate, authorize, type AuthenticatedRequest } from '../middleware/auth.js';

export const productsRouter = Router();

const localUploadPath = /^\/uploads\/[a-zA-Z0-9._-]+$/;
const imageRefSchema = z.string().trim().refine(value => {
  if (localUploadPath.test(value)) return true;
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}, 'Each image must be a valid http(s) URL or uploaded image path');

const productFields = z.object({
  name: z.string().trim().min(2).max(100),
  category: z.string().trim().min(2).max(80),
  description: z.string().trim().min(5).max(3000),
  pricePerUnit: z.coerce.number().positive(),
  quantityAvailable: z.coerce.number().min(0),
  unit: z.string().trim().min(1).max(24),
  minimumOrder: z.coerce.number().int().positive(),
  region: z.string().trim().min(2).max(100),
  zone: z.string().trim().max(100).optional(),
  woreda: z.string().trim().max(100).optional(),
  harvestDate: z.coerce.date().optional(),
  grade: z.string().trim().max(40).optional(),
  imageUrls: z.array(imageRefSchema).max(8).optional(),
  estimatedDistanceKm: z.coerce.number().min(0).max(5000).default(80),
  transportRatePerKm: z.coerce.number().min(0).max(5000).default(18),
  buyerTransportPercent: z.coerce.number().min(0).max(100).default(50),
  transportShareOptions: z.array(z.coerce.number().min(0).max(100)).min(1).max(6).optional()
});
const productInput = productFields.refine(data => data.quantityAvailable > 0 && data.minimumOrder <= data.quantityAvailable, 'New listings need stock, and minimum order cannot exceed available quantity');

function normalizeTransportOptions(options?: number[], primary = 50) {
  const cleaned = [...new Set((options && options.length ? options : [primary]).map(v => Math.round(v)))].sort((a, b) => a - b);
  return {
    transportShareOptions: cleaned,
    buyerTransportPercent: cleaned.includes(Math.round(primary)) ? Math.round(primary) : cleaned[0]!
  };
}

productsRouter.get('/', async (req, res) => {
  const querySchema = z.object({ q: z.string().trim().max(100).optional(), category: z.string().trim().max(80).optional(), region: z.string().trim().max(100).optional(), zone: z.string().trim().max(100).optional(), farmer: z.string().optional(), page: z.coerce.number().int().min(1).default(1), limit: z.coerce.number().int().min(1).max(50).default(20) });
  const query = querySchema.parse(req.query);
  const filter: Record<string, unknown> = { status: 'active', quantityAvailable: { $gt: 0 } };
  if (query.category) filter.category = query.category;
  if (query.region) filter.region = new RegExp(`^${query.region.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i');
  if (query.zone) filter.zone = new RegExp(`^${query.zone.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i');
  if (query.farmer) filter.farmer = query.farmer;
  if (query.q) filter.$text = { $search: query.q };
  const [items, total] = await Promise.all([
    Product.find(filter).populate('farmer', 'fullName farmName phoneNumber region zone accountStatus').sort({ createdAt: -1 }).skip((query.page - 1) * query.limit).limit(query.limit).lean(),
    Product.countDocuments(filter)
  ]);
  res.json({ items, page: query.page, limit: query.limit, total });
});

productsRouter.get('/mine', authenticate, authorize('farmer'), async (req: AuthenticatedRequest, res) => {
  const items = await Product.find({ farmer: req.user?.id }).sort({ updatedAt: -1 }).lean();
  res.json({ items });
});

productsRouter.get('/mine/:id', authenticate, authorize('farmer'), async (req: AuthenticatedRequest, res) => {
  const item = await Product.findOne({ _id: req.params.id, farmer: req.user?.id }).lean();
  if (!item) throw new HttpError(404, 'Product not found');
  res.json({ item });
});

productsRouter.get('/:id', async (req, res) => {
  const item = await Product.findOne({ _id: req.params.id, status: 'active', quantityAvailable: { $gt: 0 } }).populate('farmer', 'fullName farmName phoneNumber region zone accountStatus').lean();
  if (!item) throw new HttpError(404, 'Product not found');
  res.json({ item });
});

productsRouter.post('/', authenticate, authorize('farmer'), async (req: AuthenticatedRequest, res) => {
  const data = productInput.parse(req.body);
  const farmer = await User.findById(req.user?.id).select('region zone woreda accountStatus');
  if (!farmer) throw new HttpError(401, 'Account not found');
  if (farmer.accountStatus !== 'verified') throw new HttpError(403, 'Your farmer account must be verified before publishing products');
  const status = config.AUTO_PUBLISH_LISTINGS ? 'active' : 'pending';
  const transportNorm = normalizeTransportOptions(data.transportShareOptions, data.buyerTransportPercent);
  const product = await Product.create({ ...data, ...transportNorm, farmer: farmer.id, imageUrls: data.imageUrls ?? [], status });
  res.status(201).json({ item: product });
});

productsRouter.patch('/:id', authenticate, authorize('farmer'), async (req: AuthenticatedRequest, res) => {
  const data = productFields.partial().parse(req.body);
  const current = await Product.findOne({ _id: req.params.id, farmer: req.user?.id });
  if (!current) throw new HttpError(404, 'Product not found');
  const nextMinimum = data.minimumOrder ?? current.minimumOrder;
  const nextQuantity = data.quantityAvailable ?? current.quantityAvailable;
  if (nextQuantity > 0 && nextMinimum > nextQuantity) throw new HttpError(400, 'Minimum order cannot exceed available quantity');
  const nextStatus = config.AUTO_PUBLISH_LISTINGS ? 'active' : 'pending';
  const transportNorm =
    data.transportShareOptions !== undefined || data.buyerTransportPercent !== undefined
      ? normalizeTransportOptions(
          data.transportShareOptions ?? current.transportShareOptions,
          data.buyerTransportPercent ?? current.buyerTransportPercent
        )
      : {};
  const item = await Product.findOneAndUpdate({ _id: current.id, farmer: req.user?.id }, { ...data, ...transportNorm, status: nextStatus }, { new: true, runValidators: true });
  if (!item) throw new HttpError(404, 'Product not found');
  res.json({ item });
});

productsRouter.delete('/:id', authenticate, authorize('farmer'), async (req: AuthenticatedRequest, res) => {
  const item = await Product.findOneAndUpdate({ _id: req.params.id, farmer: req.user?.id }, { status: 'draft' }, { new: true });
  if (!item) throw new HttpError(404, 'Product not found');
  res.json({ item });
});
