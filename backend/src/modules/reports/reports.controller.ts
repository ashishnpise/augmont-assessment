import { Request, Response, NextFunction } from 'express';
import { reportsService } from './reports.service';

export class ReportsController {
  async exportProducts(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const requestedFormat = (req.query.format as string | undefined)?.toLowerCase();
      const timeZone = typeof req.query.tz === 'string' ? req.query.tz : undefined;

      if (requestedFormat === 'xlsx') {
        await reportsService.streamProductsXlsx(res, timeZone);
        return;
      }

      await reportsService.streamProductsCsv(res, timeZone);
    } catch (error) {
      next(error);
    }
  }
}

export const reportsController = new ReportsController();
