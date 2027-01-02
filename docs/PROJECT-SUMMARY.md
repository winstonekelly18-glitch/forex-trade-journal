# Forex Trade Journal & Performance Analytics Dashboard — Project Handoff

A full-stack MERN Forex trade journal with position risk sizing, realised performance analytics, P&L calendar, MT4/MT5 CSV import/export, chart screenshot uploads, a rule-based trading assistant, TOTP 2FA security, and an animated candlestick UI.

---

## 1. Repository & Live URLs

- **GitHub Repository:** `https://github.com/winstonekelly18-glitch/forex-trade-journal.git` (branch: `main`)
- **Frontend (Vercel, Root Directory `client`):** `https://forex-trade-journal-chi.vercel.app`
- **Backend API (Render, Root Directory `server`):** `https://forex-trade-journal-ksbb.onrender.com`
- **API Health Checks:** `GET /` and `GET /health`

---

## 2. Tech Stack

| Layer | Technologies |
|---|---|
| **Frontend (`client/`)** | React 18, Vite 6, React Router v6, Recharts, Tailwind CSS v4 (`@tailwindcss/vite`), Sass (`@use` 7-1 styles + CSS custom properties) |
| **Backend (`server/`)** | Node.js, Express 4, Mongoose 8, JWT (`HS256` in `httpOnly` cookie), `bcryptjs`, `cookie-parser`, `cors`, `helmet`, `compression`, `express-rate-limit`, `multer`, `cloudinary`, `nodemailer`, RFC 6238 TOTP (`crypto`) |
| **Database** | MongoDB Atlas (with automatic `mongodb-memory-server` fallback in non-production development) |
| **Testing** | Jest, Supertest (`9` test suites, `111` tests) |

---

## 3. Folder Structure

```text
c:\FOREX PROJECT
├── client/
│   ├── public/
│   │   ├── favicon.svg          # Candlestick SVG favicon
│   │   ├── theme-init.js        # Pre-paint Light/Dark theme script (CSP-safe)
│   │   └── images/              # 5 bull/bear trading artworks used across UI & backgrounds
│   │       ├── blue-bull-bear.jpg
│   │       ├── fire-ice-bull-bear.jpg
│   │       ├── gold-bull-bear.jpg
│   │       ├── neon-bull-bear.jpg
│   │       └── sunrise-bull-bear.jpg
│   ├── src/
│   │   ├── components/          # Layout, LiveTradingBackground, ArtBanner, AccountStatusChart, MarketTicker, PatternGuide, PairBadge, ui
│   │   ├── pages/               # Dashboard, NewTrade, History, TradeDetail, Calendar, Calculator, Chatbot, Settings, AuthForm, Login, Register, ForgotPassword, ResetPassword
│   │   ├── styles/              # 7-1 Sass architecture (@use)
│   │   ├── utils/sound.js       # Web Audio API feedback tones
│   │   ├── api.js               # Fetch wrapper (credentials: 'include', 15s GET cache, AbortController support)
│   │   ├── AuthContext.jsx      # Cookie-based auth & 2FA verification state
│   │   ├── pairs.js             # Cross-pair quote, filter debounce, and pip estimator helpers
│   │   └── index.css            # Tailwind v4 + light/dark theme variables
│   ├── vite.config.js           # Vendor chunk splitting (vendor-react, vendor-charts)
│   └── vercel.json              # Strict CSP/HSTS headers, asset caching, /api/* Render proxy, SPA fallback
├── server/
│   ├── src/
│   │   ├── config/              # db.js (Atlas + dev in-memory fallback), cloudinary.js
│   │   ├── controllers/         # auth.js, trades.js, analytics.js, importer.js, chatbot.js
│   │   ├── middleware/          # auth.js, originCheck.js, sanitize.js, upload.js, error.js
│   │   ├── models/              # User.js, Trade.js, SecurityLog.js
│   │   ├── routes/index.js      # /api/v1 router + auth/api/upload/chat rate limiters
│   │   ├── services/            # metrics.js, calendar.js
│   │   ├── utils/               # calc.js, config.js, constants.js, csv.js, errors.js, mailer.js, totp.js, validate.js
│   │   ├── app.js               # Express app, Helmet CSP/HSTS, CORS, no-store API headers, JSON limits
│   │   └── server.js            # Startup entrypoint & production JWT_SECRET length check
│   └── tests/                   # api, calc, calendar, chatbot, csv, importer, metrics, ratelimit, totp
└── docs/
    ├── NEW-FEATURES.md
    └── PROJECT-SUMMARY.md
```

---

## 4. Core Features & API Endpoints (`/api/v1`)

### Authentication, 2FA & Account Security
- `POST /auth/register`, `POST /auth/login`, `POST /auth/login/2fa`, `POST /auth/logout`, `POST /auth/logout-all`
  - `HS256`-pinned JWT in `httpOnly` cookie (`Bearer` header also supported), timing-safe login, 5-attempt / 15-minute per-account lockout, and `tokenVersion` global session revocation.
  - Optional **TOTP 2FA** (`POST /auth/2fa/setup`, `/enable`, `/disable`) with AES-256-GCM encrypted secrets at rest and same-step replay blocking.
- `POST /auth/forgot`, `POST /auth/reset`, `POST /auth/change-password` — SHA-256 hashed 1-hour single-use reset tokens, common/personal password checks, and live password strength + Show/Hide toggles in the UI.
- `GET /users/me`, `PATCH /users/me`, `DELETE /users/me`, `GET /users/me/backup`, `GET /users/me/security-log` — Profile, risk limits, password-verified account deletion (plus Cloudinary cleanup), full JSON backup, and 90-day security audit log.

### Trades, Importer & Analytics
- `POST /trades`, `GET /trades`, `GET /trades/:id`, `PATCH /trades/:id`, `DELETE /trades/:id`
  - Soft risk-limit checks (`409` with `warnings`), automatic pip value for USD pairs & Gold (`XAU/USD`: `0.01` pip size, `100` oz/lot), `Duplicate Setup` cloning, and full open/closed trade editing on Trade Detail.
- `POST /trades/:id/close`, `POST /trades/:id/screenshot` — Net P&L = `grossPnl + commission + swap` (with `pnlOverride`), full 8-byte PNG/JPG magic-byte validation, and Cloudinary upload.
- `GET /trades/export.csv`, `POST /trades/import` — Formula-safe CSV export and MT4/MT5/native CSV import (`1000`-row cap, per-user deduplication).
- `POST /calculator/risk` — Position sizing with one-click **Use These Levels in New Trade** handoff.
- `GET /analytics/summary`, `GET /analytics/breakdown`, `GET /analytics/calendar` — Win rate, expectancy, profit factor, average R, net P&L, equity curve, drawdown %, streaks, best/worst trade, active open-risk panel, and clickable Calendar-to-History day drilldown.
- `POST /chatbot` — Rule-based performance assistant (30 req/min limit) backed by `metrics.js`.

### Security & Performance Architecture
- **Defense in Depth:** NoSQL `$`-operator & prototype-pollution stripping (`sanitize.js`, max JSON depth 12), strict `Origin`/`Referer`/`Sec-Fetch-Site` + `Content-Type` CSRF checks (`originCheck.js`), `Cache-Control: no-store` on API responses, strict `script-src 'self'` CSP & HSTS (`vercel.json` + Helmet).
- **Speed:** Vendor chunk splitting (`vendor-react`, `vendor-charts`), hover route prefetching, lazy `PatternGuide` modal, combined `breakdown` query, MongoDB `{ userId, status, closedAt }` index, 15s client `GET` cache with `AbortController`, and tab-visibility-aware `<canvas>` rendering.

---

## 5. Environment Variables

> Never commit `.env` files or paste real credentials into tracked Markdown files.

### Backend (`server/.env` or Render Environment Variables)

```env
PORT=5000
NODE_ENV=production
MONGODB_URI=mongodb+srv://<db_user>:<db_password>@<cluster-host>/forex_journal
JWT_SECRET=<64-char-random-hex-secret>
JWT_EXPIRES_IN=1d
CLIENT_URL=https://forex-trade-journal-chi.vercel.app
COOKIE_SAMESITE=none
# Use COOKIE_SAMESITE=lax if all API calls go exclusively through the Vercel /api proxy

# Optional: separate AES-256-GCM key for TOTP 2FA secrets (defaults to JWT_SECRET-derived key if omitted)
TWO_FACTOR_KEY=

# Optional (Cloudinary chart screenshots)
CLOUDINARY_CLOUD_NAME=<cloud_name>
CLOUDINARY_API_KEY=<api_key>
CLOUDINARY_API_SECRET=<api_secret>

# Optional (SMTP password reset emails; if omitted in dev, reset links print in server logs)
SMTP_HOST=
SMTP_PORT=587
SMTP_USER=
SMTP_PASS=
MAIL_FROM=
```

### Frontend (`client/.env` or Vercel)

```env
# Leave empty when using client/vercel.json proxy (or local Vite proxy)
VITE_API_URL=
```

---

## 6. Local Development, Build & Tests

### Start Locally
```bash
# Terminal 1 — API (http://localhost:5000)
cd server
npm install
npm run dev

# Terminal 2 — Client (http://localhost:5173)
cd client
npm install
npm run dev
```

### Run Backend Tests
```bash
cd server
npm test
```
Latest verification: **9 of 9 test suites passed, 111 of 111 tests passed**; the client production build passed with **0 warnings**.

### Production Build (Client)
```bash
cd client
npm run build
```

---

## 7. Security & Maintenance Notes

1. **Credential Rotation:** Rotate your MongoDB Atlas database user password (and update `MONGODB_URI` on Render and local `server/.env`) as well as `JWT_SECRET` on Render if those values were shared in screenshots or chat during setup.
2. **Render Cold Starts:** On Render's free tier, the API sleeps after inactivity; the first request after a break may take 30–50 seconds.
