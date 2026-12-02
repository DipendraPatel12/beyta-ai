// Sequelize CLI config for migrations that create OUR tables inside the WordPress database.
// Uses the write account (create/insert/update, no drop/delete). Run: npm run db:migrate:wp
// Tables created here are prefixed wp_beyta_ so they are easy to tell apart from WordPress tables.
const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '..', '..', '.env'), quiet: true });

const base = {
  username: process.env.WP_DB_WRITE_USER,
  password: process.env.WP_DB_WRITE_PASSWORD,
  database: process.env.WP_DB_NAME,
  host: process.env.WP_DB_HOST || '127.0.0.1',
  port: Number(process.env.WP_DB_PORT) || 3306,
  dialect: 'mysql',
  // Dev only: loopback to LocalWP MySQL 8.4. Use TLS in production.
  dialectOptions: process.env.NODE_ENV === 'production' ? {} : { allowPublicKeyRetrieval: true },
  // Keeps our migration history out of the way of WordPress tables.
  migrationStorage: 'sequelize',
  migrationStorageTableName: `${process.env.WP_TABLE_PREFIX || 'wp_'}beyta_migrations`,
};

module.exports = {
  development: { ...base },
  test: { ...base },
  production: { ...base, logging: false },
};
