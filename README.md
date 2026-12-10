# Forex Trade Journal and Performance Analytics Dashboard

MERN app for KCA University unit 2205. Log trades, calculate risk before you trade,
and see win rate, expectancy, profit factor, average R, net P&L, max drawdown, an equity curve,
a drawdown chart and a P&L calendar.

## 1. What you need
- Node.js (LTS) and VS Code
- A free MongoDB Atlas cluster (get the connection string)
- A free Cloudinary account (only needed for chart screenshots)

## 2. Set up the API (terminal 1)
```bash
cd server
npm install
cp .env.example .env      # Windows: copy .env.example .env
```
Open `server/.env` and fill in:
- `MONGODB_URI` - your Atlas connection string
- `JWT_SECRET` - any long random text (e.g. 40+ random characters)
- `CLOUDINARY_*` - from your Cloudinary dashboard (skip for now if you want; everything except screenshots works)
- `SMTP_*` and `MAIL_FROM` - only for password reset emails (see section 7). Leave them empty in development: the reset link is printed in this terminal instead.

Then run:
```bash
npm run dev
```
You should see `MongoDB connected` and `API running on http://localhost:5000`.

## 3. Set up the website (terminal 2)
```bash
cd client
npm install
npm run dev
```
Open http://localhost:5173, register, and start logging trades.
Use `http://localhost:5173`, not `127.0.0.1`, because the login cookie and CORS are set for `localhost`.

## 4. Run the tests
```bash
cd server
npm test
```
- Unit tests check every hand-worked example from your Test Plan (cases A-C, closing cases,
  metrics data sets 1 and 2, edge cases, CSV escaping), plus the CSV importer, the calendar and the Assistant.
- `tests/api.test.js` tests the real API endpoints against a temporary in-memory MongoDB
  (login and cookies, user isolation, risk limits, CSV import, password reset, CSRF).
  **The first run downloads a MongoDB program of about 100 MB, so it can take a minute.**
- `tests/ratelimit.test.js` checks the 429 response after too many login attempts.

GitHub runs the same tests on every push (`.github/workflows/ci.yml`).

## 5. Folder guide
- `server/src/utils/calc.js` - ALL the risk / P&L / R formulas (change formulas only here)
- `server/src/services/metrics.js` - win rate, expectancy, profit factor, drawdown
- `server/src/services/calendar.js` - P&L per day for the calendar
- `server/src/controllers/` - what each API route does
- `server/src/controllers/chatbot.js` - the Assistant: keyword rules that answer from your own trade metrics
- `server/src/controllers/importer.js` - CSV import (MT4/MT5 style and this app's own export)
- `server/src/middleware/originCheck.js` - CSRF protection for the login cookie
- `server/src/models/` - User and Trade database schemas
- `client/src/pages/` - the screens
- `docs/NEW-FEATURES.md` - the newer features with endpoints, rules and tests, for your SRS, SDS and Test Plan

## 6. Deploying (see your Implementation Plan D7)
The login is an httpOnly cookie. Browsers only keep a cookie across two different websites
(Vercel and Render) in some cases, so there are two ways to deploy. **Option A is the reliable one.**

**Option A - one site through a proxy (recommended)**
- Frontend on Vercel: open `client/vercel.json` and replace `YOUR-API-NAME` with your Render service name.
  Leave `VITE_API_URL` empty. Vercel then forwards `/api` to Render, so the browser sees one site.
- API on Render: set every variable from `server/.env.example`, with `CLIENT_URL` = your Vercel address
  (no trailing slash) and `COOKIE_SAMESITE=lax`.

**Option B - two separate sites**
- Frontend: set `VITE_API_URL` to your API address (e.g. `https://your-api.onrender.com`).
- API: `CLIENT_URL` = your frontend address, `COOKIE_SAMESITE` empty (production then uses `None` + `Secure`).
  Safari and some privacy settings block cookies between sites, so users may be logged out on every page.

## 7. Password reset email
Set `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` and `MAIL_FROM` on the API.
Any SMTP service works (for example Brevo or Mailtrap on a free plan, or Gmail with an app password).
Without them, the reset link is printed in the server log and no email is sent.

## Known limits (state these in your report)
- The Assistant is rule-based: it only understands the question types listed on its page and uses no AI service.
- Rate limits: register, login and the password reset forms allow 20 tries per 15 minutes per IP address, and the Assistant allows 30 questions per minute. Too many requests get a 429 message.
- Speed work done: pages load on demand (code splitting), responses are gzip-compressed, the analytics, history and Assistant queries fetch only the fields they need, and a `userId + status + openedAt` index supports the date-range analytics query.
- Free hosting (e.g. Render) puts the API to sleep after a period of no use, so the first request after a break can take 30 to 60 seconds. Say this in your report.
- Pip value is automatic for pairs with USD as base or quote on a USD account. For crosses (EUR/GBP) the user types the USD value of the quote currency, or the pip value from the broker. Only USD accounts are supported.
- Commission and swap are entered by hand when a trade is closed (a cost is negative). They are not part of the risk calculator's lot size.
- The login token is an httpOnly cookie, so page scripts cannot read it. The API also accepts an `Authorization: Bearer` header for tools like Postman. The CSRF protection checks the `Origin` header of every changing request.
- Email verification is not included. Anyone can register with any email address, and only password reset uses email.
- Risk limits only warn; the user can always save the trade anyway. "Today" for the daily loss limit is the UTC day, while the calendar uses the browser's own time zone.
- CSV import: only closed trades on major pairs (USD EUR GBP JPY CHF AUD NZD CAD), up to 1000 rows per file. Times in the file are read as UTC, and the session is guessed from the opening hour. MT4's HTML report is not supported, only CSV.
- Dark mode and the calendar were checked by building the app and reading the code, not by looking at them in every browser. Run Lighthouse in Chrome (DevTools, Lighthouse tab) for your accessibility evidence.
- Analytics filter closed trades with a MongoDB query and calculate in JavaScript (so the formulas are unit-tested). Move to `$group` pipelines if the performance test (TC42) needs it.
