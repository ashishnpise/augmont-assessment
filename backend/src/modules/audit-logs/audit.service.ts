import { AuditLog, AuditAction } from '../../models/audit-log.model';
import { logger } from '../../utils/logger';

export interface AuditParams {
  entityName: 'CATEGORY' | 'PRODUCT' | 'USER';
  entityId: string;
  action: AuditAction;
  performedBy: string;
  changesDiff?: Record<string, any>;
}

export async function recordAuditLog(params: AuditParams): Promise<void> {
  try {
    await AuditLog.create({
      entityName: params.entityName,
      entityId: params.entityId,
      action: params.action,
      performedBy: params.performedBy,
      changesDiff: params.changesDiff || {},
    });
  } catch (error) {
    logger.error('Failed to create audit log entry:', error);
  }
}
