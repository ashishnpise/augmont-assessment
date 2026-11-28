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

export type JobStatus = 'PENDING' | 'PROCESSING' | 'COMPLETED' | 'FAILED' | 'INTERRUPTED';

export interface RowErrorItem {
  row: number;
  productName?: string;
  categoryName?: string;
  price?: any;
  error: string;
}

export class BulkUploadJob extends Model<
  InferAttributes<BulkUploadJob, { omit: 'user' }>,
  InferCreationAttributes<BulkUploadJob, { omit: 'user' }>
> {
  declare id: CreationOptional<string>;
  declare userId: CreationOptional<ForeignKey<User['id']> | null>;
  declare fileName: string;
  declare fileHash: CreationOptional<string | null>;
  declare status: CreationOptional<JobStatus>;
  declare totalRows: CreationOptional<number>;
  declare processedRows: CreationOptional<number>;
  declare failedRows: CreationOptional<number>;
  declare lastProcessedRow: CreationOptional<number>;
  declare errorLog: CreationOptional<RowErrorItem[]>;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;

  // Relational non-attributes
  declare user?: NonAttribute<User | null>;
}

BulkUploadJob.init(
  {
    id: {
      type: DataTypes.UUID,
      primaryKey: true,
      defaultValue: () => generateUuidV7(),
      allowNull: false,
    },
    userId: {
      type: DataTypes.UUID,
      allowNull: true,
      references: { model: 'users', key: 'id' },
    },
    fileName: {
      type: DataTypes.STRING(255),
      allowNull: false,
    },
    fileHash: {
      type: DataTypes.STRING(64),
      allowNull: true,
    },
    status: {
      type: DataTypes.ENUM('PENDING', 'PROCESSING', 'COMPLETED', 'FAILED', 'INTERRUPTED'),
      allowNull: false,
      defaultValue: 'PENDING',
    },
    totalRows: {
      type: DataTypes.INTEGER,
      defaultValue: 0,
    },
    processedRows: {
      type: DataTypes.INTEGER,
      defaultValue: 0,
    },
    failedRows: {
      type: DataTypes.INTEGER,
      defaultValue: 0,
    },
    lastProcessedRow: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0,
    },
    errorLog: {
      type: DataTypes.JSONB,
      defaultValue: [],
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
    tableName: 'bulk_upload_jobs',
    modelName: 'BulkUploadJob',
    timestamps: true,
  }
);
