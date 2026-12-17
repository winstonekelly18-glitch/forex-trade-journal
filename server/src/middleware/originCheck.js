const { AppError } = require('../utils/errors');
const { clientUrl } = require('../utils/config');

// CSRF protection for cookie login. Browsers send an Origin (and/or Referer) header on
// cross-site POST, PATCH and DELETE requests, so requests from another website are refused.
// Allowed: our own website, or the same host (the Vite dev proxy). Tools without Origin or
// Referer headers (Postman, tests) are not browsers, so they cannot be used for CSRF.
function isAllowedOrigin(value, host) {
  try {
    const parsed = new URL(value);
    return parsed.origin === clientUrl() || parsed.host === host;
  } catch {
    return false;
  }
}

module.exports = (req, _res, next) => {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  const source = req.headers.origin || req.headers.referer;
  if (!source) return next();
  if (isAllowedOrigin(source, req.headers.host)) return next();
  next(new AppError('This request came from a website that is not allowed.', 403));
};
