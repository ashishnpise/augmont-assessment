import os from 'node:os';
import path from 'node:path';
import { Worker } from 'node:worker_threads';
import { BulkUploadJob } from '../../models/bulk-upload-job.model';
import { logger } from '../../utils/logger';
import {
  bulkUploadEvents,
  BulkWorkerProgressEvent,
  calculateJobPercentage,
} from './bulk-upload.worker';
import type { BulkWorkerTask } from './bulk-upload.thread';

interface WorkerMessage {
  type: 'progress' | 'complete';
  payload: BulkWorkerProgressEvent;
}

function resolveMaxWorkers(): number {
  const cpuCount =
    typeof os.availableParallelism === 'function'
      ? os.availableParallelism()
      : os.cpus().length || 1;
  // Reserve 1 core for Express HTTP & SSE event loop; cap at 8 to stay safely inside PostgreSQL pool limits
  return Math.min(8, Math.max(1, cpuCount - 1));
}

export class BulkUploadPool {
  private readonly maxWorkers = resolveMaxWorkers();
  private readonly queue: BulkWorkerTask[] = [];
  private readonly activeWorkers = new Map<string, Worker>();
  private isShuttingDown = false;

  getConcurrencyLimit(): number {
    return this.maxWorkers;
  }

  getActiveCount(): number {
    return this.activeWorkers.size;
  }

  getQueuedCount(): number {
    return this.queue.length;
  }

  enqueue(task: BulkWorkerTask): void {
    if (this.isShuttingDown) {
      logger.warn(`Rejected bulk upload job ${task.jobId}: worker pool is shutting down.`);
      return;
    }

    if (
      this.activeWorkers.has(task.jobId) ||
      this.queue.some((queued) => queued.jobId === task.jobId)
    ) {
      logger.debug(`Bulk upload job ${task.jobId} is already queued or running on a worker thread.`);
      return;
    }

    this.queue.push(task);
    this.drainQueue();
  }

  private drainQueue(): void {
    while (!this.isShuttingDown && this.activeWorkers.size < this.maxWorkers && this.queue.length > 0) {
      const nextTask = this.queue.shift()!;
      this.spawnWorker(nextTask);
    }
  }

  private spawnWorker(task: BulkWorkerTask): void {
    const isTsRuntime = path.extname(__filename) === '.ts';
    const workerEntry = path.resolve(
      __dirname,
      isTsRuntime ? 'bulk-upload.thread.ts' : 'bulk-upload.thread.js'
    );

    const worker = new Worker(workerEntry, {
      workerData: task,
      ...(isTsRuntime
        ? { execArgv: ['-r', 'ts-node/register/transpile-only'] }
        : {}),
    });

    this.activeWorkers.set(task.jobId, worker);
    logger.info(
      `Dispatched bulk upload job ${task.jobId} to worker thread (active: ${this.activeWorkers.size}/${this.maxWorkers}, queued: ${this.queue.length})`
    );

    let terminalEventEmitted = false;

    worker.on('message', (message: WorkerMessage) => {
      if (message?.type === 'progress' || message?.type === 'complete') {
        if (message.type === 'complete') {
          terminalEventEmitted = true;
        }
        bulkUploadEvents.emit(message.type, message.payload);
      }
    });

    worker.on('error', async (err) => {
      logger.error(`Worker thread error for bulk job ${task.jobId}:`, err);
      if (!this.isShuttingDown && !terminalEventEmitted) {
        terminalEventEmitted = true;
        await this.markInterruptedOnWorkerCrash(
          task.jobId,
          err?.message || 'Worker thread crashed unexpectedly'
        );
      }
    });

    worker.on('exit', async (code) => {
      this.activeWorkers.delete(task.jobId);

      if (!this.isShuttingDown && code !== 0 && !terminalEventEmitted) {
        terminalEventEmitted = true;
        logger.error(`Worker thread exited with non-zero code ${code} for job ${task.jobId}`);
        await this.markInterruptedOnWorkerCrash(
          task.jobId,
          `Worker thread terminated unexpectedly (exit code ${code})`
        );
      }

      this.drainQueue();
    });
  }

  private async markInterruptedOnWorkerCrash(jobId: string, reason: string): Promise<void> {
    try {
      const job = await BulkUploadJob.findByPk(jobId);
      if (!job || job.status === 'COMPLETED' || job.status === 'FAILED') {
        return;
      }

      const errorLog = Array.isArray(job.errorLog) ? [...job.errorLog] : [];
      errorLog.push({ row: job.processedRows || 0, error: reason });

      await job.update({
        status: 'INTERRUPTED',
        errorLog,
      });

      bulkUploadEvents.emit('complete', {
        jobId: job.id,
        fileName: job.fileName,
        status: 'INTERRUPTED',
        processedRows: job.processedRows || 0,
        failedRows: job.failedRows || 0,
        totalRows: job.totalRows || 0,
        percentage: calculateJobPercentage(
          job.processedRows || 0,
          job.failedRows || 0,
          job.totalRows || 0,
          'INTERRUPTED'
        ),
        error: reason,
        errorLog: errorLog.slice(0, 50),
      });
    } catch (err) {
      logger.error(`Failed to mark crashed worker job ${jobId} as INTERRUPTED:`, err);
    }
  }

  async shutdown(): Promise<void> {
    this.isShuttingDown = true;
    // Leave queued jobs as PENDING in PostgreSQL so they auto-resume on next boot
    this.queue.length = 0;

    const terminations = Array.from(this.activeWorkers.entries()).map(async ([jobId, worker]) => {
      try {
        await worker.terminate();
      } catch (err) {
        logger.error(`Error terminating worker thread for job ${jobId}:`, err);
      }
    });

    await Promise.all(terminations);
    this.activeWorkers.clear();
  }
}

export const bulkUploadPool = new BulkUploadPool();

