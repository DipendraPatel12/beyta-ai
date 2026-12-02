// Simple in-memory sliding-window rate limiter, per user and per tool.
// In memory means one Node process; if we ever run several, move the counters to Redis.
const { HttpError } = require('../utils/http-error');

function createRateLimiter({ windowMs, max, now = Date.now }) {
  const hits = new Map(); // key -> array of timestamps inside the window

  const sweep = setInterval(() => {
    const cutoff = now() - windowMs;
    for (const [key, list] of hits) {
      const kept = list.filter((t) => t > cutoff);
      if (kept.length) hits.set(key, kept);
      else hits.delete(key);
    }
  }, Math.max(windowMs, 10_000));
  sweep.unref(); // never keep the process alive just for cleanup

  return {
    /** @returns {{ allowed: boolean, retryAfterSeconds: number }} */
    check(key) {
      const t = now();
      const list = (hits.get(key) || []).filter((x) => x > t - windowMs);
      if (list.length >= max) {
        hits.set(key, list);
        return { allowed: false, retryAfterSeconds: Math.max(1, Math.ceil((list[0] + windowMs - t) / 1000)) };
      }
      list.push(t);
      hits.set(key, list);
      return { allowed: true, retryAfterSeconds: 0 };
    },
  };
}

/**
 * Express middleware. Use after requireWpUser so the limit is per user.
 *   router.post('/chat', requireWpUser, rateLimit({ name: 'chat', windowMs: 60_000, max: 20 }), handler)
 */
function rateLimit({ name, windowMs, max }) {
  const limiter = createRateLimiter({ windowMs, max });
  return (req, res, next) => {
    const who = req.userId ? `user:${req.userId}` : `ip:${req.ip}`;
    const result = limiter.check(`${name}:${who}`);
    if (!result.allowed) {
      res.set('Retry-After', String(result.retryAfterSeconds));
      return next(new HttpError(429, 'Too many requests. Please slow down.', 'rate_limited'));
    }
    return next();
  };
}

module.exports = { rateLimit, createRateLimiter };
