'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  up: async (queryInterface) => {
    await queryInterface.bulkInsert('products', [
      {
        id: '01934c9e-5e20-7212-8874-95821035b501',
        name: 'Augmont 24K 999 5g Gold Bar',
        imageUrl: '/uploads/products/gold_bar_5g.png',
        price: 38500.00,
        categoryId: '01934c9e-5e20-7212-8874-95821035b491',
        createdBy: '01934c9e-5e20-7212-8874-95821035b481',
        createdAt: new Date(),
        updatedAt: new Date()
      },
      {
        id: '01934c9e-5e20-7212-8874-95821035b502',
        name: 'Augmont 999 Pure Silver Bar 100g',
        imageUrl: '/uploads/products/silver_bar_100g.png',
        price: 9400.00,
        categoryId: '01934c9e-5e20-7212-8874-95821035b492',
        createdBy: '01934c9e-5e20-7212-8874-95821035b481',
        createdAt: new Date(),
        updatedAt: new Date()
      }
    ], { ignoreDuplicates: true });
  },

  down: async (queryInterface) => {
    await queryInterface.bulkDelete('products', null, {});
  }
};
