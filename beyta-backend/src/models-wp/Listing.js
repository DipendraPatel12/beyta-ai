'use strict';

const { indexTable } = require('../listings/config');

// Read model for wp_beyta_newone_listings_index. owner_user_id is deliberately left out of the
// model's public use: tools should go through src/listings/reader.js, which has the allowlist.
module.exports = (sequelize, DataTypes) =>
  sequelize.define(
    'Listing',
    {
      listing_id: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true },
      url: DataTypes.STRING(600),
      slug: DataTypes.STRING(400),
      title: DataTypes.STRING(400),
      listing_type: DataTypes.STRING(20),
      status: DataTypes.STRING(20),
      is_active: DataTypes.BOOLEAN,
      property_type_id: DataTypes.BIGINT.UNSIGNED,
      property_type: DataTypes.STRING(100),
      city_id: DataTypes.BIGINT.UNSIGNED,
      city: DataTypes.STRING(100),
      neighborhood: DataTypes.STRING(200),
      address: DataTypes.STRING(400),
      lat: DataTypes.DECIMAL(10, 7),
      lng: DataTypes.DECIMAL(10, 7),
      price: DataTypes.BIGINT.UNSIGNED,
      currency: DataTypes.CHAR(3),
      bedrooms: DataTypes.SMALLINT,
      bathrooms: DataTypes.SMALLINT,
      balconies: DataTypes.SMALLINT,
      parking: DataTypes.SMALLINT,
      storage: DataTypes.SMALLINT,
      area_sqm: DataTypes.DECIMAL(9, 2),
      lot_size_sqm: DataTypes.DECIMAL(9, 2),
      outdoor_size_sqm: DataTypes.DECIMAL(9, 2),
      floor_number: DataTypes.SMALLINT,
      year_built: DataTypes.SMALLINT,
      property_condition: DataTypes.STRING(60),
      furnished: DataTypes.STRING(40),
      amenities: DataTypes.JSON,
      thumbnail_url: DataTypes.STRING(600),
      owner_user_id: DataTypes.BIGINT.UNSIGNED,
      published_at: DataTypes.DATE,
      updated_at: DataTypes.DATE,
      indexed_at: DataTypes.DATE,
    },
    { tableName: indexTable, timestamps: false },
  );
