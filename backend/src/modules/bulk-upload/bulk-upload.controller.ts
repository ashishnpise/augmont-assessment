import path from 'node:path';
import { Request, Response, NextFunction } from 'express';
import { writeToStream } from 'fast-csv';
import { bulkUploadService } from './bulk-upload.service';
import { BulkUploadJob } from '../../models/bulk-upload-job.model';
import { bulkUploadEvents, calculateJobPercentage } from './bulk-upload.worker';

export class BulkUploadController {
  private buildProgressSnapshot(job: BulkUploadJob) {
    const processedRows = job.processedRows || 0;
    const failedRows = job.failedRows || 0;
    const totalRows = job.totalRows || 0;

    return {
      jobId: job.id,
      fileName: job.fileName,
      status: job.status,
      processedRows,
      failedRows,
      totalRows,
      percentage: calculateJobPercentage(processedRows, failedRows, totalRows, job.status),
      errorLog: (job.errorLog || []).slice(0, 50),
    };
  }

  async upload(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.file) {
        res.status(400).json({
          success: false,
          message: 'No bulk upload file provided. Please attach a valid CSV or Excel file.',
        });
        return;
      }

      const result = await bulkUploadService.initiateUpload(req.file, req.user!.id);
      res.status(202).json({
        success: true,
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  async listJobs(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const result = await bulkUploadService.listJobs(
        {
          page: req.query.page ? parseInt(req.query.page as string, 10) : undefined,
          limit: req.query.limit ? parseInt(req.query.limit as string, 10) : undefined,
          status: req.query.status as string | undefined,
          search: req.query.search as string | undefined,
        },
        { id: req.user!.id, role: req.user!.role }
      );

      res.status(200).json({
        success: true,
        data: result.jobs,
        pagination: result.pagination,
      });
    } catch (error) {
      next(error);
    }
  }

  async streamJobProgress(req: Request, res: Response, next: NextFunction): Promise<void> {
    const jobId = req.params.jobId as string;

    const safeWrite = (chunk: string) => {
      if (!res.writableEnded && !res.destroyed) {
        res.write(chunk);
      }
    };

    try {
      const job = await BulkUploadJob.findByPk(jobId);

      if (job && req.user!.role !== 'ADMIN' && job.userId !== req.user!.id) {
        res.status(403).json({
          success: false,
          message: 'Forbidden: You do not have permission to access this bulk upload job',
        });
        return;
      }

      res.setHeader('Content-Type', 'text/event-stream');
      res.setHeader('Cache-Control', 'no-cache');
      res.setHeader('Connection', 'keep-alive');
      res.flushHeaders();

      if (!job) {
        safeWrite(`event: error\ndata: ${JSON.stringify({ message: 'Job not found' })}\n\n`);
        res.end();
        return;
      }

      const snapshot = this.buildProgressSnapshot(job);

      if (job.status === 'COMPLETED' || job.status === 'FAILED') {
        safeWrite(`event: complete\ndata: ${JSON.stringify(snapshot)}\n\n`);
        res.end();
        return;
      }

      // Emit initial status snapshot as named progress event
      safeWrite(`event: progress\ndata: ${JSON.stringify(snapshot)}\n\n`);

      // 25-second heartbeat to keep connection alive through reverse proxies
      const heartbeatTimer = setInterval(() => {
        safeWrite(': heartbeat\n\n');
      }, 25000);

      const onProgress = (data: any) => {
        if (data.jobId === jobId) {
          safeWrite(`event: progress\ndata: ${JSON.stringify(data)}\n\n`);
        }
      };

      const onComplete = (data: any) => {
        if (data.jobId === jobId) {
          safeWrite(`event: complete\ndata: ${JSON.stringify(data)}\n\n`);
          cleanup();
          if (!res.writableEnded) {
            res.end();
          }
        }
      };

      const onShutdown = () => {
        cleanup();
        if (!res.writableEnded) {
          res.end();
        }
      };

      const cleanup = () => {
        clearInterval(heartbeatTimer);
        bulkUploadEvents.off('progress', onProgress);
        bulkUploadEvents.off('complete', onComplete);
        bulkUploadEvents.off('shutdown', onShutdown);
      };

      bulkUploadEvents.on('progress', onProgress);
      bulkUploadEvents.on('complete', onComplete);
      bulkUploadEvents.on('shutdown', onShutdown);

      req.on('close', cleanup);
    } catch (error) {
      if (!res.headersSent) {
        next(error);
        return;
      }
      safeWrite(`event: error\ndata: ${JSON.stringify({ message: 'Failed to stream job progress' })}\n\n`);
      if (!res.writableEnded) {
        res.end();
      }
    }
  }

  async getJobStatus(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const job = await bulkUploadService.getJobStatus(req.params.jobId as string, {
        id: req.user!.id,
        role: req.user!.role,
      });
      res.status(200).json({
        success: true,
        data: { job },
      });
    } catch (error) {
      next(error);
    }
  }

  async downloadErrorLogs(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const jobId = req.params.jobId as string;
      const requestedFormat = (req.query.format as string | undefined)?.toLowerCase();
      const format = requestedFormat === 'json' ? 'json' : 'csv';

      const { job, errors } = await bulkUploadService.getJobErrorLogs(jobId, {
        id: req.user!.id,
        role: req.user!.role,
      });
      const safeBaseName =
        path.parse(job.fileName).name.replace(/[^a-zA-Z0-9_-]/g, '_') || 'upload';
      const downloadName = `${safeBaseName}_errors.${format}`;

      if (format === 'json') {
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.setHeader('Content-Disposition', `attachment; filename="${downloadName}"`);
        res.status(200).json({
          success: true,
          data: {
            jobId: job.id,
            fileName: job.fileName,
            status: job.status,
            totalRows: job.totalRows,
            processedRows: job.processedRows,
            failedRows: job.failedRows,
            errorCount: errors.length,
            errors,
          },
        });
        return;
      }

      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${downloadName}"`);

      const sanitizeCsv = (val: unknown) => {
        if (typeof val !== 'string') return val ?? '';
        return /^[=+\-@\t\r]/.test(val) ? `'${val}` : val;
      };

      const rows = errors.map((item) => ({
        Row: item.row ?? '',
        'Product Name': sanitizeCsv(item.productName ?? ''),
        'Category Name': sanitizeCsv(item.categoryName ?? ''),
        Price: sanitizeCsv(item.price ?? ''),
        Error: sanitizeCsv(item.error ?? ''),
      }));

      const csvOut = writeToStream(res, rows, {
        headers: ['Row', 'Product Name', 'Category Name', 'Price', 'Error'],
        alwaysWriteHeaders: true,
      });
      csvOut.on('error', (streamErr) => {
        next(streamErr);
      });
    } catch (error) {
      next(error);
    }
  }

  async resumeJob(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const result = await bulkUploadService.resumeJob(req.params.jobId as string, {
        id: req.user!.id,
        role: req.user!.role,
      });
      res.status(200).json({
        success: true,
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }
}

export const bulkUploadController = new BulkUploadController();
