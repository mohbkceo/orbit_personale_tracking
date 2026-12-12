// Plain helpers shared by the event card, details, notifications and preferences.

/** Provider text in the reader's language, falling back through the languages DZ Event supplies. */
export function eventLabel(value, language) {
  const labels = value?.labels || value?.names;
  return labels?.[language] || labels?.en || labels?.fr || labels?.ar || prettySlug(value?.slug);
}
export const prettySlug = (slug = '') => {
  const text = String(slug || '').replaceAll('-', ' ').trim();
  return text.charAt(0).toLocaleUpperCase() + text.slice(1);
};
export const eventPlace = (item, language) => [item.venue?.name, eventLabel(item.wilaya, language)].filter(Boolean).join(language === 'ar' ? '، ' : ', ');

const dimension = (value) => Number.isInteger(value) && value > 0 && value <= 20000 ? value : undefined;
/** The provider's cover, or null when its address is not a plain https image URL. */
export function eventCover(item) {
  const cover = item?.cover;
  if (typeof cover?.url !== 'string') return null;
  try {
    const url = new URL(cover.url);
    if (url.protocol !== 'https:' || url.username || url.password) return null;
    const width = dimension(cover.width);
    const height = dimension(cover.height);
    return { src: url.href, alt: typeof cover.alt === 'string' ? cover.alt.trim().slice(0, 200) : '', ...(width && height ? { width, height } : {}) };
  } catch { return null; }
}
/** External links open only when they are real https addresses. */
export function safeLink(value) {
  try { const url = new URL(value); return url.protocol === 'https:' ? url.href : null; } catch { return null; }
}

/** What the administrator lets this person do. */
export function eventControls(admin) {
  const controls = admin?.userControls || {};
  const timing = Boolean(admin?.reminders?.userCanCustomize) && controls.reminderTiming !== false;
  const channels = controls.deliveryChannels === true;
  const changes = controls.changeAlerts === true && Boolean(admin?.changes?.enabled);
  const quiet = controls.quietHoursPolicy === true && Boolean(admin?.quietHours?.userCanOverride);
  return {
    follow: Boolean(admin?.integration?.enabled && admin?.reminders?.enabled && controls.follow !== false),
    timing, channels, changes, quiet,
    customize: timing || channels || changes || quiet,
  };
}

export const changeFields = ['startTime', 'endTime', 'venue', 'postponed', 'cancelled', 'unavailable', 'providerUrl', 'format', 'description', 'cover', 'category'];
const presets = [15, 60, 120, 360, 1440, 2880, 4320, 10080];
/** Offered reminder times: sensible presets inside the admin limits, plus anything already chosen. */
export function offsetChoices(admin, selected = []) {
  const { minOffsetMinutes: min = 15, maxOffsetMinutes: max = 43200 } = admin?.reminders || {};
  return [...new Set([...presets.filter((value) => value >= min && value <= max), ...(admin?.reminders?.defaultOffsetsMinutes || []), ...selected.map(Number)])].sort((a, b) => b - a);
}
export const leadTime = (minutes, t) =>
  minutes % 1440 === 0
    ? t('events:dayBefore', { count: minutes / 1440 })
    : minutes % 60 === 0
      ? t('events:hourBefore', { count: minutes / 60 })
      : t('events:minutesBefore', { count: minutes });

/** Saved choices of a follow, or the defaults a new follow would get. */
export const notificationSettings = (source, effective) => ({
  offsets: (source?.reminderOffsetsMinutes || effective?.reminderOffsetsMinutes || []).map(Number),
  channels: source?.deliveryChannels || effective?.deliveryChannels || [],
  changeAlerts: source?.changeAlerts || effective?.changeAlerts || {},
  quietPolicy: source?.quietHoursPolicy || effective?.quietHoursPolicy || 'move_earlier',
});
/** Only fields that differ and that the administrator allows. An untouched form sends `{}`. */
export function notificationPayload(value, initial, can) {
  const differs = (key) => JSON.stringify(value[key]) !== JSON.stringify(initial[key]);
  return {
    ...(can.timing && differs('offsets') ? { defaultReminderOffsetsMinutes: value.offsets } : {}),
    ...(can.channels && differs('channels') ? { deliveryChannels: value.channels } : {}),
    ...(can.changes && differs('changeAlerts') ? { changeAlerts: value.changeAlerts } : {}),
    ...(can.quiet && differs('quietPolicy') ? { quietHoursPolicy: value.quietPolicy } : {}),
  };
}
