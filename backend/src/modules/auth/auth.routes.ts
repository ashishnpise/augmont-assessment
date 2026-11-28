import { Router } from 'express';
import { authController } from './auth.controller';
import { validateRequest } from '../../middlewares/validate.middleware';
import { authenticateJWT } from '../../middlewares/auth.middleware';
import { createRateLimiter } from '../../middlewares/security.middleware';
import { loginSchema } from './auth.dto';

const router = Router();

const authRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  maxRequests: 25,
  message: 'Too many authentication attempts. Please try again in 15 minutes.',
});

router.post('/login', authRateLimiter, validateRequest({ body: loginSchema }), (req, res, next) =>
  authController.login(req, res, next)
);

router.get('/me', authenticateJWT, (req, res, next) =>
  authController.getMe(req, res, next)
);

export const authRoutes = router;
