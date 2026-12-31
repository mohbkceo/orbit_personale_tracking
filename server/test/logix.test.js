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
let page;
let currentQuote;
let clock = Date.now();
const shipping = { wilayaCode: '09', method: 'home', commune: 'Blida' };
const withFee = { items: 2750, shipping: 600, total: 3350 };
function shipCard() {
  page.products[0].requiresShipping = true;
  page.products[0].price = 2750;
  page.shipping = { enabled: true, methods: ['home', 'desk'], pickupOffices: true };
  page.fields.push(
    ...['wilayaCode', 'method', 'commune', 'address'].map((name) => ({
      path: 'shipping.' + name,
      required: name !== 'address',
    })),
  );
  currentQuote.shipping = { required: true, wilayaCode: '09', state: 'AVAILABLE', fee: 600 };
  currentQuote.total = 3350;
}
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
  // Each case starts past the server's two-minute configuration cache.
  vi.useFakeTimers({ toFake: ['Date'] });
  clock += 130000;
  vi.setSystemTime(clock);
  page = structuredClone(config);
  currentQuote = structuredClone(quote);
  orderResponse = () =>
    Response.json({ reference: 'TEST-1234', pixelEvents: [{ name: 'Lead' }] }, { status: 201 });
  // All HTTP calls stay inside this mock. The live smoke script uses /test/orders only.
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url) => {
      const path = new URL(url).pathname.slice('/api/intake/v1'.length);
      if (path === '/config') return Response.json(page);
      if (path === '/checkout/quote') return Response.json(currentQuote);
      if (path === '/shipping/wilayas')
        return Response.json({
          currency: 'DZD',
          wilayas: [
            {
              code: '09',
              name: 'Blida',
              nameArabic: 'البليدة',
              home: { state: 'AVAILABLE' },
              desk: { state: 'FREE' },
            },
            {
              code: '16',
              name: 'Alger',
              home: { state: 'UNKNOWN' },
              desk: { state: 'UNAVAILABLE' },
            },
          ],
        });
      if (path === '/shipping/wilayas/09/communes') {
        const method = new URL(url).searchParams.get('method');
        return Response.json({
          wilaya: { code: '09' },
          method,
          communes: [{ name: method === 'home' ? 'Blida' : 'Bou Arfa' }],
        });
      }
      if (path === '/shipping/desks/09')
        return Response.json({ desks: [{ id: 'office', name: 'Office' }] });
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
  page.products[0].durationDays = 30;
  await submit({}).expect(403);
  expect(fetch.mock.calls.some(([url]) => url.endsWith('/orders'))).toBe(false);
});

it('keeps delivery endpoints and valid-looking delivery data out of digital checkout', async () => {
  await request(app).get('/api/erp/shipping/wilayas').expect(404);
  await submit({ shipping }).expect(422);
  await submit({ expected: withFee }).expect(422);
});
it('lists served methods and signs the commune path without the query string', async () => {
  shipCard();
  const response = await request(app).get('/api/erp/config').expect(200);
  expect(response.body).toMatchObject({ available: true, shipping: page.shipping, price: 2750 });
  const list = await request(app).get('/api/erp/shipping/wilayas').expect(200);
  expect(list.body.wilayas).toEqual([
    { code: '09', name: 'Blida', nameArabic: 'البليدة', methods: ['home', 'desk'] },
    { code: '16', name: 'Alger', methods: ['home'] },
  ]);
  await request(app)
    .get('/api/erp/shipping/wilayas/09/communes?method=desk')
    .expect(200, { communes: [{ name: 'Bou Arfa' }] });
  const [url, { headers }] = fetch.mock.calls.at(-1);
  expect(url).toMatch(/communes\?method=desk$/);
  const hash = createHash('sha256').update('').digest('hex');
  const signed = [headers['X-Logix-Timestamp'], 'GET', new URL(url).pathname, hash].join('.');
  expect(headers['X-Logix-Signature']).toBe(
    createHmac('sha256', env.LOGIX_ERP_PAGE_SECRET).update(signed).digest('hex'),
  );
  await request(app)
    .get('/api/erp/shipping/desks/09?commune=Bou%20Arfa')
    .expect(200, { desks: [{ id: 'office', name: 'Office' }] });
  expect(new URL(fetch.mock.calls.at(-1)[0]).searchParams.get('commune')).toBe('Bou Arfa');
  await request(app).get('/api/erp/shipping/wilayas/9/communes?method=desk').expect(422);
  await request(app).get('/api/erp/shipping/wilayas/09/communes?method=other').expect(422);
});
it('quotes only the locked product for the chosen wilaya and accepts free and pending delivery', async () => {
  shipCard();
  const destination = { wilayaCode: '09', method: 'home' };
  const getQuote = () =>
    request(app).post('/api/erp/checkout/quote').send({ shipping: destination, price: 1 });
  await request(app).post('/api/erp/checkout/quote').send({}).expect(422);
  await getQuote().expect(200, withFee);
  expect(JSON.parse(fetch.mock.calls.at(-1)[1].body)).toEqual({
    items: annualItems,
    shipping: destination,
  });
  currentQuote.total = 2750;
  await getQuote().expect(502);
  currentQuote.shipping.fee = 0;
  currentQuote.shipping.state = 'FREE';
  await getQuote().expect(200, expected);
  currentQuote.shipping.fee = null;
  currentQuote.shipping.state = 'UNKNOWN';
  currentQuote.totalIsFinal = false;
  await getQuote().expect(200, { ...expected, shipping: null });
  currentQuote.shipping.wilayaCode = '16';
  await getQuote().expect(502);
});
it('rejects missing, mismatched and tampered delivery data before creating an order', async () => {
  shipCard();
  page.fields.at(-1).required = true;
  await submit({}).expect(422);
  await submit({ shipping }).expect(422, {
    code: 'INTAKE_INVALID',
    details: [{ path: 'shipping.address' }],
  });
  const home = { ...shipping, address: 'Street' };
  await submit({ shipping: { ...home, commune: '' } }).expect(422);
  await submit({ shipping: { ...home, commune: 'Alger' } }).expect(422, {
    code: 'INTAKE_INVALID',
    details: [{ path: 'shipping.commune' }],
  });
  await submit({ shipping: { ...home, method: 'desk' } }).expect(422);
  await submit({ shipping: { ...home, deskId: 'office' } }).expect(422);
  await submit({ shipping: { ...home, fee: 1 } }).expect(422);
  expect(fetch.mock.calls.some(([url]) => url.endsWith('/orders'))).toBe(false);
});
it('passes delivery and expected totals, including the ERP amount-only price conflict', async () => {
  shipCard();
  orderResponse = () => Response.json({ code: 'INTAKE_PRICE', quote: withFee }, { status: 409 });
  await submit({ shipping }).expect(409, { code: 'INTAKE_PRICE', quote: withFee });
  orderResponse = () => Response.json({ reference: 'TEST-1234' }, { status: 201 });
  await submit({ shipping, expected: withFee }).expect(201);
  expect(JSON.parse(fetch.mock.calls.at(-1)[1].body)).toEqual({
    items: annualItems,
    customer,
    shipping,
    expected: withFee,
    consent: false,
  });
  const pickup = { ...shipping, method: 'desk', commune: 'Bou Arfa', deskId: 'office' };
  await submit({ shipping: pickup }).expect(201);
  expect(JSON.parse(fetch.mock.calls.at(-1)[1].body).shipping).toEqual(pickup);
});
it('allows delivery preview during testing while blocking real orders', async () => {
  shipCard();
  page.status = 'TESTING';
  page.live = false;
  await request(app).get('/api/erp/shipping/wilayas').expect(200);
  await submit({ shipping, expected: withFee }).expect(403);
});
