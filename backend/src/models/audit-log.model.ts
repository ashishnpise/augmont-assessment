import {
  Model,
  DataTypes,
  InferAttributes,
  InferCreationAttributes,
  CreationOptional,
  NonAttribute,
  ForeignKey,
} from 'sequelize';
import { sequelize } from '../config/database';
import { generateUuidV7 } from '../utils/uuid';
import type { User } from './user.model';

export type AuditAction = 'CREATE' | 'UPDATE' | 'DELETE' | 'RESTORE';

export class AuditLog extends Model<
  InferAttributes<AuditLog, { omit: 'performer' }>,
  InferCreationAttributes<AuditLog, { omit: 'performer' }>
> {
  declare id: CreationOptional<string>;
  declare entityName: string;
  declare entityId: string;
  declare action: AuditAction;
  declare performedBy: ForeignKey<User['id']>;
  declare changesDiff: CreationOptional<Record<string, any>>;
  declare createdAt: CreationOptional<Date>;

  // Relational non-attributes
  declare performer?: NonAttribute<User>;
}

AuditLog.init(
  {
    id: {
      type: DataTypes.UUID,
      primaryKey: true,
      defaultValue: () => generateUuidV7(),
      allowNull: false,
    },
    entityName: {
      type: DataTypes.STRING(50),
      allowNull: false,
    },
    entityId: {
      type: DataTypes.UUID,
      allowNull: false,
    },
    action: {
      type: DataTypes.ENUM('CREATE', 'UPDATE', 'DELETE', 'RESTORE'),
      allowNull: false,
    },
    performedBy: {
      type: DataTypes.UUID,
      allowNull: false,
      references: { model: 'users', key: 'id' },
    },
    changesDiff: {
      type: DataTypes.JSONB,
      defaultValue: {},
    },
    createdAt: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: DataTypes.NOW,
    },
  },
  {
    sequelize,
    tableName: 'audit_logs',
    modelName: 'AuditLog',
    timestamps: false,
  }
);
