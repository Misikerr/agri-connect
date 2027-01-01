import { Router } from 'express';
import { z } from 'zod';
import { Order } from '../models/Order.js';
import { Product } from '../models/Product.js';

export const marketRouter = Router();

marketRouter.get('/insights', async (req, res) => {
  const { region, zone } = z.object({ region: z.string().trim().max(100).optional(), zone: z.string().trim().max(100).optional() }).parse(req.query);
  const listingFilter: Record<string, unknown> = { status: 'active', quantityAvailable: { $gt: 0 } };
  const escapeRegex = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  if (region) listingFilter.region = new RegExp(`^${escapeRegex(region)}$`, 'i');
  if (zone) listingFilter.zone = new RegExp(`^${escapeRegex(zone)}$`, 'i');
  const since = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000);
  const [prices, demand] = await Promise.all([
    Product.aggregate([
      { $match: listingFilter },
      { $group: { _id: { category: '$category', unit: '$unit' }, averagePrice: { $avg: '$pricePerUnit' }, lowestPrice: { $min: '$pricePerUnit' }, highestPrice: { $max: '$pricePerUnit' }, listingCount: { $sum: 1 } } },
      { $sort: { '_id.category': 1, '_id.unit': 1 } }, { $limit: 30 }
    ]),
    Order.aggregate([
      { $match: { status: { $in: ['completed', 'delivered'] }, createdAt: { $gte: since }, ...(region ? { deliveryRegion: new RegExp(`^${escapeRegex(region)}$`, 'i') } : {}), ...(zone ? { deliveryZone: new RegExp(`^${escapeRegex(zone)}$`, 'i') } : {}) } },
      { $group: { _id: { category: '$category', unit: '$unit' }, orderCount: { $sum: 1 }, quantity: { $sum: '$quantity' } } },
      { $sort: { quantity: -1 } }, { $limit: 20 }
    ])
  ]);
  res.json({
    periodDays: 90,
    prices: prices.map(row => ({ category: row._id.category, unit: row._id.unit, averagePrice: Math.round(row.averagePrice * 100) / 100, lowestPrice: row.lowestPrice, highestPrice: row.highestPrice, listingCount: row.listingCount })),
    demand: demand.map(row => ({ category: row._id.category ?? 'Other', unit: row._id.unit, orderCount: row.orderCount, quantity: row.quantity, estimatedNext30Days: Math.round(row.quantity / 3) })),
    note: 'Prices use current Agri Connect listings. The 30-day demand estimate extrapolates delivered or completed platform orders from the previous 90 days; it is not an official market index, seasonal forecast, or crop-yield prediction.'
  });
});
