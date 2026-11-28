'use strict';
const argon2 = require('argon2');

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  up: async (queryInterface) => {
    const adminHash = await argon2.hash('Admin@12345', {
      type: argon2.argon2id,
      memoryCost: 65536,
      timeCost: 3,
      parallelism: 1,
    });
    const userHash = await argon2.hash('User@12345', {
      type: argon2.argon2id,
      memoryCost: 65536,
      timeCost: 3,
      parallelism: 1,
    });

    await queryInterface.bulkInsert('users', [
      {
        id: '01934c9e-5e20-7212-8874-95821035b481',
        email: 'admin@augmont.com',
        password: adminHash,
        role: 'ADMIN',
        createdAt: new Date(),
        updatedAt: new Date()
      },
      {
        id: '01934c9e-5e20-7212-8874-95821035b482',
        email: 'user@augmont.com',
        password: userHash,
        role: 'USER',
        createdAt: new Date(),
        updatedAt: new Date()
      }
    ], { ignoreDuplicates: true });
  },

  down: async (queryInterface) => {
    await queryInterface.bulkDelete('users', null, {});
  }
};
