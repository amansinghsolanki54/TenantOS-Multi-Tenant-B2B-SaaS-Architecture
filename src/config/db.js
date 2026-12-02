import mongoose from 'mongoose';
import { env } from './env.js';

const READY_STATE_LABELS = {
  0: 'disconnected',
  1: 'connected',
  2: 'connecting',
  3: 'disconnecting',
};

/**
 * Connects to MongoDB using Mongoose with explicit timeouts.
 * @returns {Promise<typeof mongoose>}
 */
export async function connectDB() {
  mongoose.set('strictQuery', true);

  mongoose.connection.on('connected', () => {
    console.log(`[DB] Connected to MongoDB (${mongoose.connection.name})`);
  });

  mongoose.connection.on('error', (err) => {
    console.error('[DB] MongoDB connection error:', err.message);
  });

  mongoose.connection.on('disconnected', () => {
    console.warn('[DB] MongoDB disconnected');
  });

  return mongoose.connect(env.mongoUri, {
    serverSelectionTimeoutMS: 5000,
  });
}

/**
 * Closes the MongoDB connection gracefully.
 */
export async function disconnectDB() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.connection.close();
  }
}

/**
 * Returns the current human-readable database connection state.
 */
export function getDBStatus() {
  const state = mongoose.connection.readyState;
  return {
    state: READY_STATE_LABELS[state] || 'unknown',
    readyState: state,
    dbName: mongoose.connection.name || null,
  };
}
