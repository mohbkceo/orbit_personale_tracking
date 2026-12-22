// These keys represent local calendar dates. Only use UTC to do date arithmetic,
// so a daylight saving transition never skips or repeats a day.
export function shiftDay(key, days) {
  const date = new Date(key);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export function sunday(key) {
  return shiftDay(key, -new Date(key).getUTCDay());
}

export function plannerToday(timeZone, now = new Date()) {
  return new Intl.DateTimeFormat('sv-SE', {
    timeZone: timeZone || 'Africa/Algiers',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}
