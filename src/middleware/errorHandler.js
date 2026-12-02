import { env } from '../config/env.js';
import { AppError } from '../utils/AppError.js';

/**
 * Handles unknown API routes cleanly.
 */
export function notFoundHandler(req, res, next) {
  next(new AppError(`Route not found: ${req.method} ${req.originalUrl}`, 404));
}

/**
 * Global Express error-handling middleware.
 * Normalizes Mongoose, JWT, and operational AppError responses.
 */
export function errorHandler(err, req, res, _next) {
  let statusCode = err.statusCode || 500;
  let message = err.message || 'Internal server error';
  let errors = err.errors || null;

  // Mongoose invalid ObjectId
  if (err.name === 'CastError') {
    statusCode = 400;
    message = `Invalid ${err.path}: ${err.value}`;
  }

  // Mongoose duplicate key error
  if (err.code === 11000) {
    statusCode = 409;
    const fields = Object.keys(err.keyPattern || {});
    message = fields.length
      ? `A record with that ${fields.join(', ')} already exists.`
      : 'Duplicate record conflict.';
  }

  // Mongoose schema validation error
  if (err.name === 'ValidationError') {
    statusCode = 400;
    errors = Object.values(err.errors).map((item) => ({
      field: item.path,
      message: item.message,
    }));
    message = errors.map((e) => e.message).join(' ');
  }

  // Malformed JSON body
  if (err.type === 'entity.parse.failed') {
    statusCode = 400;
    message = 'Invalid JSON payload in request body.';
  }

  if (statusCode >= 500) {
    console.error('[Error]', err);
    if (env.isProduction) {
      message = 'Something went wrong on the server. Please try again later.';
    }
  }

  const payload = {
    success: false,
    message,
    ...(errors ? { errors } : {}),
    ...(!env.isProduction && statusCode >= 500 ? { stack: err.stack } : {}),
  };

  res.status(statusCode).json(payload);
}
