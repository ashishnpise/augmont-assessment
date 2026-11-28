import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import path from 'node:path';
import * as csv from 'fast-csv';
import { UniqueConstraintError } from 'sequelize';
import { sequelize } from '../../config/database';
import { BulkUploadJob, RowErrorItem } from '../../models/bulk-upload-job.model';
import { Category } from '../../models/category.model';
import { Product } from '../../models/product.model';
import { generateUuidV7 } from '../../utils/uuid';
import { logger } from '../../utils/logger';
import { parseXlsxRows } from '../../utils/xlsx';

export interface BulkWorkerProgressEvent {
  jobId: string;
  fileName: string;
  status: 'PENDING' | 'PROCESSING' | 'COMPLETED' | 'FAILED' | 'INTERRUPTED';
  processedRows: number;
  failedRows: number;
  totalRows: number;
  percentage: number;
  error?: string;
  errorLog?: RowErrorItem[];
}

export type BulkProgressEmitter = (
  eventType: 'progress' | 'complete',
  payload: BulkWorkerProgressEvent
) => void;

export const bulkUploadEvents = new EventEmitter();
bulkUploadEvents.setMaxListeners(100);

const BATCH_SIZE = 1000;
const MAX_EVENT_ERRORS = 50;
const MAX_DB_ERRORS = 200;

export function calculateJobPercentage(
  processedRows: number,
  failedRows: number,
  totalRows: number,
  status?: string
): number {
  if (status === 'COMPLETED') {
    return 100;
  }
  if (!totalRows || totalRows <= 0) {
    return 0;
  }
  return Math.min(100, Math.round(((processedRows + failedRows) / totalRows) * 100));
}

interface RawRow {
  [key: string]: string;
}

interface BatchProductItem {
  id: string;
  name: string;
  price: number;
  categoryId: string;
  createdBy: string;
}

export class BulkUploadWorker {
  /**
   * Fast single-pass newline counter so we don't parse the entire CSV twice with fast-csv.
   */
  private countCsvDataRowsFast(filePath: string): Promise<number> {
    return new Promise((resolve, reject) => {
      let newlineCount = 0;
      let totalBytes = 0;
      let lastByte = 0;

      const readStream = fs.createReadStream(filePath, { highWaterMark: 64 * 1024 });
      readStream.on('data', (chunk: Buffer | string) => {
        const buf = typeof chunk === 'string' ? Buffer.from(chunk) : chunk;
        totalBytes += buf.length;
        for (let i = 0; i < buf.length; i++) {
          if (buf[i] === 0x0a) {
            newlineCount++;
          }
        }
        if (buf.length > 0) {
          lastByte = buf[buf.length - 1];
        }
      });
      readStream.on('end', () => {
        if (totalBytes === 0) {
          resolve(0);
          return;
        }
        const totalLines = lastByte === 0x0a ? newlineCount : newlineCount + 1;
        // Subtract 1 for header line
        resolve(Math.max(0, totalLines - 1));
      });
      readStream.on('error', reject);
    });
  }

  async processJob(
    jobId: string,
    filePath: string,
    userId: string,
    resumeFromRow: number = 0,
    emitEvent: BulkProgressEmitter = (eventType, payload) => {
      bulkUploadEvents.emit(eventType, payload);
    }
  ): Promise<void> {
    const job = await BulkUploadJob.findByPk(jobId);
    if (!job) {
      logger.error(`Bulk upload job not found: ${jobId}`);
      return;
    }

    let processedCount = job.processedRows || 0;
    let failedCount = job.failedRows || 0;
    const errorLogsPreview: RowErrorItem[] = Array.isArray(job.errorLog)
      ? job.errorLog.slice(0, MAX_DB_ERRORS)
      : [];
    let pendingErrorsToPersist: RowErrorItem[] = [];
    let totalRows = job.totalRows || 0;
    let currentRowNumber = 0;
    const errorLogFilePath = path.join(path.dirname(filePath), `${jobId}_errors.ndjson`);

    const recordError = (item: RowErrorItem) => {
      if (errorLogsPreview.length < MAX_DB_ERRORS) {
        errorLogsPreview.push(item);
      }
      pendingErrorsToPersist.push(item);
    };

    const flushPendingErrorsToDisk = async () => {
      if (pendingErrorsToPersist.length === 0) return;
      const lines = pendingErrorsToPersist.map((item) => JSON.stringify(item)).join('\n') + '\n';
      pendingErrorsToPersist = [];
      try {
        await fs.promises.appendFile(errorLogFilePath, lines, 'utf8');
      } catch (err) {
        logger.error(`Failed to write error log file for job ${jobId}:`, err);
      }
    };

    const markJobFailed = async (errorMessage: string) => {
      recordError({ row: currentRowNumber, error: errorMessage });
      await flushPendingErrorsToDisk();

      await BulkUploadJob.update(
        {
          status: 'FAILED',
          totalRows,
          processedRows: processedCount,
          failedRows: failedCount,
          lastProcessedRow: currentRowNumber,
          errorLog: errorLogsPreview.slice(0, MAX_DB_ERRORS),
        },
        { where: { id: jobId } }
      );

      emitEvent('complete', {
        jobId,
        fileName: job.fileName,
        status: 'FAILED',
        processedRows: processedCount,
        failedRows: failedCount,
        totalRows,
        percentage: calculateJobPercentage(processedCount, failedCount, totalRows, 'FAILED'),
        error: errorMessage,
        errorLog: errorLogsPreview.slice(0, MAX_EVENT_ERRORS),
      });
    };

    const ext = path.extname(filePath).toLowerCase();
    let xlsxRows: RawRow[] | null = null;

    if (ext === '.xls') {
      await markJobFailed('Legacy .xls binary format is not supported. Please upload a .csv or .xlsx file.');
      return;
    }

    try {
      if (ext === '.xlsx') {
        xlsxRows = await parseXlsxRows(filePath);
        totalRows = xlsxRows.length;
      } else {
        totalRows = await this.countCsvDataRowsFast(filePath);
      }

      job.totalRows = totalRows;
      job.status = 'PROCESSING';
      await job.save();

      emitEvent('progress', {
        jobId,
        fileName: job.fileName,
        status: 'PROCESSING',
        processedRows: processedCount,
        failedRows: failedCount,
        totalRows,
        percentage: calculateJobPercentage(processedCount, failedCount, totalRows, 'PROCESSING'),
      });
    } catch (err: any) {
      logger.error(`Pre-scan error in job ${jobId}:`, err);
      await markJobFailed(err?.message || 'Failed to read uploaded file');
      return;
    }

    // Local in-memory category cache
    const categoryCache = new Map<string, string>(); // name (lowercase) -> categoryId
    try {
      const allCategories = await Category.findAll({ where: { deletedAt: null } });
      for (const cat of allCategories) {
        categoryCache.set(cat.name.trim().toLowerCase(), cat.id);
      }
    } catch (err) {
      logger.error('Failed to pre-fetch categories during bulk upload:', err);
    }

    // Deduplicated per-batch map keyed by `${categoryId}::${productName}` so ON CONFLICT DO UPDATE never sees duplicates
    let batchMap = new Map<string, BatchProductItem>();
    let batchRowCount = 0;

    const flushBatch = async () => {
      if (batchMap.size === 0 && pendingErrorsToPersist.length === 0) return;

      const currentBatch = Array.from(batchMap.values());
      const currentRawCount = batchRowCount;
      batchMap = new Map<string, BatchProductItem>();
      batchRowCount = 0;

      await flushPendingErrorsToDisk();

      if (currentBatch.length === 0) {
        await BulkUploadJob.update(
          {
            processedRows: processedCount,
            failedRows: failedCount,
            lastProcessedRow: currentRowNumber,
            errorLog: errorLogsPreview.slice(0, MAX_DB_ERRORS),
          },
          { where: { id: jobId } }
        );

        emitEvent('progress', {
          jobId,
          fileName: job.fileName,
          status: 'PROCESSING',
          processedRows: processedCount,
          failedRows: failedCount,
          totalRows,
          percentage: calculateJobPercentage(processedCount, failedCount, totalRows, 'PROCESSING'),
        });
        return;
      }

      const transaction = await sequelize.transaction();
      try {
        await Product.bulkCreate(currentBatch, {
          transaction,
          updateOnDuplicate: ['price', 'updatedAt'],
          conflictAttributes: ['name', 'categoryId'],
          conflictWhere: { deletedAt: null },
        });

        processedCount += currentRawCount;

        await BulkUploadJob.update(
          {
            processedRows: processedCount,
            failedRows: failedCount,
            lastProcessedRow: currentRowNumber,
            errorLog: errorLogsPreview.slice(0, MAX_DB_ERRORS),
          },
          {
            where: { id: jobId },
            transaction,
          }
        );

        await transaction.commit();

        emitEvent('progress', {
          jobId,
          fileName: job.fileName,
          status: 'PROCESSING',
          processedRows: processedCount,
          failedRows: failedCount,
          totalRows,
          percentage: calculateJobPercentage(processedCount, failedCount, totalRows, 'PROCESSING'),
        });
      } catch (err: any) {
        await transaction.rollback();
        logger.error(`Batch transaction failed in job ${jobId}:`, err);
        failedCount += currentRawCount;
        recordError({
          row: currentRowNumber,
          error: `Batch commit failure: ${err.message}`,
        });
        await flushPendingErrorsToDisk();

        await BulkUploadJob.update(
          {
            processedRows: processedCount,
            failedRows: failedCount,
            lastProcessedRow: currentRowNumber,
            errorLog: errorLogsPreview.slice(0, MAX_DB_ERRORS),
          },
          { where: { id: jobId } }
        );

        emitEvent('progress', {
          jobId,
          fileName: job.fileName,
          status: 'PROCESSING',
          processedRows: processedCount,
          failedRows: failedCount,
          totalRows,
          percentage: calculateJobPercentage(processedCount, failedCount, totalRows, 'PROCESSING'),
        });
      }
    };

    const resolveCategoryId = async (categoryName: string): Promise<string> => {
      const catKey = categoryName.toLowerCase();
      const cached = categoryCache.get(catKey);
      if (cached) {
        return cached;
      }

      let cat = await Category.findOne({
        where: { name: categoryName, deletedAt: null },
      });

      if (!cat) {
        try {
          cat = await Category.create({
            name: categoryName,
            createdBy: userId,
          });
        } catch (createErr: any) {
          if (createErr instanceof UniqueConstraintError) {
            cat = await Category.findOne({
              where: { name: categoryName, deletedAt: null },
            });
          }
          if (!cat) {
            throw createErr;
          }
        }
      }

      categoryCache.set(catKey, cat.id);
      return cat.id;
    };

    const processRow = async (row: RawRow) => {
      currentRowNumber++;

      // If resuming, skip previously attempted rows
      if (currentRowNumber <= resumeFromRow) {
        return;
      }

      // Normalize CSV/XLSX header keys
      const productName = (
        row['Product Name'] ||
        row['product_name'] ||
        row['productName'] ||
        row['name'] ||
        ''
      ).trim();
      const categoryName = (
        row['Category Name'] ||
        row['category_name'] ||
        row['categoryName'] ||
        row['category'] ||
        ''
      ).trim();
      const rawPrice = (row['Price'] || row['price'] || row['Product Price'] || '').trim();

      if (!productName || !categoryName || !rawPrice) {
        failedCount++;
        recordError({
          row: currentRowNumber,
          productName,
          categoryName,
          price: rawPrice,
          error: 'Missing mandatory fields (Product Name, Category Name, or Price)',
        });
        if (pendingErrorsToPersist.length >= BATCH_SIZE) {
          await flushBatch();
        }
        return;
      }

      const price = parseFloat(rawPrice.replace(/[$,]/g, ''));
      if (isNaN(price) || price < 0) {
        failedCount++;
        recordError({
          row: currentRowNumber,
          productName,
          categoryName,
          price: rawPrice,
          error: `Invalid price value: "${rawPrice}"`,
        });
        if (pendingErrorsToPersist.length >= BATCH_SIZE) {
          await flushBatch();
        }
        return;
      }

      let catId: string;
      try {
        catId = await resolveCategoryId(categoryName);
      } catch (catErr: any) {
        failedCount++;
        recordError({
          row: currentRowNumber,
          productName,
          categoryName,
          price,
          error: `Failed to resolve category: ${catErr.message}`,
        });
        if (pendingErrorsToPersist.length >= BATCH_SIZE) {
          await flushBatch();
        }
        return;
      }

      const dedupeKey = `${catId}::${productName}`;
      const existingItem = batchMap.get(dedupeKey);
      if (existingItem) {
        existingItem.price = price;
      } else {
        batchMap.set(dedupeKey, {
          id: generateUuidV7(),
          name: productName,
          price,
          categoryId: catId,
          createdBy: userId,
        });
      }
      batchRowCount++;

      if (batchRowCount >= BATCH_SIZE) {
        await flushBatch();
      }
    };

    const finalizeJob = async () => {
      await flushBatch();
      await flushPendingErrorsToDisk();

      const resolvedTotalRows = currentRowNumber || totalRows;
      const finalJob = await BulkUploadJob.findByPk(jobId);
      if (finalJob) {
        finalJob.status = 'COMPLETED';
        finalJob.totalRows = resolvedTotalRows;
        finalJob.processedRows = processedCount;
        finalJob.failedRows = failedCount;
        finalJob.lastProcessedRow = resolvedTotalRows;
        finalJob.errorLog = errorLogsPreview.slice(0, MAX_DB_ERRORS);
        await finalJob.save();

        emitEvent('complete', {
          jobId,
          fileName: finalJob.fileName,
          status: 'COMPLETED',
          processedRows: processedCount,
          failedRows: failedCount,
          totalRows: resolvedTotalRows,
          percentage: 100,
          errorLog: errorLogsPreview.slice(0, MAX_EVENT_ERRORS),
        });
      }
    };

    if (xlsxRows) {
      try {
        for (const row of xlsxRows) {
          await processRow(row);
        }
        await finalizeJob();
      } catch (err: any) {
        logger.error(`Error processing XLSX job ${jobId}:`, err);
        await markJobFailed(err?.message || 'Failed while processing XLSX upload job');
      }
      return;
    }

    const readStream = fs.createReadStream(filePath);
    const csvStream = csv.parse<RawRow, RawRow>({ headers: true, trim: true });

    readStream.on('error', (err) => {
      csvStream.destroy(err);
    });

    try {
      const pipedStream = readStream.pipe(csvStream);
      for await (const row of pipedStream) {
        await processRow(row as RawRow);
      }
      await finalizeJob();
    } catch (err: any) {
      logger.error(`Stream error in job ${jobId}:`, err);
      await markJobFailed(err?.message || 'CSV parsing error');
    }
  }
}

export const bulkUploadWorker = new BulkUploadWorker();
