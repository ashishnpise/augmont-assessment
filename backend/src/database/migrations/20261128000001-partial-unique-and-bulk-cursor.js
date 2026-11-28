'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  up: async (queryInterface, Sequelize) => {
    // 1. Replace global UNIQUE constraints on categories and products with partial unique indexes
    //    scoped to active (non-deleted) rows; users.email remains globally UNIQUE across all rows.
    await queryInterface.sequelize.query(`
      ALTER TABLE "categories" DROP CONSTRAINT IF EXISTS "categories_name_key";
      CREATE UNIQUE INDEX IF NOT EXISTS "uk_categories_name_active"
        ON "categories" ("name")
        WHERE "deletedAt" IS NULL;

      ALTER TABLE "products" DROP CONSTRAINT IF EXISTS "uk_product_name_category";
      CREATE UNIQUE INDEX IF NOT EXISTS "uk_product_name_category_active"
        ON "products" ("name", "categoryId")
        WHERE "deletedAt" IS NULL;
    `);

    // 2. Add dedicated row cursor column for accurate crash/resume offsets
    const tableDesc = await queryInterface.describeTable('bulk_upload_jobs');
    if (!tableDesc.lastProcessedRow) {
      await queryInterface.addColumn('bulk_upload_jobs', 'lastProcessedRow', {
        type: Sequelize.INTEGER,
        allowNull: false,
        defaultValue: 0,
      });

      await queryInterface.sequelize.query(`
        UPDATE "bulk_upload_jobs"
        SET "lastProcessedRow" = COALESCE("processedRows", 0) + COALESCE("failedRows", 0);
      `);
    }
  },

  down: async (queryInterface) => {
    const tableDesc = await queryInterface.describeTable('bulk_upload_jobs');
    if (tableDesc.lastProcessedRow) {
      await queryInterface.removeColumn('bulk_upload_jobs', 'lastProcessedRow');
    }

    await queryInterface.sequelize.query(`
      DROP INDEX IF EXISTS "uk_product_name_category_active";
      ALTER TABLE "products"
        ADD CONSTRAINT "uk_product_name_category" UNIQUE ("name", "categoryId");

      DROP INDEX IF EXISTS "uk_categories_name_active";
      ALTER TABLE "categories"
        ADD CONSTRAINT "categories_name_key" UNIQUE ("name");
    `);
  },
};

