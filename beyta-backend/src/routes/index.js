const { Router } = require('express');
const { wpDb, wpDbApp } = require('../config/db');
const { requireWpUser } = require('../middlewares/auth.middleware');
const { rateLimit } = require('../middlewares/rate-limit.middleware');

const router = Router();

// Health check: confirms the server is up and runtime DB pools are reachable. No login needed.
router.get('/health', async (_req, res) => {
  try {
    await Promise.all([wpDb.query('SELECT 1'), wpDbApp.query('SELECT 1')]);
    res.json({ status: 'ok', database: 'connected' });
  } catch (error) {
    res.status(503).json({ status: 'error', database: 'disconnected', message: error.message });
  }
});

// Internal WordPress hook routes (system-signed, before user-only middleware).
router.use('/internal', require('./internal.routes'));

// Everything below this line needs a user signed by the WordPress plugin.
router.use(requireWpUser);
router.use(rateLimit({ name: 'api', windowMs: 60_000, max: 120 }));

// Who does the server think I am? (the id comes from the signed headers only)
router.get('/me', (req, res) => {
  res.json({ success: true, user_id: req.userId });
});

router.use('/preferences', require('./preferences.routes'));

// Feature routes are mounted here as they are built, e.g.:
// router.use('/chat', require('./chat.routes'));

module.exports = router;
