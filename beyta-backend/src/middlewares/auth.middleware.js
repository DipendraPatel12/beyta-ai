// Trust boundary: only the WordPress plugin may call Node, and only for the user it signed.
//
// The plugin sends three headers:
//   X-Beyta-User-Id    WordPress user id (a positive integer; guests are rejected)
//   X-Beyta-Timestamp  unix seconds when the request was signed
//   X-Beyta-Signature  hex HMAC-SHA256 of the lines below, keyed with BEYTA_AI_SHARED_SECRET
//
//   <timestamp>\n<user id>\n<HTTP method>\n<request path and query>\n<sha256 hex of the raw body>
//
// The secret lives only in the server environment (never in WordPress settings, never in the browser).
// The user id used everywhere in Node comes from here (req.userId) and from nowhere else.
const crypto = require('crypto');
const { HttpError } = require('../utils/http-error');

const MAX_SKEW_SECONDS = 300; // reject requests signed more than 5 minutes ago (or in the future)
const MIN_SECRET_LENGTH = 32;
const USER_ID = /^[1-9]\d{0,17}$/;

const sha256 = (data) => crypto.createHash('sha256').update(data).digest('hex');

function sign({ secret, timestamp, userId, method, url, rawBody }) {
  const payload = [timestamp, userId, String(method).toUpperCase(), url, sha256(rawBody || '')].join('\n');
  return crypto.createHmac('sha256', secret).update(payload).digest('hex');
}

function safeEqualHex(a, b) {
  const x = Buffer.from(String(a), 'utf8');
  const y = Buffer.from(String(b), 'utf8');
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

/** Shared HMAC verification for WordPress -> Node requests (either a positive user id or "system"). */
function verifyHmacRequest(req, expectedActorPattern) {
  const secret = process.env.BEYTA_AI_SHARED_SECRET || '';
  if (secret.length < MIN_SECRET_LENGTH) {
    throw new HttpError(503, 'Authentication is not configured', 'auth_not_configured');
  }

  const actor = req.get('x-beyta-user-id');
  const timestamp = req.get('x-beyta-timestamp');
  const signature = req.get('x-beyta-signature');
  if (!actor || !timestamp || !signature) {
    throw new HttpError(401, 'Missing authentication headers', 'unauthenticated');
  }
  if (!expectedActorPattern.test(actor) || !/^\d{9,12}$/.test(timestamp)) {
    throw new HttpError(401, 'Invalid authentication headers', 'unauthenticated');
  }

  const skew = Math.abs(Math.floor(Date.now() / 1000) - Number(timestamp));
  if (skew > MAX_SKEW_SECONDS) {
    throw new HttpError(401, 'Request has expired', 'unauthenticated');
  }

  const expected = sign({ secret, timestamp, userId: actor, method: req.method, url: req.originalUrl, rawBody: req.rawBody });
  if (!safeEqualHex(signature, expected)) {
    throw new HttpError(401, 'Invalid signature', 'unauthenticated');
  }

  return actor;
}

/** Express middleware: sets req.userId (a number) or answers 401/503. */
function requireWpUser(req, _res, next) {
  try {
    req.userId = Number(verifyHmacRequest(req, USER_ID));
    return next();
  } catch (err) {
    return next(err);
  }
}

/** Express middleware: verifies server-to-server system calls (e.g. WordPress listing sync hooks). */
function requireWpSystem(req, _res, next) {
  try {
    verifyHmacRequest(req, /^system$/);
    req.isSystem = true;
    return next();
  } catch (err) {
    return next(err);
  }
}

module.exports = { requireWpUser, requireWpSystem, sign, MAX_SKEW_SECONDS };
