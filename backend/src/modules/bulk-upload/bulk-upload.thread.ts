import { isMainThread, parentPort, workerData } from 'node:worker_threads';
import { sequelize } from '../../models';
import { bulkUploadWorker } from './bulk-upload.worker';
import { logger } from '../../utils/logger';

export interface BulkWorkerTask {
  jobId: string;
  filePath: string;
  userId: string;
  resumeFromRow: number;
}

async function runWorkerTask(task: BulkWorkerTask): Promise<void> {
  try {
    await sequelize.authenticate();

    await bulkUploadWorker.processJob(
      task.jobId,
      task.filePath,
      task.userId,
      task.resumeFromRow,
      (eventType, payload) => {
        parentPort?.postMessage({ type: eventType, payload });
      }
    );
  } catch (err) {
    logger.error(`Worker thread execution failed for job ${task.jobId}:`, err);
    throw err;
  } finally {
    try {
      await sequelize.close();
    } catch (closeErr) {
      logger.error('Error closing worker thread database connection:', closeErr);
    }
  }
}

if (!isMainThread) {
  const task = workerData as BulkWorkerTask;
  runWorkerTask(task)
    .then(() => {
      process.exit(0);
    })
    .catch(() => {
      process.exit(1);
    });
}

