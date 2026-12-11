const request = require('supertest');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const app = require('../src/app');

let mongo; let token; let panelId; let maintId;
const auth = () => ({ Authorization: `Bearer ${token}` });

beforeAll(async () => { mongo = await MongoMemoryServer.create(); await mongoose.connect(mongo.getUri()); });
afterAll(async () => { await mongoose.disconnect(); if (mongo) await mongo.stop(); });

describe('End-to-end API', () => {
  test('health check reports DB connected', async () => {
    expect((await request(app).get('/api/health')).body.database).toBe('connected');
  });

  test('register validates input', async () => {
    const res = await request(app).post('/api/auth/register').send({ email: 'bad' });
    expect(res.status).toBe(400);
  });

  test('register and login', async () => {
    const reg = await request(app).post('/api/auth/register').send({ name: 'Asha', email: 'asha@test.com', password: 'secret1' });
    expect(reg.status).toBe(201);
    const bad = await request(app).post('/api/auth/login').send({ email: 'asha@test.com', password: 'wrong' });
    expect(bad.status).toBe(401);
    const ok = await request(app).post('/api/auth/login').send({ email: 'asha@test.com', password: 'secret1' });
    token = ok.body.token;
    expect(token).toBeDefined();
  });

  test('protected routes need a token', async () => {
    expect((await request(app).get('/api/panels')).status).toBe(401);
  });

  test('panel CRUD with validation', async () => {
    expect((await request(app).post('/api/panels').set(auth()).send({ panelId: 'X' })).status).toBe(400);
    const res = await request(app).post('/api/panels').set(auth()).send({ panelId: 'pv-t1', location: 'Roof', ratedPowerW: 400 });
    expect(res.status).toBe(201);
    panelId = res.body._id;
    expect((await request(app).post('/api/panels').set(auth()).send({ panelId: 'PV-T1', location: 'x', ratedPowerW: 400 })).status).toBe(409);
    const upd = await request(app).put(`/api/panels/${panelId}`).set(auth()).send({ tariffPerKWh: 10 });
    expect(upd.body.tariffPerKWh).toBe(10);
  });

  test('faulty reading → panel status, loss and notification', async () => {
    const res = await request(app).post('/api/readings').set(auth())
      .send({ panel: panelId, voltage: 0, current: 0, irradiance: 800, temperature: 40 });
    expect(res.status).toBe(201);
    expect(res.body.faults[0].code).toBe('OPEN_CIRCUIT');
    expect(res.body.lostAmount).toBeGreaterThan(0);
    expect((await request(app).get(`/api/panels/${panelId}`).set(auth())).body.status).toBe('faulty');
    const alerts = await request(app).get('/api/alerts').set(auth());
    expect(alerts.body).toHaveLength(1);
    await request(app).patch('/api/alerts/read-all').set(auth());
    expect((await request(app).get('/api/alerts?unread=true').set(auth())).body).toHaveLength(0);
  });

  test('CSV import reports bad rows', async () => {
    const csv = 'panelId,timestamp,voltage,current,temperature,irradiance\nPV-T1,2026-12-01T06:30:00Z,36,10,30,950\nNOPE,2026-12-01T07:30:00Z,36,10,30,950\nPV-T1,2026-12-01T08:00:00Z,-1,10,30,950';
    const res = await request(app).post('/api/readings/import').set(auth()).send({ csv });
    expect(res.body.imported).toBe(1);
    expect(res.body.skipped).toBe(2);
  });

  test('analytics, forecast and reports', async () => {
    const s = await request(app).get('/api/analytics/summary').set(auth());
    expect(s.body.totalReadings).toBe(2);
    expect(s.body.lostAmount).toBeGreaterThan(0);
    expect((await request(app).get('/api/analytics/forecast').set(auth())).status).toBe(200);
    const csv = await request(app).get('/api/reports/performance.csv?from=2026-01-01').set(auth());
    expect(csv.headers['content-type']).toMatch(/text\/csv/);
    expect(csv.text).toMatch(/PV-T1/);
  });

  test('maintenance schedule, complete and verify', async () => {
    const c = await request(app).post('/api/maintenance').set(auth()).send({ panel: panelId, type: 'repair', dueDate: '2026-12-20' });
    expect(c.status).toBe(201);
    maintId = c.body._id;
    expect((await request(app).get(`/api/maintenance/${maintId}/verification`).set(auth())).status).toBe(400);
    const done = await request(app).put(`/api/maintenance/${maintId}`).set(auth()).send({ status: 'completed' });
    expect(done.body.status).toBe('completed');
    const v = await request(app).get(`/api/maintenance/${maintId}/verification`).set(auth());
    expect(v.body.verdict).toBeDefined();
    expect((await request(app).get('/api/maintenance/recommendations').set(auth())).status).toBe(200);
  });

  test('delete panel removes its history; errors handled', async () => {
    expect((await request(app).delete(`/api/panels/${panelId}`).set(auth())).status).toBe(200);
    expect((await request(app).get('/api/panels/abc').set(auth())).status).toBe(400);
    expect((await request(app).get('/api/nothing')).status).toBe(404);
  });

  test('weekly and monthly trend, weather, financial and panel status endpoints respond', async () => {
    for (const url of ['/api/analytics/trend?period=weekly', '/api/analytics/trend?period=monthly', '/api/analytics/weather',
      '/api/analytics/financial', '/api/analytics/panels', '/api/reports/daily.csv', '/api/reports/readings.csv']) {
      const res = await request(app).get(url).set(auth());
      expect(res.status).toBe(200);
    }
  });

  test('login is case-insensitive on email', async () => {
    const res = await request(app).post('/api/auth/login').send({ email: ' ASHA@test.com ', password: 'secret1' });
    expect(res.status).toBe(200);
  });
});
