import http from 'node:http';
import app from './app';
import { env } from './config/env';
import { sequelize } from './models';
import { bulkUploadEvents } from './modules/bulk-upload/bulk-upload.worker';
import { bulkUploadPool } from './modules/bulk-upload/bulk-upload.pool';
import { bulkUploadService } from './modules/bulk-upload/bulk-upload.service';
import { logger } from './utils/logger';

async function bootstrap() {
  try {
    logger.info('Connecting to PostgreSQL database...');
    await sequelize.authenticate();
    logger.info('Database connection established successfully.');

    logger.info(
      `Bulk upload worker_threads pool initialized (concurrency: ${bulkUploadPool.getConcurrencyLimit()} worker thread(s)).`
    );

    // Startup Recovery: Automatically dispatch any lingering PENDING or PROCESSING jobs onto worker threads
    const recoveredCount = await bulkUploadService.recoverPendingJobs();
    if (recoveredCount > 0) {
      logger.info(
        `Startup Recovery: Dispatched ${recoveredCount} remaining bulk upload job(s) to worker_threads pool.`
      );
    }

    const server = http.createServer(app);

    server.listen(env.PORT, () => {
      logger.info(`Enterprise Catalog Service listening on port ${env.PORT} (${env.NODE_ENV})`);
      logger.info(`Health check available at http://localhost:${env.PORT}/api/health`);
    });

    let isShuttingDown = false;

    const gracefulShutdown = (signal: string, exitCode = 0) => {
      if (isShuttingDown) {
        return;
      }
      isShuttingDown = true;
      logger.info(`Received ${signal}. Gracefully shutting down...`);

      // Close open SSE streams and idle HTTP keep-alive sockets so server.close() doesn't hang
      bulkUploadEvents.emit('shutdown');
      server.closeIdleConnections();

      // Drain remaining active sockets briefly before forcing socket closure
      const drainTimer = setTimeout(() => {
        server.closeAllConnections();
      }, 2000);
      drainTimer.unref();

      server.close(async () => {
        clearTimeout(drainTimer);
        logger.info('HTTP server closed.');
        try {
          // Stop worker threads cleanly; PENDING/PROCESSING jobs stay in DB to auto-resume on next start
          await bulkUploadPool.shutdown();
          await sequelize.close();
          logger.info('Worker pool and database connections closed.');
          process.exit(exitCode);
        } catch (err) {
          logger.error('Error closing worker pool or database connections during shutdown:', err);
          process.exit(1);
        }
      });

      // Force exit after 10s if graceful shutdown hangs
      const forceTimer = setTimeout(() => {
        logger.error('Graceful shutdown timeout exceeded. Forcing process exit.');
        server.closeAllConnections();
        process.exit(1);
      }, 10000);
      forceTimer.unref();
    };

    process.on('SIGTERM', () => gracefulShutdown('SIGTERM', 0));
    process.on('SIGINT', () => gracefulShutdown('SIGINT', 0));

    process.on('uncaughtException', (err) => {
      logger.error('Uncaught exception:', err);
      gracefulShutdown('uncaughtException', 1);
    });

    process.on('unhandledRejection', (reason) => {
      logger.error('Unhandled rejection:', reason);
      gracefulShutdown('unhandledRejection', 1);
    });
  } catch (error) {
    logger.error('Fatal error during application startup:', error);
    process.exit(1);
  }
}

bootstrap();
