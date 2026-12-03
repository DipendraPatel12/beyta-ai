// Runs against the real local database and the real HTTP routes.
// It uses throw-away user ids starting at 990,000,000 (no real user has one). The app account cannot
// delete rows, so clean up afterwards with an admin account:
//   DELETE FROM wp_beyta_newone_user_preferences_history WHERE user_id >= 990000000;
//   DELETE FROM wp_beyta_newone_user_preferences          WHERE user_id >= 990000000;
const test = require('node:test');
const assert = require('node:assert/strict');
const { start, stop, call, testUserId } = require('./helpers/signed-call');
const service = require('../src/preferences/service');
const { ownedListingIds } = require('../src/listings/reader');
const { wpDb, wpDbApp } = require('../src/config/db');

test.before(start);
test.after(async () => {
  await stop();
  await Promise.all([wpDb.end(), wpDbApp.end()]);
});

const get = (userId) => call('/api/preferences', { userId });
const patch = (userId, body) => call('/api/preferences', { userId, method: 'PATCH', body });

test('a user with nothing saved gets an empty record with defaults', async () => {
  const u = testUserId();
  const { status, json } = await get(u);
  assert.equal(status, 200);
  assert.equal(json.preferences.user_id, u);
  assert.equal(json.preferences.version, 0);
  assert.deepEqual(json.preferences.buy_preferences, {});
  assert.equal(json.preferences.effective.buy_preferences.weights.price, 30);
  assert.equal(json.preferences.effective.alerts.enabled, false);
});

test('saving, reading back, and the version moving only when something changes', async () => {
  const u = testUserId();
  const first = await patch(u, { buy_preferences: { budget_min: 3000000, budget_max: 4500000, bedrooms_min: 3, must_have: ['balcony'] } });
  assert.equal(first.status, 200);
  assert.equal(first.json.changed, true);
  assert.equal(first.json.preferences.version, 1);

  const read = await get(u);
  assert.equal(read.json.preferences.buy_preferences.budget_max, 4500000);
  assert.deepEqual(read.json.preferences.buy_preferences.must_have, ['balcony']);

  const same = await patch(u, { buy_preferences: { budget_max: 4500000 } });
  assert.equal(same.json.changed, false);
  assert.equal(same.json.preferences.version, 1, 'no change, no new version');

  const second = await patch(u, { buy_preferences: { budget_max: 5000000 } });
  assert.equal(second.json.preferences.version, 2);
  assert.equal(second.json.preferences.buy_preferences.bedrooms_min, 3, 'other fields are kept');
});

test('history records who changed what, newest first', async () => {
  const u = testUserId();
  await patch(u, { buy_preferences: { budget_max: 4000000 } });
  await patch(u, { buy_preferences: { budget_max: 4500000 } });
  const { json } = await call('/api/preferences/history', { userId: u });
  assert.equal(json.history.length, 2);
  assert.equal(json.history[0].version, 2);
  assert.equal(json.history[0].source, 'screen');
  assert.deepEqual(json.history[0].changes.buy_preferences.budget_max, { from: 4000000, to: 4500000 });
});

test('forgetting a value and resetting a block', async () => {
  const u = testUserId();
  await patch(u, { buy_preferences: { budget_max: 4000000, bedrooms_min: 2 }, alerts: { enabled: true } });
  const forgot = await patch(u, { buy_preferences: { budget_max: null } });
  assert.equal('budget_max' in forgot.json.preferences.buy_preferences, false);
  assert.equal(forgot.json.preferences.buy_preferences.bedrooms_min, 2);

  const reset = await call('/api/preferences/alerts', { userId: u, method: 'DELETE' });
  assert.equal(reset.status, 200);
  assert.deepEqual(reset.json.preferences.alerts, {});
  assert.equal((await call('/api/preferences/nonsense', { userId: u, method: 'DELETE' })).status, 400);
});

test('bad input is rejected with a clear message and nothing is saved', async () => {
  const u = testUserId();
  const r = await patch(u, { buy_preferences: { weights: { price: 90, location: 25, size: 15, bedrooms: 15, amenities: 15 } } });
  assert.equal(r.status, 400);
  assert.equal(r.json.code, 'invalid_input');
  assert.match(r.json.details.join(' '), /add up to 100/);
  assert.equal((await get(u)).json.preferences.version, 0);
});

test('a user id in the request can never pick another user', async () => {
  const a = testUserId();
  const b = testUserId();
  await patch(a, { buy_preferences: { budget_max: 4000000 } });

  const forged = await patch(b, { user_id: a, buy_preferences: { budget_max: 1 } });
  assert.equal(forged.status, 400);
  assert.equal(forged.json.code, 'forbidden_field');

  const viaQuery = await call(`/api/preferences?user_id=${a}`, { userId: b });
  assert.equal(viaQuery.json.preferences.user_id, b);
  assert.deepEqual(viaQuery.json.preferences.buy_preferences, {}, "user b must not see user a's data");

  assert.equal((await get(a)).json.preferences.buy_preferences.budget_max, 4000000, "a's data is untouched");
});

test('a request without a valid signature is refused', async () => {
  assert.equal((await call('/api/preferences', { signed: false })).status, 401);
});

test('a stale save is refused when expected_version does not match', async () => {
  const u = testUserId();
  await patch(u, { buy_preferences: { budget_max: 1000000 } }); // version 1
  const stale = await patch(u, { expected_version: 0, buy_preferences: { budget_max: 2000000 } });
  assert.equal(stale.status, 409);
  assert.equal(stale.json.code, 'version_conflict');
  const fresh = await patch(u, { expected_version: 1, buy_preferences: { budget_max: 2000000 } });
  assert.equal(fresh.status, 200);
  assert.equal(fresh.json.preferences.version, 2);
});

test('saves made at the same moment do not overwrite each other', async () => {
  const u = testUserId();
  const results = await Promise.all([
    patch(u, { buy_preferences: { bedrooms_min: 3 } }),
    patch(u, { buy_preferences: { budget_max: 4000000 } }),
    patch(u, { buy_preferences: { listing_type: 'sale' } }),
    patch(u, { alerts: { enabled: true } }),
    patch(u, { buy_preferences: { locations: ['Bet Shemesh'] } }),
  ]);
  assert.ok(results.every((r) => r.status === 200), JSON.stringify(results.map((r) => r.status)));
  const { preferences: p } = (await get(u)).json;
  assert.equal(p.version, 5, 'five separate changes, five versions');
  assert.equal(p.buy_preferences.bedrooms_min, 3);
  assert.equal(p.buy_preferences.budget_max, 4000000);
  assert.equal(p.buy_preferences.listing_type, 'sale');
  assert.deepEqual(p.buy_preferences.locations, ['Bet Shemesh']);
  assert.equal(p.alerts.enabled, true);
});

test('guesses from the AI are kept apart and never beat what the user said', async () => {
  const u = testUserId();
  await service.setInferred(u, { budget_max: 3000000, bedrooms_min: 3 });
  let p = (await get(u)).json.preferences;
  assert.deepEqual(p.buy_preferences, {}, 'guesses are not stored as if the user said them');
  assert.equal(p.effective.sources.bedrooms_min, 'inferred');

  await patch(u, { buy_preferences: { budget_max: 4500000 } });
  p = (await get(u)).json.preferences;
  assert.equal(p.effective.buy_preferences.budget_max, 4500000);
  assert.equal(p.effective.sources.budget_max, 'explicit');
  assert.equal(p.effective.sources.bedrooms_min, 'inferred');

  const hist = await service.getHistory(u);
  assert.equal(hist.at(-1).source, 'chat');
});

test('a seller can only attach their own listings', async () => {
  // Listing 40865 belongs to WordPress user 108, not to a throw-away test user.
  assert.deepEqual(await ownedListingIds(108, [40865]), [40865]);
  assert.deepEqual(await ownedListingIds(testUserId(), [40865]), []);

  const u = testUserId();
  const r = await patch(u, { sell_profile: { listing_ids: [40865], target_price: 4200000 } });
  assert.equal(r.status, 403);
  assert.equal(r.json.code, 'not_your_listing');
  assert.equal((await get(u)).json.preferences.version, 0, 'nothing was saved');
});

test('locations that match no listing are saved with a warning', async () => {
  const u = testUserId();
  const r = await patch(u, { buy_preferences: { locations: ['Bet Shemesh', 'Atlantis'] } });
  assert.equal(r.status, 200);
  assert.deepEqual(r.json.preferences.buy_preferences.locations, ['Bet Shemesh', 'Atlantis']);
  assert.equal(r.json.warnings.length, 1);
  assert.match(r.json.warnings[0].message, /Atlantis/);
});

test('the app account cannot touch WordPress tables or delete preferences', async () => {
  await assert.rejects(() => wpDbApp.query('SELECT COUNT(*) FROM wp_users'), (e) => e.code === 'ER_TABLEACCESS_DENIED_ERROR');
  await assert.rejects(() => wpDbApp.query('SELECT COUNT(*) FROM wp_posts'), (e) => e.code === 'ER_TABLEACCESS_DENIED_ERROR');
  await assert.rejects(
    () => wpDbApp.query('DELETE FROM wp_beyta_newone_user_preferences WHERE user_id = 1'),
    (e) => e.code === 'ER_TABLEACCESS_DENIED_ERROR',
  );
});
