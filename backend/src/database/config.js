const path = require('node:path');
const fs = require('node:fs');

// Resolve environment file from root config directory or fallback paths using Node 24 native process.loadEnvFile
const candidateEnvPaths = [
  path.resolve(process.cwd(), 'config/.env'),
  path.resolve(process.cwd(), '../config/.env'),
  path.resolve(__dirname, '../../../../config/.env'),
  path.resolve(__dirname, '../../../config/.env'),
  path.resolve(process.cwd(), '.env'),
  path.resolve(process.cwd(), 'config/.env.example'),
  path.resolve(process.cwd(), '../config/.env.example'),
  path.resolve(__dirname, '../../../../config/.env.example'),
];

const envFilePath = candidateEnvPaths.find((candidate) => fs.existsSync(candidate));

if (envFilePath) {
  process.loadEnvFile(envFilePath);
} else {
  try {
    process.loadEnvFile();
  } catch {
    // Process env fallback if no default .env exists in cwd
  }
}

const isDocker = fs.existsSync('/.dockerenv');
const resolveHost = (host) => {
  if (host === 'postgres' && !isDocker) {
    return '127.0.0.1';
  }
  return host || (isDocker ? 'postgres' : '127.0.0.1');
};

module.exports = {
  development: {
    username: process.env.DB_USER || 'postgres',
    password: process.env.DB_PASSWORD || 'postgres',
    database: process.env.DB_NAME || 'augmont_catalog_dev',
    host: resolveHost(process.env.DB_HOST),
    port: parseInt(process.env.DB_PORT || '5432', 10),
    dialect: 'postgres',
    logging: false,
    seederStorage: 'sequelize',
    seederStorageTableName: 'SequelizeData',
    pool: { max: 20, min: 2, acquire: 30000, idle: 10000 }
  },
  test: {
    username: process.env.DB_USER || 'postgres',
    password: process.env.DB_PASSWORD || 'postgres',
    database: process.env.DB_TEST_NAME || 'augmont_catalog_test',
    host: resolveHost(process.env.DB_HOST),
    port: parseInt(process.env.DB_PORT || '5432', 10),
    dialect: 'postgres',
    logging: false,
    seederStorage: 'sequelize',
    seederStorageTableName: 'SequelizeData',
    pool: { max: 10, min: 1, acquire: 30000, idle: 10000 }
  },
  production: {
    username: process.env.DB_USER || 'postgres',
    password: process.env.DB_PASSWORD || 'postgres',
    database: process.env.DB_NAME || 'augmont_catalog_dev',
    host: process.env.DB_HOST || 'postgres',
    port: parseInt(process.env.DB_PORT || '5432', 10),
    dialect: 'postgres',
    logging: false,
    seederStorage: 'sequelize',
    seederStorageTableName: 'SequelizeData',
    pool: { max: 50, min: 5, acquire: 60000, idle: 10000 }
  }
};
