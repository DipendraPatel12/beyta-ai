// MySQL connection pools for the WordPress database (listings + wp_beyta_newone_* tables).
//   wpDb       read-only account (beyta_ai_ro): listings data only, cannot see wp_users.
//   wpDbWrite  write account (beyta_ai_wp): migrations and the listing indexer (no DROP/DELETE).
//   wpDbApp    runtime app account (beyta_ai_app): scoped to user_preferences & history only.
const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '..', '..', '.env'), quiet: true });
const mysql = require('mysql2/promise');

const baseConfig = {
  host: process.env.WP_DB_HOST || '127.0.0.1',
  port: Number(process.env.WP_DB_PORT) || 3306,
  database: process.env.WP_DB_NAME,
  charset: 'utf8mb4',
  // Dev only: loopback to LocalWP MySQL 8.4. Use TLS in production.
  ...(process.env.NODE_ENV === 'production' ? {} : { allowPublicKeyRetrieval: true }),
};

const wpDb = mysql.createPool({
  ...baseConfig,
  user: process.env.WP_DB_USER,
  password: process.env.WP_DB_PASSWORD,
  connectionLimit: 5,
});

const wpDbWrite = mysql.createPool({
  ...baseConfig,
  user: process.env.WP_DB_WRITE_USER,
  password: process.env.WP_DB_WRITE_PASSWORD,
  connectionLimit: 3,
});

const wpDbApp = mysql.createPool({
  ...baseConfig,
  user: process.env.WP_DB_APP_USER,
  password: process.env.WP_DB_APP_PASSWORD,
  connectionLimit: 5,
});

const prefix = process.env.WP_TABLE_PREFIX || 'wp_';
const wpTable = (name) => `${prefix}${name}`;

/** Verify runtime pools on server startup so we fail fast if MySQL is unreachable. */
async function connectDB() {
  try {
    await Promise.all([wpDb.query('SELECT 1'), wpDbApp.query('SELECT 1')]);
    console.log(`✅ Database connected: ${process.env.WP_DB_NAME} on ${baseConfig.host}:${baseConfig.port}`);
  } catch (error) {
    console.error('❌ Database connection failed:', error.message);
    process.exit(1);
  }
}

module.exports = { wpDb, wpDbWrite, wpDbApp, wpTable, connectDB };
