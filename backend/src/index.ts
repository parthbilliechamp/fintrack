import 'dotenv/config';
import MongoStore from 'connect-mongo';
import { createApp, configuredCorsOrigins } from './app';
import logger from './logger';
import { connectDatabase, disconnectDatabase, MONGODB_URI } from './database/connection';

const PORT = Number(process.env.PORT ?? 3000);

async function startServer(): Promise<void> {
  try {
    await connectDatabase();
    const sessionStore = MongoStore.create({
      mongoUrl: MONGODB_URI,
      collectionName: 'sessions',
      ttl: 60 * 60 * 24 * 7
    });
    const app = createApp({
      sessionStore,
      corsOrigins: configuredCorsOrigins()
    });
    const server = app.listen(PORT, () => {
      logger.info('Server started', { port: PORT });
    });

    const gracefulShutdown = (signal: string) => {
      logger.info(`${signal} received. Starting graceful shutdown`);
      server.close(async () => {
        await sessionStore.close();
        await disconnectDatabase();
        process.exit(0);
      });
      setTimeout(() => {
        logger.error('Could not close connections in time; shutting down');
        process.exit(1);
      }, 10000).unref();
    };

    process.once('SIGTERM', () => gracefulShutdown('SIGTERM'));
    process.once('SIGINT', () => gracefulShutdown('SIGINT'));
  } catch (error) {
    logger.error('Failed to start server', { error: (error as Error).message });
    process.exitCode = 1;
  }
}

void startServer();
