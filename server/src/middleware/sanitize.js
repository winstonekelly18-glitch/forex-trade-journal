// Strip MongoDB $-operator keys and prototype-pollution keys from incoming JSON bodies and query objects.
const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function cleanValue(value) {
  if (Array.isArray(value)) return value.map(cleanValue);
  if (value && typeof value === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      if (k.startsWith('$') || FORBIDDEN_KEYS.has(k)) continue;
      out[k] = cleanValue(v);
    }
    return out;
  }
  return value;
}

module.exports = function sanitizeInput(req, _res, next) {
  req.body = req.body && typeof req.body === 'object' ? cleanValue(req.body) : {};
  if (req.query && typeof req.query === 'object') req.query = cleanValue(req.query);
  next();
};
