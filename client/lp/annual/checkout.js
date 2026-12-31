import { configureTracking, marketingDetails, report } from './attribution.js';

const form = document.querySelector('.bill');
const delivery = document.querySelector('#delivery');
const wilaya = document.querySelector('#wilaya');
const method = document.querySelector('#method');
const commune = document.querySelector('#commune');
const address = document.querySelector('#address');
const desk = document.querySelector('#desk');
let shipping = { enabled: false };
let wilayas = [];
let destinationRequest = 0;
let officeRequest = 0;
const fields = {
  'shipping.wilayaCode': wilaya,
  'shipping.method': method,
  'shipping.commune': commune,
  'shipping.address': address,
  'shipping.deskId': desk,
  'customer.name': document.querySelector('#fullName'),
  'customer.phone': document.querySelector('#phone'),
};
const submit = document.querySelector('[data-buy="final"]');
const retry = document.querySelector('#retry');
const notice = document.querySelector('#notice');
const confirmation = document.querySelector('#confirmation');
const unavailable = 'الاشتراك السنوي ما راهوش متاح حاليًا. عاود جرّب لاحقًا.';
let quote;
let attempt;
let busy = false;
let completed = false;
let available = false;

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function request(path, body, key) {
  const payload = body && JSON.stringify(body);
  for (let n = 0; ; n++) {
    let response;
    try {
      response = await fetch('/api/erp/' + path, {
        method: payload ? 'POST' : 'GET',
        body: payload,
        headers: {
          ...(payload && { 'Content-Type': 'application/json' }),
          ...(key && { 'Idempotency-Key': key }),
        },
        signal: AbortSignal.timeout(20000),
      });
    } catch {
      if (n < 2) {
        await wait(1000 * 2 ** n);
        continue;
      }
      throw new Error('NETWORK_ERROR');
    }
    const retryAfter = Number(response.headers.get('Retry-After')) || 1;
    if (n < 2 && [429, 503].includes(response.status)) {
      await wait(Math.max(retryAfter, 2 ** n) * 1000);
      continue;
    }
    const data = await response.json();
    if (response.ok) return data;
    throw Object.assign(new Error('ERP'), { status: response.status, data });
  }
}

function displayPrice(price) {
  for (const node of document.querySelectorAll('[data-amount="items"]'))
    node.textContent = Number.isFinite(price) ? price.toLocaleString('en-US') : '…';
}

function updateButton() {
  submit.disabled =
    busy || completed || !available || !quote || (shipping.enabled && !commune.value);
}

function displayQuote(value) {
  quote = value;
  if (quote) displayPrice(quote.items);
  const money = (n) => n.toLocaleString('en-US') + ' دج';
  document.querySelector('#shipping-fee').textContent = !quote
    ? '—'
    : quote.shipping === null
      ? 'نأكّدوه بالهاتف'
      : quote.shipping === 0
        ? 'مجاني'
        : money(quote.shipping);
  document.querySelector('#order-total').textContent = !quote
    ? '—'
    : quote.shipping === null
      ? 'بعد تأكيد التوصيل'
      : money(quote.total);
  updateButton();
}

function options(select, prompt, entries = []) {
  select.replaceChildren(
    new Option(prompt, ''),
    ...entries.map(([label, value]) => new Option(label, value)),
  );
  select.disabled = !entries.length;
  clearError(select);
}

function resetDesk() {
  ++officeRequest;
  options(desk, 'اختار المكتب');
  desk.parentElement.hidden = true;
}

async function chooseCommune() {
  resetDesk();
  updateButton();
  if (!shipping.pickupOffices || method.value !== 'desk' || !commune.value) return;
  const current = officeRequest;
  try {
    const { desks } = await request(
      `shipping/desks/${wilaya.value}?commune=${encodeURIComponent(commune.value)}`,
    );
    if (current !== officeRequest || !desks.length) return;
    options(
      desk,
      'اختار المكتب',
      desks.map((d) => [[d.name, d.district].filter(Boolean).join(' — '), d.id]),
    );
    desk.parentElement.hidden = false;
  } catch {
    // The team can confirm the pickup office by phone if the courier is offline.
  }
}

function chooseWilaya() {
  const row = wilayas.find((w) => w.code === wilaya.value);
  const names = { home: 'للمنزل', desk: 'لمكتب التوصيل' };
  options(
    method,
    'اختار طريقة التوصيل',
    row?.methods.map((m) => [names[m], m]),
  );
  if (row) method.value = row.methods[0];
  address.value = '';
  clearError(address);
  void chooseMethod();
}

async function chooseMethod() {
  const current = ++destinationRequest;
  resetDesk();
  options(commune, 'اختار البلدية');
  displayQuote(null);
  notice.textContent = available ? '' : unavailable;
  retry.hidden = available;
  if (!wilaya.value || !method.value) return;
  const destination = { wilayaCode: wilaya.value, method: method.value };
  options(commune, 'جاري تحميل البلديات…');
  try {
    const [{ communes }, value] = await Promise.all([
      request(`shipping/wilayas/${wilaya.value}/communes?method=${method.value}`),
      request('checkout/quote', { shipping: destination }),
    ]);
    if (current !== destinationRequest) return;
    options(
      commune,
      'اختار البلدية',
      communes.map((c) => [c.nameArabic || c.name, c.name]),
    );
    if (!communes.length) {
      notice.textContent = 'ما كاش بلديات متاحة. بدّل طريقة التوصيل أو الولاية.';
      return;
    }
    displayQuote(value);
  } catch {
    if (current !== destinationRequest) return;
    options(commune, 'اختار البلدية');
    notice.textContent = 'ما قدرناش نجيبو البلديات وسعر التوصيل. عاود جرّب.';
    retry.hidden = false;
  }
}

async function load() {
  ++destinationRequest;
  resetDesk();
  retry.hidden = true;
  notice.textContent = '';
  available = false;
  delivery.hidden = delivery.disabled = true;
  displayQuote(null);
  try {
    const config = await request('config');
    configureTracking(config.tracking);
    shipping = config.shipping ?? { enabled: false };
    displayPrice(config.price);
    document.querySelector('#shipping-row').hidden = !shipping.enabled;
    if (shipping.enabled) {
      ({ wilayas } = await request('shipping/wilayas'));
      if (!wilayas.length) throw new Error('No wilayas');
      const street = config.fields.find((f) => f.path === 'shipping.address');
      address.parentElement.hidden = address.disabled = !street;
      address.required = Boolean(street?.required);
      document.querySelector('#address-label').textContent = address.required
        ? 'العنوان'
        : 'العنوان (اختياري)';
      options(
        wilaya,
        'اختار الولاية',
        wilayas.map((w) => [w.code + ' — ' + (w.nameArabic || w.name), w.code]),
      );
      delivery.hidden = delivery.disabled = false;
      available = config.available;
      chooseWilaya();
    } else {
      const value = await request('checkout/quote', {});
      available = config.available;
      displayQuote(value);
    }
    if (!available) {
      notice.textContent = unavailable;
      retry.hidden = false;
    }
  } catch {
    notice.textContent = 'ما قدرناش نجيبو معلومات الطلب. عاود جرّب.';
    retry.hidden = false;
  }
}

function clearError(field) {
  field.removeAttribute('aria-invalid');
  errorFor(field).textContent = '';
}

function errorFor(field) {
  return document.getElementById(field.getAttribute('aria-describedby'));
}
function showIssues(details) {
  let first;
  for (const issue of details || []) {
    const field = fields[issue.path];
    if (!field) continue;
    const fallback = {
      'customer.name': 'دخل اسمك ولقبك.',
      'customer.phone': 'تأكّد من رقم هاتفك.',
      'shipping.wilayaCode': 'اختار الولاية.',
      'shipping.method': 'اختار طريقة التوصيل.',
      'shipping.commune': 'اختار بلدية من الولاية المحددة.',
      'shipping.address': 'تأكّد من العنوان.',
      'shipping.deskId': 'تأكّد من مكتب الاستلام.',
    }[issue.path];
    const message = /[\u0600-\u06ff]/.test(issue.message) ? issue.message : fallback;
    const error = errorFor(field);
    error.textContent = (error.textContent + ' ' + message).trim();
    field.setAttribute('aria-invalid', 'true');
    first ??= field;
  }
  if (first) first.focus();
  else notice.textContent = 'تأكّد من معلوماتك وعاود جرّب.';
}

function begin() {
  report('InitiateCheckout');
  attempt ??= { key: crypto.randomUUID() };
}

export function startCheckout(track) {
  report('PageView', 'ViewContent');
  void load();
  retry.addEventListener('click', () => (available && shipping.enabled ? chooseMethod() : load()));
  wilaya.addEventListener('change', chooseWilaya);
  method.addEventListener('change', chooseMethod);
  commune.addEventListener('change', chooseCommune);
  form.addEventListener('focusin', begin);
  for (const link of document.querySelectorAll('a[data-buy]'))
    link.addEventListener('click', begin);
  for (const field of Object.values(fields))
    field.addEventListener('input', () => clearError(field));

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!available || !quote || busy || completed) return;
    begin();
    const name = fields['customer.name'].value.trim();
    const phone = fields['customer.phone'].value
      .trim()
      .replace(/[٠-٩۰-۹]/g, (d) => String(d.charCodeAt(0) % 16));
    for (const field of Object.values(fields)) clearError(field);
    if (!name || !phone) return showIssues([{ path: !name ? 'customer.name' : 'customer.phone' }]);
    const body = { customer: { name, phone }, expected: quote, ...marketingDetails() };
    if (shipping.enabled) {
      if (!commune.value) return showIssues([{ path: 'shipping.commune' }]);
      body.shipping = {
        wilayaCode: wilaya.value,
        method: method.value,
        commune: commune.value,
        ...(!address.disabled && address.value.trim() && { address: address.value.trim() }),
        ...(desk.value && { deskId: desk.value }),
      };
    }
    const fingerprint = JSON.stringify({
      name,
      phone,
      shipping: body.shipping,
      quote,
      consent: body.consent,
    });
    if (attempt.fingerprint && attempt.fingerprint !== fingerprint)
      attempt = { key: crypto.randomUUID() };
    attempt.fingerprint = fingerprint;
    attempt.body ??= body;
    busy = true;
    submit.disabled = true;
    delivery.disabled = true;
    fields['customer.name'].readOnly = fields['customer.phone'].readOnly = true;
    submit.setAttribute('aria-busy', 'true');
    notice.textContent = '';
    try {
      track('final');
      const result = await request('orders', attempt.body, attempt.key);
      if (!result.reference) throw new Error('No reference');
      completed = true;
      submit.hidden = true;
      document.querySelector('#provider').hidden = true;
      confirmation.hidden = false;
      confirmation.textContent =
        'وصلنا طلبك. راح يتصل بيك الفريق باش يأكّدو معاك. رقم الطلب ' + result.reference;
      confirmation.focus();
    } catch (error) {
      delivery.disabled = !shipping.enabled;
      const { status, data } = error;
      if (status === 409 && data.code === 'INTAKE_PRICE' && data.quote) {
        displayQuote(data.quote);
        notice.textContent = 'تبدّل السعر. راجع المجموع الجديد وأكّد طلبك مرّة أخرى.';
        submit.textContent = 'أكّد الطلب بالسعر الجديد';
      } else if (status === 422) showIssues(data.details);
      else if ([401, 403, 404, 409].includes(status)) {
        available = false;
        notice.textContent = unavailable;
        retry.hidden = false;
      } else {
        notice.textContent = 'ما قدرناش نأكّدو وصول الطلب. عاود جرّب بنفس المعلومات.';
      }
    } finally {
      busy = false;
      submit.removeAttribute('aria-busy');
      updateButton();
      fields['customer.name'].readOnly = fields['customer.phone'].readOnly = completed;
    }
  });
}
