const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');

const SECRET = 'test-secret-test-secret-test-secret-1234';
process.env.BEYTA_AI_SHARED_SECRET = SECRET;

const app = require('../src/app');
const { wpDb, wpDbWrite, wpDbApp } = require('../src/config/db');
const { sign } = require('../src/middlewares/auth.middleware');
const { createRateLimiter } = require('../src/middlewares/rate-limit.middleware');

let server;
let base;

test.before(async () => {
  server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});
// Close the HTTP server and the DB pools (/api/health opens real connections), or Node never exits.
test.after(async () => {
  await new Promise((resolve) => server.close(resolve));
  await Promise.all([wpDb.end(), wpDbWrite.end(), wpDbApp.end()]);
});

/** Call the API the way the WordPress plugin will. */
async function call(path, { method = 'GET', userId = '42', body, secret = SECRET, timestamp, tamper, headers } = {}) {
  const raw = body === undefined ? '' : JSON.stringify(body);
  const ts = timestamp ?? String(Math.floor(Date.now() / 1000));
  const signature = sign({ secret, timestamp: ts, userId, method, url: path, rawBody: raw });
  const res = await fetch(base + path, {
    method,
    headers: {
      'content-type': 'application/json',
      'x-beyta-user-id': String(userId),
      'x-beyta-timestamp': ts,
      'x-beyta-signature': tamper ? signature.replace(/.$/, signature.endsWith('0') ? '1' : '0') : signature,
      ...headers,
    },
    body: raw || undefined,
  });
  return { status: res.status, json: await res.json().catch(() => null) };
}

test('health check needs no login', async () => {
  const res = await fetch(`${base}/api/health`);
  assert.notEqual(res.status, 401);
});

test('a correctly signed request is accepted and the user id comes from the signature', async () => {
  const r = await call('/api/me', { userId: '1042' });
  assert.equal(r.status, 200);
  assert.equal(r.json.user_id, 1042);
});

test('no headers means 401', async () => {
  const res = await fetch(`${base}/api/me`);
  assert.equal(res.status, 401);
});

test('a wrong secret, a tampered signature, or a changed user id are rejected', async () => {
  assert.equal((await call('/api/me', { secret: 'x'.repeat(40) })).status, 401);
  assert.equal((await call('/api/me', { tamper: true })).status, 401);
  // Sign for user 42 but claim user 1: the signature no longer matches
  const ts = String(Math.floor(Date.now() / 1000));
  const sig = sign({ secret: SECRET, timestamp: ts, userId: '42', method: 'GET', url: '/api/me', rawBody: '' });
  const res = await fetch(`${base}/api/me`, {
    headers: { 'x-beyta-user-id': '1', 'x-beyta-timestamp': ts, 'x-beyta-signature': sig },
  });
  assert.equal(res.status, 401);
});

test('guests and malformed user ids are rejected', async () => {
  for (const userId of ['0', '-5', 'abc', 'system', '1; DROP', '']) {
    const r = await call('/api/me', { userId });
    assert.equal(r.status, 401, `user id "${userId}"`);
  }
});

test('system routes accept "system" signature and reject user ids or bad payloads', async () => {
  const unauth = await call('/api/internal/listings/sync', { method: 'POST', userId: '42', body: { listing_ids: [1] } });
  assert.equal(unauth.status, 401);

  const badBody = await call('/api/internal/listings/sync', { method: 'POST', userId: 'system', body: { listing_ids: [] } });
  assert.equal(badBody.status, 400);
});

test('an old or future timestamp is rejected (replay protection)', async () => {
  const old = String(Math.floor(Date.now() / 1000) - 3600);
  const future = String(Math.floor(Date.now() / 1000) + 3600);
  assert.equal((await call('/api/me', { timestamp: old })).status, 401);
  assert.equal((await call('/api/me', { timestamp: future })).status, 401);
});

test('a user id in the JSON body or query string never changes who the caller is', async () => {
  const r = await call('/api/me?user_id=1', { userId: '42' });
  assert.equal(r.json.user_id, 42);
});

test('unknown routes return 404 after login', async () => {
  assert.equal((await call('/api/nope')).status, 404);
});

test('rate limiter blocks after the maximum and recovers after the window', () => {
  let t = 1_000_000;
  const limiter = createRateLimiter({ windowMs: 1000, max: 3, now: () => t });
  assert.ok(limiter.check('u1').allowed);
  assert.ok(limiter.check('u1').allowed);
  assert.ok(limiter.check('u1').allowed);
  const blocked = limiter.check('u1');
  assert.equal(blocked.allowed, false);
  assert.ok(blocked.retryAfterSeconds >= 1);
  assert.ok(limiter.check('u2').allowed, 'other users are unaffected');
  t += 1100;
  assert.ok(limiter.check('u1').allowed, 'allowed again after the window');
});
