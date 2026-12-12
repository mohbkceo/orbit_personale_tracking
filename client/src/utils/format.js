import dayjs from 'dayjs';
import i18n from '../i18n/index.js';

const locale = (language) => (language || i18n.resolvedLanguage) === 'ar' ? 'ar-DZ' : 'en-DZ';
let preferences = { timezone: 'Africa/Algiers', dateFormat: 'DD MMM YYYY' };
export const setFormatPreferences = (settings = {}) => { preferences = { timezone: settings.timezone || 'Africa/Algiers', dateFormat: settings.dateFormat || 'DD MMM YYYY' }; };
export const formatMoney = (amount = 0, currency = 'DZD', compact = false, language) => new Intl.NumberFormat(locale(language), { style: 'currency', currency, maximumFractionDigits: 0, notation: compact ? 'compact' : 'standard' }).format(Number(amount) || 0);
export const formatNumber = (amount = 0, options = {}, language) => new Intl.NumberFormat(locale(language), options).format(Number(amount) || 0);
export const formatMonth = (shortEnglishName, language) => {
  const index = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'].indexOf(shortEnglishName);
  return index < 0 ? shortEnglishName : new Intl.DateTimeFormat(locale(language), { month: 'short' }).format(new Date(Date.UTC(2024, index, 1)));
};
export const formatDate = (date, fallback, options = {}) => {
  if (!date) return fallback ?? i18n.t('noDate');
  const language = locale(options.language);
  const timeZone = options.timezone || preferences.timezone;
  const format = options.dateFormat || preferences.dateFormat;
  const value = new Date(date);
  if (Number.isNaN(value.getTime())) return fallback ?? i18n.t('noDate');
  if (format === 'YYYY-MM-DD' || format === 'MM/DD/YYYY') {
    const parts = Object.fromEntries(new Intl.DateTimeFormat(language, { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(value).map(({ type, value: part }) => [type, part]));
    return format === 'YYYY-MM-DD' ? `${parts.year}-${parts.month}-${parts.day}` : `${parts.month}/${parts.day}/${parts.year}`;
  }
  return new Intl.DateTimeFormat(language, { timeZone, day: 'numeric', month: 'short', year: 'numeric' }).format(value);
};
export const formatDateTime = (date, fallback, options = {}) => date ? `${formatDate(date, fallback, options)} · ${new Intl.DateTimeFormat(locale(options.language), { timeZone: options.timezone || preferences.timezone, hour: '2-digit', minute: '2-digit' }).format(new Date(date))}` : fallback ?? i18n.t('noDate');
export const displayValue = (value, language) => {
  const key = `common:values.${String(value)}`;
  return i18n.exists(key, { lng: language || i18n.resolvedLanguage }) ? i18n.t(key, { lng: language || i18n.resolvedLanguage }) : String(value).replaceAll('_', ' ');
};
/** Built-in categories are stored in English; names people typed are shown as they are. */
export const categoryName = (name) => name && i18n.exists(`common:categories.${name}`) ? i18n.t(`common:categories.${name}`) : name || '';
export const todayInput = () => dayjs().format('YYYY-MM-DD');
/** Due dates are stored as UTC midnight, so the calendar day is simply the date part. */
export const dayKey = (date) => date ? new Date(date).toISOString().slice(0, 10) : '';
const daysFromToday = (key) => Math.round((Date.parse(key) - Date.parse(todayInput())) / 86400000);
/** "Today", "Tomorrow", "Yesterday", otherwise a short date. Accepts a `dayKey`. */
export const formatDay = (key) => {
  const distance = daysFromToday(key);
  if (Math.abs(distance) > 1) return formatDate(`${key}T12:00:00.000Z`);
  const text = new Intl.RelativeTimeFormat(locale(), { numeric: 'auto' }).format(distance, 'day');
  return text.charAt(0).toLocaleUpperCase() + text.slice(1);
};
/** The calendar day of an instant in the person's timezone. */
export const localDayKey = (date) => new Intl.DateTimeFormat('en-CA', { timeZone: preferences.timezone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(date));
export const formatTime = (date) => new Intl.DateTimeFormat(locale(), { timeZone: preferences.timezone, hour: '2-digit', minute: '2-digit' }).format(new Date(date));
/** "Today · 18:00" or "12 Jan 2027 · 18:00" for an instant. */
export const formatMoment = (date) => date ? `${formatDay(localDayKey(date))} · ${formatTime(date)}` : i18n.t('noDate');
export const cn = (...values) => values.filter(Boolean).join(' ');
/** "Sun 20 Dec 2026 · 09:00", or a range when an event spans several days. */
export const formatEventDates = (start, end) => {
  const from = new Date(start);
  if (Number.isNaN(from.getTime())) return i18n.t('noDate');
  const to = end ? new Date(end) : null;
  if (to && to > from && localDayKey(from) !== localDayKey(to)) return new Intl.DateTimeFormat(locale(), { timeZone: preferences.timezone, day: 'numeric', month: 'short', year: 'numeric' }).formatRange(from, to);
  return `${new Intl.DateTimeFormat(locale(), { timeZone: preferences.timezone, weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }).format(from)} · ${formatTime(from)}`;
};
/** "Today", "Tomorrow", "In 5 days" for the coming week, otherwise nothing. */
export const formatSoon = (date) => {
  const distance = daysFromToday(localDayKey(date));
  if (distance < 0 || distance > 7) return '';
  const text = new Intl.RelativeTimeFormat(locale(), { numeric: 'auto' }).format(distance, 'day');
  return text.charAt(0).toLocaleUpperCase() + text.slice(1);
};
// Calendar days arrive as YYYY-MM-DD, so they are formatted in UTC and never shift.
const dayFormat = (options) => new Intl.DateTimeFormat(locale(), { timeZone: 'UTC', ...options });
/** A chart interval on an axis: "12 Dec", or "Dec" for whole months. */
export const formatTick = (key, granularity) => dayFormat(granularity === 'month' ? { month: 'short' } : { day: 'numeric', month: 'short' }).format(new Date(key));
/** "12 Dec 2026", or "1 – 7 Dec 2026" when the interval spans several days. */
export const formatSpan = (from, to) => {
  const format = dayFormat({ day: 'numeric', month: 'short', year: 'numeric' });
  return from === to ? format.format(new Date(from)) : format.formatRange(new Date(from), new Date(to));
};
export const formatPercent = (value, options = {}) => new Intl.NumberFormat(locale(), { style: 'percent', maximumFractionDigits: 0, ...options }).format((Number(value) || 0) / 100);
export const formatCompact = (value) => new Intl.NumberFormat(locale(), { notation: 'compact', maximumFractionDigits: 1 }).format(value);
