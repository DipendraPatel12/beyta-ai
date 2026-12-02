// Rules and merge logic only (no database).
const test = require('node:test');
const assert = require('node:assert/strict');
const { validatePreferencesPatch } = require('../src/preferences/schemas');
const { applyPatch, effective } = require('../src/preferences/merge');
const { DEFAULT_WEIGHTS, DEFAULT_ALERTS } = require('../src/preferences/defaults');

const bad = (input, code) =>
  assert.throws(() => validatePreferencesPatch(input), (e) => e.statusCode === 400 && (!code || e.code === code));

/* ---------- validation ---------- */

test('a normal update is accepted and cleaned', () => {
  const v = validatePreferencesPatch({
    buy_preferences: {
      locations: [' Tel Aviv '], budget_min: '3000000', budget_max: 4500000, bedrooms_min: 3,
      property_types: ['Apartment'], must_have: ['balcony'], nice_to_have: ['parking'],
    },
  });
  assert.deepEqual(v.buy_preferences.locations, ['Tel Aviv']);
  assert.equal(v.buy_preferences.budget_min, 3000000);
  assert.deepEqual(v.buy_preferences.property_types, ['apartment']);
});

test('weights must add up to 100 and include all five criteria', () => {
  const ok = { price: 30, location: 25, size: 15, bedrooms: 15, amenities: 15 };
  assert.deepEqual(validatePreferencesPatch({ buy_preferences: { weights: ok } }).buy_preferences.weights, ok);
  bad({ buy_preferences: { weights: { ...ok, price: 40 } } });
  bad({ buy_preferences: { weights: { price: 100 } } });
  bad({ buy_preferences: { weights: { ...ok, price: -5, location: 55 } } });
});

test('ranges must make sense', () => {
  bad({ buy_preferences: { budget_min: 5000000, budget_max: 1000000 } });
  bad({ buy_preferences: { area_sqm_min: 200, area_sqm_max: 50 } });
  bad({ sell_profile: { target_price: 3000000, min_acceptable_price: 3500000 } });
  bad({ buy_preferences: { bedrooms_min: -1 } });
  bad({ buy_preferences: { bedrooms_min: 99 } });
});

test('an amenity cannot be both a must-have and a nice-to-have, and must be a known one', () => {
  bad({ buy_preferences: { must_have: ['elevator'], nice_to_have: ['elevator'] } });
  bad({ buy_preferences: { must_have: ['jacuzzi'] } });
});

test('unknown fields, wrong types and forbidden keys are rejected', () => {
  bad({ buy_preferences: { favourite_colour: 'blue' } });
  bad({ buy_preferences: { budget_max: 'a lot' } });
  bad({ alerts: { channels: ['carrier_pigeon'] } });
  bad({ alerts: { min_match: 150 } });
  bad({ sell_profile: { urgency: 'whenever' } });
  bad({ nonsense: {} });
  bad({});
  bad('hello');
  for (const key of ['user_id', 'userId', 'sql', 'table']) bad({ [key]: 1 }, 'forbidden_field');
  bad({ buy_preferences: { user_id: 5 } }, 'forbidden_field');
});

test('null is allowed to forget a value or reset a block', () => {
  const v = validatePreferencesPatch({ buy_preferences: { budget_max: null }, alerts: null });
  assert.equal(v.buy_preferences.budget_max, null);
  assert.equal(v.alerts, null);
});

/* ---------- merge ---------- */

test('only the fields in the update change; others are kept', () => {
  const { next, changes } = applyPatch(
    { buy_preferences: { budget_max: 4000000, bedrooms_min: 3 } },
    { buy_preferences: { budget_max: 4500000 } },
  );
  assert.deepEqual(next.buy_preferences, { budget_max: 4500000, bedrooms_min: 3 });
  assert.deepEqual(changes, { buy_preferences: { budget_max: { from: 4000000, to: 4500000 } } });
});

test('an update that changes nothing reports no changes', () => {
  const { changes } = applyPatch({ buy_preferences: { budget_max: 4000000 } }, { buy_preferences: { budget_max: 4000000 } });
  assert.deepEqual(changes, {});
});

test('arrays are replaced, not merged', () => {
  const { next } = applyPatch({ buy_preferences: { locations: ['A', 'B'] } }, { buy_preferences: { locations: ['C'] } });
  assert.deepEqual(next.buy_preferences.locations, ['C']);
});

test('null forgets a field, and a block that becomes empty is cleared', () => {
  const a = applyPatch({ buy_preferences: { budget_max: 1, bedrooms_min: 2 } }, { buy_preferences: { budget_max: null } });
  assert.deepEqual(a.next.buy_preferences, { bedrooms_min: 2 });
  const b = applyPatch({ buy_preferences: { budget_max: 1 } }, { buy_preferences: { budget_max: null } });
  assert.equal(b.next.buy_preferences, null);
});

test('null on a block resets it and keeps the old value in the change log', () => {
  const { next, changes } = applyPatch({ alerts: { enabled: true } }, { alerts: null });
  assert.equal(next.alerts, null);
  assert.deepEqual(changes.alerts['*'].from, { enabled: true });
});

test('resetting a block that is already empty changes nothing', () => {
  assert.deepEqual(applyPatch({}, { alerts: null }).changes, {});
});

/* ---------- effective record (what the scorer uses) ---------- */

test('defaults fill in weights and alerts the user never set', () => {
  const e = effective({});
  assert.deepEqual(e.buy_preferences.weights, DEFAULT_WEIGHTS);
  assert.deepEqual(e.alerts, DEFAULT_ALERTS);
  assert.equal(e.alerts.enabled, false, 'alerts are opt-in');
});

test('what the user said beats what the system guessed, and sources are reported', () => {
  const e = effective({
    buy_preferences: { budget_max: 4500000 },
    inferred: { budget_max: 3000000, bedrooms_min: 3 },
  });
  assert.equal(e.buy_preferences.budget_max, 4500000);
  assert.equal(e.buy_preferences.bedrooms_min, 3);
  assert.equal(e.sources.budget_max, 'explicit');
  assert.equal(e.sources.bedrooms_min, 'inferred');
});

test('a user-set weight replaces the default as a whole set', () => {
  const w = { price: 50, location: 20, size: 10, bedrooms: 10, amenities: 10 };
  assert.deepEqual(effective({ buy_preferences: { weights: w } }).buy_preferences.weights, w);
});
