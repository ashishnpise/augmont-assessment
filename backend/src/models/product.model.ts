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
import type { Category } from './category.model';

export class Product extends Model<
  InferAttributes<Product, { omit: 'category' | 'creator' | 'updater' }>,
  InferCreationAttributes<Product, { omit: 'category' | 'creator' | 'updater' }>
> {
  declare id: CreationOptional<string>;
  declare name: string;
  declare imageUrl: CreationOptional<string | null>;
  declare price: number;
  declare categoryId: ForeignKey<Category['id']>;
  declare createdBy: ForeignKey<User['id']>;
  declare updatedBy: CreationOptional<ForeignKey<User['id']> | null>;
  declare deletedAt: CreationOptional<Date | null>;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;

  // Relational non-attributes
  declare category?: NonAttribute<Category>;
  declare creator?: NonAttribute<User>;
  declare updater?: NonAttribute<User | null>;
}

Product.init(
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
      validate: {
        notEmpty: true,
        len: [1, 255],
      },
    },
    imageUrl: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    price: {
      type: DataTypes.DECIMAL(12, 2),
      allowNull: false,
      get() {
        const val = this.getDataValue('price');
        return val === null ? null : parseFloat(val as any);
      },
      validate: {
        min: 0,
      },
    },
    categoryId: {
      type: DataTypes.UUID,
      allowNull: false,
      references: { model: 'categories', key: 'id' },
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
    tableName: 'products',
    modelName: 'Product',
    paranoid: true,
    timestamps: true,
  }
);
