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
  const trendSince = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000);
  const orderScope = {
    ...(region ? { deliveryRegion: new RegExp(`^${escapeRegex(region)}$`, 'i') } : {}),
    ...(zone ? { deliveryZone: new RegExp(`^${escapeRegex(zone)}$`, 'i') } : {})
  };

  const [prices, demand, regionalBreakdown, dailyTrend, activeListings] = await Promise.all([
    Product.aggregate([
      { $match: listingFilter },
      { $group: { _id: { category: '$category', unit: '$unit' }, averagePrice: { $avg: '$pricePerUnit' }, lowestPrice: { $min: '$pricePerUnit' }, highestPrice: { $max: '$pricePerUnit' }, listingCount: { $sum: 1 } } },
      { $sort: { '_id.category': 1, '_id.unit': 1 } }, { $limit: 30 }
    ]),
    Order.aggregate([
      { $match: { status: { $in: ['completed', 'delivered'] }, createdAt: { $gte: since }, ...orderScope } },
      { $group: { _id: { category: '$category', unit: '$unit' }, orderCount: { $sum: 1 }, quantity: { $sum: '$quantity' }, totalValue: { $sum: '$subtotal' } } },
      { $sort: { quantity: -1 } }, { $limit: 20 }
    ]),
    Product.aggregate([
      { $match: { status: 'active', quantityAvailable: { $gt: 0 } } },
      { $group: { _id: '$region', listingCount: { $sum: 1 }, totalStock: { $sum: '$quantityAvailable' }, averagePrice: { $avg: '$pricePerUnit' } } },
      { $sort: { listingCount: -1, totalStock: -1 } }, { $limit: 8 }
    ]),
    Order.aggregate([
      { $match: { status: { $ne: 'cancelled' }, createdAt: { $gte: trendSince }, ...orderScope } },
      { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } }, orderCount: { $sum: 1 }, totalValue: { $sum: '$subtotal' } } },
      { $sort: { _id: 1 } }
    ]),
    Product.countDocuments(listingFilter)
  ]);

  const totalOrders90d = demand.reduce((sum, row) => sum + row.orderCount, 0);
  const totalVolumeEtb90d = Math.round(demand.reduce((sum, row) => sum + (row.totalValue ?? 0), 0));

  res.json({
    periodDays: 90,
    summary: { activeListings, totalOrders90d, totalVolumeEtb90d },
    prices: prices.map(row => ({ category: row._id.category, unit: row._id.unit, averagePrice: Math.round(row.averagePrice * 100) / 100, lowestPrice: row.lowestPrice, highestPrice: row.highestPrice, listingCount: row.listingCount })),
    demand: demand.map(row => ({ category: row._id.category ?? 'Other', unit: row._id.unit, orderCount: row.orderCount, quantity: row.quantity, estimatedNext30Days: Math.round(row.quantity / 3) })),
    regionalBreakdown: regionalBreakdown.map(row => ({ region: row._id || 'Other', listingCount: row.listingCount, totalStock: row.totalStock, averagePrice: Math.round(row.averagePrice * 100) / 100 })),
    dailyTrend: dailyTrend.map(row => ({ date: row._id, orderCount: row.orderCount, totalValue: Math.round(row.totalValue) })),
    note: 'Prices use current Agri Connect listings. The 30-day demand estimate extrapolates delivered or completed platform orders from the previous 90 days; it is not an official market index, seasonal forecast, or crop-yield prediction.'
  });
});
