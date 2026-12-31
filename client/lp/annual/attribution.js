const allowed = ['PageView', 'ViewContent', 'InitiateCheckout'];
const limits = {
  utm_source: 250,
  utm_medium: 250,
  utm_campaign: 250,
  utm_content: 250,
  utm_term: 250,
  fbclid: 500,
  campaign_id: 250,
  adset_id: 250,
  ad_id: 250,
  placement: 100,
};
const url = new URL(location.href);
const firstTouch = { eventSourceUrl: url.href.slice(0, 2048) };
for (const [name, max] of Object.entries(limits)) {
  const value = url.searchParams.get(name);
  if (value) firstTouch[name] = value.slice(0, max);
}
const storageKey = 'orbit:annual-first-touch';
const choice = document.querySelector('#marketing');
let tracking;
let granted = false;
let pixelFrame;
let ready = false;
let attribution;
const seen = new Set();
const sent = new Set();

function sendPixelEvents() {
  if (
    !granted ||
    !tracking?.pixelId ||
    !/^\d{5,25}$/.test(tracking.pixelId) ||
    !allowed.some((name) => tracking.browserEvents?.includes(name))
  )
    return;
  if (!pixelFrame) {
    pixelFrame = document.createElement('iframe');
    pixelFrame.hidden = true;
    pixelFrame.title = 'Meta';
    pixelFrame.referrerPolicy = 'no-referrer';
    pixelFrame.src = '/meta-pixel.html';
    pixelFrame.onload = () =>
      pixelFrame?.contentWindow.postMessage(
        { type: 'init', pixelId: tracking.pixelId },
        location.origin,
      );
    document.body.appendChild(pixelFrame);
  }
  if (!ready) return;
  const post = (data) => pixelFrame.contentWindow.postMessage(data, location.origin);
  post({ type: 'consent', granted: true });
  for (const name of seen) {
    if (sent.has(name) || !tracking.browserEvents.includes(name)) continue;
    sent.add(name);
    post({ type: 'event', name, eventId: crypto.randomUUID(), path: '/lp/annual' });
  }
}
window.addEventListener('message', (event) => {
  if (
    !pixelFrame ||
    event.source !== pixelFrame.contentWindow ||
    event.origin !== location.origin ||
    event.data?.type !== 'ready' ||
    event.data.pixelId !== tracking?.pixelId
  )
    return;
  ready = true;
  sendPixelEvents();
});
export function configureTracking(settings) {
  tracking = settings;
  sendPixelEvents();
}
export function report(...names) {
  const events = [];
  for (const name of names) {
    if (seen.has(name) || !allowed.includes(name)) continue;
    seen.add(name);
    const event = { name };
    if (name === 'PageView') {
      event.newSession = true;
      try {
        const key = 'orbit:annual-session';
        event.newSession = Date.now() - Number(sessionStorage.getItem(key)) > 1800000;
        sessionStorage.setItem(key, String(Date.now()));
      } catch {
        /* session storage is optional */
      }
    }
    events.push(event);
  }
  if (!events.length) return;
  void fetch('/api/erp/events', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ events }),
    keepalive: true,
  }).catch(() => {});
  sendPixelEvents();
}

function applyConsent(value) {
  granted = !!value && navigator.globalPrivacyControl !== true;
  choice.checked = granted;
  if (!granted) {
    pixelFrame?.remove();
    pixelFrame = null;
    ready = false;
    attribution = null;
    try {
      localStorage.removeItem(storageKey);
    } catch {
      /* storage disabled */
    }
    return;
  }
  attribution = firstTouch;
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey));
    if (saved?.eventSourceUrl) attribution = saved;
    else localStorage.setItem(storageKey, JSON.stringify(firstTouch));
  } catch {
    /* memory only */
  }
  sendPixelEvents();
}
const consentUrl = '/api/analytics/advertising-consent';
async function syncConsent(save) {
  const requested = choice.checked;
  choice.disabled = true;
  if (save && !requested) {
    applyConsent(false);
    try {
      localStorage.setItem('orbit-advertising-consent', 'denied');
    } catch {
      /* The server still receives the withdrawal. */
    }
  }
  try {
    const response = await fetch(consentUrl, {
      signal: AbortSignal.timeout(5000),
      ...(save && {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ granted: requested }),
      }),
    });
    const accepted = response.ok && (await response.json()).data?.granted === true;
    if (save) localStorage.setItem('orbit-advertising-consent', accepted ? 'granted' : 'denied');
    applyConsent(accepted && localStorage.getItem('orbit-advertising-consent') !== 'denied');
  } catch {
    applyConsent(false);
  } finally {
    choice.disabled = navigator.globalPrivacyControl === true;
  }
}
choice.addEventListener('change', () => void syncConsent(true));
window.addEventListener('storage', (event) => {
  if (event.key === 'orbit-advertising-consent') void syncConsent(false);
});
void syncConsent(false);

export function marketingDetails() {
  if (!granted || navigator.globalPrivacyControl === true) return { consent: false };
  const values = { ...attribution };
  for (const [name, max] of [
    ['fbp', 200],
    ['fbc', 600],
  ]) {
    const entry = document.cookie.split('; ').find((item) => item.startsWith('_' + name + '='));
    if (entry) values[name] = entry.slice(5, 5 + max);
  }
  return { consent: true, attribution: values };
}
