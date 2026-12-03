// Scores the real listings in the local database (needs the index from module 1).
const test = require('node:test');
const assert = require('node:assert/strict');
const { listActive, locationCityMap } = require('../src/listings/reader');
const { rankListings, scoreListing } = require('../src/scoring');
const { wpDb } = require('../src/config/db');

test.after(() => wpDb.end());

const prefs = {
  locations: ['Bet Shemesh'], budget_max: 3_000_000, bedrooms_min: 3, area_sqm_min: 80, must_have: ['elevator'], nice_to_have: ['parking'],
  weights: { price: 30, location: 25, size: 15, bedrooms: 15, amenities: 15 },
};

async function run() {
  const [listings, locationCity] = await Promise.all([listActive({ limit: 50 }), locationCityMap()]);
  return { listings, result: rankListings(listings, prefs, { context: { locationCity } }) };
}

test('every real listing is either ranked or excluded with a reason', async () => {
  const { listings, result } = await run();
  assert.equal(result.ranked.length + result.excluded.length, listings.length);
  for (const e of result.excluded) assert.ok(e.score.excluded_because.length > 0, `listing ${e.listing_id} has no reason`);
});

test('the ranking is sorted and every percentage is between 0 and 100', async () => {
  const { result } = await run();
  assert.ok(result.ranked.length > 0, 'expected some Bet Shemesh matches');
  for (let i = 0; i < result.ranked.length; i += 1) {
    const m = result.ranked[i].score.match;
    assert.ok(m >= 0 && m <= 100);
    if (i > 0) assert.ok(m <= result.ranked[i - 1].score.match, 'matches must not go up the list');
  }
  assert.equal(result.ranked[0].label, 'Best Match');
});

test('listings in another city are dropped when the user chose Bet Shemesh', async () => {
  const { result } = await run();
  assert.ok(result.ranked.every((l) => l.city === 'Bet Shemesh'));
  assert.ok(result.excluded.some((l) => l.city === 'Tel Aviv'), 'Tel Aviv listings should be excluded');
});

test('the explanation never claims something the listing does not have', async () => {
  const { result } = await run();
  for (const l of result.ranked) {
    const { met, missed } = l.score;
    if (met.includes('Has an elevator')) assert.equal(l.amenities.elevator, true, `listing ${l.listing_id}`);
    if (met.includes('Has parking')) assert.equal(l.amenities.parking, true, `listing ${l.listing_id}`);
    const bed = met.find((t) => /bedrooms?, /.test(t));
    if (bed) assert.ok(bed.startsWith(`${l.bedrooms} bedroom`), `listing ${l.listing_id}: "${bed}" vs ${l.bedrooms}`);
    const price = met.find((t) => t.startsWith('Within your budget'));
    if (price) assert.ok(l.price !== null && l.price <= prefs.budget_max, `listing ${l.listing_id}`);
    if (l.price === null) assert.ok(l.score.notes.some((n) => /price is not listed/i.test(n)), `listing ${l.listing_id} should note the missing price`);
    assert.ok(Array.isArray(missed));
  }
});

test('scoring the same listings twice gives identical results', async () => {
  const a = await run();
  const b = await run();
  assert.deepEqual(a.result, b.result);
});

test('one listing scores the same alone as it does inside a ranking (chat, compare and alerts agree)', async () => {
  const { listings, result } = await run();
  const locationCity = await locationCityMap();
  for (const l of result.ranked.slice(0, 5)) {
    const original = listings.find((x) => x.listing_id === l.listing_id);
    assert.deepEqual(scoreListing(original, prefs, { context: { locationCity } }), l.score);
  }
});
