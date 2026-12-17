# Forex Trade Journal & Performance Analytics Dashboard — Project Handoff

A full-stack MERN Forex trade journal with position risk sizing, realised performance analytics, P&L calendar, MT4/MT5 CSV import/export, chart screenshot uploads, a rule-based trading assistant, and an animated candlestick UI.

---

## 1. Repository & Live URLs

- **GitHub Repository:** `https://github.com/winstonekelly18-glitch/forex-trade-journal.git` (branch: `main`)
- **Frontend (Vercel, Root Directory `client`):** `https://forex-trade-journal-chi.vercel.app`
- **Backend API (Render, Root Directory `server`):** `https://forex-trade-journal-ksbb.onrender.com`
- **API Health Checks:** `GET /` and `GET /health`

> **Workspace Note:** Only the root `client/` and `server/` directories (plus `docs/` and `.github/`) are tracked in Git. The older `forex-trade-journal/` subfolder is ignored in `.gitignore`.

---

## 2. Tech Stack

| Layer | Technologies |
|---|---|
| **Frontend (`client/`)** | React 18, Vite 6, React Router v6, Recharts, Tailwind CSS v4 (`@tailwindcss/vite`), Sass (`7-1` styles + CSS custom properties) |
| **Backend (`server/`)** | Node.js, Express 4, Mongoose 8, JWT (`jsonwebtoken`), `bcryptjs`, `cookie-parser`, `cors`, `helmet`, `compression`, `express-rate-limit`, `multer`, `cloudinary`, `nodemailer` |
| **Database** | MongoDB Atlas (with automatic `mongodb-memory-server` fallback in non-production development) |
| **Testing** | Jest, Supertest (`8` test suites, `102` tests) |

---

## 3. Folder Structure

```text
c:\FOREX PROJECT
├── client/
│   ├── public/images/           # 5 bull/bear trading artworks used across UI & backgrounds
│   │   ├── blue-bull-bear.jpg
│   │   ├── fire-ice-bull-bear.jpg
│   │   ├── gold-bull-bear.jpg
│   │   ├── neon-bull-bear.jpg
│   │   └── sunrise-bull-bear.jpg
│   ├── src/
│   │   ├── components/          # Layout, LiveTradingBackground, ArtBanner, AccountStatusChart, MarketTicker, PatternGuide, PairBadge, ui
│   │   ├── pages/               # Dashboard, NewTrade, History, TradeDetail, Calendar, Calculator, Chatbot, Settings, AuthForm, Login, Register, ForgotPassword, ResetPassword
│   │   ├── styles/              # 7-1 Sass architecture
│   │   ├── utils/sound.js       # Web Audio API feedback tones
│   │   ├── api.js               # Fetch wrapper (credentials: 'include')
│   │   ├── AuthContext.jsx      # Cookie-based auth state
│   │   ├── pairs.js             # Cross-pair quote helper
│   │   └── index.css            # Tailwind v4 + light/dark theme variables
│   └── vercel.json              # /api/* rewrite to Render + SPA fallback
├── server/
│   ├── src/
│   │   ├── config/              # db.js (Atlas + dev in-memory fallback), cloudinary.js
│   │   ├── controllers/         # auth.js, trades.js, analytics.js, importer.js, chatbot.js
│   │   ├── middleware/          # auth.js, originCheck.js, upload.js, error.js
│   │   ├── models/              # User.js, Trade.js
│   │   ├── routes/index.js      # /api/v1 router + rate limiters
│   │   ├── services/            # metrics.js, calendar.js
│   │   ├── utils/               # calc.js, config.js, constants.js, csv.js, errors.js, mailer.js, validate.js
│   │   ├── app.js               # Express app, Helmet, CORS, JSON limits, health routes
│   │   └── server.js            # Startup entrypoint
│   └── tests/                   # api, calc, calendar, chatbot, csv, importer, metrics, ratelimit
└── docs/
    ├── NEW-FEATURES.md
    └── PROJECT-SUMMARY.md
```

---

## 4. Core Features & API Endpoints (`/api/v1`)

### Authentication & Account
- `POST /auth/register`, `POST /auth/login`, `POST /auth/logout` — `httpOnly` JWT cookie auth (`Bearer` header also supported), rate-limited (`20` attempts / `15` min).
- `POST /auth/forgot`, `POST /auth/reset` — SHA-256 hashed 1-hour single-use reset tokens; resets invalidate older sessions. (Logs link to server output when `SMTP_HOST` is unset.)
- `GET /users/me`, `PATCH /users/me`, `DELETE /users/me` — Profile, starting balance, max risk %, daily loss limit, and permanent account + Cloudinary image deletion (`confirm: "DELETE"`).
- `GET /users/me/backup` — Full JSON backup of user profile and trades.

### Trades & Importer
- `POST /trades`, `GET /trades`, `GET /trades/:id`, `PATCH /trades/:id`, `DELETE /trades/:id`
  - Soft risk-limit checks (`409` with `warnings`, override with `acceptWarnings: true`).
  - Automatic pip value for USD pairs & Gold (`XAU/USD`: `0.01` pip size, `100` oz/lot), or `quoteToUsd` / `pipValuePerLot` for crosses.
- `POST /trades/:id/close` — Net P&L = `grossPnl + commission + swap` (supports `pnlOverride`).
- `POST /trades/:id/screenshot` — Magic-byte validated PNG/JPG upload (up to 5 MB) to Cloudinary.
- `GET /trades/export.csv` — Filtered CSV export with Excel UTF-8 BOM and formula-injection escaping.
- `POST /trades/import` — MT4/MT5 and native CSV import (`1000`-row cap, major FX pairs, per-user deduplication).

### Analytics, Calculator, Calendar & Assistant
- `POST /calculator/risk` — Position sizing, stop/reward pips, R:R ratio, and warning for `> 2%` risk.
- `GET /analytics/summary`, `GET /analytics/breakdown` — Win rate (excluding break-even), expectancy, profit factor, average R, net P&L, equity curve, max drawdown %, and groupings by setup, pair, session, emotion, and rule discipline.
- `GET /analytics/calendar?month=YYYY-MM&tzOffset=...` — Timezone-adjusted daily P&L grid.
- `POST /chatbot` — Rule-based performance assistant (30 req/min limit) using the same `metrics.js` formulas as the dashboard.

### UI & Visual Highlights
- **Live Candlestick Background:** `LiveTradingBackground.jsx` renders floating animated candlesticks, interactive node network, and market wave on `<canvas>` over subtle bull/bear artwork (`alive` / `minimal` / `off` modes).
- **Theme & Audio:** Light/Dark theme persistence (`localStorage`), synthesized Web Audio click/success/alert tones, live session & ticker bar (`MarketTicker.jsx`), and interactive setup cheat sheet (`PatternGuide.jsx`).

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

# Optional (Cloudinary chart screenshots)
CLOUDINARY_CLOUD_NAME=<cloud_name>
CLOUDINARY_API_KEY=<api_key>
CLOUDINARY_API_SECRET=<api_secret>

# Optional (SMTP password reset emails; if omitted, reset links print in server logs)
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
Latest verification: **8 of 8 test suites passed, 103 of 103 tests passed**; the client production build also passed.

### Production Build (Client)
```bash
cd client
npm run build
```

---

## 7. Security & Maintenance Notes

1. **Credential Rotation:** Rotate your MongoDB Atlas database user password (and update `MONGODB_URI` on Render and local `server/.env`) as well as `JWT_SECRET` on Render if those values were shared in screenshots or chat during setup.
2. **Render Cold Starts:** On Render's free tier, the API sleeps after inactivity; the first request after a break may take 30–50 seconds.
