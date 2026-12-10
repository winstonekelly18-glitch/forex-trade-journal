// Small wrapper around fetch. The login lives in an httpOnly cookie (JavaScript cannot read
// it), so every request just says credentials: 'include'. API errors become JS errors that
// carry the `field` name, so forms can show the message next to the right input.
const BASE = (import.meta.env.VITE_API_URL || '') + '/api/v1';

async function request(path, { method = 'GET', body, form } = {}) {
  const headers = {};
  if (body) headers['Content-Type'] = 'application/json';

  let res;
  try {
    res = await fetch(BASE + path, {
      method,
      headers,
      credentials: 'include',
      body: form || (body ? JSON.stringify(body) : undefined)
    });
  } catch {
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
  return json.data;
}

export const api = {
  get: (p) => request(p),
  post: (p, body) => request(p, { method: 'POST', body }),
  patch: (p, body) => request(p, { method: 'PATCH', body }),
  del: (p, body) => request(p, { method: 'DELETE', body }),
  upload: (p, form) => request(p, { method: 'POST', form })
};

// Remove empty values so they are not sent as filters
export const qs = (obj) =>
  new URLSearchParams(Object.entries(obj).filter(([, v]) => v !== '' && v != null)).toString();
