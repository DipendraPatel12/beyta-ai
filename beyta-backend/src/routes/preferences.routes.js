// Routes for the Manage Preferences screen. All of them need a user signed by the WordPress plugin
// (see routes/index.js). The user id is always req.userId; there is no way to name another user.
const { Router } = require('express');
const { rateLimit } = require('../middlewares/rate-limit.middleware');
const { HttpError } = require('../utils/http-error');
const service = require('../preferences/service');

const router = Router();
const writeLimit = rateLimit({ name: 'preferences-write', windowMs: 60_000, max: 30 });

router.get('/', async (req, res) => {
  res.json({ success: true, preferences: await service.getPreferences(req.userId) });
});

router.get('/history', async (req, res) => {
  res.json({ success: true, history: await service.getHistory(req.userId, req.query.limit) });
});

router.patch('/', writeLimit, async (req, res) => {
  if (!req.body || typeof req.body !== 'object') throw new HttpError(400, 'Send a JSON body', 'invalid_input');
  const result = await service.updatePreferences(req.userId, req.body, { source: 'screen' });
  res.json({ success: true, ...result });
});

router.delete('/:block', writeLimit, async (req, res) => {
  const result = await service.resetBlock(req.userId, req.params.block, { source: 'screen' });
  res.json({ success: true, ...result });
});

module.exports = router;
