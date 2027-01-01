import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { rateLimit } from 'express-rate-limit';
import { config } from './config.js';
import { notFound, errorHandler } from './middleware/errors.js';
import { authRouter } from './routes/auth.js';
import { productsRouter } from './routes/products.js';
import { ordersRouter } from './routes/orders.js';
import { paymentsRouter } from './routes/payments.js';
import { deliveriesRouter } from './routes/deliveries.js';
import { messagesRouter } from './routes/messages.js';
import { reviewsRouter } from './routes/reviews.js';
import { adminRouter } from './routes/admin.js';
import { notificationsRouter } from './routes/notifications.js';
import { marketRouter } from './routes/market.js';
import { serveUploadedImage, uploadsDir, uploadsRouter } from './routes/uploads.js';

export const app = express();
const publicDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../public');

const allowedOrigins = config.CLIENT_ORIGIN.split(',').map(value => value.trim()).filter(Boolean);

app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(cors({ origin: allowedOrigins.includes('*') ? true : allowedOrigins, credentials: false }));
app.use(express.static(publicDir, { maxAge: '1h', index: 'index.html' }));
app.use('/uploads', express.static(uploadsDir, { maxAge: '7d', index: false }));
app.get('/uploads/:filename', serveUploadedImage);
app.use('/api/uploads', express.json({ limit: '16mb' }), uploadsRouter);
app.use(express.json({ limit: '1mb' }));
app.use('/api/auth', rateLimit({ windowMs: 15 * 60 * 1000, limit: 30, standardHeaders: 'draft-8', legacyHeaders: false }));

app.get('/health', (_req, res) => res.json({ status: 'ok' }));
app.use('/api/auth', authRouter);
app.use('/api/products', productsRouter);
app.use('/api/market', marketRouter);
app.use('/api/orders', ordersRouter);
app.use('/api/payments', paymentsRouter);
app.use('/api/deliveries', deliveriesRouter);
app.use('/api/messages', messagesRouter);
app.use('/api/reviews', reviewsRouter);
app.use('/api/notifications', notificationsRouter);
app.use('/api/admin', adminRouter);
app.use(notFound);
app.use(errorHandler);
