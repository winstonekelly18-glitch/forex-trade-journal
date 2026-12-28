const { AppError } = require('../utils/errors');
const { clientUrl } = require('../utils/config');

// CSRF protection for cookie login. Browsers send Origin / Referer / Sec-Fetch-Site headers on
// cross-site POST, PATCH and DELETE requests, so requests from another website are refused.
// Also blocks simple HTML form posts (non-JSON bodies) to JSON endpoints.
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

  const origin = req.headers.origin;
  const fetchSite = (req.headers['sec-fetch-site'] || '').toLowerCase();
  if (fetchSite === 'cross-site' && origin !== clientUrl()) {
    return next(new AppError('This request came from a website that is not allowed.', 403));
  }

  const source = origin || req.headers.referer;
  if (source && !isAllowedOrigin(source, req.headers.host)) {
    return next(new AppError('This request came from a website that is not allowed.', 403));
  }

  const contentLength = Number(req.headers['content-length'] || 0);
  if (contentLength > 0 && !req.path.endsWith('/screenshot')) {
    const ct = (req.headers['content-type'] || '').toLowerCase();
    if (!ct.includes('application/json')) {
      return next(new AppError('Unsupported content type.', 415));
    }
  }
  next();
};
