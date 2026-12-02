'use strict';

// Flat listings table that the AI tools read. Filled by src/listings/indexer.js.
// Only safe fields: no phone, email or agent data.
// The table may already exist (it was first created by hand during development),
// so this migration skips creation in that case and just records itself as applied.

const prefix = process.env.WP_TABLE_PREFIX || 'wp_';
const TABLE = `${prefix}beyta_listings_index`;

module.exports = {
  async up(queryInterface, Sequelize) {
    const existing = await queryInterface.showAllTables();
    if (existing.map((t) => (typeof t === 'string' ? t : t.tableName)).includes(TABLE)) return;

    const { BIGINT, SMALLINT, STRING, DECIMAL, DATE, JSON: JSONTYPE, BOOLEAN } = Sequelize;
    await queryInterface.createTable(
      TABLE,
      {
        listing_id: { type: BIGINT.UNSIGNED, primaryKey: true, allowNull: false },
        url: { type: STRING(600), allowNull: false },
        slug: { type: STRING(400), allowNull: false },
        title: { type: STRING(400), allowNull: false },
        listing_type: { type: STRING(20) },
        status: { type: STRING(20), allowNull: false },
        is_active: { type: BOOLEAN, allowNull: false, defaultValue: true },
        property_type_id: { type: BIGINT.UNSIGNED },
        property_type: { type: STRING(100) },
        city_id: { type: BIGINT.UNSIGNED },
        city: { type: STRING(100) },
        neighborhood: { type: STRING(200) },
        address: { type: STRING(400) },
        lat: { type: DECIMAL(10, 7) },
        lng: { type: DECIMAL(10, 7) },
        price: { type: BIGINT.UNSIGNED },
        currency: { type: 'CHAR(3)', allowNull: false, defaultValue: 'ILS' },
        bedrooms: { type: SMALLINT },
        bathrooms: { type: SMALLINT },
        balconies: { type: SMALLINT },
        parking: { type: SMALLINT },
        storage: { type: SMALLINT },
        area_sqm: { type: DECIMAL(9, 2) },
        lot_size_sqm: { type: DECIMAL(9, 2) },
        outdoor_size_sqm: { type: DECIMAL(9, 2) },
        floor_number: { type: SMALLINT },
        year_built: { type: SMALLINT },
        property_condition: { type: STRING(60) },
        furnished: { type: STRING(40) },
        amenities: { type: JSONTYPE },
        thumbnail_url: { type: STRING(600) },
        owner_user_id: { type: BIGINT.UNSIGNED },
        published_at: { type: DATE },
        updated_at: { type: DATE },
        indexed_at: { type: DATE, allowNull: false },
      },
      { charset: 'utf8mb4', collate: 'utf8mb4_unicode_ci' },
    );

    await queryInterface.addIndex(TABLE, ['is_active', 'listing_type'], { name: 'idx_active_type' });
    await queryInterface.addIndex(TABLE, ['city_id', 'is_active'], { name: 'idx_city' });
    await queryInterface.addIndex(TABLE, ['price'], { name: 'idx_price' });
    await queryInterface.addIndex(TABLE, ['bedrooms'], { name: 'idx_bedrooms' });
    await queryInterface.addIndex(TABLE, ['published_at'], { name: 'idx_published' });
  },

  // The write account has no DROP privilege, so rolling back needs an admin account.
  async down(queryInterface) {
    await queryInterface.dropTable(TABLE);
  },
};
