import { Router, type Request, type Response } from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import { HttpError } from '../errors.js';
import { authenticate } from '../middleware/auth.js';
import { UploadAsset } from '../models/UploadAsset.js';

export const uploadsDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../uploads');
export const uploadsRouter = Router();

const MAX_IMAGE_BYTES = 10 * 1024 * 1024;

const uploadPayloadSchema = z.object({
  dataUrl: z.string().min(32),
  filename: z.string().trim().max(160).optional()
});

function detectImageExtension(buffer: Buffer): { ext: string; mimeType: string } | null {
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { ext: 'jpg', mimeType: 'image/jpeg' };
  }
  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return { ext: 'png', mimeType: 'image/png' };
  }
  if (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { ext: 'webp', mimeType: 'image/webp' };
  }
  if (
    buffer.length >= 6 &&
    (buffer.subarray(0, 6).toString('ascii') === 'GIF87a' || buffer.subarray(0, 6).toString('ascii') === 'GIF89a')
  ) {
    return { ext: 'gif', mimeType: 'image/gif' };
  }
  return null;
}

uploadsRouter.post('/image', authenticate, async (req, res) => {
  const { dataUrl } = uploadPayloadSchema.parse(req.body);
  const match = /^data:([^;]*);base64,([A-Za-z0-9+/=\s]+)$/i.exec(dataUrl.trim());
  if (!match || !match[2]) {
    throw new HttpError(400, 'Please upload a valid JPEG, PNG, WebP, or GIF image file');
  }
  const declaredMime = (match[1] || '').toLowerCase();
  if (declaredMime && !declaredMime.startsWith('image/') && declaredMime !== 'application/octet-stream') {
    throw new HttpError(400, 'Please upload a valid JPEG, PNG, WebP, or GIF image file');
  }

  const base64Body = match[2].replace(/\s+/g, '');
  const buffer = Buffer.from(base64Body, 'base64');
  if (buffer.length === 0) {
    throw new HttpError(400, 'The selected image file is empty');
  }
  if (buffer.length > MAX_IMAGE_BYTES) {
    throw new HttpError(413, 'Image file is too large. Maximum supported size is 10 MB');
  }

  const detected = detectImageExtension(buffer);
  if (!detected) {
    throw new HttpError(400, 'Unsupported or corrupted image file. Use JPEG, PNG, WebP, or GIF');
  }

  const storedFilename = `${crypto.randomUUID()}.${detected.ext}`;
  await UploadAsset.create({
    filename: storedFilename,
    mimeType: detected.mimeType,
    size: buffer.length,
    data: buffer
  });

  // Also cache on local disk when writable; MongoDB remains the durable source across redeploys.
  try {
    await fs.mkdir(uploadsDir, { recursive: true });
    await fs.writeFile(path.join(uploadsDir, storedFilename), buffer);
  } catch {
    // Ignore read-only or ephemeral filesystem failures.
  }

  res.status(201).json({
    url: `/uploads/${storedFilename}`,
    mimeType: detected.mimeType,
    size: buffer.length
  });
});

/** Serve uploaded product images persisted in MongoDB when local disk does not have them. */
export async function serveUploadedImage(req: Request, res: Response) {
  const rawName = String(req.params.filename || '').trim();
  if (!/^[a-zA-Z0-9._-]+$/.test(rawName)) {
    res.status(400).json({ error: 'Invalid filename' });
    return;
  }
  const asset = await UploadAsset.findOne({ filename: rawName }).lean();
  if (!asset) {
    res.status(404).json({ error: 'Image not found' });
    return;
  }
  const data = Buffer.isBuffer(asset.data) ? asset.data : Buffer.from((asset.data as { buffer: Uint8Array }).buffer);
  res.setHeader('Content-Type', asset.mimeType);
  res.setHeader('Cache-Control', 'public, max-age=604800');
  res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
  res.send(data);
}
