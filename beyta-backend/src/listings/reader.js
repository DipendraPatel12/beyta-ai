// The only way the tools read listings. Fixed, parameterised queries on the index table.
// The AI supplies values, never SQL. Owner and other internal fields are not in the allowlist.
const { wpDb } = require('../config/db');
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

/**
 * Which listings does this user own? Used to make sure a seller only attaches their own listings.
 * Returns the ids from `ids` that are live and owned by `userId`.
 */
async function ownedListingIds(userId, ids) {
  const list = [...new Set((ids || []).map(Number).filter(Number.isInteger))];
  if (!list.length) return [];
  const [rows] = await wpDb.query(
    `SELECT listing_id FROM \`${indexTable}\` WHERE owner_user_id = ? AND is_active = 1 AND listing_id IN (?)`,
    [Number(userId), list],
  );
  return rows.map((r) => Number(r.listing_id));
}

// City and neighbourhood names that exist in live listings (cached for 5 minutes).
let locationCache = { at: 0, names: new Set() };
async function knownLocations() {
  if (Date.now() - locationCache.at < 5 * 60_000) return locationCache.names;
  const [rows] = await wpDb.query(
    `SELECT city AS name FROM \`${indexTable}\` WHERE is_active = 1 AND city IS NOT NULL
     UNION SELECT neighborhood FROM \`${indexTable}\` WHERE is_active = 1 AND neighborhood IS NOT NULL`,
  );
  locationCache = { at: Date.now(), names: new Set(rows.map((r) => String(r.name).trim().toLowerCase())) };
  return locationCache.names;
}

// Which city is each place in? Map of lower-case place name -> lower-case city, for the scorer.
// A city maps to itself; each piece of a neighbourhood field ("Rova 1, Rova 6") maps to its city.
// Cached for 5 minutes.
let cityMapCache = { at: 0, map: new Map() };
async function locationCityMap() {
  if (Date.now() - cityMapCache.at < 5 * 60_000) return cityMapCache.map;
  const [rows] = await wpDb.query(
    `SELECT DISTINCT city, neighborhood FROM \`${indexTable}\` WHERE is_active = 1 AND city IS NOT NULL`,
  );
  const map = new Map();
  for (const { city, neighborhood } of rows) {
    const c = String(city).trim().toLowerCase();
    map.set(c, c);
    for (const piece of String(neighborhood || '').toLowerCase().split(/[,·|/]/)) {
      const name = piece.trim();
      if (name && !map.has(name)) map.set(name, c);
    }
  }
  cityMapCache = { at: Date.now(), map };
  return map;
}

module.exports = {
  getListing, getListings, listActive, searchListings, ownedListingIds, knownLocations, locationCityMap, normalise,
  PUBLIC_COLUMNS, MAX_LIMIT,
};
