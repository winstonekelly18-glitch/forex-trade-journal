// Rate limiting is switched OFF in api.test.js; this file leaves it on.
process.env.JWT_SECRET = 'test-secret';
const request = require('supertest');
const app = require('../src/app');

test('login allows 20 tries, then answers 429 with a normal error body', async () => {
  let last;
  for (let i = 0; i < 20; i += 1) last = await request(app).post('/api/v1/auth/login').send({});
  expect(last.status).toBe(401);
  const blocked = await request(app).post('/api/v1/auth/login').send({});
  expect(blocked.status).toBe(429);
  expect(blocked.body).toEqual({ success: false, message: 'Too many attempts. Please wait a few minutes and try again.' });
});
