// Run: npm test
const test = require('node:test');
const assert = require('node:assert/strict');
const { transformListing, yesNo, parsePrice, parseArea, parseLocation } = require('../src/listings/transform');
const cfg = require('../src/listings/config');
const { READ_META_KEYS } = require('../src/listings/indexer');

const post = {
  ID: 40865,
  post_title: 'חגואל, נווה שמיר, בית שמש',
  post_name: 'bet-shemesh-1',
  post_author: 108,
  post_status: 'publish',
  post_date_gmt: '2026-10-13 12:00:00',
  post_modified_gmt: '2026-10-14 08:30:00',
};

test('yes/no values become booleans, anything else is unknown', () => {
  assert.equal(yesNo('yes'), true);
  assert.equal(yesNo('No'), false);
  assert.equal(yesNo(''), null);
  assert.equal(yesNo('maybe'), null);
});

test('missing or zero price is stored as null (no price)', () => {
  assert.equal(parsePrice('4500000'), 4500000);
  assert.equal(parsePrice('2,150,000'), 2150000);
  assert.equal(parsePrice(''), null);
  assert.equal(parsePrice('0'), null);
  assert.equal(parsePrice(undefined), null);
});

test('area is normalised to square metres', () => {
  assert.equal(parseArea('95', 'sqm'), 95);
  assert.equal(parseArea('1000', 'sqft'), 92.9);
  assert.equal(parseArea('', 'sqm'), null);
});

test('location drops the zoom and rejects bad values', () => {
  assert.deepEqual(parseLocation('31.2596,34.7670,14'), { lat: 31.2596, lng: 34.767 });
  assert.deepEqual(parseLocation('not,a,place'), { lat: null, lng: null });
  assert.deepEqual(parseLocation('999,34,1'), { lat: null, lng: null });
  assert.deepEqual(parseLocation(undefined), { lat: null, lng: null });
});

test('a full listing becomes a clean row (Hebrew kept as is)', () => {
  const row = transformListing({
    post,
    meta: {
      REAL_HOMES_property_price: '4500000',
      REAL_HOMES_property_bedrooms: '3',
      REAL_HOMES_property_bathrooms: '2',
      REAL_HOMES_property_size: '95',
      REAL_HOMES_property_size_postfix: 'sqm',
      REAL_HOMES_property_garage: '1',
      REAL_HOMES_property_balconies: '0',
      REAL_HOMES_property_elevator: 'yes',
      REAL_HOMES_property_mamad: 'no',
      REAL_HOMES_property_pool: 'None',
      REAL_HOMES_property_location: '31.7,34.99,14',
    },
    terms: {
      city: { id: 7, name: 'Bet Shemesh' },
      property_type: { id: 131, name: 'Apartment' },
      listing_type: { id: 88, name: 'Sale' },
    },
    thumbnailFile: '2026/10/photo.jpeg',
  });
  assert.equal(row.title, 'חגואל, נווה שמיר, בית שמש');
  assert.equal(row.price, 4500000);
  assert.equal(row.bedrooms, 3);
  assert.equal(row.area_sqm, 95);
  assert.equal(row.listing_type, 'sale');
  assert.equal(row.city, 'Bet Shemesh');
  assert.equal(row.is_active, 1);
  assert.equal(row.url, `${cfg.siteUrl}/property/bet-shemesh-1/`);
  assert.equal(row.thumbnail_url, `${cfg.siteUrl}/wp-content/uploads/2026/10/photo.jpeg`);
  const amenities = JSON.parse(row.amenities);
  assert.equal(amenities.elevator, true);
  assert.equal(amenities.mamad, false);
  assert.equal(amenities.parking, true);
  assert.equal(amenities.balcony, false);
  assert.equal(amenities.pool, false);
});

test('a listing with almost no data still produces a row with nulls', () => {
  const row = transformListing({ post, meta: {} });
  assert.equal(row.price, null);
  assert.equal(row.area_sqm, null);
  assert.equal(row.bedrooms, null);
  assert.equal(row.city, null);
  assert.equal(row.thumbnail_url, null);
  assert.equal(JSON.parse(row.amenities).elevator, null);
});

test('a draft is never active', () => {
  const row = transformListing({ post: { ...post, post_status: 'draft' }, meta: {} });
  assert.equal(row.is_active, 0);
});

test('contact fields are never read from WordPress', () => {
  for (const key of cfg.forbiddenMeta) assert.ok(!READ_META_KEYS.includes(key), `${key} must not be read`);
});
