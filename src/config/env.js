import dotenv from 'dotenv';

dotenv.config();

const requiredVars = ['MONGO_URI', 'JWT_SECRET'];

for (const key of requiredVars) {
  if (!process.env[key] || !process.env[key].trim()) {
    throw new Error(`Missing required environment variable: ${key}. Check your .env file.`);
  }
}

if (process.env.JWT_SECRET.trim().length < 16) {
  throw new Error('JWT_SECRET must be at least 16 characters long.');
}

const port = Number.parseInt(process.env.PORT || '5000', 10);
if (Number.isNaN(port) || port <= 0) {
  throw new Error('PORT must be a valid positive number.');
}

export const env = Object.freeze({
  port,
  nodeEnv: process.env.NODE_ENV || 'development',
  isProduction: process.env.NODE_ENV === 'production',
  mongoUri: process.env.MONGO_URI.trim(),
  jwtSecret: process.env.JWT_SECRET.trim(),
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '1d',
  clientOrigin: process.env.CLIENT_ORIGIN || `http://localhost:${port}`,
});
