const { test } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { createApp } = require('../src/app');

const app = createApp({ databaseStatus: () => 'disconnected' });

test('GET /api/health is available independently of MongoDB', async () => {
  const response = await request(app).get('/api/health').expect(200);
  assert.equal(response.body.data.status, 'ok');
  assert.equal(response.body.data.database, 'disconnected');
  assert.equal(typeof response.body.data.timestamp, 'string');
});

test('unknown paths use the centralized 404 JSON response', async () => {
  const response = await request(app).get('/api/missing').expect(404);
  assert.equal(response.body.error.code, 'NOT_FOUND');
});

test('malformed JSON uses the centralized error response', async () => {
  const response = await request(app)
    .post('/api/missing')
    .set('Content-Type', 'application/json')
    .send('{"broken":')
    .expect(400);

  assert.deepEqual(response.body, {
    error: {
      code: 'INVALID_JSON',
      message: 'Request body contains invalid JSON.',
    },
  });
});

test('health endpoint validates its query parameters', async () => {
  const response = await request(app).get('/api/health?detail=invalid').expect(400);
  assert.equal(response.body.error.code, 'VALIDATION_ERROR');
});

test('security headers are provided by Helmet', async () => {
  const response = await request(app).get('/api/health').expect(200);
  assert.equal(response.headers['x-content-type-options'], 'nosniff');
  assert.equal(response.headers['x-powered-by'], undefined);
});

test('CORS allows configured origins and rejects unknown origins', async () => {
  const corsApp = createApp({
    corsOrigins: ['https://vendor.example'],
    databaseStatus: () => 'disconnected',
  });

  const allowed = await request(corsApp)
    .get('/api/health')
    .set('Origin', 'https://vendor.example')
    .expect(200);
  assert.equal(
    allowed.headers['access-control-allow-origin'],
    'https://vendor.example',
  );

  const rejected = await request(corsApp)
    .get('/api/health')
    .set('Origin', 'https://unapproved.example')
    .expect(403);
  assert.equal(rejected.body.error.code, 'CORS_ORIGIN_DENIED');
});

test('rate limiting returns the standard 429 response', async () => {
  const limitedApp = createApp({
    rateLimitWindowMs: 60_000,
    rateLimitMax: 1,
    databaseStatus: () => 'disconnected',
  });

  await request(limitedApp).get('/api/health').expect(200);
  const response = await request(limitedApp).get('/api/health').expect(429);
  assert.equal(response.body.error.code, 'RATE_LIMITED');
});
