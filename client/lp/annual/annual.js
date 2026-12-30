import { annualPaymentMethod, selectAnnualPlan } from '../../../shared/annualOffer.js';
import { analytics } from '../../src/analytics/client.js';
import { EVENTS } from '../../src/analytics/events.js';

const buttons = [...document.querySelectorAll('[data-buy]')];
const sticky = document.querySelector('.sticky');
const hero = document.querySelector('[data-buy="hero"]');
const closing = document.querySelector('.closing');
const provider = document.querySelector('#provider');
const support = document.querySelector('#support');

function updateBar() {
  sticky.hidden =
    hero.getBoundingClientRect().bottom > 0 ||
    closing.getBoundingClientRect().top <= window.innerHeight;
}
const observer = new IntersectionObserver(updateBar);
observer.observe(hero);
observer.observe(closing);
window.addEventListener('pageshow', updateBar);

async function loadPublic(resource) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10000);
  try {
    const response = await fetch('/api/public/' + resource, {
      signal: controller.signal,
      cache: 'no-store',
    });
    if (!response.ok) throw new Error('Unavailable');
    return (await response.json()).data;
  } finally {
    clearTimeout(timeout);
  }
}

function contact(sales) {
  const number = sales?.whatsappNumber?.replace(/\D/g, '');
  support.hidden = true;
  if (sales?.contactVisible && /^[^\s@]+@[^\s@]+$/.test(sales.supportEmail)) {
    support.href = 'mailto:' + sales.supportEmail;
  } else if (sales?.whatsappEnabled !== false && /^[1-9]\d{7,14}$/.test(number)) {
    support.href = 'https://wa.me/' + number;
  } else return;
  support.hidden = false;
}

let offer;
function notice(text) {
  for (const button of buttons) button.nextElementSibling.textContent = text;
}

async function resolveOffer() {
  try {
    const [plans, config] = await Promise.all([loadPublic('plans'), loadPublic('config')]);
    contact(config.sales);
    const plan = selectAnnualPlan(plans);
    const method = annualPaymentMethod(config.payments?.enabled, config.sales);
    if (plan && method) {
      provider.textContent = {
        slickpay: 'الدفع الإلكتروني عبر SlickPay',
        ccp: 'الدفع بتحويل CCP',
        whatsapp: 'تفاصيل الدفع مع فريق Orbit عبر واتساب',
      }[method];
      notice('');
      return plan.id;
    }
    notice('الاشتراك بهذا السعر ما راهوش متاح حاليًا. عاود جرّب لاحقًا.');
  } catch {
    notice('ما قدرناش نتأكّدو من السعر. اضغط باش تعاود تجرّب.');
  }
  provider.textContent = '';
  offer = null;
  return null;
}

function checkoutUrl(plan) {
  const params = new URLSearchParams({ plan, offer: 'annual' });
  for (const [name, value] of new URLSearchParams(location.search)) {
    if (
      /^(utm_(source|medium|campaign|term|content|id)|fbclid|gclid|gbraid|wbraid|msclkid|ttclid)$/i.test(
        name,
      )
    )
      params.set(name, value.slice(0, 256));
  }
  return '/checkout?' + params;
}

offer = resolveOffer();
for (const button of buttons) {
  button.addEventListener('click', async () => {
    for (const item of buttons) item.disabled = true;
    button.setAttribute('aria-busy', 'true');
    try {
      try {
        analytics.track(EVENTS.ANNUAL_CTA_CLICKED, { placement: button.dataset.buy });
        void analytics.flushForNavigation();
      } catch {
        /* Measurement must never interrupt checkout. */
      }
      const id = await (offer ??= resolveOffer());
      if (id) location.assign(checkoutUrl(id));
    } finally {
      button.removeAttribute('aria-busy');
      for (const item of buttons) item.disabled = false;
    }
  });
}

// A local example only. No messages or reminders are sent.
const actions = document.querySelector('.actions');
const delay = document.querySelector('#delay');
const result = document.querySelector('#result');
document.querySelector('.chat').addEventListener('click', (event) => {
  const action = event.target.closest('[data-demo]')?.dataset.demo;
  if (!action) return;
  actions.hidden = action !== 'reset';
  delay.hidden = action !== 'later';
  result.hidden = !actions.hidden || !delay.hidden;
  result.firstElementChild.textContent =
    action === 'done'
      ? '✓ تم · نعيّط لكريم'
      : action === '30'
        ? '⏰ أُجل التذكير حتى 09:30'
        : action === '120'
          ? '⏰ أُجل التذكير حتى 11:00'
          : '';
  const group = !actions.hidden ? actions : !delay.hidden ? delay : result;
  group.querySelector('button').focus({ preventScroll: true });
});

const preference = document.querySelector('#measurement');
if (import.meta.env.VITE_ANALYTICS_REQUIRE_CONSENT === 'true') {
  preference.hidden = false;
  try {
    preference.checked = localStorage.getItem('orbit-analytics-consent') === 'granted';
  } catch {
    /* Leave the opt-in unchecked when storage is unavailable. */
  }
  preference.addEventListener('change', () => {
    analytics.setConsent(preference.checked);
    if (preference.checked) analytics.page();
  });
  preference.parentElement.hidden = false;
}
void analytics.start();
analytics.page();
window.addEventListener('load', () => {
  void import('../../src/analytics/meta.js').then(({ meta }) => meta.sync());
});
