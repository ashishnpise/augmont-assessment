import jwt from 'jsonwebtoken';
import { col, fn, where } from 'sequelize';
import { User, UserRole } from '../../models/user.model';
import { hashPassword, verifyPassword } from '../../utils/password';
import { env } from '../../config/env';
import { LoginDto } from './auth.dto';

export class AuthService {
  async login(data: LoginDto) {
    const normalizedEmail = data.email.toLowerCase().trim();
    const user = await User.findOne({
      where: where(fn('LOWER', col('email')), normalizedEmail),
    });

    if (!user || user.deletedAt) {
      const error: any = new Error('Invalid email or password');
      error.statusCode = 401;
      error.isPublic = true;
      throw error;
    }

    const isValid = await verifyPassword(user.password, data.password);
    if (!isValid) {
      const error: any = new Error('Invalid email or password');
      error.statusCode = 401;
      error.isPublic = true;
      throw error;
    }

    const token = this.generateToken(user.id, user.email, user.role);

    return {
      user: user.toSafeJSON(),
      token,
    };
  }

  async getMe(userId: string) {
    const user = await User.findByPk(userId);
    if (!user || user.deletedAt) {
      const error: any = new Error('User not found');
      error.statusCode = 404;
      error.isPublic = true;
      throw error;
    }

    return user.toSafeJSON();
  }

  private generateToken(id: string, email: string, role: UserRole): string {
    return jwt.sign(
      {
        id,
        email,
        role,
      },
      env.JWT_SECRET,
      {
        expiresIn: env.JWT_EXPIRES_IN,
      } as jwt.SignOptions
    );
  }
}

export const authService = new AuthService();
