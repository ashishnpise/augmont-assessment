import { Request, Response, NextFunction } from 'express';
import { WhereOptions } from 'sequelize';
import { AuditLog } from '../../models/audit-log.model';
import { User } from '../../models/user.model';

export class AuditLogsController {
  async listLogs(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const page = Math.max(1, parseInt(req.query.page as string, 10) || 1);
      const limit = Math.min(100, Math.max(1, parseInt(req.query.limit as string, 10) || 20));
      const offset = (page - 1) * limit;

      const where: WhereOptions<any> = {};

      if (req.query.entityName) {
        where.entityName = req.query.entityName;
      }
      if (req.query.entityId) {
        where.entityId = req.query.entityId;
      }
      if (req.query.action) {
        where.action = req.query.action;
      }

      const { count, rows } = await AuditLog.findAndCountAll({
        where,
        include: [
          {
            model: User,
            as: 'performer',
            attributes: ['id', 'email', 'role'],
          },
        ],
        order: [['createdAt', 'DESC']],
        limit,
        offset,
      });

      res.status(200).json({
        success: true,
        data: {
          auditLogs: rows,
          pagination: {
            total: count,
            page,
            limit,
            totalPages: Math.ceil(count / limit),
          },
        },
      });
    } catch (error) {
      next(error);
    }
  }
}

export const auditLogsController = new AuditLogsController();
