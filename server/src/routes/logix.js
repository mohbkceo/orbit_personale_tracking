import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import { advertisingConsent } from '../analytics/advertisingConsent.js';
import { authenticateCookie } from '../services/authService.js';
import {
  annualItems,
  annualProduct,
  callErp,
  pageConfig,
  validQuote,
  validTotals,
  deliveryWilayas,
  deliveryCommunes,
  totals,
} from '../services/logixErp.js';
import { rememberOrder } from '../services/logixActivation.js';

export const logixRoutes = Router();
const limit = (count) =>
  rateLimit({
    windowMs: 60000,
    limit: count,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { code: 'RATE_LIMITED' },
  });
logixRoutes.use((_req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});

const amount = z.number().nonnegative();
const attribution = z
  .object({
    utm_source: z.string().max(250),
    utm_medium: z.string().max(250),
    utm_campaign: z.string().max(250),
    utm_content: z.string().max(250),
    utm_term: z.string().max(250),
    fbclid: z.string().max(500),
    campaign_id: z.string().max(250),
    adset_id: z.string().max(250),
    ad_id: z.string().max(250),
    placement: z.string().max(100),
    fbp: z.string().max(200),
    fbc: z.string().max(600),
    eventSourceUrl: z.url().max(2048),
  })
  .partial();
const wilayaCode = z.string().regex(/^\d{2}$/);
const commune = z.string().trim().min(1).max(150);
const destination = z.strictObject({ wilayaCode, method: z.enum(['home', 'desk']) });
const delivery = destination.extend({
  commune,
  address: z.string().trim().max(300).optional(),
  deskId: z.string().trim().min(1).max(60).optional(),
});
const customerPaths = ['customer.name', 'customer.phone'];
const deliveryPaths = ['shipping.wilayaCode', 'shipping.method', 'shipping.commune'];
const orderSchema = z.strictObject({
  customer: z.strictObject({
    name: z.string().trim().min(1).max(100),
    phone: z.string().trim().min(1).max(30),
  }),
  shipping: delivery.optional(),
  expected: z.strictObject({ items: amount, shipping: amount.nullable(), total: amount }),
  consent: z.boolean(),
  attribution: attribution.optional(),
});
const events = z.strictObject({
  events: z
    .array(
      z.strictObject({
        name: z.enum(['PageView', 'ViewContent', 'InitiateCheckout']),
        newSession: z.boolean().optional(),
      }),
    )
    .min(1)
    .max(20),
});

function failure(res, { status, data, retryAfter }) {
  if (retryAfter) res.set('Retry-After', String(retryAfter));
  const error = { code: data.code };
  if (status === 409 && data.code === 'INTAKE_PRICE') {
    // Price conflicts can contain just the three amounts, unlike /checkout/quote.
    const updated = data.quote;
    if (validQuote(updated, res.locals.destination)) error.quote = totals(updated);
    else if (validTotals(updated, res.locals.shipping?.enabled)) {
      const { items, shipping, total } = updated;
      error.quote = { items, shipping, total };
    }
  }
  if (status === 422 && Array.isArray(data.details))
    error.details = data.details
      .filter((d) =>
        [...customerPaths, ...deliveryPaths, 'shipping.address', 'shipping.deskId'].includes(
          d?.path,
        ),
      )
      .map(({ path, message }) => ({ path, message: String(message).slice(0, 300) }));
  return res.status(status).json(error);
}

logixRoutes.get('/health', limit(6), async (_req, res) => {
  const result = await callErp('GET', '/health');
  if (result.status !== 200) return failure(res, result);
  return res.json({ ok: result.data.ok === true, live: result.data.live === true });
});

async function requireAnnual(_req, res, next) {
  const result = await pageConfig();
  if (result.status !== 200) return failure(res, result);
  const config = result.data;
  const product = annualProduct(config);
  const shipped = product?.requiresShipping;
  const required = shipped ? [...customerPaths, ...deliveryPaths] : customerPaths;
  const supported = shipped ? [...required, 'shipping.address'] : required;
  const fields = config.fields?.filter((f) => supported.includes(f.path));
  const methods = ['home', 'desk'].filter((m) => config.shipping?.methods?.includes(m));
  res.locals.available =
    config.live === true && config.status === 'ACTIVE' && product?.durationDays === 365;

  if (
    !product ||
    product.type !== 'SUBSCRIPTION' ||
    product.currency !== 'DZD' ||
    typeof shipped !== 'boolean' ||
    config.shipping?.enabled !== shipped ||
    (shipped && (!methods.length || !Number.isFinite(product.price) || product.price <= 0)) ||
    config.checkout?.owner !== 'ERP' ||
    !config.checkout.cashOnDelivery ||
    product.minQuantity > 1 ||
    product.maxQuantity < 1 ||
    !required.every((path) => fields?.some((f) => f.path === path)) ||
    config.fields.some((f) => f.required && !fields.includes(f))
  )
    return res.status(409).json({ code: 'ANNUAL_UNAVAILABLE' });
  res.locals.price = product.price;
  res.locals.shipping = shipped
    ? {
        enabled: true,
        methods,
        pickupOffices: config.shipping.pickupOffices === true && methods.includes('desk'),
      }
    : { enabled: false };
  res.locals.fields = fields.map(({ path, required: mandatory }) => ({
    path,
    required: required.includes(path) || !!mandatory,
  }));
  res.locals.tracking = config.tracking;
  next();
}

logixRoutes.get('/config', limit(45), requireAnnual, (_req, res) => {
  const { fields, tracking, shipping, price } = res.locals;
  res.json({
    available: res.locals.available,
    fields,
    shipping,
    price,
    tracking:
      tracking?.enabled && tracking.ownership === 'ERP'
        ? { pixelId: tracking.pixelId, browserEvents: tracking.browserEvents }
        : null,
  });
});
function invalid(res, path) {
  return res.status(422).json({ code: 'INTAKE_INVALID', details: [{ path }] });
}

logixRoutes.use('/shipping', limit(60), requireAnnual, (_req, res, next) => {
  if (!res.locals.shipping.enabled) return res.status(404).json({ code: 'NOT_FOUND' });
  next();
});
logixRoutes.get('/shipping/wilayas', async (_req, res) => {
  const result = await deliveryWilayas(res.locals.shipping.methods);
  if (result.status !== 200) return failure(res, result);
  res.json(result.data);
});
logixRoutes.get('/shipping/wilayas/:code/communes', async (req, res) => {
  const { code } = req.params;
  const { method } = req.query;
  if (!wilayaCode.safeParse(code).success) return invalid(res, 'shipping.wilayaCode');
  if (!res.locals.shipping.methods.includes(method)) return invalid(res, 'shipping.method');
  const result = await deliveryCommunes({ wilayaCode: code, method });
  if (result.status !== 200) return failure(res, result);
  res.json(result.data);
});
logixRoutes.get('/shipping/desks/:code', async (req, res) => {
  if (!res.locals.shipping.pickupOffices) return res.status(404).json({ code: 'NOT_FOUND' });
  const { code } = req.params;
  if (!wilayaCode.safeParse(code).success) return invalid(res, 'shipping.wilayaCode');
  const location = commune.safeParse(req.query.commune);
  if (!location.success) return invalid(res, 'shipping.commune');
  const result = await callErp('GET', `/shipping/desks/${code}`, {
    query: { commune: location.data },
  });
  if (result.status !== 200) return failure(res, result);
  if (!Array.isArray(result.data.desks)) return res.status(502).json({ code: 'INVALID_RESPONSE' });
  res.json({ desks: result.data.desks.map(({ id, name, district }) => ({ id, name, district })) });
});

logixRoutes.post('/checkout/quote', limit(30), requireAnnual, async (req, res) => {
  const body = { items: annualItems };
  if (res.locals.shipping.enabled) {
    const parsed = destination.safeParse(req.body?.shipping);
    if (!parsed.success) return invalid(res, 'shipping.wilayaCode');
    if (!res.locals.shipping.methods.includes(parsed.data.method))
      return invalid(res, 'shipping.method');
    body.shipping = parsed.data;
  } else if (req.body?.shipping) return invalid(res, 'shipping.wilayaCode');
  const result = await callErp('POST', '/checkout/quote', { body });
  if (result.status !== 200) return failure(res, result);
  if (!validQuote(result.data, body.shipping))
    return res.status(502).json({ code: 'INVALID_QUOTE' });
  res.json(totals(result.data));
});
logixRoutes.post('/orders', limit(10), requireAnnual, async (req, res) => {
  if (!res.locals.available) return res.status(403).json({ code: 'INTAKE_DISABLED' });
  const key = z.uuid().safeParse(req.get('Idempotency-Key'));
  if (!key.success) return res.status(400).json({ code: 'INTAKE_KEY_MISSING' });
  const input = orderSchema.safeParse(req.body);
  if (!input.success)
    return res.status(422).json({
      code: 'INTAKE_INVALID',
      details: input.error.issues.map((issue) => ({ path: issue.path.join('.') })),
    });
  const { customer, shipping, expected, consent, attribution } = input.data;
  const settings = res.locals.shipping;
  if (settings.enabled !== Boolean(shipping)) return invalid(res, 'shipping.wilayaCode');
  if (!validTotals(expected, settings.enabled)) return invalid(res, 'expected');
  if (shipping) {
    if (!settings.methods.includes(shipping.method)) return invalid(res, 'shipping.method');
    if (shipping.deskId && (!settings.pickupOffices || shipping.method !== 'desk'))
      return invalid(res, 'shipping.deskId');
    const address = res.locals.fields.find((f) => f.path === 'shipping.address');
    if ((address?.required && !shipping.address) || (!address && shipping.address !== undefined))
      return invalid(res, 'shipping.address');
    const result = await deliveryCommunes(shipping);
    if (result.status !== 200) return failure(res, result);
    if (!result.data.communes.some((c) => c.name === shipping.commune))
      return invalid(res, 'shipping.commune');
    res.locals.destination = shipping;
  }
  const body = { items: annualItems, customer, shipping, expected, consent: false };
  if (consent) {
    const user = await authenticateCookie(req, 'user').catch(() => null);
    body.consent = !!(await advertisingConsent(req, user, { claim: false }).catch(() => null));
    if (body.consent) {
      body.attribution = attribution;
      body.client = { ip: req.ip, userAgent: req.get('user-agent')?.slice(0, 500) };
    }
  }
  const result = await callErp('POST', '/orders', { body, idempotencyKey: key.data });
  if (![200, 201].includes(result.status)) return failure(res, result);
  const { reference } = result.data;
  if (typeof reference !== 'string' || !reference.length || reference.length > 40)
    return res.status(502).json({ code: 'INVALID_RESPONSE' });
  try {
    await rememberOrder(reference);
  } catch {
    console.warn('logix_order_record', 503);
    return res.status(503).json({ code: 'INTAKE_ERROR' });
  }
  res.status(result.status).json({ reference });
});
logixRoutes.post('/events', limit(30), async (req, res) => {
  const parsed = events.safeParse(req.body);
  if (!parsed.success) return res.status(422).json({ code: 'INTAKE_INVALID' });
  await callErp('POST', '/events', {
    body: { events: parsed.data.events, userAgent: req.get('user-agent')?.slice(0, 500) },
  });
  res.status(204).end();
});
logixRoutes.use((_req, res) => res.status(404).json({ code: 'NOT_FOUND' }));
