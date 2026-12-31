import { renderToStaticMarkup } from 'react-dom/server';
import { fireEvent, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import Annual from '../../lp/annual/Annual.jsx';

vi.mock('../../lp/annual/attribution.js', () => ({
  configureTracking: vi.fn(),
  report: vi.fn(),
  marketingDetails: () => ({ consent: false }),
}));

afterEach(() => {
  vi.unstubAllGlobals();
  document.body.replaceChildren();
  vi.resetModules();
});

const get = (id) => document.getElementById(id);
const choose = (id, value) => fireEvent.change(get(id), { target: { value } });
async function checkout(enabled) {
  document.body.innerHTML = renderToStaticMarkup(<Annual />);
  const orders = [];
  const slow = Promise.withResolvers();
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url, init) => {
      const body = init.body && JSON.parse(init.body);
      switch (url) {
        case '/api/erp/config':
          return Response.json({ available: true, shipping: { enabled }, price: 2500, fields: [] });
        case '/api/erp/shipping/wilayas':
          return Response.json({
            wilayas: [
              { code: '16', name: 'Alger', methods: ['home'] },
              { code: '09', name: 'Blida', methods: ['home', 'desk'] },
            ],
          });
        case '/api/erp/shipping/wilayas/16/communes?method=home':
          return slow.promise;
        case '/api/erp/shipping/wilayas/09/communes?method=home':
          return Response.json({ communes: [{ name: 'Blida', nameArabic: 'البليدة' }] });
        case '/api/erp/shipping/wilayas/09/communes?method=desk':
          return Response.json({ communes: [{ name: 'Bou Arfa' }] });
        case '/api/erp/checkout/quote': {
          const shipping = body.shipping?.method === 'home' ? 600 : 0;
          return Response.json({ items: 2500, shipping, total: 2500 + shipping });
        }
        case '/api/erp/orders':
          orders.push(body);
          return Response.json({ reference: 'TEST-123' });
        default:
          return Response.json({}, { status: 400 });
      }
    }),
  );
  const { startCheckout } = await import('../../lp/annual/checkout.js');
  startCheckout(vi.fn());
  get('fullName').value = 'Test customer';
  get('phone').value = '0550123456';
  return { orders, slow, button: document.querySelector('[data-buy="final"]') };
}

it('clears dependent fields, ignores stale communes and submits the ERP name even for free delivery', async () => {
  const { orders, slow, button } = await checkout(true);
  await waitFor(() => expect(get('delivery').hidden).toBe(false));
  choose('wilaya', '16');
  choose('wilaya', '09');
  await waitFor(() => expect(get('commune').disabled).toBe(false));
  choose('commune', 'Blida');
  expect(get('order-total').textContent).toContain('3,100');
  expect(button.disabled).toBe(false);
  choose('method', 'desk');
  expect(button.disabled).toBe(true);
  expect(get('commune').value).toBe('');
  slow.resolve(Response.json({ communes: [{ name: 'Alger Centre' }] }));
  await waitFor(() => expect(get('commune').textContent).toContain('Bou Arfa'));
  choose('commune', 'Bou Arfa');
  expect(get('shipping-fee').textContent).toBe('مجاني');
  fireEvent.click(button);
  await waitFor(() => expect(get('confirmation').hidden).toBe(false));
  expect(orders).toHaveLength(1);
  expect(orders[0]).toMatchObject({
    shipping: { wilayaCode: '09', method: 'desk', commune: 'Bou Arfa' },
    expected: { items: 2500, shipping: 0, total: 2500 },
  });
});

it('preserves the digital-only checkout', async () => {
  const { orders, button } = await checkout(false);
  await waitFor(() => expect(button.disabled).toBe(false));
  expect(get('delivery').hidden).toBe(true);
  fireEvent.click(button);
  await waitFor(() => expect(get('confirmation').hidden).toBe(false));
  expect(orders[0]).not.toHaveProperty('shipping');
});
