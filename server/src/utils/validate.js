const { AppError } = require('./errors');

function positive(value, field, label) {
  const n = typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
  if (typeof n !== 'number' || !Number.isFinite(n) || n <= 0) {
    throw new AppError(`${label} must be a number greater than 0.`, 400, field);
  }
  return n;
}

function finite(value, field, label) {
  const n = typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
  if (typeof n !== 'number' || !Number.isFinite(n)) {
    throw new AppError(`${label} must be a number.`, 400, field);
  }
  return n;
}

function oneOf(value, list, field, label) {
  if (typeof value !== 'string' || !list.includes(value)) {
    throw new AppError(`${label} must be one of: ${list.join(', ')}.`, 400, field);
  }
  return value;
}

function text(value, field, max = 500) {
  if (value === undefined || value === null) return '';
  if (typeof value !== 'string') throw new AppError(`${field} must be text.`, 400, field);
  return value.trim().slice(0, max);
}

// "eur/usd", "EURUSD", "EUR USD" -> "EUR/USD"
function normalisePair(value) {
  if (typeof value !== 'string') throw new AppError('Enter a currency pair like EUR/USD.', 400, 'pair');
  const s = value.toUpperCase().replace(/[^A-Z]/g, '');
  if (s.length !== 6) throw new AppError('Enter a currency pair like EUR/USD.', 400, 'pair');
  return `${s.slice(0, 3)}/${s.slice(3)}`;
}

// Empty value means "no limit": returns null. Otherwise a number above 0 (and up to max).
function optionalPositive(value, field, label, max) {
  if (value === undefined || value === null || (typeof value === 'string' && value.trim() === '')) return null;
  const n = positive(value, field, label);
  if (max && n > max) throw new AppError(`${label} cannot be more than ${max}.`, 400, field);
  return n;
}

// Empty value means 0 (used for commission and swap, which can be negative)
function optionalNumber(value, field, label) {
  if (value === undefined || value === null || (typeof value === 'string' && value.trim() === '')) return 0;
  return finite(value, field, label);
}

const COMMON_PASSWORDS = new Set([
  'password1', 'password12', 'password123', '12345678a', '123456789a',
  'qwerty123', 'qwerty1234', 'admin1234', 'letmein12', 'welcome12', 'changeme1'
]);

// At least 8 characters with a letter and a number, and not on the common-password blocklist.
function password(value, field = 'password') {
  if (typeof value !== 'string' || value.length < 8) {
    throw new AppError('Password must be at least 8 characters.', 400, field);
  }
  if (value.length > 72) throw new AppError('Password must be 72 characters or fewer.', 400, field);
  if (!/[A-Za-z]/.test(value) || !/[0-9]/.test(value)) {
    throw new AppError('Password must include at least one letter and one number.', 400, field);
  }
  if (COMMON_PASSWORDS.has(value.toLowerCase())) {
    throw new AppError('That password is too common. Choose a stronger password.', 400, field);
  }
  return value;
}

module.exports = { positive, finite, oneOf, text, normalisePair, optionalPositive, optionalNumber, password };
