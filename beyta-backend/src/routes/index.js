const { Router } = require('express');
const { sequelize } = require('../config/db');

const router = Router();

// Health check: confirms the server is up and the database is reachable.
router.get('/health', async (_req, res) => {
  try {
    await sequelize.authenticate();
    res.json({ status: 'ok', database: 'connected' });
  } catch (error) {
    res.status(503).json({ status: 'error', database: 'disconnected', message: error.message });
  }
});

// Feature routes are mounted here as they are built, e.g.:
// router.use('/properties', require('./property.routes'));

module.exports = router;
