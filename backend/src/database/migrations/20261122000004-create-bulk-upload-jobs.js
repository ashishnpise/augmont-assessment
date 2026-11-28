'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  up: async (queryInterface, Sequelize) => {
    await queryInterface.createTable('bulk_upload_jobs', {
      id: {
        type: Sequelize.UUID,
        primaryKey: true,
        allowNull: false
      },
      userId: {
        type: Sequelize.UUID,
        allowNull: true,
        references: { model: 'users', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'SET NULL'
      },
      fileName: {
        type: Sequelize.STRING(255),
        allowNull: false
      },
      fileHash: {
        type: Sequelize.STRING(64),
        allowNull: true
      },
      status: {
        type: Sequelize.ENUM('PENDING', 'PROCESSING', 'COMPLETED', 'FAILED', 'INTERRUPTED'),
        allowNull: false,
        defaultValue: 'PENDING'
      },
      totalRows: {
        type: Sequelize.INTEGER,
        defaultValue: 0
      },
      processedRows: {
        type: Sequelize.INTEGER,
        defaultValue: 0
      },
      failedRows: {
        type: Sequelize.INTEGER,
        defaultValue: 0
      },
      errorLog: {
        type: Sequelize.JSONB,
        defaultValue: []
      },
      createdAt: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.fn('NOW')
      },
      updatedAt: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.fn('NOW')
      }
    });

    await queryInterface.addIndex('bulk_upload_jobs', ['status']);
    await queryInterface.addIndex('bulk_upload_jobs', ['userId']);
    await queryInterface.addIndex('bulk_upload_jobs', ['fileHash']);
  },

  down: async (queryInterface) => {
    await queryInterface.dropTable('bulk_upload_jobs');
  }
};
