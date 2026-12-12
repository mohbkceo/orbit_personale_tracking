import { Bell, CalendarDays, CreditCard, RefreshCw } from 'lucide-react';

const planned = { bill: [CreditCard, '/panel/planning/bills'], subscription: [RefreshCw, '/panel/planning/subscriptions'] };
// These are settled by recording a payment on their own page.
const financial = ['debt', 'bill', 'subscription'];
const fromReminder = (item) => ({ id: item._id, kind: 'reminder', icon: Bell, title: item.title, at: item.at, repeats: item.repeats, to: '/panel/reminders', canFinish: !financial.includes(item.entityType) });
const fromPlanned = (item) => ({ id: item._id, kind: item.kind, icon: planned[item.kind][0], title: item.name, at: item.date, allDay: true, amount: item.amount, currency: item.currency, to: planned[item.kind][1] });

/** Upcoming means upcoming. Anything already past is listed apart and never uses up its space. */
export function agenda({ reminders, planned: plans, following }, now = Date.now()) {
  const byTime = (a, b) => new Date(a.at) - new Date(b.at);
  const events = (following || [])
    .filter((row) => row.event && new Date(row.event.startsAt).getTime() > now)
    .map(({ event }) => ({ id: event._id, kind: 'event', icon: CalendarDays, title: event.title, at: event.startsAt, to: `/panel/events?event=${event.externalId}` }));
  return {
    upcoming: [...(reminders?.upcoming || []).map(fromReminder), ...plans.upcoming.map(fromPlanned), ...events].sort(byTime).slice(0, 6),
    overdue: [...(reminders?.overdue || []).map(fromReminder), ...plans.overdue.map(fromPlanned)].sort((a, b) => byTime(b, a)).slice(0, 3),
    overdueTotal: (reminders?.overdueTotal || 0) + plans.overdue.length,
  };
}
