import { Response } from 'express';
import { Transform } from 'node:stream';
import QueryStream from 'pg-query-stream';
import { format } from 'fast-csv';
import { sequelize } from '../../config/database';
import { logger } from '../../utils/logger';
import { StreamingXlsxWriter } from '../../utils/xlsx';

const EXPORT_PRODUCTS_SQL = `
  SELECT 
    c.name AS "Category Name",
    p.name AS "Product Name",
    p.price AS "Product Price",
    p.id AS "Product Unique ID",
    p."createdAt" AS "Created At"
  FROM products p
  INNER JOIN categories c ON p."categoryId" = c.id
  WHERE p."deletedAt" IS NULL AND c."deletedAt" IS NULL
  ORDER BY p."createdAt" DESC
`;

const DEFAULT_REPORT_TIMEZONE = 'Asia/Kolkata';

function sanitizeCsvCell(value: unknown): unknown {
  if (typeof value !== 'string') {
    return value;
  }
  return /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
}

function resolveValidTimeZone(requestedTimeZone?: string): string {
  const candidate = requestedTimeZone?.trim();
  if (!candidate) {
    return DEFAULT_REPORT_TIMEZONE;
  }
  try {
    new Intl.DateTimeFormat('en-IN', { timeZone: candidate });
    return candidate;
  } catch {
    return DEFAULT_REPORT_TIMEZONE;
  }
}

function createReportDateFormatter(requestedTimeZone?: string): (value: unknown) => string {
  const timeZone = resolveValidTimeZone(requestedTimeZone);
  const formatter = new Intl.DateTimeFormat('en-IN', {
    timeZone,
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  });

  return (value: unknown): string => {
    if (value === null || value === undefined || value === '') {
      return '';
    }
    const date = value instanceof Date ? value : new Date(String(value));
    if (Number.isNaN(date.getTime())) {
      return String(value);
    }
    return formatter.format(date).replace(/\b(am|pm)\b/gi, (match) => match.toUpperCase());
  };
}

export class ReportsService {
  private async cleanupConnection(client: any, destroyConnection: boolean): Promise<void> {
    if (!client) return;
    const cm = sequelize.connectionManager as any;
    try {
      if (destroyConnection && typeof cm.destroyConnection === 'function') {
        await cm.destroyConnection(client);
      } else {
        cm.releaseConnection(client);
      }
    } catch (err) {
      logger.error('Error cleaning up database connection after export:', err);
    }
  }

  async streamProductsCsv(res: Response, requestedTimeZone?: string): Promise<void> {
    let client: any = null;
    let settled = false;
    let streamCompleted = false;

    try {
      client = await (sequelize.connectionManager as any).getConnection();
    } catch (err) {
      logger.error('Failed to acquire DB connection for CSV export:', err);
      if (!res.headersSent) {
        res.status(500).json({ success: false, message: 'Could not generate report' });
      }
      return;
    }

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="product_catalog_report.csv"');

    const formatCreatedAt = createReportDateFormatter(requestedTimeZone);
    const queryStream = new QueryStream(EXPORT_PRODUCTS_SQL);
    const dbStream = client.query(queryStream);

    const sanitizerStream = new Transform({
      objectMode: true,
      transform(row: Record<string, any>, _encoding, callback) {
        callback(null, {
          'Category Name': sanitizeCsvCell(row['Category Name']),
          'Product Name': sanitizeCsvCell(row['Product Name']),
          'Product Price': row['Product Price'],
          'Product Unique ID': row['Product Unique ID'],
          'Created At': sanitizeCsvCell(formatCreatedAt(row['Created At'])),
        });
      },
    });

    const csvStream = format({ headers: true });

    const finalizeClient = (destroy: boolean) => {
      if (settled) return;
      settled = true;
      void this.cleanupConnection(client, destroy);
    };

    const abortStreams = () => {
      try {
        if (typeof dbStream.destroy === 'function' && !dbStream.destroyed) {
          dbStream.destroy();
        }
      } catch {
        // ignore
      }
      try {
        if (!sanitizerStream.destroyed) sanitizerStream.destroy();
        if (!csvStream.destroyed) csvStream.destroy();
      } catch {
        // ignore
      }
    };

    dbStream.on('end', () => {
      streamCompleted = true;
      finalizeClient(false);
    });

    dbStream.on('error', (err: any) => {
      logger.error('Database query stream error during CSV export:', err);
      abortStreams();
      finalizeClient(true);
      if (!res.headersSent) {
        res.status(500).json({ success: false, message: 'Stream failed' });
      } else if (!res.writableEnded) {
        res.end();
      }
    });

    sanitizerStream.on('error', (err: any) => {
      logger.error('CSV sanitizer stream error during export:', err);
      abortStreams();
      finalizeClient(true);
      if (!res.writableEnded) {
        res.end();
      }
    });

    csvStream.on('error', (err: any) => {
      logger.error('CSV format stream error during export:', err);
      abortStreams();
      finalizeClient(true);
      if (!res.writableEnded) {
        res.end();
      }
    });

    res.on('close', () => {
      if (!streamCompleted) {
        abortStreams();
        finalizeClient(true);
      }
    });

    res.on('finish', () => {
      finalizeClient(!streamCompleted);
    });

    dbStream.pipe(sanitizerStream).pipe(csvStream).pipe(res);
  }

  async streamProductsXlsx(res: Response, requestedTimeZone?: string): Promise<void> {
    let client: any = null;
    let settled = false;
    let streamCompleted = false;

    try {
      client = await (sequelize.connectionManager as any).getConnection();
    } catch (err) {
      logger.error('Failed to acquire DB connection for XLSX export:', err);
      if (!res.headersSent) {
        res.status(500).json({ success: false, message: 'Could not generate report' });
      }
      return;
    }

    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.setHeader('Content-Disposition', 'attachment; filename="product_catalog_report.xlsx"');

    const formatCreatedAt = createReportDateFormatter(requestedTimeZone);
    const queryStream = new QueryStream(EXPORT_PRODUCTS_SQL);
    const dbStream = client.query(queryStream);
    const xlsxWriter = new StreamingXlsxWriter();

    const finalizeClient = (destroy: boolean) => {
      if (settled) return;
      settled = true;
      void this.cleanupConnection(client, destroy);
    };

    const abortStreams = () => {
      try {
        if (typeof dbStream.destroy === 'function' && !dbStream.destroyed) {
          dbStream.destroy();
        }
      } catch {
        // ignore
      }
      xlsxWriter.abort();
    };

    xlsxWriter.stream.pipe(res);

    // Write bold header row
    xlsxWriter.writeRow([
      { value: 'Category Name', type: 'string', styleIndex: 1 },
      { value: 'Product Name', type: 'string', styleIndex: 1 },
      { value: 'Product Price', type: 'string', styleIndex: 1 },
      { value: 'Product Unique ID', type: 'string', styleIndex: 1 },
      { value: 'Created At', type: 'string', styleIndex: 1 },
    ]);

    let drainWaiting = false;
    const resumeDbOnDrain = () => {
      if (!drainWaiting) return;
      drainWaiting = false;
      if (!dbStream.destroyed) {
        dbStream.resume();
      }
    };

    dbStream.on('data', (row: Record<string, any>) => {
      const createdAtStr = formatCreatedAt(row['Created At']);

      const canContinue = xlsxWriter.writeRow([
        { value: row['Category Name'], type: 'string' },
        { value: row['Product Name'], type: 'string' },
        { value: row['Product Price'], type: 'number' },
        { value: row['Product Unique ID'], type: 'string' },
        { value: createdAtStr, type: 'string' },
      ]);

      if (!canContinue && !drainWaiting) {
        drainWaiting = true;
        dbStream.pause();
        xlsxWriter.onceDrain(resumeDbOnDrain);
      }
    });

    dbStream.on('end', async () => {
      streamCompleted = true;
      finalizeClient(false);
      try {
        await xlsxWriter.finalize();
      } catch (err) {
        logger.error('Error finalizing XLSX stream:', err);
        if (!res.writableEnded) {
          res.end();
        }
      }
    });

    dbStream.on('error', (err: any) => {
      logger.error('Database query stream error during XLSX export:', err);
      abortStreams();
      finalizeClient(true);
      if (!res.headersSent) {
        res.status(500).json({ success: false, message: 'Stream failed' });
      } else if (!res.writableEnded) {
        res.end();
      }
    });

    xlsxWriter.stream.on('error', (err: any) => {
      logger.error('XLSX stream error during export:', err);
      abortStreams();
      finalizeClient(true);
      if (!res.writableEnded) {
        res.end();
      }
    });

    res.on('close', () => {
      if (!streamCompleted) {
        abortStreams();
        finalizeClient(true);
      }
    });

    res.on('finish', () => {
      finalizeClient(!streamCompleted);
    });
  }
}

export const reportsService = new ReportsService();
