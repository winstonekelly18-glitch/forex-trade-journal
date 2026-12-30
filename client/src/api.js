// Small wrapper around fetch. The login lives in an httpOnly cookie (JavaScript cannot read
// it), so every request just says credentials: 'include'. API errors become JS errors that
// carry the `field` name, so forms can show the message next to the right input.
const BASE = (import.meta.env.VITE_API_URL || '') + '/api/v1';

// Short-lived in-memory cache for read requests so navigating back between tabs is instant.
// Any mutation (POST / PATCH / DELETE / upload) clears the cache immediately.
const CACHE_TTL_MS = 15 * 1000;
const getCache = new Map();
const shouldCache = (path, method) =>
  method === 'GET' && !path.includes('.csv') && !path.includes('/users/me/backup');

async function request(path, { method = 'GET', body, form, signal } = {}) {
  if (method !== 'GET') {
    getCache.clear();
  } else if (shouldCache(path, method)) {
    const hit = getCache.get(path);
    if (hit && hit.expiresAt > Date.now()) return hit.data;
  }

  const headers = {};
  if (body) headers['Content-Type'] = 'application/json';

  let res;
  try {
    res = await fetch(BASE + path, {
      method,
      headers,
      credentials: 'include',
      signal,
      body: form || (body ? JSON.stringify(body) : undefined)
    });
  } catch (err) {
    if (err?.name === 'AbortError') throw err;
    throw new Error('Cannot reach the server. Check your internet connection and try again.');
  }

  if (path.includes('.csv') || res.headers.get('content-type')?.includes('text/csv')) {
    if (!res.ok) throw new Error('Export failed. Please try again.');
    return res.blob();
  }

  const json = await res.json().catch(() => ({}));
  if (!res.ok || json.success === false) {
    const err = new Error(json.message || 'Something went wrong.');
    err.field = json.field;
    err.status = res.status;
    err.warnings = json.warnings; // risk-limit warnings (HTTP 409)
    throw err;
  }

  if (shouldCache(path, method)) {
    getCache.set(path, { data: json.data, expiresAt: Date.now() + CACHE_TTL_MS });
  }
  return json.data;
}

export const api = {
  get: (p, opts) => request(p, opts),
  post: (p, body) => request(p, { method: 'POST', body }),
  patch: (p, body) => request(p, { method: 'PATCH', body }),
  del: (p, body) => request(p, { method: 'DELETE', body }),
  upload: (p, form) => request(p, { method: 'POST', form }),
  clearCache: () => getCache.clear()
};

// Remove empty values so they are not sent as filters
export const qs = (obj) =>
  new URLSearchParams(Object.entries(obj).filter(([, v]) => v !== '' && v != null)).toString();
