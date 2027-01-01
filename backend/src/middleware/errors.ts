import type { RequestHandler, ErrorRequestHandler } from 'express';
import mongoose from 'mongoose';
import { ZodError } from 'zod';
import { HttpError } from '../errors.js';

export const notFound: RequestHandler = (_req, _res, next) => next(new HttpError(404, 'Route not found'));

export const errorHandler: ErrorRequestHandler = (error, _req, res, _next) => {
  if (error instanceof ZodError) {
    res.status(400).json({ error: 'Invalid request', details: error.issues.map(issue => ({ path: issue.path.join('.'), message: issue.message })) });
    return;
  }
  if (error instanceof mongoose.Error.ValidationError) {
    res.status(400).json({ error: 'Invalid data', details: Object.values(error.errors).map(issue => issue.message) });
    return;
  }
  if (error instanceof mongoose.mongo.MongoServerError && error.code === 11000) {
    res.status(409).json({ error: 'An account or record with that value already exists' });
    return;
  }
  const statusCode = error instanceof HttpError ? error.statusCode : 500;
  if (statusCode >= 500) console.error(error);
  res.status(statusCode).json({ error: statusCode >= 500 ? 'An unexpected server error occurred' : error.message });
};
