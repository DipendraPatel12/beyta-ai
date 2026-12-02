const test = require('node:test');
const assert = require('node:assert/strict');
const { normalise, PUBLIC_COLUMNS } = require('../src/listings/reader');

test('decimals become numbers and amenities becomes an object', () => {
  const row = normalise({ lat: '31.7024367', lng: '35.0017461', area_sqm: '103.00', amenities: '{"elevator":true}' });
  assert.equal(row.lat, 31.7024367);
  assert.equal(row.area_sqm, 103);
  assert.deepEqual(row.amenities, { elevator: true });
});

test('missing values stay null, bad amenities text becomes an empty object', () => {
  const row = normalise({ lat: null, lng: null, area_sqm: null, amenities: 'not json' });
  assert.equal(row.lat, null);
  assert.equal(row.area_sqm, null);
  assert.deepEqual(row.amenities, {});
});

test('the public column list never includes owner or contact fields', () => {
  for (const c of ['owner_user_id', 'phone', 'email', 'agent']) assert.ok(!PUBLIC_COLUMNS.includes(c), c);
});
