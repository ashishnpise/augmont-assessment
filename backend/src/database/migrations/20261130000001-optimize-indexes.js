'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  up: async (queryInterface) => {
    await queryInterface.sequelize.query(`
      CREATE EXTENSION IF NOT EXISTS "pg_trgm";

      -- =======================================================================
      -- 1. users: remove duplicate email & low-selectivity deletedAt indexes;
      --    add functional LOWER(email), partial active list/role, and trigram search indexes
      -- =======================================================================
      DROP INDEX IF EXISTS "users_email";
      DROP INDEX IF EXISTS "users_deleted_at";

      CREATE INDEX IF NOT EXISTS "idx_users_lower_email"
        ON "users" (LOWER("email"));

      CREATE INDEX IF NOT EXISTS "idx_users_active_created_at"
        ON "users" ("createdAt" DESC)
        WHERE "deletedAt" IS NULL;

      CREATE INDEX IF NOT EXISTS "idx_users_active_role_created_at"
        ON "users" ("role", "createdAt" DESC)
        WHERE "deletedAt" IS NULL;

      CREATE INDEX IF NOT EXISTS "idx_users_active_email_trgm"
        ON "users" USING GIN ("email" gin_trgm_ops)
        WHERE "deletedAt" IS NULL;

      -- =======================================================================
      -- 2. categories: remove redundant name & low-selectivity deletedAt indexes;
      --    add partial active sort, trigram search, and updatedBy FK indexes
      -- =======================================================================
      DROP INDEX IF EXISTS "categories_name";
      DROP INDEX IF EXISTS "categories_deleted_at";

      CREATE INDEX IF NOT EXISTS "idx_categories_active_created_at"
        ON "categories" ("createdAt" DESC)
        WHERE "deletedAt" IS NULL;

      CREATE INDEX IF NOT EXISTS "idx_categories_active_updated_at"
        ON "categories" ("updatedAt" DESC)
        WHERE "deletedAt" IS NULL;

      CREATE INDEX IF NOT EXISTS "idx_categories_active_name_trgm"
        ON "categories" USING GIN ("name" gin_trgm_ops)
        WHERE "deletedAt" IS NULL;

      CREATE INDEX IF NOT EXISTS "idx_categories_updated_by"
        ON "categories" ("updatedBy")
        WHERE "updatedBy" IS NOT NULL;

      -- =======================================================================
      -- 3. products: replace full-table price/name/deletedAt indexes with
      --    partial active indexes covering filter + sort combinations and trigram search
      -- =======================================================================
      DROP INDEX IF EXISTS "products_deleted_at";
      DROP INDEX IF EXISTS "products_price";
      DROP INDEX IF EXISTS "products_name";

      CREATE INDEX IF NOT EXISTS "idx_products_active_created_at"
        ON "products" ("createdAt" DESC)
        WHERE "deletedAt" IS NULL;

      CREATE INDEX IF NOT EXISTS "idx_products_active_updated_at"
        ON "products" ("updatedAt" DESC)
        WHERE "deletedAt" IS NULL;

      CREATE INDEX IF NOT EXISTS "idx_products_active_category_created_at"
        ON "products" ("categoryId", "createdAt" DESC)
        WHERE "deletedAt" IS NULL;

      CREATE INDEX IF NOT EXISTS "idx_products_active_category_price"
        ON "products" ("categoryId", "price")
        WHERE "deletedAt" IS NULL;

      CREATE INDEX IF NOT EXISTS "idx_products_active_price"
        ON "products" ("price")
        WHERE "deletedAt" IS NULL;

      CREATE INDEX IF NOT EXISTS "idx_products_active_name_trgm"
        ON "products" USING GIN ("name" gin_trgm_ops)
        WHERE "deletedAt" IS NULL;

      CREATE INDEX IF NOT EXISTS "idx_products_updated_by"
        ON "products" ("updatedBy")
        WHERE "updatedBy" IS NOT NULL;

      -- =======================================================================
      -- 4. bulk_upload_jobs: replace single-column indexes with composite sort,
      --    deduplication, startup-recovery, and filename search indexes
      -- =======================================================================
      DROP INDEX IF EXISTS "bulk_upload_jobs_status";
      DROP INDEX IF EXISTS "bulk_upload_jobs_user_id";
      DROP INDEX IF EXISTS "bulk_upload_jobs_file_hash";

      CREATE INDEX IF NOT EXISTS "idx_bulk_upload_jobs_created_at"
        ON "bulk_upload_jobs" ("createdAt" DESC);

      CREATE INDEX IF NOT EXISTS "idx_bulk_upload_jobs_status_created_at"
        ON "bulk_upload_jobs" ("status", "createdAt" DESC);

      CREATE INDEX IF NOT EXISTS "idx_bulk_upload_jobs_user_created_at"
        ON "bulk_upload_jobs" ("userId", "createdAt" DESC);

      CREATE INDEX IF NOT EXISTS "idx_bulk_upload_jobs_user_status_created_at"
        ON "bulk_upload_jobs" ("userId", "status", "createdAt" DESC);

      CREATE INDEX IF NOT EXISTS "idx_bulk_upload_jobs_dedup"
        ON "bulk_upload_jobs" ("fileHash", "userId", "createdAt" DESC)
        WHERE "fileHash" IS NOT NULL AND "status" IN ('PENDING', 'PROCESSING', 'COMPLETED');

      CREATE INDEX IF NOT EXISTS "idx_bulk_upload_jobs_recovery"
        ON "bulk_upload_jobs" ("createdAt" ASC)
        WHERE "status" IN ('PENDING', 'PROCESSING');

      CREATE INDEX IF NOT EXISTS "idx_bulk_upload_jobs_file_name_trgm"
        ON "bulk_upload_jobs" USING GIN ("fileName" gin_trgm_ops);

      -- =======================================================================
      -- 5. audit_logs: include createdAt DESC in entity/action filter indexes
      -- =======================================================================
      DROP INDEX IF EXISTS "audit_logs_entity_name_entity_id";

      CREATE INDEX IF NOT EXISTS "idx_audit_logs_entity_created_at"
        ON "audit_logs" ("entityName", "entityId", "createdAt" DESC);

      CREATE INDEX IF NOT EXISTS "idx_audit_logs_entity_name_created_at"
        ON "audit_logs" ("entityName", "createdAt" DESC);

      CREATE INDEX IF NOT EXISTS "idx_audit_logs_entity_id_created_at"
        ON "audit_logs" ("entityId", "createdAt" DESC);

      CREATE INDEX IF NOT EXISTS "idx_audit_logs_action_created_at"
        ON "audit_logs" ("action", "createdAt" DESC);

      CREATE INDEX IF NOT EXISTS "idx_audit_logs_entity_name_action_created_at"
        ON "audit_logs" ("entityName", "action", "createdAt" DESC);
    `);
  },

  down: async (queryInterface) => {
    await queryInterface.sequelize.query(`
      -- audit_logs
      DROP INDEX IF EXISTS "idx_audit_logs_entity_name_action_created_at";
      DROP INDEX IF EXISTS "idx_audit_logs_action_created_at";
      DROP INDEX IF EXISTS "idx_audit_logs_entity_id_created_at";
      DROP INDEX IF EXISTS "idx_audit_logs_entity_name_created_at";
      DROP INDEX IF EXISTS "idx_audit_logs_entity_created_at";
      CREATE INDEX IF NOT EXISTS "audit_logs_entity_name_entity_id"
        ON "audit_logs" ("entityName", "entityId");

      -- bulk_upload_jobs
      DROP INDEX IF EXISTS "idx_bulk_upload_jobs_file_name_trgm";
      DROP INDEX IF EXISTS "idx_bulk_upload_jobs_recovery";
      DROP INDEX IF EXISTS "idx_bulk_upload_jobs_dedup";
      DROP INDEX IF EXISTS "idx_bulk_upload_jobs_user_status_created_at";
      DROP INDEX IF EXISTS "idx_bulk_upload_jobs_user_created_at";
      DROP INDEX IF EXISTS "idx_bulk_upload_jobs_status_created_at";
      DROP INDEX IF EXISTS "idx_bulk_upload_jobs_created_at";
      CREATE INDEX IF NOT EXISTS "bulk_upload_jobs_status" ON "bulk_upload_jobs" ("status");
      CREATE INDEX IF NOT EXISTS "bulk_upload_jobs_user_id" ON "bulk_upload_jobs" ("userId");
      CREATE INDEX IF NOT EXISTS "bulk_upload_jobs_file_hash" ON "bulk_upload_jobs" ("fileHash");

      -- products
      DROP INDEX IF EXISTS "idx_products_updated_by";
      DROP INDEX IF EXISTS "idx_products_active_name_trgm";
      DROP INDEX IF EXISTS "idx_products_active_price";
      DROP INDEX IF EXISTS "idx_products_active_category_price";
      DROP INDEX IF EXISTS "idx_products_active_category_created_at";
      DROP INDEX IF EXISTS "idx_products_active_updated_at";
      DROP INDEX IF EXISTS "idx_products_active_created_at";
      CREATE INDEX IF NOT EXISTS "products_price" ON "products" ("price");
      CREATE INDEX IF NOT EXISTS "products_name" ON "products" ("name");
      CREATE INDEX IF NOT EXISTS "products_deleted_at" ON "products" ("deletedAt");

      -- categories
      DROP INDEX IF EXISTS "idx_categories_updated_by";
      DROP INDEX IF EXISTS "idx_categories_active_name_trgm";
      DROP INDEX IF EXISTS "idx_categories_active_updated_at";
      DROP INDEX IF EXISTS "idx_categories_active_created_at";
      CREATE INDEX IF NOT EXISTS "categories_name" ON "categories" ("name");
      CREATE INDEX IF NOT EXISTS "categories_deleted_at" ON "categories" ("deletedAt");

      -- users
      DROP INDEX IF EXISTS "idx_users_active_email_trgm";
      DROP INDEX IF EXISTS "idx_users_active_role_created_at";
      DROP INDEX IF EXISTS "idx_users_active_created_at";
      DROP INDEX IF EXISTS "idx_users_lower_email";
      CREATE INDEX IF NOT EXISTS "users_email" ON "users" ("email");
      CREATE INDEX IF NOT EXISTS "users_deleted_at" ON "users" ("deletedAt");
    `);
  },
};
