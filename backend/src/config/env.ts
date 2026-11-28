import path from 'node:path';
import fs from 'node:fs';
import { z } from 'zod';

// Resolve environment file from root config directory or fallback paths using Node 24 native process.loadEnvFile
const candidateEnvPaths = [
  path.resolve(process.cwd(), 'config/.env'),
  path.resolve(process.cwd(), '../config/.env'),
  path.resolve(__dirname, '../../../config/.env'),
  path.resolve(__dirname, '../../config/.env'),
  path.resolve(process.cwd(), '.env'),
  path.resolve(process.cwd(), 'config/.env.example'),
  path.resolve(process.cwd(), '../config/.env.example'),
  path.resolve(__dirname, '../../../config/.env.example'),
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

const WEAK_JWT_SECRETS = new Set([
  'super_secret_jwt_key_augmont_enterprise_2026',
  'replace_with_a_strong_random_secret_at_least_32_chars',
  'Si8Ua9uYOV26CquRb3O0',
  'secret',
  'changeme',
]);

const envSchema = z
  .object({
    PORT: z.string().default('3000').transform((val) => parseInt(val, 10)),
    NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),

    DB_HOST: z.string().default('127.0.0.1').transform((val) => {
      // If DB_HOST is set to 'postgres' (for Docker) but we are running bare-metal outside Docker,
      // automatically fallback to 127.0.0.1 so local development connects seamlessly.
      if (val === 'postgres' && !isDocker) {
        return '127.0.0.1';
      }
      return val;
    }),
    DB_PORT: z.string().default('5432').transform((val) => parseInt(val, 10)),
    DB_USER: z.string().default('postgres'),
    DB_PASSWORD: z.string().default('postgres'),
    DB_NAME: z.string().default('augmont_catalog_dev'),

    JWT_SECRET: z.string().min(16, 'JWT_SECRET must be at least 16 characters'),
    JWT_EXPIRES_IN: z.string().default('24h'),

    CORS_ORIGINS: z
      .string()
      .default('http://localhost:4200,http://localhost:80,http://localhost:3000'),
    TRUST_PROXY: z.string().default('1'),

    UPLOAD_DIR: z.string().default('uploads'),
    MAX_FILE_SIZE_MB: z.string().default('50').transform((val) => parseInt(val, 10)),
  });

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('Invalid environment variables:', parsed.error.format());
  process.exit(1);
}

export const env = parsed.data;
