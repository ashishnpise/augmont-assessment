import { Request, Response, NextFunction } from 'express';

export type ActionType = 'CREATE' | 'UPDATE' | 'DELETE' | 'VIEW';
export type ResourceType = 'CATEGORY' | 'PRODUCT';

/**
 * Enforces role-based permissions according to the specification:
 * Standard users ('USER') can create, update, and view resources,
 * but cannot delete resources (HTTP 403 Forbidden).
 * Admin users ('ADMIN') have full access.
 */
export function authorizePermission(action: ActionType, resource: ResourceType) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const user = req.user;

    if (!user) {
      res.status(401).json({ success: false, message: 'Authentication required' });
      return;
    }

    if (user.role === 'ADMIN') {
      return next();
    }

    if (user.role === 'USER') {
      if (action === 'CREATE' || action === 'UPDATE' || action === 'VIEW') {
        return next();
      }

      if (action === 'DELETE') {
        res.status(403).json({
          success: false,
          message: 'Forbidden: Standard users cannot delete products/categories. Admin access required.',
        });
        return;
      }
    }

    res.status(403).json({ success: false, message: 'Access denied: insufficient permissions' });
  };
}

/**
 * Strict administrator guard for privileged administrative endpoints (e.g. audit logs).
 */
export function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  const user = req.user;

  if (!user) {
    res.status(401).json({ success: false, message: 'Authentication required' });
    return;
  }

  if (user.role !== 'ADMIN') {
    res.status(403).json({
      success: false,
      message: 'Forbidden: Administrator privileges required for this action.',
    });
    return;
  }

  next();
}
