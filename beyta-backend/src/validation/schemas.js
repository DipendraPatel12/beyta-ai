// Exactly what each tool accepts. Unknown keys are rejected, values are typed and bounded.
// The AI supplies VALUES only: never table names, column names, SQL, or a user id.
const Joi = require('joi');
const { HttpError } = require('../utils/http-error');
const { AMENITY_KEYS } = require('./allowlist');

const MAX_LIMIT = 50;
const MAX_COMPARE = 5;

// If the model (or a user, through the model) tries to smuggle any of these in, reject loudly.
const FORBIDDEN_KEYS = /^(user_?id|owner_?id|session_?id|table|table_?name|sql|query|where|order_?by|group_?by|columns?|select|from|join|limit_?raw|raw)$/i;

const id = Joi.number().integer().positive().max(Number.MAX_SAFE_INTEGER);
const count = Joi.number().integer().min(0).max(20);
const money = Joi.number().integer().min(0).max(10_000_000_000);
const area = Joi.number().min(0).max(100_000);

const schemas = {
  property_search: Joi.object({
    listing_type: Joi.string().lowercase().valid('sale', 'rent', 'buy'),
    city_id: id,
    city: Joi.string().trim().min(1).max(100),
    property_type_id: id,
    bedrooms_min: count,
    bedrooms_max: count,
    bathrooms_min: count,
    price_min: money,
    price_max: money,
    area_sqm_min: area,
    area_sqm_max: area,
    must_have: Joi.array().items(Joi.string().valid(...AMENITY_KEYS)).unique().max(10),
    sort: Joi.string().valid('newest', 'price_asc', 'price_desc', 'area_desc').default('newest'),
    limit: Joi.number().integer().min(1).max(MAX_LIMIT).default(5),
    offset: Joi.number().integer().min(0).max(1000).default(0),
  }).custom((value, helpers) => {
    // A range only makes sense when min <= max. Checked here because either end may be missing.
    for (const [lo, hi] of [['bedrooms_min', 'bedrooms_max'], ['price_min', 'price_max'], ['area_sqm_min', 'area_sqm_max']]) {
      if (value[lo] !== undefined && value[hi] !== undefined && value[lo] > value[hi]) {
        return helpers.message(`'${hi}' must be greater than or equal to '${lo}'`);
      }
    }
    return value;
  }),

  listing_details: Joi.object({
    listing_id: id.required(),
  }),

  compare_listings: Joi.object({
    listing_ids: Joi.array().items(id).unique().min(2).max(MAX_COMPARE).required(),
    mode: Joi.string().valid('buy', 'sell').default('buy'),
  }),
};

/** Walk the whole input and fail if a forbidden key appears anywhere. */
function assertNoForbiddenKeys(value, path = '') {
  if (Array.isArray(value)) {
    value.forEach((v, i) => assertNoForbiddenKeys(v, `${path}[${i}]`));
    return;
  }
  if (value === null || typeof value !== 'object') return;
  for (const [key, val] of Object.entries(value)) {
    if (FORBIDDEN_KEYS.test(key)) {
      throw new HttpError(400, `Field "${path}${key}" is not allowed`, 'forbidden_field');
    }
    assertNoForbiddenKeys(val, `${path}${key}.`);
  }
}

/**
 * Validate and clean the input of one tool.
 * Returns the cleaned value (types converted, defaults filled in) or throws HttpError(400).
 */
function validateToolInput(tool, input) {
  const schema = schemas[tool];
  if (!schema) throw new HttpError(400, `Unknown tool "${tool}"`, 'unknown_tool');
  if (input === null || typeof input !== 'object' || Array.isArray(input)) {
    throw new HttpError(400, 'Tool input must be an object', 'invalid_input');
  }
  assertNoForbiddenKeys(input);

  const { value, error } = schema.validate(input, { abortEarly: false, convert: true, allowUnknown: false });
  if (error) {
    throw new HttpError(
      400,
      'Invalid tool input',
      'invalid_input',
      error.details.map((d) => d.message.replace(/"/g, "'")),
    );
  }
  return value;
}

module.exports = { validateToolInput, assertNoForbiddenKeys, schemas, MAX_LIMIT, MAX_COMPARE, FORBIDDEN_KEYS };
