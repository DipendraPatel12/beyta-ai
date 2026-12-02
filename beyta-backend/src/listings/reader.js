// The only way the tools read listings. Fixed, parameterised queries on the index table.
// The AI supplies values, never SQL. Owner and other internal fields are not in the allowlist.
const { wpDb } = require('../db/wp');
const { indexTable } = require('./config');
const { PUBLIC_COLUMNS, filterOutput } = require('../validation/allowlist');
const { validateToolInput, MAX_LIMIT, MAX_COMPARE } = require('../validation/schemas');
const { buildListingSearch } = require('../validation/query-builder');

const SELECT = PUBLIC_COLUMNS.join(', ');

/** amenities is JSON: MySQL returns an object, MariaDB returns text. Always give callers an object. */
function normalise(row) {
  if (!row) return row;
  let { amenities } = row;
  if (typeof amenities === 'string') {
    try {
      amenities = JSON.parse(amenities);
    } catch {
      amenities = {};
    }
  }
  // DECIMAL columns come back as strings; the scorer needs numbers.
  const num = (v) => (v === null || v === undefined ? null : Number(v));
  return {
    ...row,
    lat: num(row.lat),
    lng: num(row.lng),
    area_sqm: num(row.area_sqm),
    amenities: amenities || {},
  };
}

/** One live listing by id, or null (inactive and unknown ids both return null). */
async function getListing(id) {
  const [rows] = await wpDb.query(
    `SELECT ${SELECT} FROM \`${indexTable}\` WHERE listing_id = ? AND is_active = 1`,
    [Number(id)],
  );
  return normalise(rows[0]) || null;
}

/** Several live listings by id (for comparison). Order follows the input ids. */
async function getListings(ids) {
  const list = [...new Set((ids || []).map(Number).filter(Number.isInteger))].slice(0, MAX_COMPARE);
  if (!list.length) return [];
  const [rows] = await wpDb.query(
    `SELECT ${SELECT} FROM \`${indexTable}\` WHERE listing_id IN (?) AND is_active = 1`,
    [list],
  );
  const byId = new Map(rows.map((r) => [Number(r.listing_id), r]));
  return list.map((id) => byId.get(id)).filter(Boolean).map(normalise);
}

/** Newest live listings, with a hard limit enforced here. */
async function listActive({ limit = 10, offset = 0 } = {}) {
  const [rows] = await wpDb.query(
    `SELECT ${SELECT} FROM \`${indexTable}\` WHERE is_active = 1
      ORDER BY published_at DESC, listing_id DESC LIMIT ? OFFSET ?`,
    [Math.min(Math.max(Number(limit) || 10, 1), MAX_LIMIT), Math.max(Number(offset) || 0, 0)],
  );
  return rows.map(normalise);
}

/**
 * Search live listings with filters from the AI.
 * Validates the input (throws HttpError 400 when it is wrong), builds one fixed parameterised
 * query, and passes the rows through the output filter before returning them.
 */
async function searchListings(input, { mode = 'buy' } = {}) {
  const filters = validateToolInput('property_search', input);
  const { sql, params } = buildListingSearch(filters);
  const [rows] = await wpDb.query(sql, params);
  return filterOutput(rows.map(normalise), mode);
}

module.exports = { getListing, getListings, listActive, searchListings, normalise, PUBLIC_COLUMNS, MAX_LIMIT };
