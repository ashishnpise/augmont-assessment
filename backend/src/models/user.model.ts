import {
  Model,
  DataTypes,
  InferAttributes,
  InferCreationAttributes,
  CreationOptional,
  NonAttribute,
} from 'sequelize';
import { sequelize } from '../config/database';
import { generateUuidV7 } from '../utils/uuid';
import type { Category } from './category.model';
import type { Product } from './product.model';
import type { BulkUploadJob } from './bulk-upload-job.model';
import type { AuditLog } from './audit-log.model';

export type UserRole = 'ADMIN' | 'USER';

export class User extends Model<
  InferAttributes<User, { omit: 'createdCategories' | 'createdProducts' | 'bulkUploadJobs' | 'auditLogs' }>,
  InferCreationAttributes<User, { omit: 'createdCategories' | 'createdProducts' | 'bulkUploadJobs' | 'auditLogs' }>
> {
  declare id: CreationOptional<string>;
  declare email: string;
  declare password: string;
  declare role: CreationOptional<UserRole>;
  declare deletedAt: CreationOptional<Date | null>;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;

  // Relational non-attributes
  declare createdCategories?: NonAttribute<Category[]>;
  declare createdProducts?: NonAttribute<Product[]>;
  declare bulkUploadJobs?: NonAttribute<BulkUploadJob[]>;
  declare auditLogs?: NonAttribute<AuditLog[]>;

  // Helper method to serialize user safely without password
  toSafeJSON() {
    const { password, ...safe } = this.toJSON();
    return safe;
  }
}

User.init(
  {
    id: {
      type: DataTypes.UUID,
      primaryKey: true,
      defaultValue: () => generateUuidV7(),
      allowNull: false,
    },
    email: {
      type: DataTypes.STRING(255),
      allowNull: false,
      unique: true,
      validate: {
        isEmail: true,
      },
    },
    password: {
      type: DataTypes.STRING(255),
      allowNull: false,
    },
    role: {
      type: DataTypes.ENUM('ADMIN', 'USER'),
      allowNull: false,
      defaultValue: 'USER',
    },
    deletedAt: {
      type: DataTypes.DATE,
      allowNull: true,
    },
    createdAt: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: DataTypes.NOW,
    },
    updatedAt: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: DataTypes.NOW,
    },
  },
  {
    sequelize,
    tableName: 'users',
    modelName: 'User',
    paranoid: true,
    timestamps: true,
  }
);
