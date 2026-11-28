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
import type { Product } from './product.model';

export class Category extends Model<
  InferAttributes<Category, { omit: 'creator' | 'updater' | 'products' }>,
  InferCreationAttributes<Category, { omit: 'creator' | 'updater' | 'products' }>
> {
  declare id: CreationOptional<string>;
  declare name: string;
  declare createdBy: ForeignKey<User['id']>;
  declare updatedBy: CreationOptional<ForeignKey<User['id']> | null>;
  declare deletedAt: CreationOptional<Date | null>;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;

  // Relational non-attributes
  declare creator?: NonAttribute<User>;
  declare updater?: NonAttribute<User | null>;
  declare products?: NonAttribute<Product[]>;
}

Category.init(
  {
    id: {
      type: DataTypes.UUID,
      primaryKey: true,
      defaultValue: () => generateUuidV7(),
      allowNull: false,
    },
    name: {
      type: DataTypes.STRING(255),
      allowNull: false,
      unique: true,
      validate: {
        notEmpty: true,
        len: [2, 255],
      },
    },
    createdBy: {
      type: DataTypes.UUID,
      allowNull: false,
      references: { model: 'users', key: 'id' },
    },
    updatedBy: {
      type: DataTypes.UUID,
      allowNull: true,
      references: { model: 'users', key: 'id' },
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
    tableName: 'categories',
    modelName: 'Category',
    paranoid: true,
    timestamps: true,
  }
);
