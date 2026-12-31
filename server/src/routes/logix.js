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
const orderSchema = z.strictObject({
  customer: z.strictObject({
    name: z.string().trim().min(1).max(100),
    phone: z.string().trim().min(1).max(30),
  }),
  expected: z.strictObject({ items: amount, shipping: z.literal(0), total: amount }),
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
  if (status === 409 && data.code === 'INTAKE_PRICE' && validQuote(data.quote))
    error.quote = totals(data.quote);
  if (status === 422 && Array.isArray(data.details))
    error.details = data.details
      .filter((d) => ['customer.name', 'customer.phone'].includes(d?.path))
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
  const fields = config.fields?.filter((f) => ['customer.name', 'customer.phone'].includes(f.path));
  res.locals.available =
    config.live === true && config.status === 'ACTIVE' && product?.durationDays === 365;

  if (
    !product ||
    product.type !== 'SUBSCRIPTION' ||
    product.currency !== 'DZD' ||
    product.requiresShipping !== false ||
    config.shipping?.enabled !== false ||
    config.checkout?.owner !== 'ERP' ||
    !config.checkout.cashOnDelivery ||
    product.minQuantity > 1 ||
    product.maxQuantity < 1 ||
    !fields?.some((f) => f.path === 'customer.name') ||
    !fields.some((f) => f.path === 'customer.phone') ||
    config.fields.some((f) => f.required && !fields.includes(f))
  )
    return res.status(409).json({ code: 'ANNUAL_UNAVAILABLE' });
  res.locals.fields = fields.map(({ path, required }) => ({ path, required: !!required }));
  res.locals.tracking = config.tracking;
  next();
}

logixRoutes.get('/config', limit(45), requireAnnual, (_req, res) => {
  const { fields, tracking } = res.locals;
  res.json({
    available: res.locals.available,
    fields,
    tracking:
      tracking?.enabled && tracking.ownership === 'ERP'
        ? { pixelId: tracking.pixelId, browserEvents: tracking.browserEvents }
        : null,
  });
});
logixRoutes.post('/checkout/quote', limit(30), requireAnnual, async (_req, res) => {
  const result = await callErp('POST', '/checkout/quote', { body: { items: annualItems } });
  if (result.status !== 200) return failure(res, result);
  if (!validQuote(result.data)) return res.status(502).json({ code: 'INVALID_QUOTE' });
  res.json(totals(result.data));
});
logixRoutes.post('/orders', limit(10), requireAnnual, async (req, res) => {
  if (!res.locals.available) return res.status(403).json({ code: 'INTAKE_DISABLED' });
  const key = z.uuid().safeParse(req.get('Idempotency-Key'));
  if (!key.success) return res.status(400).json({ code: 'INTAKE_KEY_MISSING' });
  const input = orderSchema.safeParse(req.body);
  if (!input.success)
    return res
      .status(422)
      .json({
        code: 'INTAKE_INVALID',
        details: input.error.issues.map((issue) => ({ path: issue.path.join('.') })),
      });
  const { customer, expected, consent, attribution } = input.data;
  const body = { items: annualItems, customer, expected, consent: false };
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
