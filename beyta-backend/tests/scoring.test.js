const test = require('node:test');
const assert = require('node:assert/strict');
const { scoreListing, aggregate, rankListings, hardFilters } = require('../src/scoring');
const { DEFAULT_WEIGHTS } = require('../src/preferences/defaults');

const W = DEFAULT_WEIGHTS; // price 30, location 25, size 15, bedrooms 15, amenities 15

// A listing that fits the sample buyer perfectly; tests change one thing at a time.
const listing = (over = {}) => ({
  listing_id: 1, price: 3_000_000, bedrooms: 3, bathrooms: 2, area_sqm: 100, city: 'Tel Aviv', neighborhood: 'Old North',
  property_type: 'Apartment', listing_type: 'sale', amenities: { balcony: true, parking: false, elevator: true },
  published_at: '2026-10-01T00:00:00Z', ...over,
});
const prefs = (over = {}) => ({
  budget_min: 3_000_000, budget_max: 4_500_000, bedrooms_min: 3, area_sqm_min: 80, area_sqm_max: 140,
  locations: ['Old North'], must_have: ['balcony'], nice_to_have: ['parking'], weights: W, ...over,
});
const ctx = { locationCity: new Map([['tel aviv', 'tel aviv'], ['old north', 'tel aviv'], ['bet shemesh', 'bet shemesh']]) };
const score = (l, p, o) => scoreListing(l, p, { context: ctx, ...o });

/* ---------- the arithmetic from the guide (section 1C) ---------- */

test('guide worked example: the breakdown points add up to 96, 89 and 78', () => {
  // The guide lists points per criterion, not the listings. Turning points back into 0..1 scores and
  // running them through our aggregation must reproduce the totals shown there.
  const examples = [
    { name: 'Penthouse, City Center', pts: { price: 28, location: 25, bedrooms: 15, size: 15, amenities: 13 }, match: 96 },
    { name: 'Modern Apartment', pts: { price: 27, location: 20, bedrooms: 15, size: 14, amenities: 13 }, match: 89 },
    { name: 'Apartment near Beach', pts: { price: 24, location: 25, bedrooms: 15, size: 8, amenities: 6 }, match: 78 },
  ];
  for (const e of examples) {
    const parts = Object.keys(W).map((key) => ({ key, weight: W[key], score: e.pts[key] / W[key] }));
    const { total, points } = aggregate(parts);
    assert.equal(Math.round(total), e.match, e.name);
    assert.ok(Math.abs(points.price - e.pts.price) < 1e-9, `${e.name} price points`);
  }
});

test('weights that add up to 100 give exactly sum(weight x score)', () => {
  const { total } = aggregate([
    { key: 'price', weight: 30, score: 1 }, { key: 'location', weight: 25, score: 0.5 },
    { key: 'size', weight: 15, score: 0 }, { key: 'bedrooms', weight: 15, score: 1 }, { key: 'amenities', weight: 15, score: 0.2 },
  ]);
  assert.ok(Math.abs(total - (30 + 12.5 + 0 + 15 + 3)) < 1e-9);
});

/* ---------- a good match ---------- */

test('a listing that fits everything scores 100 with reasons built from real values', () => {
  const r = score(listing(), prefs({ nice_to_have: [] }));
  assert.equal(r.excluded, false);
  assert.equal(r.match, 100);
  assert.ok(r.met.includes('3 bedrooms, as requested'));
  assert.ok(r.met.includes('Within your budget at ₪3,000,000'));
  assert.ok(r.met.includes('In Old North, one of your preferred areas'));
  assert.ok(r.met.includes('Has a balcony'));
  assert.deepEqual(r.missed, []);
});

test('the breakdown points add up to the match', () => {
  const r = score(listing({ price: 4_400_000, area_sqm: 70 }), prefs());
  const sum = Object.values(r.breakdown).reduce((a, b) => a + b, 0);
  assert.ok(Math.abs(sum - r.match) <= 0.5, `${sum} vs ${r.match}`);
  assert.ok(r.match >= 0 && r.match <= 100);
});

/* ---------- price ---------- */

test('price: lower half of the band is 1.0, the top of the band slides to 0.9', () => {
  const p = prefs({ locations: [], bedrooms_min: undefined, area_sqm_min: undefined, area_sqm_max: undefined, must_have: [], nice_to_have: [] });
  assert.equal(score(listing({ price: 3_000_000 }), p).match, 100);
  assert.equal(score(listing({ price: 3_750_000 }), p).match, 100); // exactly the midpoint
  assert.equal(score(listing({ price: 4_500_000 }), p).match, 90); // top of the band
});

test('price: above budget falls to 0 at 15% over, and beyond that the listing is dropped', () => {
  const p = prefs({ locations: [], bedrooms_min: undefined, area_sqm_min: undefined, area_sqm_max: undefined, must_have: [], nice_to_have: [] });
  const over = score(listing({ price: 4_500_000 * 1.075 }), p); // halfway through the 15%
  assert.equal(over.match, 45);
  assert.ok(over.missed[0].includes('above your maximum budget'));
  const gone = score(listing({ price: 4_500_000 * 1.2 }), p);
  assert.equal(gone.excluded, true);
  assert.equal(gone.match, 0);
});

test('price: cheaper than the band is good but not "inside" it', () => {
  const p = prefs({ locations: [], bedrooms_min: undefined, area_sqm_min: undefined, area_sqm_max: undefined, must_have: [], nice_to_have: [] });
  assert.equal(score(listing({ price: 2_000_000 }), p).match, 90);
});

test('price: a listing with no price is not scored on price, and says so', () => {
  const r = score(listing({ price: null }), prefs());
  assert.equal(r.breakdown.price, undefined);
  assert.ok(r.notes.some((n) => /price is not listed/i.test(n)));
  assert.equal(r.excluded, false);
  assert.ok(r.match > 0);
});

/* ---------- bedrooms ---------- */

test('bedrooms: enough or more is 1.0, one short is 0.5, two short is dropped', () => {
  const p = { bedrooms_min: 3, weights: W };
  assert.equal(score(listing({ bedrooms: 3 }), p).match, 100);
  assert.equal(score(listing({ bedrooms: 5 }), p).match, 100);
  const one = score(listing({ bedrooms: 2 }), p);
  assert.equal(one.match, 50);
  assert.ok(one.missed.includes('2 bedrooms, one fewer than the 3 you asked for'));
  assert.equal(score(listing({ bedrooms: 1 }), p).excluded, true);
});

test('bedrooms: unknown count is not scored and is noted', () => {
  const r = score(listing({ bedrooms: null }), { bedrooms_min: 3, budget_max: 4_500_000, weights: W });
  assert.equal(r.breakdown.bedrooms, undefined);
  assert.ok(r.notes.some((n) => /bedrooms is not listed/i.test(n)));
});

/* ---------- size ---------- */

test('size: inside is 1.0, and it falls to 0 at 25% outside the range', () => {
  const p = { area_sqm_min: 80, area_sqm_max: 140, weights: W };
  assert.equal(score(listing({ area_sqm: 100 }), p).match, 100);
  assert.equal(score(listing({ area_sqm: 70 }), p).match, 50); // 12.5% under 80
  assert.equal(score(listing({ area_sqm: 60 }), p).match, 0); // 25% under
  assert.equal(score(listing({ area_sqm: 157.5 }), p).match, 50); // 12.5% over 140
});

/* ---------- amenities ---------- */

test('amenities: must-haves count double', () => {
  // must balcony (2) + nice parking (1): balcony only -> 2/3, parking only -> 1/3 (parking-only fails the must-have)
  const withBalcony = score(listing({ amenities: { balcony: true, parking: false } }), { must_have: ['balcony'], nice_to_have: ['parking'], weights: W });
  assert.equal(withBalcony.match, 67);
  assert.ok(withBalcony.missed.includes('No parking'));
});

test('amenities: a must-have the listing clearly lacks drops the listing', () => {
  const r = score(listing({ amenities: { balcony: false } }), prefs());
  assert.equal(r.excluded, true);
  assert.ok(r.excluded_because[0].includes('must-have'));
});

test('amenities: "not listed" is never claimed as present and does not drop the listing', () => {
  const r = score(listing({ amenities: { balcony: true } }), { must_have: ['balcony'], nice_to_have: ['pool'], weights: W });
  assert.equal(r.excluded, false);
  assert.ok(!r.met.some((m) => /pool/i.test(m)), 'must not praise a pool nobody listed');
  assert.ok(r.missed.includes('A pool not listed'));
});

/* ---------- location ---------- */

test('location: preferred place is 1.0, same city 0.3, another city is dropped', () => {
  const p = { locations: ['Old North'], weights: W };
  assert.equal(score(listing({ neighborhood: 'Old North' }), p).match, 100);
  const same = score(listing({ neighborhood: 'Florentin' }), p);
  assert.equal(same.match, 30);
  assert.ok(same.missed[0].includes('not one of your preferred areas'));
  const other = score(listing({ city: 'Bet Shemesh', neighborhood: 'Nofei' }), p);
  assert.equal(other.excluded, true);
  assert.ok(other.excluded_because[0].includes('outside the areas you chose'));
});

test('location: a preferred place that matches the listing city counts, and neighbourhood lists are split', () => {
  assert.equal(score(listing({ city: 'Bet Shemesh', neighborhood: 'Rova 1, Rova 6 ·' }), { locations: ['Rova 6'], weights: W }).match, 100);
  assert.equal(score(listing({ city: 'Bet Shemesh' }), { locations: ['Bet Shemesh'], weights: W }).match, 100);
});

test('location: unknown place names never drop a listing', () => {
  const r = score(listing(), { locations: ['Atlantis'], weights: W });
  assert.equal(r.excluded, false);
});

/* ---------- other hard filters ---------- */

test('property type and listing type are hard filters; unknown values pass', () => {
  assert.equal(score(listing({ property_type: 'Villa' }), { property_types: ['apartment'], budget_max: 5e6, weights: W }).excluded, true);
  assert.equal(score(listing({ property_type: 'Apartment' }), { property_types: ['apartment'], budget_max: 5e6, weights: W }).excluded, false);
  assert.equal(score(listing({ property_type: null }), { property_types: ['apartment'], budget_max: 5e6, weights: W }).excluded, false);
  assert.equal(score(listing({ listing_type: 'rent' }), { listing_type: 'sale', budget_max: 5e6, weights: W }).excluded, true);
  assert.equal(score(listing({ listing_type: null }), { listing_type: 'sale', budget_max: 5e6, weights: W }).excluded, false);
});

test('hardFilters returns the reasons', () => {
  const f = hardFilters(listing({ bedrooms: 1, price: 9e6 }), prefs(), ctx);
  assert.deepEqual(f.map((x) => x.key).sort(), ['over_budget', 'too_few_bedrooms']);
});

/* ---------- weights, defaults, guesses ---------- */

test('user weights change the result: price-heavy vs location-heavy', () => {
  const l = listing({ price: 4_500_000, neighborhood: 'Florentin' }); // top of budget (0.9), other area (0.3)
  const base = { budget_min: 3e6, budget_max: 4.5e6, locations: ['Old North'] };
  const priceHeavy = score(l, { ...base, weights: { price: 80, location: 5, size: 5, bedrooms: 5, amenities: 5 } }).match;
  const locationHeavy = score(l, { ...base, weights: { price: 5, location: 80, size: 5, bedrooms: 5, amenities: 5 } }).match;
  assert.ok(priceHeavy > locationHeavy, `${priceHeavy} should beat ${locationHeavy}`);
});

test('criteria the user never mentioned are left out, not scored as zero', () => {
  const r = score(listing(), { budget_min: 3e6, budget_max: 4.5e6, weights: W });
  assert.deepEqual(Object.keys(r.breakdown), ['price']);
  assert.equal(r.match, 100);
});

test('with no preferences at all there is no percentage', () => {
  const r = score(listing(), { weights: W });
  assert.equal(r.scored, false);
  assert.equal(r.match, null);
});

test('guessed preferences count for less than what the user said', () => {
  const base = { budget_min: 3e6, budget_max: 4.5e6, bedrooms_min: 3, weights: W };
  const l = listing({ bedrooms: 2 }); // price fits (1.0), bedrooms one short (0.5)
  const said = score(l, base, { sources: { budget_max: 'explicit', bedrooms_min: 'explicit' } }).match;
  const guessed = score(l, base, { sources: { budget_max: 'explicit', bedrooms_min: 'inferred' } }).match;
  assert.ok(guessed > said, 'a guessed bedroom wish should hurt less than a stated one');
});

/* ---------- ranking ---------- */

test('ranking: best match first, ties go to the newer listing, dropped ones are separate', () => {
  const list = [
    listing({ listing_id: 1, price: 4_400_000, published_at: '2026-10-01T00:00:00Z' }),
    listing({ listing_id: 2, price: 3_000_000, published_at: '2026-09-01T00:00:00Z' }),
    listing({ listing_id: 3, price: 3_000_000, published_at: '2026-10-05T00:00:00Z' }),
    listing({ listing_id: 4, price: 9_000_000 }),
  ];
  const { ranked, excluded, scored } = rankListings(list, prefs({ nice_to_have: [] }), { context: ctx });
  assert.equal(scored, true);
  assert.deepEqual(ranked.map((r) => r.listing_id), [3, 2, 1]); // 3 and 2 tie at 100: newer first
  assert.equal(ranked[0].label, 'Best Match');
  assert.equal(ranked[1].label, null);
  assert.deepEqual(ranked.map((r) => r.rank), [1, 2, 3]);
  assert.deepEqual(excluded.map((r) => r.listing_id), [4]);
});

test('ranking with nothing to compare against falls back to newest first, no "Best Match"', () => {
  const { ranked, scored } = rankListings(
    [listing({ listing_id: 1, published_at: '2026-01-01' }), listing({ listing_id: 2, published_at: '2026-06-01' })],
    { weights: W },
  );
  assert.equal(scored, false);
  assert.deepEqual(ranked.map((r) => r.listing_id), [2, 1]);
  assert.equal(ranked[0].label, null);
});

/* ---------- it is pure ---------- */

test('same input gives the same output, and inputs are not changed', () => {
  const l = listing();
  const p = prefs();
  const lCopy = JSON.stringify(l);
  const pCopy = JSON.stringify(p);
  const a = score(l, p);
  const b = score(l, p);
  assert.deepEqual(a, b);
  assert.equal(JSON.stringify(l), lCopy);
  assert.equal(JSON.stringify(p), pCopy);
});

test('every sentence comes from the data: money and numbers match the listing', () => {
  const r = score(listing({ price: 4_400_000, bedrooms: 4, area_sqm: 95.5 }), prefs());
  const text = [...r.met, ...r.missed].join(' | ');
  assert.match(text, /₪4,400,000/);
  assert.match(text, /4 bedrooms, more than the 3 you asked for/);
  assert.match(text, /95\.5 m², inside your size range/);
});
