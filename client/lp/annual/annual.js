import { startCheckout } from './checkout.js';
import { analytics } from '../../src/analytics/client.js';
import { EVENTS } from '../../src/analytics/events.js';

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

startCheckout(track);
const nearby = new IntersectionObserver(
  (entries) => {
    if (!entries.some((entry) => entry.isIntersecting)) return;
    nearby.disconnect();
    void loadPublic('config')
      .then((config) => contact(config.sales))
      .catch(() => {});
  },
  { rootMargin: '450px' },
);
nearby.observe(closing);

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
