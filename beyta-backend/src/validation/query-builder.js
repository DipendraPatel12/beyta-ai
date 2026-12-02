// Turns validated filters into ONE fixed, parameterised SQL statement.
// Values always travel as parameters (?). The only strings placed inside the SQL text are the
// table name, the allowlisted column list, a fixed ORDER BY choice, and amenity keys that were
// checked against AMENITY_KEYS. Nothing from the AI or a user is ever concatenated into SQL.
const { indexTable } = require('../listings/config');
const { PUBLIC_COLUMNS, AMENITY_KEYS } = require('./allowlist');

const SELECT = PUBLIC_COLUMNS.join(', ');

const ORDER_BY = {
  newest: 'published_at DESC, listing_id DESC',
  price_asc: 'price IS NULL, price ASC, listing_id DESC',
  price_desc: 'price IS NULL, price DESC, listing_id DESC',
  area_desc: 'area_sqm IS NULL, area_sqm DESC, listing_id DESC',
};

const AMENITY_SET = new Set(AMENITY_KEYS);

/**
 * @param {object} f  filters already cleaned by validateToolInput('property_search', ...)
 * @returns {{ sql: string, params: any[] }}
 * Note: a price or area filter excludes listings that have no price or area (NULL never matches).
 */
function buildListingSearch(f) {
  const where = ['is_active = 1'];
  const params = [];

  const eq = (column, value) => {
    where.push(`${column} = ?`);
    params.push(value);
  };
  const gte = (column, value) => {
    where.push(`${column} >= ?`);
    params.push(value);
  };
  const lte = (column, value) => {
    where.push(`${column} <= ?`);
    params.push(value);
  };
  const has = (v) => v !== undefined && v !== null;

  if (has(f.listing_type)) eq('listing_type', f.listing_type);
  if (has(f.city_id)) eq('city_id', f.city_id);
  if (has(f.city)) eq('city', f.city);
  if (has(f.property_type_id)) eq('property_type_id', f.property_type_id);
  if (has(f.bedrooms_min)) gte('bedrooms', f.bedrooms_min);
  if (has(f.bedrooms_max)) lte('bedrooms', f.bedrooms_max);
  if (has(f.bathrooms_min)) gte('bathrooms', f.bathrooms_min);
  if (has(f.price_min)) gte('price', f.price_min);
  if (has(f.price_max)) lte('price', f.price_max);
  if (has(f.area_sqm_min)) gte('area_sqm', f.area_sqm_min);
  if (has(f.area_sqm_max)) lte('area_sqm', f.area_sqm_max);

  for (const key of f.must_have || []) {
    if (!AMENITY_SET.has(key)) throw new Error(`Amenity "${key}" is not allowed`); // defence in depth
    // Portable across MySQL and MariaDB: compare the unquoted JSON value with the text 'true'.
    where.push(`JSON_UNQUOTE(JSON_EXTRACT(amenities, '$.${key}')) = 'true'`);
  }

  const order = ORDER_BY[f.sort] || ORDER_BY.newest;
  params.push(f.limit, f.offset);

  return {
    sql: `SELECT ${SELECT} FROM \`${indexTable}\` WHERE ${where.join(' AND ')} ORDER BY ${order} LIMIT ? OFFSET ?`,
    params,
  };
}

module.exports = { buildListingSearch, ORDER_BY };
