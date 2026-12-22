import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc.js';
import timezone from 'dayjs/plugin/timezone.js';
import mongoose from 'mongoose';
import { Account } from '../models/Account.js';
import { Debt } from '../models/Debt.js';
import { Bill, Subscription } from '../models/Planning.js';
import { Reminder } from '../models/Reminder.js';
import { Task } from '../models/Task.js';
import { listGoals } from './goalService.js';
import { plannedForDay } from './weeklyPlanner.js';

dayjs.extend(utc);
dayjs.extend(timezone);

const HORIZON_DAYS = 30;
const cycles = { weekly: [1, 'week'], monthly: [1, 'month'], quarterly: [3, 'month'], yearly: [1, 'year'] };

/**
 * The next renewal on or after `today` (both UTC-midnight dates). The stored date is only
 * ever the one a person typed, so it can be months old while the subscription keeps renewing.
 * A custom cycle has no length to project, so it stays as it is.
 */
export function upcomingRenewal({ nextBillingDate, billingCycle }, today) {
  const stored = dayjs.utc(nextBillingDate);
  const cycle = cycles[billingCycle];
  if (!cycle || !stored.isBefore(today)) return stored.toDate();
  const [step, unit] = cycle;
  // Counting from the stored date keeps "the 31st" from drifting to the 28th for good.
  let count = Math.max(0, Math.floor(dayjs.utc(today).diff(stored, unit) / step));
  while (stored.add(count * step, unit).isBefore(today)) count += 1;
  return stored.add(count * step, unit).toDate();
}

/** One row per linked item, or per title for standalone cues. The first of each group leads. */
export function collapseReminders(reminders, limit) {
  const groups = new Map();
  for (const item of reminders) {
    const key = item.entityId ? `${item.entityType}:${item.entityId}` : `title:${item.title.trim().toLowerCase()}`;
    const group = groups.get(key);
    if (group) group.repeats += 1;
    else groups.set(key, { _id: item._id, title: item.title, entityType: item.entityType, entityId: item.entityId, priority: item.priority, at: item.nextTriggerAt, recurring: item.trigger?.type === 'recurring', repeats: 1 });
  }
  return [...groups.values()].slice(0, limit);
}

async function reminderLists(user, now) {
  // Delivered reminders stay "active", at their old date, until someone marks them done.
  // Followed events are listed as events, and "waiting" reminders are parked on purpose.
  const open = { user, archived: false, status: { $in: ['scheduled', 'active', 'snoozed'] }, 'metadata.integration': { $ne: 'dzevent' } };
  const fields = 'title entityType entityId priority nextTriggerAt trigger.type';
  const past = { ...open, nextTriggerAt: { $lt: now } };
  const [upcoming, overdue, overdueTotal] = await Promise.all([
    Reminder.find({ ...open, nextTriggerAt: { $gte: now } }).sort({ nextTriggerAt: 1 }).limit(40).select(fields).lean(),
    Reminder.find(past).sort({ nextTriggerAt: -1 }).limit(40).select(fields).lean(),
    Reminder.countDocuments(past),
  ]);
  return { upcoming: collapseReminders(upcoming, 8), overdue: collapseReminders(overdue, 3), overdueTotal };
}

async function planned(user, today, can) {
  const horizon = dayjs.utc(today).add(HORIZON_DAYS, 'day').toDate();
  const row = (kind, item, date) => ({ _id: item._id, kind, name: item.name, amount: item.amount, currency: item.currency, date });
  const unpaid = { user, status: { $ne: 'paid' } };
  const [bills, overdue, subscriptions] = await Promise.all([
    can.bills ? Bill.find({ ...unpaid, dueDate: { $gte: today, $lte: horizon } }).sort({ dueDate: 1 }).limit(8).lean() : [],
    can.bills ? Bill.find({ ...unpaid, dueDate: { $lt: today } }).sort({ dueDate: -1 }).limit(3).lean() : [],
    can.subscriptions ? Subscription.find({ user, status: 'active', nextBillingDate: { $lte: horizon } }).select('name amount currency nextBillingDate billingCycle').limit(200).lean() : [],
  ]);
  const renewals = subscriptions.map((item) => row('subscription', item, upcomingRenewal(item, today))).filter((item) => item.date >= today && item.date <= horizon);
  return {
    upcoming: [...bills.map((item) => row('bill', item, item.dueDate)), ...renewals].sort((a, b) => a.date - b.date).slice(0, 8),
    overdue: overdue.map((item) => row('bill', item, item.dueDate)),
  };
}

/** Goals worth looking at first: a deadline that is coming up, then the furthest along. */
export function rankGoals(goals) {
  const deadline = (goal) => goal.targetDate ? new Date(goal.targetDate).getTime() : Infinity;
  const measurable = (goal) => goal.progress?.percentage === null || goal.progress?.percentage === undefined ? 1 : 0;
  return goals.filter((goal) => goal.status === 'active').sort((a, b) => measurable(a) - measurable(b) || (deadline(a) === deadline(b) ? 0 : deadline(a) - deadline(b)) || (b.progress?.percentage || 0) - (a.progress?.percentage || 0));
}

/** The present-time half of the dashboard. Nothing here changes with the selected period. */
export async function dashboardToday(userId, { settings, can, now = new Date() }) {
  const user = new mongoose.Types.ObjectId(userId);
  // Due dates are stored as UTC midnight of the person's calendar day.
  const today = new Date(`${dayjs(now).tz(settings.timezone || 'Africa/Algiers').format('YYYY-MM-DD')}T00:00:00.000Z`);
  const tomorrow = dayjs.utc(today).add(1, 'day').toDate();
  const openTasks = { user, archived: false, status: { $in: ['todo', 'in_progress'] } };
  const [accounts, dueToday, overdue, reminders, bills, debts, goals, plannedTasks] = await Promise.all([
    can.accounts ? Account.countDocuments({ user, archived: false }) : 0,
    can.tasks ? Task.countDocuments({ ...openTasks, dueDate: { $gte: today, $lt: tomorrow } }) : 0,
    can.tasks ? Task.countDocuments({ ...openTasks, dueDate: { $ne: null, $lt: today } }) : 0,
    can.reminders ? reminderLists(user, now) : null,
    planned(user, today, can),
    can.debts ? Debt.aggregate([{ $match: { user, archived: false, status: { $ne: 'paid' } } }, { $group: { _id: { type: '$type', currency: '$currency' }, total: { $sum: '$remainingAmount' } } }]) : [],
    can.goals ? listGoals(userId) : [],
    can.tasks ? plannedForDay(user, today.toISOString().slice(0, 10)) : [],
  ]);
  const ranked = rankGoals(goals);
  return {
    accounts,
    tasks: { dueToday, overdue },
    plannedTasks: plannedTasks.filter(task => task.status !== 'completed'),
    reminders,
    planned: bills,
    debts: debts.map((row) => ({ type: row._id.type, currency: row._id.currency || 'DZD', total: row.total })),
    goals: ranked.slice(0, 5).map(({ _id, title, currency, currentAmount, targetAmount, targetDate, progressType, progress }) => ({ _id, title, currency, currentAmount, targetAmount, targetDate, progressType, progress })),
    activeGoals: ranked.length,
  };
}
