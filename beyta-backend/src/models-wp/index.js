'use strict';

// Sequelize models for OUR tables that live in the WordPress database.
// Connects with the READ-ONLY account (beyta_ai_ro): these models are for reading.
// Writes to wp_beyta_* tables go through the write account in src/listings/indexer.js.
const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '..', '..', '.env'), quiet: true });
const { Sequelize, DataTypes } = require('sequelize');

const sequelize = new Sequelize(process.env.WP_DB_NAME, process.env.WP_DB_USER, process.env.WP_DB_PASSWORD, {
  host: process.env.WP_DB_HOST || '127.0.0.1',
  port: Number(process.env.WP_DB_PORT) || 3306,
  dialect: 'mysql',
  logging: false,
  dialectOptions: process.env.NODE_ENV === 'production' ? {} : { allowPublicKeyRetrieval: true },
});

const db = { sequelize, Sequelize };
db.Listing = require('./Listing')(sequelize, DataTypes);

module.exports = db;
