// What the AI may SEE. Anything not listed here never leaves the backend.
// New columns are hidden by default until someone adds them to PUBLIC_COLUMNS on purpose.
const cfg = require('../listings/config');

// Columns of wp_beyta_newone_listings_index that tools may return (owner and contact data excluded).
const PUBLIC_COLUMNS = [
  'listing_id', 'url', 'title', 'listing_type', 'property_type_id', 'property_type',
  'city_id', 'city', 'neighborhood', 'address', 'lat', 'lng', 'price', 'currency',
  'bedrooms', 'bathrooms', 'balconies', 'parking', 'storage', 'area_sqm',
  'floor_number', 'year_built', 'property_condition', 'furnished', 'amenities',
  'thumbnail_url', 'published_at', 'updated_at',
];

// Amenity flags the AI may filter on (must match the keys written by listings/transform.js).
const AMENITY_KEYS = [...Object.keys(cfg.yesNoAmenities), 'balcony', 'parking', 'storage', 'pool'];

// Fields the AI must never receive, whatever it asks for. Checked on every key, at any depth.
const DENY_KEY_PATTERN =
  /(phone|mobile|whatsapp|e-?mail|passw|pass_?hash|token|secret|api_?key|owner|agent|agency|contact|kyc|payment|card_?number|iban|ssn|user_?id|nonce)/i;

// Per-mode output fields. Sell mode will get its own list in the sell-mode module.
const OUTPUT_FIELDS = {
  buy: PUBLIC_COLUMNS,
  sell: PUBLIC_COLUMNS,
};

function isPlainObject(v) {
  return v !== null && typeof v === 'object' && !Array.isArray(v) && !(v instanceof Date);
}

/** Remove any key that matches the denylist, at every depth. */
function stripDenied(value) {
  if (Array.isArray(value)) return value.map(stripDenied);
  if (!isPlainObject(value)) return value;
  const out = {};
  for (const [key, val] of Object.entries(value)) {
    if (DENY_KEY_PATTERN.test(key)) continue;
    out[key] = stripDenied(val);
  }
  return out;
}

/**
 * Output filter: keep only allowlisted fields, then drop anything on the denylist.
 * Works on one object or an array of objects.
 */
function filterOutput(value, mode = 'buy') {
  const allowed = new Set(OUTPUT_FIELDS[mode] || OUTPUT_FIELDS.buy);
  if (Array.isArray(value)) return value.map((v) => filterOutput(v, mode));
  if (!isPlainObject(value)) return value;
  const picked = {};
  for (const [key, val] of Object.entries(value)) {
    if (allowed.has(key)) picked[key] = val;
  }
  return stripDenied(picked);
}

module.exports = { PUBLIC_COLUMNS, AMENITY_KEYS, DENY_KEY_PATTERN, OUTPUT_FIELDS, filterOutput, stripDenied };
