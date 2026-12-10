const { AppError } = require('../utils/errors');
const { clientUrl } = require('../utils/config');

// CSRF protection for cookie login. Browsers always send an Origin header on cross-site POST,
// PATCH and DELETE requests, so a request from another website can be recognised and refused.
// Allowed: our own website, or the same host (the Vite dev proxy). Tools without an Origin
// header (Postman, tests) are not browsers, so they cannot be used for CSRF.
module.exports = (req, _res, next) => {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  const origin = req.headers.origin;
  if (!origin) return next();
  let sameHost = false;
  try {
    sameHost = new URL(origin).host === req.headers.host;
  } catch {
    /* malformed Origin: falls through to the refusal below */
  }
  if (origin === clientUrl() || sameHost) return next();
  next(new AppError('This request came from a website that is not allowed.', 403));
};
