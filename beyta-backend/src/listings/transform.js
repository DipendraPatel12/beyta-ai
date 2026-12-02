// Pure functions: turn one WordPress listing (post + meta + terms) into one index row.
// No database access here, so it is easy to test.
const cfg = require('./config');

const empty = (v) => v === undefined || v === null || String(v).trim() === '';

function toInt(v) {
  if (empty(v)) return null;
  const n = parseInt(String(v).replace(/[^\d-]/g, ''), 10);
  return Number.isFinite(n) ? n : null;
}

function toNumber(v) {
  if (empty(v)) return null;
  const n = parseFloat(String(v).replace(/,/g, ''));
  return Number.isFinite(n) ? n : null;
}

/** "yes" -> true, "no" -> false, anything else -> null (unknown). */
function yesNo(v) {
  if (empty(v)) return null;
  const s = String(v).trim().toLowerCase();
  if (['yes', 'y', '1', 'true'].includes(s)) return true;
  if (['no', 'n', '0', 'false'].includes(s)) return false;
  return null;
}

/** Price: missing, 0 or non-numeric means "no price" (POA), stored as NULL. */
function parsePrice(v) {
  const n = toInt(v);
  return n && n > 0 ? n : null;
}

/** Size in square metres. Converts sq ft if the unit says so. */
function parseArea(value, unit) {
  const n = toNumber(value);
  if (n === null || n <= 0) return null;
  const u = String(unit || '').toLowerCase();
  const sqm = /ft|feet|foot/.test(u) ? n * cfg.sqftToSqm : n;
  return Math.round(sqm * 100) / 100;
}

/** "31.25,34.76,14" -> { lat, lng } (zoom is ignored). */
function parseLocation(v) {
  if (empty(v)) return { lat: null, lng: null };
  const [lat, lng] = String(v).split(',').map((x) => parseFloat(x));
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
    return { lat: null, lng: null };
  }
  return { lat, lng };
}

function buildAmenities(meta, parking, balconies, storage) {
  const out = {};
  for (const [name, key] of Object.entries(cfg.yesNoAmenities)) out[name] = yesNo(meta[key]);
  // Counts become simple flags so the scorer can ask "does it have a balcony?"
  out.balcony = balconies === null ? null : balconies > 0;
  out.parking = parking === null ? null : parking > 0;
  out.storage = storage === null ? null : storage > 0;
  const pool = meta[cfg.poolMeta];
  out.pool = empty(pool) ? null : String(pool).trim().toLowerCase() !== 'none';
  return out;
}

const text = (v, max) => (empty(v) ? null : String(v).trim().slice(0, max));
const toDate = (v) => (v && !String(v).startsWith('0000') ? v : null);

/**
 * @param {object} input
 *   post  { ID, post_title, post_name, post_author, post_status, post_date_gmt, post_modified_gmt }
 *   meta  { [meta_key]: value }
 *   terms { listing_type?, property_type?, city? } each { id, name } | undefined
 *   thumbnailFile  relative uploads path (e.g. "2026/10/photo.jpeg") or undefined
 */
function transformListing({ post, meta, terms = {}, thumbnailFile }) {
  const m = cfg.meta;
  const { lat, lng } = parseLocation(meta[m.location]);
  const parking = toInt(meta[m.parking]);
  const balconies = toInt(meta[m.balconies]);
  const storage = toInt(meta[m.storage]);

  return {
    listing_id: Number(post.ID),
    url: `${cfg.siteUrl}/${cfg.propertyUrlBase}/${post.post_name}/`,
    slug: post.post_name,
    title: String(post.post_title || '').trim().slice(0, 400),
    listing_type: terms.listing_type ? terms.listing_type.name.toLowerCase() : null,
    status: post.post_status,
    is_active: cfg.liveStatuses.includes(post.post_status) ? 1 : 0,
    property_type_id: terms.property_type ? terms.property_type.id : null,
    property_type: terms.property_type ? terms.property_type.name : null,
    city_id: terms.city ? terms.city.id : null,
    city: terms.city ? terms.city.name : null,
    neighborhood: text(meta[m.neighborhood], 200),
    address: text(meta[m.address], 400),
    lat,
    lng,
    price: parsePrice(meta[m.price]),
    currency: cfg.currency,
    bedrooms: toInt(meta[m.bedrooms]),
    bathrooms: toInt(meta[m.bathrooms]),
    balconies,
    parking,
    storage,
    area_sqm: parseArea(meta[m.size], meta[m.sizeUnit]),
    lot_size_sqm: parseArea(meta[m.lotSize], 'sqm'),
    outdoor_size_sqm: parseArea(meta[m.outdoorSize], 'sqm'),
    floor_number: toInt(meta[m.floor]),
    year_built: toInt(meta[m.yearBuilt]),
    property_condition: text(meta[m.condition], 60),
    furnished: text(meta[m.furnished], 40),
    amenities: JSON.stringify(buildAmenities(meta, parking, balconies, storage)),
    thumbnail_url: thumbnailFile ? `${cfg.siteUrl}/${cfg.uploadsPath}/${thumbnailFile}` : null,
    owner_user_id: toInt(post.post_author),
    published_at: toDate(post.post_date_gmt),
    updated_at: toDate(post.post_modified_gmt),
  };
}

module.exports = { transformListing, yesNo, parsePrice, parseArea, parseLocation, toInt };
