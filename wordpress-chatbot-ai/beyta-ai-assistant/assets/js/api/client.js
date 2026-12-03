/**
 * HTTP transport for live mode.
 *
 * Calls the same-origin WordPress REST proxy (config.apiBase = .../wp-json/beyta-ai/v1)
 * using the visitor's WordPress login cookie + X-WP-Nonce. WordPress signs and forwards
 * the request server-to-server to the Express backend with HMAC headers.
 *
 * Errors are normalised to ApiError { code, message, status }.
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

export async function request(path, { method = 'GET', body, timeout = 30_000 } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);

  try {
    const res = await fetch(`${config.apiBase}${path}`, {
      method,
      credentials: 'same-origin',
      headers: {
        Accept: 'application/json',
        ...(config.nonce ? { 'X-WP-Nonce': config.nonce } : {}),
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });

    const data = await res.json().catch(() => null);
    if (!res.ok) {
      const code = data?.error?.code || data?.code || `http_${res.status}`;
      const message = data?.error?.message || data?.message || res.statusText;
      throw new ApiError(code, message, res.status);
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
