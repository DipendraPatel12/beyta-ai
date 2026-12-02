// Read-only connection to the WordPress database (listings data only).
// Uses the beyta_ai_ro account, which cannot write and cannot see wp_users.
const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '..', '..', '.env'), quiet: true });
const mysql = require('mysql2/promise');

const pool = mysql.createPool({
  host: process.env.WP_DB_HOST || '127.0.0.1',
  port: Number(process.env.WP_DB_PORT) || 3306,
  database: process.env.WP_DB_NAME,
  user: process.env.WP_DB_USER,
  password: process.env.WP_DB_PASSWORD,
  charset: 'utf8mb4',
  connectionLimit: 5,
  // Dev only: loopback to LocalWP MySQL 8.4. Use TLS in production.
  ...(process.env.NODE_ENV === 'production' ? {} : { allowPublicKeyRetrieval: true }),
});

// Create/insert/update access for our own tables (no DROP, no DELETE). Used by migrations and the indexer.
const writePool = mysql.createPool({
  host: process.env.WP_DB_HOST || '127.0.0.1',
  port: Number(process.env.WP_DB_PORT) || 3306,
  database: process.env.WP_DB_NAME,
  user: process.env.WP_DB_WRITE_USER,
  password: process.env.WP_DB_WRITE_PASSWORD,
  charset: 'utf8mb4',
  connectionLimit: 3,
  ...(process.env.NODE_ENV === 'production' ? {} : { allowPublicKeyRetrieval: true }),
});

// Runtime access for OUR tables only (preferences, history, later notifications). The beyta_ai_app
// account has SELECT/INSERT/UPDATE on specific wp_beyta_newone_* tables and nothing else, so a bug
// here cannot touch WordPress tables or users. See docs/sql/grants-wp.sql.
const appPool = mysql.createPool({
  host: process.env.WP_DB_HOST || '127.0.0.1',
  port: Number(process.env.WP_DB_PORT) || 3306,
  database: process.env.WP_DB_NAME,
  user: process.env.WP_DB_APP_USER,
  password: process.env.WP_DB_APP_PASSWORD,
  charset: 'utf8mb4',
  connectionLimit: 5,
  ...(process.env.NODE_ENV === 'production' ? {} : { allowPublicKeyRetrieval: true }),
});

const prefix = process.env.WP_TABLE_PREFIX || 'wp_';

module.exports = {
  wpDb: pool,
  wpDbWrite: writePool,
  wpDbApp: appPool,
  wpTable: (name) => `${prefix}${name}`,
};
