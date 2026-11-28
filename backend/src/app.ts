import express, { Application, Request, Response } from 'express';
import cors from 'cors';
import path from 'node:path';
import { env } from './config/env';
import { authRoutes } from './modules/auth/auth.routes';
import { usersRoutes } from './modules/users/users.routes';
import { categoriesRoutes } from './modules/categories/categories.routes';
import { productsRoutes } from './modules/products/products.routes';
import { auditLogsRoutes } from './modules/audit-logs/audit-logs.routes';
import { errorHandler } from './middlewares/error.middleware';
import { securityHeaders } from './middlewares/security.middleware';

const app: Application = express();

app.disable('x-powered-by');
app.set('trust proxy', env.TRUST_PROXY === 'true' ? true : Number(env.TRUST_PROXY) || 1);

const allowedOrigins = new Set(
  env.CORS_ORIGINS.split(',')
    .map((origin) => origin.trim())
    .filter(Boolean)
);

// Standard & security middlewares
app.use(securityHeaders);
app.use(
  cors({
    origin: (requestOrigin, callback) => {
      if (!requestOrigin || allowedOrigins.has(requestOrigin)) {
        callback(null, true);
        return;
      }
      const err: any = new Error('Not allowed by CORS policy');
      err.statusCode = 403;
      err.isPublic = true;
      callback(err);
    },
    credentials: true,
  })
);
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Static file serving for uploads (images, generated reports)
const uploadDir = path.resolve(process.cwd(), env.UPLOAD_DIR);
app.use(
  '/uploads',
  express.static(uploadDir, {
    setHeaders: (res) => {
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Content-Disposition', 'inline');
    },
  })
);

// System Health Check
app.get('/api/health', (_req: Request, res: Response) => {
  res.status(200).json({
    status: 'UP',
    timestamp: new Date().toISOString(),
    service: 'augmont-assessment-backend',
  });
});

// Mount modular API routes
app.use('/api/auth', authRoutes);
app.use('/api/users', usersRoutes);
app.use('/api/categories', categoriesRoutes);
app.use('/api/products', productsRoutes);
app.use('/api/audit-logs', auditLogsRoutes);

// Catch 404 Not Found for unrecognized API endpoints
app.use('/api/*', (req: Request, res: Response) => {
  res.status(404).json({
    success: false,
    message: `Endpoint ${req.method} ${req.originalUrl} not found`,
  });
});

// Centralized Error Handling Middleware
app.use(errorHandler);

export default app;
