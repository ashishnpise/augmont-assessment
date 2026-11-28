import { isMainThread } from 'node:worker_threads';
import { Sequelize } from 'sequelize';
import { env } from './env';
import { logger } from '../utils/logger';

const poolConfig = isMainThread
  ? {
      max: env.NODE_ENV === 'production' ? 50 : 20,
      min: env.NODE_ENV === 'production' ? 5 : 2,
      acquire: env.NODE_ENV === 'production' ? 60000 : 30000,
      idle: 10000,
    }
  : {
      max: 5,
      min: 1,
      acquire: 30000,
      idle: 10000,
    };

export const sequelize = new Sequelize(env.DB_NAME, env.DB_USER, env.DB_PASSWORD, {
  host: env.DB_HOST,
  port: env.DB_PORT,
  dialect: 'postgres',
  logging: env.NODE_ENV === 'development' ? (msg: string) => logger.debug(msg) : false,
  pool: poolConfig,
  define: {
    timestamps: true,
    underscored: false,
    paranoid: false, // Explicitly enabled per model where needed
  },
});
