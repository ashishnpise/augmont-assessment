import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Op, WhereOptions } from 'sequelize';
import { BulkUploadJob, JobStatus } from '../../models/bulk-upload-job.model';
import { User, UserRole } from '../../models/user.model';
import { calculateJobPercentage } from './bulk-upload.worker';
import { bulkUploadPool } from './bulk-upload.pool';
import { env } from '../../config/env';
import { logger } from '../../utils/logger';

const VALID_JOB_STATUSES: JobStatus[] = [
  'PENDING',
  'PROCESSING',
  'COMPLETED',
  'FAILED',
  'INTERRUPTED',
];

export interface ListBulkJobsQuery {
  page?: number;
  limit?: number;
  status?: string;
  search?: string;
}

export interface BulkJobActor {
  id: string;
  role: UserRole;
}

export class BulkUploadService {
  private assertJobAccess(job: BulkUploadJob, actor: BulkJobActor): void {
    if (actor.role === 'ADMIN') {
      return;
    }
    if (job.userId !== actor.id) {
      const error: any = new Error('Forbidden: You do not have permission to access this bulk upload job');
      error.statusCode = 403;
      error.isPublic = true;
      throw error;
    }
  }
  private serializeJob(job: BulkUploadJob) {
    const plain = job.get({ plain: true }) as any;
    const processedRows = plain.processedRows || 0;
    const failedRows = plain.failedRows || 0;
    const totalRows = plain.totalRows || 0;

    return {
      ...plain,
      jobId: plain.id,
      processedRows,
      failedRows,
      totalRows,
      percentage: calculateJobPercentage(processedRows, failedRows, totalRows, plain.status),
    };
  }

  private computeFileHash(filePath: string): Promise<string> {
    return new Promise((resolve, reject) => {
      const hash = crypto.createHash('sha256');
      const stream = fs.createReadStream(filePath);
      stream.on('data', (chunk) => hash.update(chunk));
      stream.on('end', () => resolve(hash.digest('hex')));
      stream.on('error', reject);
    });
  }

  async initiateUpload(file: Express.Multer.File, userId: string) {
    // Stream SHA-256 file hash for deduplication without buffering whole file into RAM
    const fileHash = await this.computeFileHash(file.path);

    // Check for duplicate active or completed upload owned by this user
    const existingJob = await BulkUploadJob.findOne({
      where: {
        fileHash,
        userId,
        status: ['PENDING', 'PROCESSING', 'COMPLETED'],
      },
      order: [['createdAt', 'DESC']],
    });

    if (existingJob) {
      // Remove redundant duplicate file from disk
      fs.promises.unlink(file.path).catch(() => {});

      const processedRows = existingJob.processedRows || 0;
      const failedRows = existingJob.failedRows || 0;
      const totalRows = existingJob.totalRows || 0;

      return {
        jobId: existingJob.id,
        status: existingJob.status,
        fileName: existingJob.fileName,
        message:
          existingJob.status === 'COMPLETED'
            ? 'Identical file has already been ingested successfully'
            : 'Identical file is already queued or processing',
        processedRows,
        failedRows,
        totalRows,
        percentage: calculateJobPercentage(processedRows, failedRows, totalRows, existingJob.status),
        duplicate: true,
      };
    }

    // Create a new job record
    const job = await BulkUploadJob.create({
      userId,
      fileName: file.originalname,
      fileHash,
      status: 'PENDING',
      totalRows: 0,
      processedRows: 0,
      failedRows: 0,
      lastProcessedRow: 0,
      errorLog: [],
    });

    // Rename uploaded file deterministically with jobId so startup recovery and /resume can always locate it
    const ext = path.extname(file.originalname).toLowerCase();
    const safeBase = path.basename(file.originalname, ext).replace(/[^a-zA-Z0-9_-]/g, '_') || 'upload';
    const persistentPath = path.join(path.dirname(file.path), `${job.id}_${safeBase}${ext}`);
    await fs.promises.rename(file.path, persistentPath);

    // Dispatch to worker_threads pool
    bulkUploadPool.enqueue({
      jobId: job.id,
      filePath: persistentPath,
      userId,
      resumeFromRow: 0,
    });

    return {
      jobId: job.id,
      status: job.status,
      fileName: job.fileName,
      processedRows: 0,
      failedRows: 0,
      totalRows: 0,
      percentage: 0,
      duplicate: false,
      message: 'Bulk upload accepted for processing',
    };
  }

  private findBulkJobFile(job: BulkUploadJob): string | null {
    const bulkDir = path.resolve(process.cwd(), env.UPLOAD_DIR, 'bulk');
    if (!fs.existsSync(bulkDir)) {
      return null;
    }

    const files = fs.readdirSync(bulkDir);
    const targetFile = files.find(
      (f) => f.startsWith(`${job.id}_`) && !f.endsWith('_errors.ndjson')
    );
    if (!targetFile) {
      return null;
    }

    const fullPath = path.join(bulkDir, targetFile);
    return fs.existsSync(fullPath) ? fullPath : null;
  }

  /**
   * Called on server startup to automatically resume any PENDING or PROCESSING
   * bulk upload jobs on the worker_threads pool.
   */
  async recoverPendingJobs(): Promise<number> {
    const pendingJobs = await BulkUploadJob.findAll({
      where: {
        status: ['PENDING', 'PROCESSING'],
      },
      order: [['createdAt', 'ASC']],
    });

    if (pendingJobs.length === 0) {
      return 0;
    }

    let fallbackUserId: string | null = null;
    let dispatchedCount = 0;

    for (const job of pendingJobs) {
      const filePath = this.findBulkJobFile(job);
      if (!filePath) {
        const errorLog = Array.isArray(job.errorLog) ? [...job.errorLog] : [];
        errorLog.push({
          row: job.processedRows || 0,
          error: 'Original upload source file not found on disk during startup recovery',
        });
        await job.update({
          status: 'INTERRUPTED',
          errorLog,
        });
        logger.warn(
          `Startup recovery: source file missing for job ${job.id} (${job.fileName}); marked INTERRUPTED.`
        );
        continue;
      }

      let effectiveUserId = job.userId;
      if (!effectiveUserId) {
        if (!fallbackUserId) {
          const adminUser = await User.findOne({ where: { role: 'ADMIN', deletedAt: null } });
          fallbackUserId = adminUser?.id ?? null;
        }
        effectiveUserId = fallbackUserId;
      }

      if (!effectiveUserId) {
        await job.update({ status: 'INTERRUPTED' });
        logger.warn(`Startup recovery: no valid user available for job ${job.id}; marked INTERRUPTED.`);
        continue;
      }

      if (job.status === 'PROCESSING') {
        await job.update({ status: 'PENDING' });
      }

      bulkUploadPool.enqueue({
        jobId: job.id,
        filePath,
        userId: effectiveUserId,
        resumeFromRow: job.lastProcessedRow || job.processedRows || 0,
      });
      dispatchedCount++;
    }

    return dispatchedCount;
  }

  async listJobs(query: ListBulkJobsQuery, actor: BulkJobActor) {
    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(query.limit) || 10));
    const offset = (page - 1) * limit;

    const where: WhereOptions<any> = {};

    if (actor.role !== 'ADMIN') {
      where.userId = actor.id;
    }

    if (query.status && VALID_JOB_STATUSES.includes(query.status as JobStatus)) {
      where.status = query.status;
    }

    if (query.search && query.search.trim()) {
      where.fileName = { [Op.iLike]: `%${query.search.trim()}%` };
    }

    const { count, rows } = await BulkUploadJob.findAndCountAll({
      where,
      include: [
        {
          model: User,
          as: 'user',
          attributes: ['id', 'email', 'role'],
        },
      ],
      order: [['createdAt', 'DESC']],
      limit,
      offset,
      distinct: true,
    });

    return {
      jobs: rows.map((job) => this.serializeJob(job)),
      pagination: {
        total: count,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(count / limit)),
      },
    };
  }

  async getJobStatus(jobId: string, actor: BulkJobActor) {
    const job = await BulkUploadJob.findByPk(jobId, {
      include: [
        {
          model: User,
          as: 'user',
          attributes: ['id', 'email', 'role'],
        },
      ],
    });
    if (!job) {
      const error: any = new Error('Bulk upload job not found');
      error.statusCode = 404;
      error.isPublic = true;
      throw error;
    }
    this.assertJobAccess(job, actor);
    return this.serializeJob(job);
  }

  async getJobErrorLogs(jobId: string, actor: BulkJobActor) {
    const job = await BulkUploadJob.findByPk(jobId);
    if (!job) {
      const error: any = new Error('Bulk upload job not found');
      error.statusCode = 404;
      error.isPublic = true;
      throw error;
    }
    this.assertJobAccess(job, actor);

    const errorLogFilePath = path.resolve(
      process.cwd(),
      env.UPLOAD_DIR,
      'bulk',
      `${job.id}_errors.ndjson`
    );

    let errors = Array.isArray(job.errorLog) ? job.errorLog : [];
    if (fs.existsSync(errorLogFilePath)) {
      try {
        const raw = await fs.promises.readFile(errorLogFilePath, 'utf8');
        const parsed = raw
          .split('\n')
          .filter((line) => line.trim().length > 0)
          .map((line) => JSON.parse(line));
        if (parsed.length > 0) {
          errors = parsed;
        }
      } catch (err) {
        logger.error(`Failed to read error log file for job ${jobId}:`, err);
      }
    }

    return {
      job,
      errors,
    };
  }

  async resumeJob(jobId: string, actor: BulkJobActor) {
    const job = await BulkUploadJob.findByPk(jobId);
    if (!job) {
      const error: any = new Error('Bulk upload job not found');
      error.statusCode = 404;
      error.isPublic = true;
      throw error;
    }
    this.assertJobAccess(job, actor);

    if (job.status !== 'INTERRUPTED' && job.status !== 'FAILED') {
      const error: any = new Error(
        `Job cannot be resumed: current status is "${job.status}". Only INTERRUPTED or FAILED jobs can be resumed.`
      );
      error.statusCode = 400;
      error.isPublic = true;
      throw error;
    }

    // Locate the bulk upload file
    const filePath = this.findBulkJobFile(job);
    if (!filePath) {
      const error: any = new Error('Original upload source file not found on disk to resume');
      error.statusCode = 404;
      error.isPublic = true;
      throw error;
    }

    const resumeOffset = job.lastProcessedRow || job.processedRows || 0;
    job.status = 'PENDING';
    await job.save();

    bulkUploadPool.enqueue({
      jobId: job.id,
      filePath,
      userId: job.userId || actor.id,
      resumeFromRow: resumeOffset,
    });

    return {
      jobId: job.id,
      status: job.status,
      message: `Job resumed from row offset ${resumeOffset}`,
      processedRows: job.processedRows,
    };
  }
}

export const bulkUploadService = new BulkUploadService();
