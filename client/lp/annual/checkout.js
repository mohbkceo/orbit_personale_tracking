import { configureTracking, marketingDetails, report } from './attribution.js';

const form = document.querySelector('.bill');
const fields = {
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

function displayQuote(value) {
  if (
    ![value?.items, value?.total].every((n) => Number.isFinite(n) && n > 0) ||
    value.shipping !== 0
  )
    throw new Error('Invalid quote');
  quote = value;
  for (const node of document.querySelectorAll('[data-amount]')) {
    node.textContent = quote[node.dataset.amount].toLocaleString('en-US');
  }
}

async function load() {
  retry.hidden = true;
  notice.textContent = '';
  submit.disabled = true;
  available = false;
  try {
    const [config, value] = await Promise.all([request('config'), request('checkout/quote', {})]);
    configureTracking(config.tracking);
    for (const field of config.fields) fields[field.path].required = field.required;
    displayQuote(value);
    available = config.available;
    if (!available) {
      notice.textContent = unavailable;
      retry.hidden = false;
    }
    submit.disabled = !available;
  } catch {
    notice.textContent = 'ما قدرناش نجيبو السعر. عاود جرّب.';
    retry.hidden = false;
  }
}

function errorFor(field) {
  return document.getElementById(field.getAttribute('aria-describedby'));
}
function showIssues(details) {
  let first;
  for (const issue of details || []) {
    const field = fields[issue.path];
    if (!field) continue;
    const fallback = issue.path === 'customer.phone' ? 'تأكّد من رقم هاتفك.' : 'دخل اسمك ولقبك.';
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
  retry.addEventListener('click', load);
  form.addEventListener('focusin', begin);
  for (const link of document.querySelectorAll('a[data-buy]'))
    link.addEventListener('click', begin);
  for (const field of Object.values(fields))
    field.addEventListener('input', () => {
      field.removeAttribute('aria-invalid');
      errorFor(field).textContent = '';
    });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!available || !quote || busy || completed) return;
    begin();
    const name = fields['customer.name'].value.trim();
    const phone = fields['customer.phone'].value
      .trim()
      .replace(/[٠-٩۰-۹]/g, (d) => String(d.charCodeAt(0) % 16));
    for (const field of Object.values(fields)) {
      field.removeAttribute('aria-invalid');
      errorFor(field).textContent = '';
    }
    if (!name || !phone) return showIssues([{ path: !name ? 'customer.name' : 'customer.phone' }]);
    const body = { customer: { name, phone }, expected: quote, ...marketingDetails() };
    const fingerprint = JSON.stringify({ name, phone, quote, consent: body.consent });
    if (attempt.fingerprint && attempt.fingerprint !== fingerprint)
      attempt = { key: crypto.randomUUID() };
    attempt.fingerprint = fingerprint;
    attempt.body ??= body;
    busy = true;
    submit.disabled = true;
    for (const field of Object.values(fields)) field.readOnly = true;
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
      submit.disabled = completed || !available;
      for (const field of Object.values(fields)) field.readOnly = completed;
    }
  });
}
