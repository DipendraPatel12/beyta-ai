// Calls the API the way the WordPress plugin will: signed headers, user id from the signature.
const http = require('node:http');

const SECRET = 'test-secret-test-secret-test-secret-1234';
process.env.BEYTA_AI_SHARED_SECRET = SECRET;

const app = require('../../src/app');
const { sign } = require('../../src/middlewares/auth.middleware');

let server;
let base;

async function start() {
  server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
}

const stop = () => new Promise((resolve) => server.close(resolve));

/** call('/api/preferences', { userId: 990000001, method: 'PATCH', body: {...} }) -> { status, json } */
async function call(path, { userId, method = 'GET', body, signed = true } = {}) {
  const raw = body === undefined ? '' : JSON.stringify(body);
  const headers = { 'content-type': 'application/json' };
  if (signed) {
    const ts = String(Math.floor(Date.now() / 1000));
    headers['x-beyta-user-id'] = String(userId);
    headers['x-beyta-timestamp'] = ts;
    headers['x-beyta-signature'] = sign({ secret: SECRET, timestamp: ts, userId: String(userId), method, url: path, rawBody: raw });
  }
  const res = await fetch(base + path, { method, headers, body: raw || undefined });
  return { status: res.status, json: await res.json().catch(() => null) };
}

/** A user id that cannot belong to a real WordPress user (real ids are small). */
const testUserId = () => 990_000_000 + Math.floor(Math.random() * 9_000_000);

module.exports = { start, stop, call, testUserId };
