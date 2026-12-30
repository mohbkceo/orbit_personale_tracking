import { annualPaymentMethod, selectAnnualPlan } from '../../../shared/annualOffer.js';
import { analytics } from '../../src/analytics/client.js';
import { EVENTS } from '../../src/analytics/events.js';

import { saveAnnualDraft } from '../../src/utils/annualDraft.js';
const sticky = document.querySelector('.sticky');
const hero = document.querySelector('[data-buy="hero"]');
const closing = document.querySelector('.closing');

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

const notice = document.querySelector('#notice');
const submit = document.querySelector('[data-buy="final"]');
const form = document.querySelector('.bill');
const fullName = document.querySelector('#fullName');
const phone = document.querySelector('#phone');
const wilaya = document.querySelector('#wilaya');
const commune = document.querySelector('#commune');
const retry = document.querySelector('#retry');

let configRequest;
function publicConfig() {
  configRequest ??= loadPublic('config')
    .then((config) => {
      contact(config.sales);
      return config;
    })
    .catch((error) => {
      configRequest = undefined;
      throw error;
    });
  return configRequest;
}

async function resolveOffer() {
  try {
    const [plans, config] = await Promise.all([loadPublic('plans'), publicConfig()]);
    const plan = selectAnnualPlan(plans);
    const method = annualPaymentMethod(config.payments?.enabled, config.sales);
    if (plan && method) return plan.id;
    configRequest = undefined;
    notice.textContent = 'الاشتراك بهذا السعر ما راهوش متاح حاليًا. عاود جرّب لاحقًا.';
  } catch {
    notice.textContent = 'ما قدرناش نتأكّدو من السعر. اضغط باش تعاود تجرّب.';
  }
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

function track(placement) {
  try {
    analytics.track(EVENTS.ANNUAL_CTA_CLICKED, { placement });
  } catch {
    // Measurement must never interrupt checkout.
  }
}
for (const link of document.querySelectorAll('a[data-buy]')) {
  link.addEventListener('click', () => track(link.dataset.buy));
}

async function loadLocations() {
  retry.hidden = true;
  try {
    const { default: regions } = await import('./locations.json');
    for (const { code, name } of regions) {
      const option = new Option(code + ' — ' + name, code);
      option.dataset.name = name;
      wilaya.add(option);
    }
    wilaya.addEventListener('change', () => {
      commune.length = 1;
      const region = regions.find((item) => item.code === wilaya.value);
      commune.disabled = !region;
      for (const city of region?.communes ?? []) commune.add(new Option(city, city));
    });
    submit.disabled = false;
  } catch {
    retry.hidden = false;
  }
}
const nearby = new IntersectionObserver(
  (entries) => {
    if (!entries.some((entry) => entry.isIntersecting)) return;
    nearby.disconnect();
    void loadLocations();
    void publicConfig().catch(() => {});
  },
  { rootMargin: '450px' },
);
nearby.observe(closing);
retry.addEventListener('click', loadLocations);

const normalizePhone = (value) =>
  value.replace(/[٠-٩۰-۹]/g, (digit) => String(digit.charCodeAt(0) % 16)).replace(/[\s().-]/g, '');
phone.addEventListener('input', () => phone.setCustomValidity(''));
fullName.addEventListener('input', () => fullName.setCustomValidity(''));
form.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (submit.disabled || !wilaya.value || !commune.value) return;
  const number = normalizePhone(phone.value);
  if (!/^(?:0|\+213|00213)[567]\d{8}$/.test(number))
    phone.setCustomValidity('دخل رقم الهاتف تاعك، مثال 0550 12 34 56');
  if (fullName.value.trim().length < 2) fullName.setCustomValidity('دخل اسمك ولقبك');
  if (!form.reportValidity()) return;
  track('final');
  submit.disabled = true;
  submit.setAttribute('aria-busy', 'true');
  notice.textContent = '';
  try {
    const plan = await resolveOffer();
    if (!plan) return;
    saveAnnualDraft(plan, {
      fullName: fullName.value.trim(),
      phone: number,
      address: commune.value + '، ' + wilaya.selectedOptions[0].dataset.name,
    });
    void analytics.flushForNavigation().catch(() => {});
    location.assign(checkoutUrl(plan));
  } finally {
    submit.disabled = false;
    submit.removeAttribute('aria-busy');
  }
});

const timeline = document.querySelector('.timeline');
const control = document.querySelector('#motion');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
// Mobile browsers often fetch all native lazy images on the initial screen.
// Reserve each phone's geometry and fetch its UI shortly before it enters view.
const preload = new IntersectionObserver(
  (entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      preload.unobserve(entry.target);
      for (const image of entry.target.querySelectorAll('img[data-src]'))
        image.src = image.dataset.src;
    }
  },
  { rootMargin: '450px' },
);
preload.observe(timeline);
preload.observe(document.querySelector('.events .art'));

let autoplay = !reduced.matches;
function motion(state) {
  timeline.dataset.state = state;
  const mode = state === 'running' ? 'pause' : state === 'finished' ? 'replay' : 'play';
  control.dataset.mode = mode;
  control.querySelector('span').textContent = {
    play: 'تشغيل',
    pause: 'إيقاف مؤقّت',
    replay: 'إعادة المشاهدة',
  }[mode];
}
motion('idle');
const visibility = new IntersectionObserver(
  async ([entry]) => {
    if (!autoplay) return;
    if (entry.intersectionRatio < 0.35) {
      motion('idle');
      return;
    }
    const layers = [...timeline.querySelectorAll('img[data-src]')];
    await Promise.allSettled(layers.map((layer) => layer.decode()));
    const rect = timeline.getBoundingClientRect();
    if (autoplay && rect.top < innerHeight && rect.bottom > 0) motion('running');
  },
  { threshold: 0.35 },
);
visibility.observe(timeline);
timeline.querySelector('.row').addEventListener('animationend', () => {
  autoplay = false;
  motion('finished');
});
control.addEventListener('click', () => {
  autoplay = false;
  if (timeline.dataset.state === 'finished') {
    for (const animation of timeline.getAnimations({ subtree: true })) animation.currentTime = 0;
  }
  motion(timeline.dataset.state === 'running' ? 'paused' : 'running');
});
reduced.addEventListener('change', () => {
  if (reduced.matches) {
    autoplay = false;
    motion('paused');
  }
});

for (const button of document.querySelectorAll('[data-event]')) {
  button.addEventListener('click', () => {
    for (const choice of document.querySelectorAll('[data-event]'))
      choice.setAttribute('aria-pressed', String(choice === button));
    for (const shot of document.querySelectorAll('[data-view]'))
      shot.dataset.active = String(shot.dataset.view === button.dataset.event);
  });
}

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
