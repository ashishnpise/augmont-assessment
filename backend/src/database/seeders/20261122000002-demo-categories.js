'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  up: async (queryInterface) => {
    await queryInterface.bulkInsert('categories', [
      {
        id: '01934c9e-5e20-7212-8874-95821035b491',
        name: 'Gold Bullion & Coins',
        createdBy: '01934c9e-5e20-7212-8874-95821035b481',
        createdAt: new Date(),
        updatedAt: new Date()
      },
      {
        id: '01934c9e-5e20-7212-8874-95821035b492',
        name: 'Silver Articles & Bars',
        createdBy: '01934c9e-5e20-7212-8874-95821035b481',
        createdAt: new Date(),
        updatedAt: new Date()
      },
      {
        id: '01934c9e-5e20-7212-8874-95821035b493',
        name: 'Diamond Jewelry',
        createdBy: '01934c9e-5e20-7212-8874-95821035b481',
        createdAt: new Date(),
        updatedAt: new Date()
      }
    ], { ignoreDuplicates: true });
  },

  down: async (queryInterface) => {
    await queryInterface.bulkDelete('categories', null, {});
  }
};
