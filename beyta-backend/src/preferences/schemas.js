// What a preferences update may contain. Every field is typed and bounded; unknown fields are rejected.
// In an update, a field set to null means "forget this value", and a block set to null resets the block.
const Joi = require('joi');
const { HttpError } = require('../utils/http-error');
const { AMENITY_KEYS } = require('../validation/allowlist');
const { assertNoForbiddenKeys } = require('../validation/schemas');

const money = Joi.number().integer().min(0).max(10_000_000_000);
const rooms = Joi.number().integer().min(0).max(20);
const area = Joi.number().min(0).max(100_000);
const amenities = Joi.array().items(Joi.string().valid(...AMENITY_KEYS)).unique().max(AMENITY_KEYS.length);
const text = (max) => Joi.string().trim().min(1).max(max);

const weights = Joi.object({
  price: Joi.number().min(0).max(100).required(),
  location: Joi.number().min(0).max(100).required(),
  size: Joi.number().min(0).max(100).required(),
  bedrooms: Joi.number().min(0).max(100).required(),
  amenities: Joi.number().min(0).max(100).required(),
}).custom((w, helpers) => {
  const total = Object.values(w).reduce((a, b) => a + b, 0);
  return Math.abs(total - 100) < 0.001 ? w : helpers.message(`'weights' must add up to 100 (they add up to ${total})`);
});

const buyShape = {
  locations: Joi.array().items(text(100)).unique().max(10),
  budget_min: money,
  budget_max: money,
  bedrooms_min: rooms,
  bathrooms_min: rooms,
  area_sqm_min: area,
  area_sqm_max: area,
  property_types: Joi.array().items(text(50).lowercase()).unique().max(10),
  listing_type: Joi.string().lowercase().valid('sale', 'rent'),
  must_have: amenities,
  nice_to_have: amenities,
  weights,
};

function checkBuyRules(value, helpers) {
  const v = value;
  if (v.budget_min != null && v.budget_max != null && v.budget_min > v.budget_max) {
    return helpers.message("'budget_min' cannot be higher than 'budget_max'");
  }
  if (v.area_sqm_min != null && v.area_sqm_max != null && v.area_sqm_min > v.area_sqm_max) {
    return helpers.message("'area_sqm_min' cannot be higher than 'area_sqm_max'");
  }
  const both = (v.must_have || []).filter((k) => (v.nice_to_have || []).includes(k));
  if (both.length) return helpers.message(`'${both[0]}' cannot be both a must-have and a nice-to-have`);
  return value;
}

// Fields may be null in a PATCH (= forget that value)
const nullable = (shape) => Object.fromEntries(Object.entries(shape).map(([k, s]) => [k, s.allow(null)]));

const buyPatch = Joi.object(nullable(buyShape)).custom(checkBuyRules);

const sellPatch = Joi.object(
  nullable({
    listing_ids: Joi.array().items(Joi.number().integer().positive()).unique().max(20),
    target_price: money,
    min_acceptable_price: money,
    urgency: Joi.string().valid('immediately', 'within_3_months', 'within_6_months', 'flexible'),
  }),
).custom((v, helpers) =>
  v.target_price != null && v.min_acceptable_price != null && v.min_acceptable_price > v.target_price
    ? helpers.message("'min_acceptable_price' cannot be higher than 'target_price'")
    : v,
);

const alertsPatch = Joi.object(
  nullable({
    enabled: Joi.boolean(),
    channels: Joi.array().items(Joi.string().valid('in_app', 'email', 'push')).unique().min(1).max(3),
    min_match: Joi.number().integer().min(0).max(100),
    frequency: Joi.string().valid('instant', 'daily', 'weekly'),
    max_per_day: Joi.number().integer().min(1).max(20),
  }),
);

const patchSchema = Joi.object({
  buy_preferences: buyPatch.allow(null),
  sell_profile: sellPatch.allow(null),
  alerts: alertsPatch.allow(null),
  inferred: buyPatch.allow(null), // what the system guessed: same shape as buy_preferences
  expected_version: Joi.number().integer().min(0), // optional: reject if someone else saved first
}).min(1);

/** Validate an update. Returns the cleaned patch, or throws HttpError(400). */
function validatePreferencesPatch(input) {
  if (input === null || typeof input !== 'object' || Array.isArray(input)) {
    throw new HttpError(400, 'Preferences update must be an object', 'invalid_input');
  }
  assertNoForbiddenKeys(input);
  const { value, error } = patchSchema.validate(input, { abortEarly: false, convert: true, allowUnknown: false });
  if (error) {
    throw new HttpError(400, 'Invalid preferences', 'invalid_input', error.details.map((d) => d.message.replace(/"/g, "'")));
  }
  return value;
}

const BLOCKS = ['buy_preferences', 'sell_profile', 'alerts', 'inferred'];

module.exports = { validatePreferencesPatch, BLOCKS };
