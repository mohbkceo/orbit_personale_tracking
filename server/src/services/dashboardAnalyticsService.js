import mongoose from 'mongoose';
import { Account } from '../models/Account.js';
import { Task } from '../models/Task.js';
import { Transaction } from '../models/Transaction.js';
import { accountBalances, accountMovements } from './financeService.js';
import { periodBuckets, resolvePeriod } from './dashboardPeriod.js';

const MAX_SLICES = 5;
const OTHER = 'Other';
const money = (value) => Math.round((value || 0) * 100) / 100;
const sum = (rows, pick) => money(rows.reduce((total, row) => total + pick(row), 0));
const dayOf = (field, zone) => ({ $dateToString: { format: '%Y-%m-%d', date: `$${field}`, timezone: zone } });

/** The largest categories, with the tail and anything filed under "Other" folded into one. */
export function foldCategories(rows) {
  const ranked = rows.filter((row) => row.name !== OTHER).sort((a, b) => b.value - a.value || a.name.localeCompare(b.name));
  const other = rows.filter((row) => row.name === OTHER);
  const shown = ranked.slice(0, MAX_SLICES);
  const rest = [...ranked.slice(MAX_SLICES), ...other];
  if (!rest.length) return shown;
  return [...shown, { name: OTHER, value: sum(rest, (row) => row.value), folded: rest.length }];
}

/** A comparison is only offered when the earlier period was actually being recorded. */
function comparison(current, previous, comparable) {
  if (!comparable || previous <= 0) return null;
  return { previous, amount: money(current - previous), percent: Math.round(((current - previous) / previous) * 1000) / 10 };
}

/** Totals are never added across currencies; the dashboard speaks one and names the others. */
async function currencyScope(userId, preferred) {
  const accounts = await Account.find({ user: userId }).select('currency archived').lean();
  const active = accounts.filter((account) => !account.archived);
  const currency = !active.length || active.some((account) => account.currency === preferred) ? preferred : active[0].currency;
  return { currency, accounts, inCurrency: accounts.filter((account) => account.currency === currency).map((account) => account._id) };
}

async function financialActivity(user, period, scope, types) {
  if (!types.length || !scope.inCurrency.length) return { days: [], categories: [], previous: [], first: null };
  const base = { user, deletedAt: null, type: { $in: types }, accountId: { $in: scope.inCurrency } };
  const current = { date: { $gte: period.start, $lt: period.end } };
  const [[result], first] = await Promise.all([
    Transaction.aggregate([
      { $match: { ...base, date: { $gte: period.previousStart, $lt: period.end } } },
      { $facet: {
        days: [{ $match: current }, { $group: { _id: { day: dayOf('date', period.zone), type: '$type' }, total: { $sum: '$amount' } } }],
        categories: [{ $match: { ...current, type: 'expense' } }, { $group: { _id: { $ifNull: ['$category', OTHER] }, value: { $sum: '$amount' } } }],
        previous: [{ $match: { date: { $gte: period.previousStart, $lt: period.previousEnd } } }, { $group: { _id: '$type', total: { $sum: '$amount' } } }],
      } },
    ]),
    Transaction.findOne(base).sort({ date: 1 }).select('date').lean(),
  ]);
  return { ...result, first: first?.date || null };
}

async function balanceOverview(userId, period, scope) {
  const balances = await accountBalances(userId, { archived: false });
  const mine = balances.filter((account) => account.currency === scope.currency);
  const ids = new Set(mine.map((account) => String(account._id)));
  // Transfers between these accounts cancel out, so this is real movement only.
  const movements = await accountMovements(userId, { date: { $gte: period.start, $lt: period.end } });
  const others = new Map();
  for (const account of balances) if (account.currency !== scope.currency) others.set(account.currency, money((others.get(account.currency) || 0) + account.currentBalance));
  return {
    current: sum(mine, (account) => account.currentBalance),
    accounts: balances.length,
    change: money([...movements].reduce((total, [id, amount]) => ids.has(id) ? total + amount : total, 0)),
    otherCurrencies: [...others].map(([currency, balance]) => ({ currency, balance })),
  };
}

/**
 * Created and completed are dated events, so they can be counted for any past day.
 * Overdue is deliberately absent: due dates get moved, which makes yesterday's overdue
 * count unknowable from today's records.
 */
async function taskActivity(user, period) {
  const count = (field) => Task.aggregate([
    { $match: { user, [field]: { $gte: period.start, $lt: period.end } } },
    { $group: { _id: dayOf(field, period.zone), total: { $sum: 1 } } },
  ]);
  const [completed, created] = await Promise.all([count('completedAt'), count('createdAt')]);
  return { completed, created };
}

/** Drop daily totals into their interval. Days without records stay at zero. */
function fill(buckets, empty, entries) {
  const rows = buckets.map((bucket) => ({ ...bucket, ...empty }));
  for (const [day, key, amount] of entries) {
    const row = rows.find((item) => day >= item.from && day <= item.to);
    if (row) row[key] = money(row[key] + amount);
  }
  return rows;
}

/** Everything on the dashboard that depends on the selected period. `can` holds plan permissions. */
export async function dashboardAnalytics(userId, query, { settings, can, now = new Date() }) {
  const user = new mongoose.Types.ObjectId(userId);
  const period = resolvePeriod(query, settings.timezone || 'Africa/Algiers', now);
  const scope = await currencyScope(user, settings.defaultCurrency || 'DZD');
  const types = can.transactions ? ['income', 'expense'].filter((type) => can[type]) : [];
  const [activity, balance, tasks] = await Promise.all([
    financialActivity(user, period, scope, types),
    can.accounts ? balanceOverview(user, period, scope) : null,
    can.tasks ? taskActivity(user, period) : null,
  ]);

  const weekStartsOn = settings.weekStartsOn ?? 1;
  const series = fill(periodBuckets(period, weekStartsOn), { income: 0, expenses: 0 }, activity.days.map((row) => [row._id.day, row._id.type === 'income' ? 'income' : 'expenses', row.total]));
  // Paired bars get crowded sooner than lines do, so tasks switch to weeks after two weeks.
  const taskGranularity = period.granularity === 'day' && period.days > 14 ? 'week' : period.granularity;
  const taskSeries = tasks && fill(periodBuckets({ ...period, granularity: taskGranularity }, weekStartsOn), { completed: 0, created: 0 }, [...tasks.completed.map((row) => [row._id, 'completed', row.total]), ...tasks.created.map((row) => [row._id, 'created', row.total])]);

  // Records must reach back to the first quarter of the earlier period to be a fair baseline.
  const baseline = period.previousStart.getTime() + (period.previousEnd - period.previousStart) / 4;
  const comparable = Boolean(activity.first) && activity.first.getTime() <= baseline;
  const total = (type) => {
    if (!types.includes(type)) return null;
    const value = sum(activity.days.filter((row) => row._id.type === type), (row) => row.total);
    return { total: value, change: comparison(value, money(activity.previous.find((row) => row._id === type)?.total), comparable) };
  };
  return {
    period: { key: period.key, from: period.from, to: period.to, previousFrom: period.previousFrom, previousTo: period.previousTo, granularity: period.granularity },
    currency: scope.currency,
    balance,
    income: total('income'),
    expenses: total('expense'),
    series,
    categories: foldCategories(activity.categories.map((row) => ({ name: row._id || OTHER, value: money(row.value) }))),
    tasks: tasks && { completed: sum(tasks.completed, (row) => row.total), created: sum(tasks.created, (row) => row.total), granularity: taskGranularity, series: taskSeries },
  };
}
