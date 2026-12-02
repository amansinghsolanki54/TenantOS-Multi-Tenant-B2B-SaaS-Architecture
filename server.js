import app from './src/app.js';
import { env } from './src/config/env.js';
import { connectDB, disconnectDB } from './src/config/db.js';

let server;

async function startServer() {
  try {
    await connectDB();

    server = app.listen(env.port, () => {
      console.log(`[Server] TenantOS running in ${env.nodeEnv} mode at http://localhost:${env.port}`);
    });
  } catch (error) {
    console.error('[Startup Error] Failed to start TenantOS:', error.message);
    process.exit(1);
  }
}

async function shutdown(signal) {
  console.log(`\n[Server] ${signal} received. Shutting down gracefully...`);
  try {
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
    await disconnectDB();
    console.log('[Server] Shutdown complete.');
    process.exit(0);
  } catch (error) {
    console.error('[Shutdown Error]', error);
    process.exit(1);
  }
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

process.on('unhandledRejection', (reason) => {
  console.error('[Unhandled Rejection]', reason);
  shutdown('unhandledRejection');
});

startServer();
