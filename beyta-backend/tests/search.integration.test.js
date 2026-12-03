// Runs against the real local database (needs the index from module 1: npm run index:listings).
const test = require('node:test');
const assert = require('node:assert/strict');
const { searchListings } = require('../src/listings/reader');
const { wpDb } = require('../src/config/db');

test.after(() => wpDb.end());

test('search with no filters returns up to the default limit of active listings', async () => {
  const rows = await searchListings({});
  assert.ok(rows.length > 0 && rows.length <= 5);
});

test('filters are applied exactly', async () => {
  const rows = await searchListings({ bedrooms_min: 3, price_max: 3000000, city: 'Bet Shemesh', limit: 50 });
  assert.ok(rows.length > 0, 'expected some Bet Shemesh listings');
  for (const r of rows) {
    assert.ok(r.bedrooms >= 3);
    assert.ok(r.price !== null && r.price <= 3000000);
    assert.equal(r.city, 'Bet Shemesh');
  }
});

test('a price filter never returns listings that have no price', async () => {
  const rows = await searchListings({ price_min: 1, limit: 50 });
  assert.ok(rows.every((r) => r.price !== null));
});

test('amenity filter uses the stored flags', async () => {
  const rows = await searchListings({ must_have: ['elevator'], limit: 50 });
  for (const r of rows) assert.equal(r.amenities.elevator, true);
});

test('sorting by price puts the cheapest first', async () => {
  const rows = await searchListings({ sort: 'price_asc', price_min: 1, limit: 20 });
  for (let i = 1; i < rows.length; i += 1) assert.ok(rows[i].price >= rows[i - 1].price);
});

test('results never include owner or contact fields', async () => {
  const rows = await searchListings({ limit: 50 });
  for (const r of rows) {
    for (const bad of ['owner_user_id', 'phone', 'email', 'slug', 'status', 'is_active']) {
      assert.ok(!(bad in r), `${bad} must not be returned`);
    }
  }
});

test('an injection attempt in a value is harmless', async () => {
  const rows = await searchListings({ city: "x'; DROP TABLE wp_beyta_newone_listings_index; --" });
  assert.deepEqual(rows, []);
  const after = await searchListings({});
  assert.ok(after.length > 0, 'the table is still there');
});

test('invalid input throws before any query runs', async () => {
  await assert.rejects(() => searchListings({ limit: 9999 }), (e) => e.statusCode === 400);
  await assert.rejects(() => searchListings({ user_id: 7 }), (e) => e.code === 'forbidden_field');
});
