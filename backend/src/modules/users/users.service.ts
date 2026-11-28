import { col, fn, Op, where as sqlWhere, WhereOptions } from 'sequelize';
import { User, UserRole } from '../../models/user.model';
import { hashPassword } from '../../utils/password';
import { recordAuditLog } from '../audit-logs/audit.service';
import { QueryUsersDto, CreateUserDto, UpdateUserDto } from './users.dto';

export class UsersService {
  async listUsers(query: QueryUsersDto) {
    const { page, limit, search, role } = query;
    const offset = (page - 1) * limit;

    const where: WhereOptions<any> = {
      deletedAt: null,
    };

    if (role) {
      where.role = role;
    }

    if (search) {
      where.email = { [Op.iLike]: `%${search}%` };
    }

    const { count, rows } = await User.findAndCountAll({
      where,
      attributes: { exclude: ['password'] },
      order: [['createdAt', 'DESC']],
      limit,
      offset,
    });

    return {
      users: rows,
      pagination: {
        total: count,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(count / limit)),
      },
    };
  }

  async findById(id: string) {
    const user = await User.findOne({
      where: { id, deletedAt: null },
      attributes: { exclude: ['password'] },
    });

    if (!user) {
      const error: any = new Error('User not found');
      error.statusCode = 404;
      error.isPublic = true;
      throw error;
    }

    return user;
  }

  async create(data: CreateUserDto, performedBy: string) {
    const normalizedEmail = data.email.toLowerCase().trim();
    const existing = await User.findOne({
      where: sqlWhere(fn('LOWER', col('email')), normalizedEmail),
      paranoid: false,
    });

    if (existing) {
      const error: any = new Error(
        existing.deletedAt
          ? 'This email address is already in use by an archived/deleted account'
          : 'An account with this email address already exists'
      );
      error.statusCode = 409;
      error.isPublic = true;
      throw error;
    }

    const hashedPassword = await hashPassword(data.password);
    const user = await User.create({
      email: normalizedEmail,
      password: hashedPassword,
      role: data.role as UserRole,
    });

    await recordAuditLog({
      entityName: 'USER',
      entityId: user.id,
      action: 'CREATE',
      performedBy,
      changesDiff: {
        email: { old: null, new: user.email },
        role: { old: null, new: user.role },
      },
    });

    return user.toSafeJSON();
  }

  async update(id: string, data: UpdateUserDto, performedBy: string) {
    const user = await User.findOne({
      where: { id, deletedAt: null },
    });

    if (!user) {
      const error: any = new Error('User not found');
      error.statusCode = 404;
      error.isPublic = true;
      throw error;
    }

    if (id === performedBy && data.role && data.role !== 'ADMIN') {
      const error: any = new Error('You cannot remove your own administrator role');
      error.statusCode = 400;
      error.isPublic = true;
      throw error;
    }

    const diff: Record<string, any> = {};

    if (data.email && data.email !== user.email) {
      const normalizedEmail = data.email.toLowerCase().trim();
      const duplicate = await User.findOne({
        where: sqlWhere(fn('LOWER', col('email')), normalizedEmail),
        paranoid: false,
      });
      if (duplicate && duplicate.id !== id) {
        const error: any = new Error(
          duplicate.deletedAt
            ? 'This email address is already in use by an archived/deleted account'
            : 'Another account with this email address already exists'
        );
        error.statusCode = 409;
        error.isPublic = true;
        throw error;
      }
      diff.email = { old: user.email, new: normalizedEmail };
      user.email = normalizedEmail;
    }

    if (data.role && data.role !== user.role) {
      diff.role = { old: user.role, new: data.role };
      user.role = data.role as UserRole;
    }

    if (data.password) {
      user.password = await hashPassword(data.password);
      diff.passwordUpdated = { old: false, new: true };
    }

    await user.save();

    if (Object.keys(diff).length > 0) {
      await recordAuditLog({
        entityName: 'USER',
        entityId: user.id,
        action: 'UPDATE',
        performedBy,
        changesDiff: diff,
      });
    }

    return user.toSafeJSON();
  }

  async delete(id: string, performedBy: string) {
    if (id === performedBy) {
      const error: any = new Error('You cannot delete your own active account');
      error.statusCode = 400;
      error.isPublic = true;
      throw error;
    }

    const user = await User.findOne({
      where: { id, deletedAt: null },
    });

    if (!user) {
      const error: any = new Error('User not found');
      error.statusCode = 404;
      error.isPublic = true;
      throw error;
    }

    await user.destroy();

    await recordAuditLog({
      entityName: 'USER',
      entityId: id,
      action: 'DELETE',
      performedBy,
      changesDiff: {
        deletedUserEmail: user.email,
        role: user.role,
      },
    });

    return { id, message: 'User soft-deleted successfully' };
  }
}

export const usersService = new UsersService();

