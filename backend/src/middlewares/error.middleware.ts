import { Request, Response, NextFunction } from 'express';
import { MulterError } from 'multer';
import {
  ValidationError,
  UniqueConstraintError,
  ForeignKeyConstraintError,
  DatabaseError,
} from 'sequelize';
import { logger } from '../utils/logger';

export function errorHandler(
  err: any,
  _req: Request,
  res: Response,
  _next: NextFunction
): void {
  logger.error('Unhandled Application Error:', err);

  // Multer Upload Errors
  if (err instanceof MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      res.status(400).json({
        success: false,
        message: 'File size exceeds permitted threshold',
      });
      return;
    }
    res.status(400).json({
      success: false,
      message: `File upload error: ${err.message}`,
    });
    return;
  }

  // Custom Multer filter errors
  if (err.message && err.message.startsWith('Invalid file type:')) {
    res.status(400).json({
      success: false,
      message: err.message,
    });
    return;
  }

  // Sequelize Unique Constraint Violations
  if (err instanceof UniqueConstraintError) {
    const fields = Object.keys(err.fields || {});
    res.status(409).json({
      success: false,
      message: `Conflict: Record with these field values already exists (${fields.join(', ')})`,
      errors: err.errors.map((e) => ({ field: e.path, message: e.message })),
    });
    return;
  }

  // Sequelize Validation Errors
  if (err instanceof ValidationError) {
    res.status(400).json({
      success: false,
      message: 'Validation failed',
      errors: err.errors.map((e) => ({ field: e.path, message: e.message })),
    });
    return;
  }

  // Sequelize Foreign Key Violations
  if (err instanceof ForeignKeyConstraintError) {
    res.status(400).json({
      success: false,
      message: 'Foreign key constraint violation: referenced entity does not exist or cannot be removed.',
    });
    return;
  }

  // Sequelize General Database Errors
  if (err instanceof DatabaseError) {
    res.status(500).json({
      success: false,
      message: 'Database query execution failure',
    });
    return;
  }

  // Default Internal Server Error
  const statusCode = err.statusCode || 500;
  const message = err.isPublic || process.env.NODE_ENV !== 'production'
    ? err.message || 'Internal Server Error'
    : 'Internal Server Error';

  res.status(statusCode).json({
    success: false,
    message,
  });
}
