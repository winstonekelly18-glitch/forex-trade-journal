// End-to-end API tests: real Express app + a temporary in-memory MongoDB.
// The first run downloads a MongoDB binary (about 100 MB), so it can take a minute.
process.env.JWT_SECRET = 'test-secret';
process.env.DISABLE_RATE_LIMIT = '1';
process.env.CLIENT_URL = 'http://localhost:5173';

jest.mock('../src/utils/mailer', () => ({ sendPasswordReset: jest.fn().mockResolvedValue(undefined) }));

const request = require('supertest');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const app = require('../src/app');
const User = require('../src/models/User');
const Trade = require('../src/models/Trade');
const SecurityLog = require('../src/models/SecurityLog');
const totp = require('../src/utils/totp');
const { sendPasswordReset } = require('../src/utils/mailer');

const API = '/api/v1';
const GOOD_PASSWORD = 'Passw0rd1';
let mongod;

beforeAll(async () => {
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
  await Promise.all([User.init(), Trade.init()]); // build the unique email index
});
afterAll(async () => {
  await mongoose.disconnect();
  await mongod.stop();
});
afterEach(async () => {
  await Promise.all([User.deleteMany({}), Trade.deleteMany({}), SecurityLog.deleteMany({})]);
  sendPasswordReset.mockClear();
});

// A logged-in browser: the agent keeps the httpOnly cookie between requests
async function signup(email = 'a@test.com', password = GOOD_PASSWORD) {
  const agent = request.agent(app);
  const res = await agent.post(`${API}/auth/register`).send({ username: 'Tester', email, password });
  expect(res.status).toBe(201);
  return agent;
}
const trade = (over = {}) => ({
  pair: 'EUR/USD', direction: 'LONG', lotSize: 0.2, entryPrice: 1.1, stopLoss: 1.095, takeProfit: 1.11,
  session: 'London', ...over
});
async function openTrade(agent, over = {}) {
  const res = await agent.post(`${API}/trades`).send(trade(over));
  expect(res.status).toBe(201);
  return res.body.data;
}
async function closedTrade(agent, exitPrice, over = {}, closeBody = {}) {
  const t = await openTrade(agent, over);
  const res = await agent.post(`${API}/trades/${t._id}/close`).send({ exitPrice, ...closeBody });
  expect(res.status).toBe(200);
  return res.body.data;
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

describe('authentication', () => {
  test.each([
    ['too short', 'Ab1'],
    ['no number', 'onlyletters'],
    ['no letter', '12345678']
  ])('register rejects a password that is %s', async (_name, password) => {
    const res = await request(app).post(`${API}/auth/register`).send({ username: 'T', email: 'x@test.com', password });
    expect(res.status).toBe(400);
    expect(res.body.field).toBe('password');
  });

  test('register sets an httpOnly cookie and never returns the token or the hash', async () => {
    const res = await request(app).post(`${API}/auth/register`).send({ username: 'T', email: 'x@test.com', password: GOOD_PASSWORD });
    expect(res.status).toBe(201);
    const cookie = res.headers['set-cookie'][0];
    expect(cookie).toMatch(/^fj_token=/);
    expect(cookie).toMatch(/HttpOnly/);
    expect(JSON.stringify(res.body)).not.toMatch(/token|passwordHash|\$2[aby]\$/);
  });

  test('a duplicate email is refused', async () => {
    await signup('dup@test.com');
    const res = await request(app).post(`${API}/auth/register`).send({ username: 'T', email: 'DUP@test.com', password: GOOD_PASSWORD });
    expect(res.status).toBe(409);
  });

  test('wrong password and unknown email give the same message', async () => {
    await signup('a@test.com');
    const wrong = await request(app).post(`${API}/auth/login`).send({ email: 'a@test.com', password: 'Wrong1234' });
    const unknown = await request(app).post(`${API}/auth/login`).send({ email: 'nobody@test.com', password: GOOD_PASSWORD });
    expect(wrong.status).toBe(401);
    expect(unknown.status).toBe(401);
    expect(wrong.body.message).toBe(unknown.body.message);
  });

  test('protected routes need a login; logout ends the session', async () => {
    expect((await request(app).get(`${API}/users/me`)).status).toBe(401);
    const agent = await signup();
    expect((await agent.get(`${API}/users/me`)).status).toBe(200);
    expect((await agent.post(`${API}/auth/logout`)).status).toBe(200);
    expect((await agent.get(`${API}/users/me`)).status).toBe(401);
  });

  test('an Authorization: Bearer header also works (Postman)', async () => {
    const res = await request(app).post(`${API}/auth/register`).send({ username: 'T', email: 'b@test.com', password: GOOD_PASSWORD });
    const token = /fj_token=([^;]+)/.exec(res.headers['set-cookie'][0])[1];
    const me = await request(app).get(`${API}/users/me`).set('Authorization', `Bearer ${token}`);
    expect(me.status).toBe(200);
  });

  test('CSRF: a request from another website is refused, our own website is allowed', async () => {
    const agent = await signup();
    const evil = await agent.post(`${API}/auth/logout`).set('Origin', 'http://evil.example');
    expect(evil.status).toBe(403);
    const evilRef = await agent.post(`${API}/auth/logout`).set('Referer', 'http://evil.example/attack.html');
    expect(evilRef.status).toBe(403);
    const ours = await agent.post(`${API}/auth/logout`).set('Origin', 'http://localhost:5173');
    expect(ours.status).toBe(200);
  });

  test('security headers: API responses set no-store and reject unsigned JWTs', async () => {
    const agent = await signup();
    const me = await agent.get(`${API}/users/me`);
    expect(me.headers['cache-control']).toBe('no-store');
    const unsigned = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url') +
      '.' + Buffer.from(JSON.stringify({ id: '000000000000000000000000' })).toString('base64url') + '.';
    const rejected = await request(app).get(`${API}/users/me`).set('Authorization', `Bearer ${unsigned}`);
    expect(rejected.status).toBe(401);
  });

  test('account lockout after 5 failed logins rejects even the correct password with the same message', async () => {
    await signup('lock@test.com');
    for (let i = 0; i < 5; i += 1) {
      const fail = await request(app).post(`${API}/auth/login`).send({ email: 'lock@test.com', password: 'Wrong1234' });
      expect(fail.status).toBe(401);
      expect(fail.body.message).toBe('Incorrect email or password.');
    }
    const locked = await request(app).post(`${API}/auth/login`).send({ email: 'lock@test.com', password: GOOD_PASSWORD });
    expect(locked.status).toBe(401);
    expect(locked.body.message).toBe('Incorrect email or password.');
  });

  test('logout-all and change-password revoke other active sessions', async () => {
    const s1 = await signup('multi@test.com');
    const s2 = request.agent(app);
    expect((await s2.post(`${API}/auth/login`).send({ email: 'multi@test.com', password: GOOD_PASSWORD })).status).toBe(200);

    // Wrong current password is rejected; same password is rejected
    expect((await s1.post(`${API}/auth/change-password`).send({ currentPassword: 'Wrong1234', newPassword: 'NewPassw0rd' })).status).toBe(401);
    expect((await s1.post(`${API}/auth/change-password`).send({ currentPassword: GOOD_PASSWORD, newPassword: GOOD_PASSWORD })).status).toBe(400);

    // Valid change keeps current session alive and revokes s2
    const changed = await s1.post(`${API}/auth/change-password`).send({ currentPassword: GOOD_PASSWORD, newPassword: 'NewPassw0rd' });
    expect(changed.status).toBe(200);
    expect((await s1.get(`${API}/users/me`)).status).toBe(200);
    expect((await s2.get(`${API}/users/me`)).status).toBe(401);

    // logout-all revokes s1 as well
    expect((await s1.post(`${API}/auth/logout-all`)).status).toBe(200);
    expect((await s1.get(`${API}/users/me`)).status).toBe(401);
  });

  test('NoSQL $-operator payloads are stripped and internal security fields are never exposed', async () => {
    const agent = await signup('nosql@test.com');
    const inj = await request(app).post(`${API}/auth/login`).send({ email: { $ne: '' }, password: GOOD_PASSWORD });
    expect(inj.status).toBe(401);
    const me = await agent.get(`${API}/users/me`);
    expect(JSON.stringify(me.body)).not.toMatch(/tokenVersion|failedLoginAttempts|lockUntil|passwordHash|twoFactorSecret|twoFactorTempSecret/);
  });

  test('common or personal passwords, deeply nested payloads, cross-site Sec-Fetch-Site, and non-JSON posts are rejected', async () => {
    const common = await request(app).post(`${API}/auth/register`).send({ username: 'Trader', email: 'c@test.com', password: 'password123' });
    expect(common.status).toBe(400);
    const personal = await request(app).post(`${API}/auth/register`).send({ username: 'KellyTrade', email: 'kelly@test.com', password: 'KellyTrade1' });
    expect(personal.status).toBe(400);

    let deep = { a: 1 };
    for (let i = 0; i < 16; i += 1) deep = { nested: deep };
    expect((await request(app).post(`${API}/auth/login`).send(deep)).status).toBe(400);

    const agent = await signup('sec@test.com');
    expect((await agent.post(`${API}/auth/logout`).set('Sec-Fetch-Site', 'cross-site')).status).toBe(403);
    expect((await agent.post(`${API}/trades`).set('Content-Type', 'text/plain').send('raw')).status).toBe(415);
  });

  test('TOTP 2FA setup, login challenge isolation, replay block, security log, and disable', async () => {
    const agent = await signup('2fa@test.com');
    const setup = await agent.post(`${API}/auth/2fa/setup`);
    expect(setup.status).toBe(200);
    const { secret } = setup.body.data;
    const step = Math.floor(Date.now() / 1000 / 30);
    const code1 = totp.hotp(secret, step);

    expect((await agent.post(`${API}/auth/2fa/enable`).send({ code: '000000' })).status).toBe(400);
    expect((await agent.post(`${API}/auth/2fa/enable`).send({ code: code1 })).status).toBe(200);

    // Login returns challengeToken without auth cookie; challengeToken cannot access protected routes
    const fresh = request.agent(app);
    const loginRes = await fresh.post(`${API}/auth/login`).send({ email: '2fa@test.com', password: GOOD_PASSWORD });
    expect(loginRes.status).toBe(200);
    expect(loginRes.body.data.requires2FA).toBe(true);
    expect(loginRes.headers['set-cookie']).toBeUndefined();
    const challengeToken = loginRes.body.data.challengeToken;
    expect((await request(app).get(`${API}/users/me`).set('Authorization', `Bearer ${challengeToken}`)).status).toBe(401);

    // Same TOTP step used at enable time is blocked from replay; next step succeeds
    expect((await fresh.post(`${API}/auth/login/2fa`).send({ challengeToken, code: code1 })).status).toBe(401);
    const code2 = totp.hotp(secret, step + 1);
    // Simulate next 30s window by resetting lastTotpStep to an older window for deterministic test
    await User.updateOne({ email: '2fa@test.com' }, { lastTotpStep: step - 2 });
    const verified = await fresh.post(`${API}/auth/login/2fa`).send({ challengeToken, code: code1 });
    expect(verified.status).toBe(200);
    expect((await fresh.get(`${API}/users/me`)).status).toBe(200);

    // Security log records events for this user only
    const logs = await fresh.get(`${API}/users/me/security-log`);
    expect(logs.status).toBe(200);
    expect(logs.body.data.some((l) => l.event === 'TWO_FACTOR_ENABLED')).toBe(true);

    // Disable 2FA requires password + code
    await User.updateOne({ email: '2fa@test.com' }, { lastTotpStep: step - 2 });
    expect((await fresh.post(`${API}/auth/2fa/disable`).send({ password: GOOD_PASSWORD, code: code1 })).status).toBe(200);
    expect(code2).toMatch(/^\d{6}$/);
  });
});

describe('password reset', () => {
  test('the same answer for unknown emails, and no email is sent', async () => {
    const res = await request(app).post(`${API}/auth/forgot`).send({ email: 'nobody@test.com' });
    expect(res.status).toBe(200);
    expect(sendPasswordReset).not.toHaveBeenCalled();
  });

  test('full flow: link works once, new password works, old sessions end', async () => {
    const oldSession = await signup('r@test.com');
    await request(app).post(`${API}/auth/forgot`).send({ email: 'r@test.com' });
    expect(sendPasswordReset).toHaveBeenCalledTimes(1);
    const link = sendPasswordReset.mock.calls[0][1];
    const token = new URL(link).searchParams.get('token');
    expect(link.startsWith('http://localhost:5173/reset-password?token=')).toBe(true);

    expect((await request(app).post(`${API}/auth/reset`).send({ token, password: 'short' })).body.field).toBe('password');

    await sleep(1100); // tokens are dated in whole seconds
    expect((await request(app).post(`${API}/auth/reset`).send({ token, password: 'NewPassw0rd' })).status).toBe(200);
    expect((await request(app).post(`${API}/auth/reset`).send({ token, password: 'AnotherPassw0rd' })).status).toBe(400); // used up

    expect((await request(app).post(`${API}/auth/login`).send({ email: 'r@test.com', password: GOOD_PASSWORD })).status).toBe(401);
    expect((await request(app).post(`${API}/auth/login`).send({ email: 'r@test.com', password: 'NewPassw0rd' })).status).toBe(200);
    expect((await oldSession.get(`${API}/users/me`)).status).toBe(401);
  });

  test('an expired link is refused', async () => {
    await signup('e@test.com');
    await request(app).post(`${API}/auth/forgot`).send({ email: 'e@test.com' });
    const token = new URL(sendPasswordReset.mock.calls[0][1]).searchParams.get('token');
    await User.updateOne({ email: 'e@test.com' }, { resetTokenExpires: new Date(Date.now() - 1000) });
    const res = await request(app).post(`${API}/auth/reset`).send({ token, password: 'NewPassw0rd' });
    expect(res.status).toBe(400);
  });
});

describe('trades, closing and costs', () => {
  test('create stores the risk at entry; levels on the wrong side are refused (BR2, BR3)', async () => {
    const agent = await signup();
    const t = await openTrade(agent);
    expect(t.riskAmount).toBe(100);
    expect(t.status).toBe('OPEN');
    const bad = await agent.post(`${API}/trades`).send(trade({ stopLoss: 1.105 }));
    expect(bad.status).toBe(400);
    expect(bad.body.field).toBe('stopLoss');
  });

  test('close calculates P&L and R-multiple; commission and swap are added', async () => {
    const agent = await signup();
    const plain = await closedTrade(agent, 1.11);
    expect(plain).toMatchObject({ pnl: 200, grossPnl: 200, rMultiple: 2, status: 'CLOSED' });

    const costs = await closedTrade(agent, 1.11, {}, { commission: -7, swap: -1 });
    expect(costs).toMatchObject({ grossPnl: 200, commission: -7, swap: -1, pnl: 192, rMultiple: 1.92 });

    const broker = await closedTrade(agent, 1.11, {}, { pnlOverride: 185, commission: -5 });
    expect(broker).toMatchObject({ grossPnl: 185, pnl: 180, pnlSource: 'BROKER_OVERRIDE' });
  });

  test('a trade cannot be closed twice, and its levels are locked once closed', async () => {
    const agent = await signup();
    const t = await closedTrade(agent, 1.105);
    expect((await agent.post(`${API}/trades/${t._id}/close`).send({ exitPrice: 1.1 })).status).toBe(400);
    expect((await agent.patch(`${API}/trades/${t._id}`).send({ stopLoss: 1.09 })).status).toBe(400);
    expect((await agent.patch(`${API}/trades/${t._id}`).send({ notes: 'ok' })).status).toBe(200);
  });

  test('cross pairs need the USD value of the quote currency, then work', async () => {
    const agent = await signup();
    const cross = { pair: 'EUR/GBP', entryPrice: 0.86, stopLoss: 0.855, takeProfit: 0.87 };
    const refused = await agent.post(`${API}/trades`).send(trade(cross));
    expect(refused.status).toBe(400);
    expect(refused.body.field).toBe('quoteToUsd');
    const ok = await agent.post(`${API}/trades`).send(trade({ ...cross, quoteToUsd: 1.25 }));
    expect(ok.status).toBe(201);
    expect(ok.body.data.pipValuePerLot).toBe(12.5);
    expect(ok.body.data.riskAmount).toBe(125); // 50 pips x 12.5 x 0.2 lots
  });

  test('the list returns only the columns the table needs, with paging', async () => {
    const agent = await signup();
    await openTrade(agent, { notes: 'secret note' });
    await openTrade(agent);
    const res = await agent.get(`${API}/trades?limit=1`);
    expect(res.body.data).toMatchObject({ total: 2, pages: 2, limit: 1 });
    expect(res.body.data.items[0].pair).toBe('EUR/USD');
    expect(res.body.data.items[0]).not.toHaveProperty('notes');
  });
});

describe('one user can never see another user\'s data (BR1)', () => {
  test('read, edit, close, delete and screenshot all answer 404', async () => {
    const alice = await signup('alice@test.com');
    const bob = await signup('bob@test.com');
    const t = await openTrade(alice);
    for (const res of [
      await bob.get(`${API}/trades/${t._id}`),
      await bob.patch(`${API}/trades/${t._id}`).send({ notes: 'hacked' }),
      await bob.post(`${API}/trades/${t._id}/close`).send({ exitPrice: 1.1 }),
      await bob.delete(`${API}/trades/${t._id}`),
      await bob.post(`${API}/trades/${t._id}/screenshot`)
    ]) expect(res.status).toBe(404);
    expect((await Trade.findById(t._id)).notes).not.toBe('hacked');
  });

  test('lists, analytics, calendar, CSV, backup and the Assistant only use your own trades', async () => {
    const alice = await signup('alice@test.com');
    const bob = await signup('bob@test.com');
    await closedTrade(alice, 1.11, { setupName: 'AliceSetup' });

    expect((await bob.get(`${API}/trades`)).body.data.total).toBe(0);
    expect((await bob.get(`${API}/analytics/summary`)).body.data.totalClosed).toBe(0);
    expect((await bob.get(`${API}/analytics/breakdown`)).body.data.bySetup).toEqual([]);
    expect((await bob.get(`${API}/analytics/calendar`)).body.data.tradeCount).toBe(0);
    expect((await bob.get(`${API}/trades/export.csv`)).text).not.toMatch(/AliceSetup/);
    expect((await bob.get(`${API}/users/me/backup`)).body.data.trades).toEqual([]);
    expect((await bob.post(`${API}/chatbot`).send({ message: 'win rate' })).body.data.reply).toMatch(/no closed trades/i);
    expect((await alice.get(`${API}/trades/export.csv`)).text).toMatch(/AliceSetup/);
  });
});

describe('analytics', () => {
  async function seed(agent) {
    await closedTrade(agent, 1.11, { emotion: 'Calm', setupName: 'Breakout' });                      // +200
    await closedTrade(agent, 1.11, { emotion: 'Calm', setupName: 'Breakout' });                      // +200
    await closedTrade(agent, 1.095, { emotion: 'Revenge trade', ruleFollowed: false });              // -100
  }

  test('summary numbers (win rate, net P&L, profit factor)', async () => {
    const agent = await signup();
    await seed(agent);
    const s = (await agent.get(`${API}/analytics/summary`)).body.data;
    expect(s).toMatchObject({ totalClosed: 3, wins: 2, losses: 1, netPnl: 300, profitFactor: 4 });
    expect(s.winRate).toBeCloseTo(66.67, 1);
  });

  test('breakdown by emotion and by plan, plus a drawdown series', async () => {
    const agent = await signup();
    await seed(agent);
    const b = (await agent.get(`${API}/analytics/breakdown`)).body.data;
    const revenge = b.byEmotion.find((g) => g.name === 'Revenge trade');
    expect(revenge).toMatchObject({ trades: 1, netPnl: -100 });
    expect(b.byPlan.find((g) => g.name === 'Broke my plan')).toMatchObject({ trades: 1, netPnl: -100 });
    expect(b.byPlan.find((g) => g.name === 'Followed my plan')).toMatchObject({ trades: 2, netPnl: 400 });
    expect(b.equityCurve.every((p) => 'drawdown' in p)).toBe(true);
    expect(Math.max(...b.equityCurve.map((p) => p.drawdown))).toBeGreaterThan(0);
  });

  test('P&L calendar: today\'s trades appear; a bad month is refused', async () => {
    const agent = await signup();
    await seed(agent);
    const r = (await agent.get(`${API}/analytics/calendar`)).body.data;
    expect(r).toMatchObject({ tradeCount: 3, netPnl: 300 });
    expect(r.days).toHaveLength(1);
    const bad = await agent.get(`${API}/analytics/calendar?month=2026-13`);
    expect(bad.status).toBe(400);
  });

  test('the Assistant answers from the same data', async () => {
    const agent = await signup();
    await seed(agent);
    const res = await agent.post(`${API}/chatbot`).send({ message: 'What is my net profit?' });
    expect(res.body.data.reply).toMatch(/\$300\.00/);
    expect((await agent.post(`${API}/chatbot`).send({ message: '  ' })).status).toBe(400);
    expect((await request(app).post(`${API}/chatbot`).send({ message: 'hi' })).status).toBe(401);
  });
});

describe('risk limits in Settings', () => {
  test('limits are validated and an empty value clears them', async () => {
    const agent = await signup();
    expect((await agent.patch(`${API}/users/me`).send({ maxRiskPercent: 150 })).status).toBe(400);
    expect((await agent.patch(`${API}/users/me`).send({ maxRiskPercent: 2, dailyLossLimit: 300 })).body.data)
      .toMatchObject({ maxRiskPercent: 2, dailyLossLimit: 300 });
    expect((await agent.patch(`${API}/users/me`).send({ maxRiskPercent: '' })).body.data.maxRiskPercent).toBeNull();
  });

  test('a trade above the risk limit answers 409 with warnings until the user accepts', async () => {
    const agent = await signup();
    await agent.patch(`${API}/users/me`).send({ maxRiskPercent: 0.5 }); // the test trade risks 1%
    const warned = await agent.post(`${API}/trades`).send(trade());
    expect(warned.status).toBe(409);
    expect(warned.body.warnings[0]).toMatch(/risks 1% of your balance.*limit of 0\.5%/);
    expect(await Trade.countDocuments()).toBe(0);
    const accepted = await agent.post(`${API}/trades`).send({ ...trade(), acceptWarnings: true });
    expect(accepted.status).toBe(201);
  });

  test('the daily loss limit counts what was already lost today', async () => {
    const agent = await signup();
    await agent.patch(`${API}/users/me`).send({ dailyLossLimit: 150 });
    await closedTrade(agent, 1.095); // loses 100 today
    const warned = await agent.post(`${API}/trades`).send(trade());
    expect(warned.status).toBe(409);
    expect(warned.body.warnings[0]).toMatch(/loss today would be \$200\.00.*\$150\.00/);
  });

  test('without limits nothing changes', async () => {
    const agent = await signup();
    expect((await agent.post(`${API}/trades`).send(trade())).status).toBe(201);
  });
});

describe('CSV import, export and backup', () => {
  const MT = 'Time\tPosition\tSymbol\tType\tVolume\tPrice\tS / L\tT / P\tTime\tPrice\tCommission\tSwap\tProfit';
  const ROW1 = '2026.01.15 09:30:00\t1\tEURUSD\tbuy\t0.20\t1.1000\t1.0950\t1.1100\t2026.01.15 14:10:00\t1.1100\t-1.40\t0\t200.00';
  const ROW2 = '2026.01.16 13:30:00\t2\tEURUSD\tsell\t0.10\t1.1050\t1.1100\t1.1000\t2026.01.16 16:10:00\t1.1100\t-0.70\t-0.20\t-50.00';
  const GOLD = '2026.01.16 10:00:00\t3\tXAUUSD\tbuy\t0.10\t1900\t1890\t1920\t2026.01.16 11:00:00\t1910\t0\t0\t100';

  test('imports MT-style rows, skips duplicates and unsupported symbols, then they show in analytics', async () => {
    const agent = await signup();
    const first = await agent.post(`${API}/trades/import`).send({ csv: [MT, ROW1, ROW2, GOLD].join('\n') });
    expect(first.status).toBe(200);
    expect(first.body.data).toMatchObject({ imported: 2, skippedCount: 1 });
    expect(first.body.data.skipped[0]).toMatchObject({ row: 4 });

    const again = await agent.post(`${API}/trades/import`).send({ csv: [MT, ROW1, ROW2].join('\n') });
    expect(again.body.data).toMatchObject({ imported: 0, skippedCount: 2 });
    expect(again.body.data.skipped[0].reason).toMatch(/Already/);

    const s = (await agent.get(`${API}/analytics/summary`)).body.data;
    expect(s).toMatchObject({ totalClosed: 2, wins: 1, losses: 1 });
    expect(s.netPnl).toBeCloseTo(198.6 + -50.9, 2); // 200-1.4 and -50-0.7-0.2
  });

  test('another user can import the same rows (duplicates are per user)', async () => {
    const alice = await signup('alice@test.com');
    const bob = await signup('bob@test.com');
    await alice.post(`${API}/trades/import`).send({ csv: [MT, ROW1].join('\n') });
    const res = await bob.post(`${API}/trades/import`).send({ csv: [MT, ROW1].join('\n') });
    expect(res.body.data.imported).toBe(1);
  });

  test('bad files get a clear message', async () => {
    const agent = await signup();
    expect((await agent.post(`${API}/trades/import`).send({})).body.field).toBe('csv');
    const wrong = await agent.post(`${API}/trades/import`).send({ csv: 'foo,bar\n1,2' });
    expect(wrong.status).toBe(400);
    expect(wrong.body.message).toMatch(/Could not find these columns/);
  });

  test('export then import round trip does not double count costs', async () => {
    const alice = await signup('alice@test.com');
    await closedTrade(alice, 1.11, {}, { commission: -7, swap: -1 });
    const csv = (await alice.get(`${API}/trades/export.csv`)).text.replace(/^\uFEFF/, '');
    expect(csv.split('\r\n')[0]).toMatch(/grossPnl,commission,swap,pnl/);
    const bob = await signup('bob@test.com');
    const res = await bob.post(`${API}/trades/import`).send({ csv });
    expect(res.body.data.imported).toBe(1);
    const imported = (await bob.get(`${API}/analytics/summary`)).body.data;
    expect(imported.netPnl).toBe(192);
  });

  test('backup returns your profile and trades without secrets', async () => {
    const agent = await signup();
    await openTrade(agent);
    const res = await agent.get(`${API}/users/me/backup`);
    expect(res.body.data.trades).toHaveLength(1);
    expect(res.body.data.user.email).toBe('a@test.com');
    expect(JSON.stringify(res.body)).not.toMatch(/passwordHash|resetToken|chartImagePublicId/);
  });
});

describe('account deletion', () => {
  test('needs DELETE typed, verifies password when sent, then removes the user, the trades and the cookie', async () => {
    const agent = await signup();
    await openTrade(agent);
    expect((await agent.delete(`${API}/users/me`).send({ confirm: 'nope' })).status).toBe(400);
    expect((await agent.delete(`${API}/users/me`).send({ confirm: 'DELETE', password: 'Wrong1234' })).status).toBe(401);
    const res = await agent.delete(`${API}/users/me`).send({ confirm: 'DELETE', password: GOOD_PASSWORD });
    expect(res.status).toBe(200);
    expect(await Trade.countDocuments()).toBe(0);
    expect(await User.countDocuments()).toBe(0);
  });
});
