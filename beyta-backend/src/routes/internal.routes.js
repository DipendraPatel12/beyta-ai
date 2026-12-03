// Internal server-to-server endpoints triggered by WordPress hooks (e.g. listing save/trash).
const Joi = require('joi');
const { Router } = require('express');
const { requireWpSystem } = require('../middlewares/auth.middleware');
const { rateLimit } = require('../middlewares/rate-limit.middleware');
const { HttpError } = require('../utils/http-error');
const { indexListings } = require('../listings/indexer');

const router = Router();

const syncSchema = Joi.object({
  listing_ids: Joi.array().items(Joi.number().integer().positive()).unique().min(1).max(100).required(),
});

router.use(requireWpSystem);
router.use(rateLimit({ name: 'internal', windowMs: 60_000, max: 120 }));

/** Incrementally re-index (or deactivate) specific WordPress property IDs. */
router.post('/listings/sync', async (req, res) => {
  const { value, error } = syncSchema.validate(req.body, { abortEarly: false, convert: true, allowUnknown: false });
  if (error) {
    throw new HttpError(
      400,
      'Invalid listing sync payload',
      'invalid_input',
      error.details.map((d) => d.message.replace(/"/g, "'")),
    );
  }
  const result = await indexListings({ ids: value.listing_ids });
  res.json({ success: true, ...result });
});

module.exports = router;
