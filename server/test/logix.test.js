import { randomUUID, createHmac, createHash } from 'node:crypto';
import { beforeAll, afterAll, beforeEach, afterEach, expect, it, vi } from 'vitest';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import request from 'supertest';
import { app } from '../src/app.js';
import { env } from '../src/config/env.js';
import { connectDatabase, disconnectDatabase } from '../src/config/db.js';
import { LogixOrder, queueActivation, deliverActivation } from '../src/services/logixActivation.js';
import { annualItems } from '../src/services/logixErp.js';

let mongo;
const original = { ...env };
const config = {
  live: true,
  status: 'ACTIVE',
  checkout: { owner: 'ERP', cashOnDelivery: true },
  shipping: { enabled: false },
  products: [
    {
      key: 'annual-plan-365-days',
      durationDays: 365,
      requiresShipping: false,
      type: 'SUBSCRIPTION',
      currency: 'DZD',
    },
  ],
  fields: [
    { path: 'customer.name', required: true },
    { path: 'customer.phone', required: true },
  ],
};
const quote = {
  currency: 'DZD',
  subtotal: 2750,
  total: 2750,
  totalIsFinal: true,
  items: annualItems,
  shipping: { required: false, fee: 0 },
};
const customer = { name: 'Test Customer', phone: '0550000000' };
const expected = { items: 2750, shipping: 0, total: 2750 };
const key = randomUUID();
const submit = (body) =>
  request(app)
    .post('/api/erp/orders')
    .set('Idempotency-Key', key)
    .send({ expected, customer, consent: false, ...body });
let orderResponse;
beforeAll(async () => {
  mongo = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  await connectDatabase(mongo.getUri());
  await LogixOrder.init();
  Object.assign(env, {
    LOGIX_ERP_URL: 'https://crm.tamqo.com',
    LOGIX_ERP_PAGE_ID: 'fixture',
    LOGIX_ERP_PAGE_SECRET: randomUUID(),
  });
});
afterAll(async () => {
  Object.assign(env, original);
  await disconnectDatabase();
  await mongo.stop();
});
beforeEach(async () => {
  await LogixOrder.deleteMany({});
  orderResponse = () =>
    Response.json({ reference: 'TEST-1234', pixelEvents: [{ name: 'Lead' }] }, { status: 201 });
  // All HTTP calls stay inside this mock. The live smoke script uses /test/orders only.
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url) => {
      const path = new URL(url).pathname.slice('/api/intake/v1'.length);
      if (path === '/config') return Response.json(config);
      if (path === '/checkout/quote') return Response.json(quote);
      if (path === '/orders') return orderResponse();
      if (path === '/subscriptions/activated')
        return Response.json({ activated: true, reference: 'TEST-1234' });
      throw new Error('Unexpected call');
    }),
  );
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it('caches page config, accepts only the annual item and returns official totals', async () => {
  await request(app).get('/api/erp/config').expect(200);
  await request(app)
    .post('/api/erp/checkout/quote')
    .send({ items: [], price: 1 })
    .expect(200, expected);
  expect(fetch.mock.calls.filter(([url]) => url.endsWith('/config'))).toHaveLength(1);
  expect(JSON.parse(fetch.mock.calls.at(-1)[1].body)).toEqual({ items: annualItems });
});
it('rejects public activation, arbitrary prices, Meta conversions and missing keys', async () => {
  await request(app).post('/api/erp/subscriptions/activated').send({}).expect(404);
  await request(app)
    .post('/api/erp/events')
    .send({ events: [{ name: 'Purchase' }] })
    .expect(422);
  await request(app).post('/api/erp/orders').send({}).expect(400);
  await submit({ price: 1 }).expect(422);
  await submit({ shipping: {} }).expect(422);
});
it('signs exactly the bytes sent, preserves the UUID and omits attribution without valid consent', async () => {
  await submit({ consent: true, attribution: { fbclid: 'test' } }).expect(201, {
    reference: 'TEST-1234',
  });
  const [url, { headers, body }] = fetch.mock.calls.at(-1);
  expect(JSON.parse(body)).toEqual({ items: annualItems, customer, expected, consent: false });
  const hash = createHash('sha256').update(body).digest('hex');
  const string = [headers['X-Logix-Timestamp'], 'POST', new URL(url).pathname, hash].join('.');
  expect(headers['X-Logix-Signature']).toBe(
    createHmac('sha256', env.LOGIX_ERP_PAGE_SECRET).update(string).digest('hex'),
  );
  expect(headers['Idempotency-Key']).toBe(key);
});
it('propagates a new quote, validation details and retry-after without creating a record', async () => {
  orderResponse = () => Response.json({ code: 'INTAKE_PRICE', quote }, { status: 409 });
  await submit({}).expect(409, { code: 'INTAKE_PRICE', quote: expected });
  const details = [{ path: 'customer.phone', message: 'رقم غير صحيح' }];
  orderResponse = () => Response.json({ code: 'INTAKE_INVALID', details }, { status: 422 });
  await submit({}).expect(422, { code: 'INTAKE_INVALID', details });
  orderResponse = () =>
    Response.json({ code: 'RATE_LIMITED' }, { status: 429, headers: { 'Retry-After': '14' } });
  await submit({}).expect(429).expect('Retry-After', '14');
  expect(await LogixOrder.countDocuments()).toBe(0);
});
it('reports one paid annual grant with matching ERP reference even across concurrent workers', async () => {
  await submit({}).expect(201);
  const grant = {
    id: 'subscription',
    paymentReference: 'TEST-1234',
    grantKind: 'PAYMENT_CONFIRMED',
    planSnapshot: { durationValue: 365, durationUnit: 'DAY' },
    activatedAt: new Date(),
    expiresAt: new Date(Date.now() + 365 * 86400000),
  };
  await queueActivation({ ...grant, grantKind: 'COMPLIMENTARY' });
  await queueActivation({ ...grant, paymentReference: 'unrelated' });
  expect((await LogixOrder.findById('TEST-1234')).state).toBe('waiting');
  await queueActivation(grant);
  await Promise.all([deliverActivation(), deliverActivation()]);
  await queueActivation(grant);
  await deliverActivation();
  expect((await LogixOrder.findById('TEST-1234')).state).toBe('sent');
  expect(fetch.mock.calls.filter(([url]) => url.endsWith('/subscriptions/activated'))).toHaveLength(
    1,
  );
});
it('blocks submissions for a 30-day product even if the integration key says annual', async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(Date.now() + 130000);
  config.products[0].durationDays = 30;
  await submit({}).expect(403);
  expect(fetch.mock.calls.some(([url]) => url.endsWith('/orders'))).toBe(false);
});
