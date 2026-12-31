// Run on the server. This check never calls the live orders or events endpoints.
import { randomUUID } from 'node:crypto';
import {
  callErp,
  annualProduct,
  annualItems,
  validQuote,
  totals,
  deliveryWilayas,
  deliveryCommunes,
} from '../services/logixErp.js';

async function check() {
  const health = await callErp('GET', '/health');
  if (!health.data.ok) {
    console.error('Logix health failed', health.status, health.data.code);
    return false;
  }
  console.log('Logix health OK', { live: health.data.live, status: health.data.status });
  const config = await callErp('GET', '/config');
  const product = annualProduct(config.data);
  if (!product) return false;
  console.log('Configured product', {
    days: product.durationDays,
    price: product.price,
    currency: product.currency,
    shipped: product.requiresShipping,
    fields: config.data.fields?.map((f) => f.path),
  });
  const cart = { items: annualItems };
  let shipping;
  if (product.requiresShipping) {
    if (!config.data.shipping?.enabled) return false;
    const list = await deliveryWilayas(config.data.shipping.methods);
    const row = list.data.wilayas?.[0];
    if (!row) return false;
    cart.shipping = { wilayaCode: row.code, method: row.methods[0] };
    const locations = await deliveryCommunes(cart.shipping);
    const commune = locations.data.communes?.[0]?.name;
    if (!commune) return false;
    shipping = { ...cart.shipping, commune };
    if (config.data.fields.some((f) => f.path === 'shipping.address'))
      shipping.address = 'Test address';
  }
  const quote = await callErp('POST', '/checkout/quote', { body: cart });
  if (!validQuote(quote.data, cart.shipping)) return false;
  const result = await callErp('POST', '/test/orders', {
    idempotencyKey: randomUUID(),
    body: {
      type: 'ORDER',
      items: annualItems,
      shipping,
      customer: { name: 'Test Customer', phone: '0550000000' },
      expected: totals(quote.data),
      consent: false,
    },
  });
  console.log('Simulation', {
    status: result.status,
    test: result.data.test,
    created: result.data.created,
    total: result.data.total,
  });
  return (
    result.data.test === true &&
    result.data.created === false &&
    result.data.total === quote.data.total
  );
}

if (!(await check())) process.exitCode = 1;
