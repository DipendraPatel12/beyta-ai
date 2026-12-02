const { sequelize } = require('../models');

// Verifies the PostgreSQL connection. Exits the process if it fails,
// so the server never starts without a working database.
const connectDB = async () => {
  try {
    await sequelize.authenticate();
    console.log(`✅ Database connected: ${process.env.DB_NAME} on ${process.env.DB_HOST}:${process.env.DB_PORT}`);
  } catch (error) {
    console.error('❌ Database connection failed:', error.message);
    process.exit(1);
  }
};

module.exports = { sequelize, connectDB };
