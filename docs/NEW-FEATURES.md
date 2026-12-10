# New features: notes for your SRS, SDS and Test Plan

Use this page to update your documents. Requirement numbers are suggestions: rename them to fit your SRS.

## 1. Features and where they live

| Feature | Screen | API | Main code |
|---|---|---|---|
| Assistant (rule-based chatbot) | Assistant | `POST /chatbot` | `controllers/chatbot.js` |
| Emotion and plan analytics, drawdown chart | Dashboard | `GET /analytics/breakdown` | `controllers/analytics.js`, `services/metrics.js` |
| P&L calendar | Calendar | `GET /analytics/calendar?month=YYYY-MM&tzOffset=` | `services/calendar.js` |
| CSV import (MT4/MT5 and own export) | History | `POST /trades/import` | `controllers/importer.js`, `utils/csv.js` |
| Commission and swap | Trade page (close form) | `POST /trades/:id/close` | `controllers/trades.js` |
| Cross pairs (EUR/GBP...) | New trade, Calculator | `POST /trades`, `POST /calculator/risk` | `utils/calc.js` |
| Risk limits | Settings, New trade | `PATCH /users/me`, `POST /trades` (409) | `controllers/trades.js` |
| httpOnly cookie login, logout | all | `POST /auth/login`, `/auth/logout` | `controllers/auth.js`, `middleware/auth.js` |
| CSRF origin check | all | every POST, PATCH, DELETE | `middleware/originCheck.js` |
| Password rules | Register | `POST /auth/register` | `utils/validate.js` |
| Password reset by email | Forgot password | `POST /auth/forgot`, `POST /auth/reset` | `controllers/auth.js`, `utils/mailer.js` |
| JSON backup | Settings | `GET /users/me/backup` | `controllers/auth.js` |
| Rate limiting | login, register, reset, Assistant | HTTP 429 | `routes/index.js` |
| Dark mode, skip link | all | none | `index.css`, `components/Layout.jsx` |

## 2. Business rules added

- **BR-A1** Net P&L = gross P&L + commission + swap. Every metric uses net P&L. Costs are typed as the broker shows them (a cost is negative).
- **BR-A2** For a cross pair the pip value = pip size x 100,000 x (USD value of 1 unit of the quote currency).
- **BR-A3** Risk limits only warn. The API answers 409 with the warnings until the request is repeated with `acceptWarnings: true`.
- **BR-A4** A password needs 8 to 72 characters with at least one letter and one number.
- **BR-A5** A reset link works once, for 1 hour. Only a SHA-256 hash of the token is stored. A password reset signs out every older session.
- **BR-A6** The forgot-password form gives the same answer whether or not the email has an account.
- **BR-A7** A request that changes data and comes from another website (wrong `Origin`) is refused with 403.
- **BR-A8** CSV import skips a row that is already in the user's journal (same pair, open time, entry price and lots). Duplicates are checked per user.
- **BR-A9** A break-even trade ends a winning or losing streak in the Assistant.

## 3. Test cases (all automated)

| Area | Test file | What it proves |
|---|---|---|
| Cross-pair formulas | `calc.test.js` | EUR/GBP at 1.25 gives pip value 12.5; JPY quote keeps pip size 0.01; error names the quote currency |
| Drawdown series | `metrics.test.js` | data set 2 gives 0, 0, 10, 4.17, 20, 8.33 (%) |
| CSV reader | `csv.test.js` | quotes, line breaks in quotes, separators, BOM |
| CSV import rules | `importer.test.js` | MT5 layout, decimal commas, cross pip value, skipped rows with reasons, no double counting of costs |
| Calendar | `calendar.test.js` | grouping by day, time zone shift, month range |
| Assistant | `chatbot.test.js` | metrics, periods, streaks, best and worst groups, emotions, empty cases |
| Rate limit | `ratelimit.test.js` | 20 tries allowed, then 429 with the normal error body |
| Login and cookies | `api.test.js` | httpOnly cookie, no token or hash in the body, same message for wrong password and unknown email, logout, Bearer header |
| CSRF | `api.test.js` | foreign Origin gets 403, own Origin is allowed |
| Password reset | `api.test.js` | link works once, new password works, old sessions end, expired link refused, no email for unknown addresses |
| User isolation (BR1) | `api.test.js` | another user gets 404 on read, edit, close, delete, screenshot; lists, analytics, calendar, CSV, backup and Assistant show only own data |
| Closing with costs | `api.test.js` | 200 gross, -7 commission, -1 swap gives 192 net and 1.92R; broker override |
| Risk limits | `api.test.js` | 409 with warnings, saved only with `acceptWarnings`, daily loss counts earlier losses |
| CSV import and export | `api.test.js` | imports, skips duplicates and unsupported symbols, per-user duplicates, export then import gives the same net P&L |
| Account deletion | `api.test.js` | needs DELETE typed; trades and user removed |

## 4. Things to say in your report

- **Security:** the login token moved from localStorage to an httpOnly cookie, so a script injected into the page cannot steal it (XSS). Because cookies are sent automatically, CSRF protection was added (Origin check plus SameSite).
- **Performance:** the first page download fell from about 600 kB to about 180 kB through code splitting, and the history, analytics and Assistant queries load only the fields they need.
- **Not done on purpose:** email verification (it would lock out demo accounts when no email service is set up), a restore-from-backup feature, and MT4 HTML report import.
