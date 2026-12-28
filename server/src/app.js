const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const compression = require('compression');
const cookieParser = require('cookie-parser');
const routes = require('./routes');
const originCheck = require('./middleware/originCheck');
const sanitizeInput = require('./middleware/sanitize');
const { clientUrl } = require('./utils/config');
const { notFound, errorHandler } = require('./middleware/error');

const app = express();
app.disable('x-powered-by');

// Hosts like Render put a proxy in front of the app. Without this, rate limiting
// would see the proxy's address instead of each visitor's address.
app.set('trust proxy', 1);

app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'none'"],
        frameAncestors: ["'none'"]
      }
    },
    hsts: process.env.NODE_ENV === 'production' ? { maxAge: 31536000, includeSubDomains: true } : false,
    frameguard: { action: 'deny' },
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
    crossOriginResourcePolicy: { policy: 'same-origin' }
  })
);
app.use(compression()); // smaller JSON responses
// CORS: only the approved frontend origin, and cookies allowed (NFR7)
app.use(cors({ origin: clientUrl(), credentials: true }));
// CSV import sends the whole file as text, so that one route gets a bigger limit
app.use('/api/v1/trades/import', express.json({ limit: '1mb' }));
app.use(express.json({ limit: '100kb' }));
app.use(cookieParser());
app.use(sanitizeInput);

app.get('/', (_req, res) => res.json({ success: true, data: { service: 'forex-trade-journal-api', status: 'ok' } }));
app.get('/health', (_req, res) => res.json({ success: true, data: { status: 'ok' } }));
// Prevent browsers/proxies from caching private auth, trade, or backup responses
app.use('/api/v1', (_req, res, next) => {
  res.setHeader('Cache-Control', 'no-store');
  next();
}, originCheck, routes);

app.use(notFound);
app.use(errorHandler);

module.exports = app;
