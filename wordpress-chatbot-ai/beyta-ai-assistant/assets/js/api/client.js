/**
 * HTTP transport for the Express API (live mode).
 *
 * Auth flow:
 *   1. POST tokenUrl (WordPress) → { token, expires_in }
 *   2. Every API call sends  Authorization: Bearer <token>
 *   3. On 401 the token is refreshed once and the call retried.
 *
 * Errors are normalised to ApiError { code, message, status } so the
 * UI can show a friendly message. Express should reply with
 *   { "error": { "code": "rate_limited", "message": "..." } }
 */
import { config } from '../config.js';

export class ApiError extends Error {
  constructor(code, message, status = 0) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
    this.status = status;
  }
}

let token = null;
let tokenExpiresAt = 0;
let tokenRequest = null;

async function getToken(forceRefresh = false) {
  if (!config.tokenUrl) return null;
  if (!forceRefresh && token && Date.now() < tokenExpiresAt - 30_000) return token;

  tokenRequest ||= fetch(config.tokenUrl, {
    method: 'POST',
    credentials: 'same-origin',
    headers: config.nonce ? { 'X-WP-Nonce': config.nonce } : {},
  })
    .then(async (res) => {
      if (!res.ok) throw new ApiError('auth_failed', 'Could not get an access token', res.status);
      const data = await res.json();
      token = data.token;
      tokenExpiresAt = Date.now() + (data.expires_in || 900) * 1000;
      return token;
    })
    .finally(() => {
      tokenRequest = null;
    });

  return tokenRequest;
}

export async function request(path, { method = 'GET', body, timeout = 30_000, retried = false } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);

  try {
    const accessToken = await getToken(retried);
    const res = await fetch(`${config.apiBase}${path}`, {
      method,
      headers: {
        Accept: 'application/json',
        ...(body ? { 'Content-Type': 'application/json' } : {}),
        ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });

    if (res.status === 401 && !retried && config.tokenUrl) {
      clearTimeout(timer);
      return request(path, { method, body, timeout, retried: true });
    }

    const data = await res.json().catch(() => null);
    if (!res.ok) {
      throw new ApiError(data?.error?.code || `http_${res.status}`, data?.error?.message || res.statusText, res.status);
    }
    return data;
  } catch (err) {
    if (err instanceof ApiError) throw err;
    if (err.name === 'AbortError') throw new ApiError('timeout', 'The request took too long');
    throw new ApiError('network', err.message);
  } finally {
    clearTimeout(timer);
  }
}
