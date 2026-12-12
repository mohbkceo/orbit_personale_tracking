import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc.js';
import timezone from 'dayjs/plugin/timezone.js';
import { AppError } from '../utils/AppError.js';

dayjs.extend(utc);
dayjs.extend(timezone);

export const PERIODS = ['7d', '30d', 'month', 'year', 'custom'];
const MAX_DAYS = 731;
const format = 'YYYY-MM-DD';
// Calendar arithmetic runs on plain dates; only the final edges become instants.
const day = (value) => dayjs.utc(value);

/**
 * Turn a period name into exact edges in the person's timezone, plus the equivalent
 * earlier period: the same number of days, or the same stretch of last month or year.
 * `from` and `to` are inclusive calendar days.
 */
export function resolvePeriod({ period = '30d', from, to } = {}, zone = 'Africa/Algiers', now = new Date()) {
  const today = day(dayjs(now).tz(zone).format(format));
  let start;
  let end = today;
  if (period === '7d') start = today.subtract(6, 'day');
  else if (period === '30d') start = today.subtract(29, 'day');
  else if (period === 'month') start = today.startOf('month');
  else if (period === 'year') start = today.startOf('year');
  else {
    if (!from || !to) throw new AppError('Choose a start and an end date', 400);
    start = day(from);
    end = day(to).isAfter(today) ? today : day(to);
    if (!start.isValid() || !end.isValid() || start.isAfter(end)) throw new AppError('The start date must come before the end date', 400);
  }
  const days = end.diff(start, 'day') + 1;
  if (days > MAX_DAYS) throw new AppError('Choose a period of two years or less', 400);

  let previousStart = start.subtract(days, 'day');
  let previousEnd = start.subtract(1, 'day');
  if (period === 'month' || period === 'year') {
    previousStart = start.subtract(1, period);
    // A short month ends before the 31st; never let it run into the current one.
    const sameStretch = previousStart.add(days - 1, 'day');
    previousEnd = sameStretch.isBefore(start) ? sameStretch : start.subtract(1, 'day');
  }
  const instant = (date) => dayjs.tz(date.format(format), format, zone).toDate();
  return {
    key: period, days, zone,
    from: start.format(format), to: end.format(format),
    previousFrom: previousStart.format(format), previousTo: previousEnd.format(format),
    start: instant(start), end: instant(end.add(1, 'day')),
    previousStart: instant(previousStart), previousEnd: instant(previousEnd.add(1, 'day')),
    granularity: days <= 31 ? 'day' : days <= 183 ? 'week' : 'month',
  };
}

/** Consecutive, gap-free intervals covering the period. Edge weeks and months are cut to fit it. */
export function periodBuckets({ from, to, granularity }, weekStartsOn = 1) {
  const last = day(to);
  const buckets = [];
  for (let start = day(from); !start.isAfter(last);) {
    let end = start;
    if (granularity === 'week') end = start.add(6 - ((start.day() - weekStartsOn + 7) % 7), 'day');
    if (granularity === 'month') end = start.endOf('month').startOf('day');
    if (end.isAfter(last)) end = last;
    buckets.push({ from: start.format(format), to: end.format(format) });
    start = end.add(1, 'day');
  }
  return buckets;
}
