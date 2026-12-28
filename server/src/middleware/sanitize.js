// Strip MongoDB $-operator keys and prototype-pollution keys from incoming JSON bodies and query objects.
const { AppError } = require('../utils/errors');

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const MAX_DEPTH = 12;

function cleanValue(value, depth = 0) {
  if (depth > MAX_DEPTH) {
    throw new AppError('Request payload is nested too deeply.', 400);
  }
  if (Array.isArray(value)) return value.map((item) => cleanValue(item, depth + 1));
  if (value && typeof value === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      if (k.startsWith('$') || FORBIDDEN_KEYS.has(k)) continue;
      out[k] = cleanValue(v, depth + 1);
    }
    return out;
  }
  return value;
}

module.exports = function sanitizeInput(req, _res, next) {
  try {
    req.body = req.body && typeof req.body === 'object' ? cleanValue(req.body) : {};
    if (req.query && typeof req.query === 'object') req.query = cleanValue(req.query);
    next();
  } catch (err) {
    next(err);
  }
};
