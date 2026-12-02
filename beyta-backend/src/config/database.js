// Database configuration for sequelize-cli and src/models/index.js.
// Values come from .env so credentials are never hard-coded.
const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '..', '..', '.env'), quiet: true });

const base = {
  username: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  host: process.env.DB_HOST || 'localhost',
  port: Number(process.env.DB_PORT) || 3306,
  dialect: process.env.DB_DIALECT || 'mysql',
  // Dev only: loopback connection to LocalWP MySQL. Use TLS in production.
  dialectOptions: process.env.NODE_ENV === 'production' ? {} : { allowPublicKeyRetrieval: true },
};

module.exports = {
  development: { ...base },
  test: { ...base },
  production: { ...base, logging: false },
};
