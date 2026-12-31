import { createHash, createHmac } from 'node:crypto';
import { env } from '../config/env.js';

export const annualItems = [{ key: 'annual-plan-365-days', quantity: 1 }];

export function configured() {
  return (
    env.LOGIX_ERP_URL.replace(/\/$/, '') === 'https://crm.tamqo.com' &&
    Boolean(
      env.LOGIX_ERP_PAGE_ID &&
      env.LOGIX_ERP_PAGE_SECRET &&
      env.LOGIX_ERP_PAGE_SECRET !== 'YOUR_PRIVATE_SECRET',
    )
  );
}

const failure = (status, code) => ({ status, data: { code } });
export async function callErp(method, path, { body, idempotencyKey } = {}) {
  if (!configured()) return failure(503, 'ERP_NOT_CONFIGURED');
  const fullPath = '/api/intake/v1' + path;
  const payload = body === undefined ? '' : JSON.stringify(body);
  const timestamp = String(Math.floor(Date.now() / 1000));
  const digest = createHash('sha256').update(payload).digest('hex');
  const signature = createHmac('sha256', env.LOGIX_ERP_PAGE_SECRET)
    .update([timestamp, method, fullPath, digest].join('.'))
    .digest('hex');
  try {
    const response = await fetch(env.LOGIX_ERP_URL.replace(/\/$/, '') + fullPath, {
      method,
      redirect: 'error',
      signal: AbortSignal.timeout(15000),
      headers: {
        'X-Logix-Page': env.LOGIX_ERP_PAGE_ID,
        'X-Logix-Timestamp': timestamp,
        'X-Logix-Signature': signature,
        ...(payload && { 'Content-Type': 'application/json' }),
        ...(idempotencyKey && { 'Idempotency-Key': idempotencyKey }),
      },
      body: payload || undefined,
    });
    const data = await response.json().catch(() => null);
    const status = response.status;
    if (!response.ok) {
      const code = /^[A-Z_]{1,64}$/.test(data?.code) ? data.code : 'INTAKE_ERROR';
      console.warn('logix_request', status, code);
      const retry = response.headers.get('retry-after');
      const seconds =
        retry && /^\d+$/.test(retry)
          ? Number(retry)
          : Math.ceil((Date.parse(retry) - Date.now()) / 1000);
      return {
        status,
        data: { code, quote: data?.quote, details: data?.details },
        retryAfter: Math.max(1, seconds || 5),
      };
    }
    return data && typeof data === 'object' ? { status, data } : failure(502, 'INVALID_RESPONSE');
  } catch {
    console.warn('logix_request', 503, 'NETWORK_ERROR');
    return failure(503, 'NETWORK_ERROR');
  }
}

let cached;
let pending;
export async function pageConfig() {
  if (cached?.until > Date.now()) return cached.result;
  if (!pending) {
    pending = callErp('GET', '/config')
      .then((result) => {
        if (result.status === 200) cached = { until: Date.now() + 120000, result };
        return result;
      })
      .finally(() => {
        pending = null;
      });
  }
  return pending;
}

export function annualProduct(config) {
  return config.products?.find((item) => item.key === annualItems[0].key);
}

export function validQuote(data) {
  return (
    data?.currency === 'DZD' &&
    data.totalIsFinal === true &&
    data.shipping?.required === false &&
    data.shipping.fee === 0 &&
    data.items?.length === 1 &&
    data.items[0].key === annualItems[0].key &&
    data.items[0].quantity === 1 &&
    [data.total, data.subtotal].every((value) => Number.isFinite(value) && value > 0)
  );
}

export function totals(data) {
  return { items: data.subtotal, shipping: data.shipping.fee, total: data.total };
}
