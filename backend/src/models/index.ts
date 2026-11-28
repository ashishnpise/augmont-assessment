import { sequelize } from '../config/database';
import { User } from './user.model';
import { Category } from './category.model';
import { Product } from './product.model';
import { BulkUploadJob } from './bulk-upload-job.model';
import { AuditLog } from './audit-log.model';

// User <-> Category Associations
User.hasMany(Category, { foreignKey: 'createdBy', as: 'createdCategories' });
User.hasMany(Category, { foreignKey: 'updatedBy', as: 'updatedCategories' });
Category.belongsTo(User, { foreignKey: 'createdBy', as: 'creator' });
Category.belongsTo(User, { foreignKey: 'updatedBy', as: 'updater' });

// User <-> Product Associations
User.hasMany(Product, { foreignKey: 'createdBy', as: 'createdProducts' });
User.hasMany(Product, { foreignKey: 'updatedBy', as: 'updatedProducts' });
Product.belongsTo(User, { foreignKey: 'createdBy', as: 'creator' });
Product.belongsTo(User, { foreignKey: 'updatedBy', as: 'updater' });

// Category <-> Product Associations
Category.hasMany(Product, { foreignKey: 'categoryId', as: 'products' });
Product.belongsTo(Category, { foreignKey: 'categoryId', as: 'category' });

// User <-> BulkUploadJob Associations
User.hasMany(BulkUploadJob, { foreignKey: 'userId', as: 'bulkUploadJobs' });
BulkUploadJob.belongsTo(User, { foreignKey: 'userId', as: 'user' });

// User <-> AuditLog Associations
User.hasMany(AuditLog, { foreignKey: 'performedBy', as: 'auditLogs' });
AuditLog.belongsTo(User, { foreignKey: 'performedBy', as: 'performer' });

export {
  sequelize,
  User,
  Category,
  Product,
  BulkUploadJob,
  AuditLog,
};
