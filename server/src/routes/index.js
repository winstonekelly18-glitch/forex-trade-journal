const router = require('express').Router();
const rateLimit = require('express-rate-limit');
const auth = require('../middleware/auth');
const upload = require('../middleware/upload');
const a = require('../controllers/auth');
const t = require('../controllers/trades');
const an = require('../controllers/analytics');
const bot = require('../controllers/chatbot');
const imp = require('../controllers/importer');

// Rate limits: the API replies 429 with a normal { success: false, message } body.
// DISABLE_RATE_LIMIT=1 is used only by the automated API tests.
const limit = (windowMs, max, message) =>
  rateLimit({
    windowMs,
    limit: max,
    standardHeaders: true,
    legacyHeaders: false,
    skip: () => process.env.DISABLE_RATE_LIMIT === '1',
    message: { success: false, message }
  });
const authLimiter = limit(15 * 60 * 1000, 20, 'Too many attempts. Please wait a few minutes and try again.');
const chatLimiter = limit(60 * 1000, 30, 'You are asking too fast. Wait a moment and try again.');
const apiLimiter = limit(15 * 60 * 1000, 200, 'Too many requests. Please slow down and try again shortly.');
const uploadLimiter = limit(15 * 60 * 1000, 25, 'Too many uploads or imports. Please wait a few minutes and try again.');

// Public
router.post('/auth/register', authLimiter, a.register);
router.post('/auth/login', authLimiter, a.login);
router.post('/auth/login/2fa', authLimiter, a.login2fa);
router.post('/auth/logout', a.logout);
router.post('/auth/forgot', authLimiter, a.forgotPassword);
router.post('/auth/reset', authLimiter, a.resetPassword);

// Everything below needs a valid JWT
router.use(auth, apiLimiter);
router.post('/auth/logout-all', a.logoutAll);
router.post('/auth/change-password', authLimiter, a.changePassword);
router.post('/auth/2fa/setup', a.setup2fa);
router.post('/auth/2fa/enable', authLimiter, a.enable2fa);
router.post('/auth/2fa/disable', authLimiter, a.disable2fa);
router.get('/users/me', a.me);
router.patch('/users/me', a.updateMe);
router.delete('/users/me', authLimiter, a.deleteMe);
router.get('/users/me/backup', a.backup);
router.get('/users/me/security-log', a.securityLog);

router.post('/calculator/risk', an.riskCalculator);

router.get('/trades/export.csv', t.exportCsv); // must come before /trades/:id
router.post('/trades/import', uploadLimiter, imp.importCsv);
router.post('/trades', t.create);
router.get('/trades', t.list);
router.get('/trades/:id', t.getOne);
router.patch('/trades/:id', t.update);
router.post('/trades/:id/close', t.close);
router.delete('/trades/:id', t.remove);
router.post('/trades/:id/screenshot', uploadLimiter, upload, t.uploadScreenshot);

router.get('/analytics/summary', an.summary);
router.get('/analytics/breakdown', an.breakdown);
router.get('/analytics/calendar', an.calendar);

router.post('/chatbot', chatLimiter, bot.ask);

module.exports = router;
