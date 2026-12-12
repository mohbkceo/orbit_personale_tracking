import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { MongoMemoryServer } from 'mongodb-memory-server';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { app } from '../src/app.js';
import { env } from '../src/config/env.js';
import { connectDatabase, disconnectDatabase } from '../src/config/db.js';
import { Account } from '../src/models/Account.js';
import { Feature } from '../src/models/Feature.js';
import { Bill, Goal, Subscription } from '../src/models/Planning.js';
import { Reminder } from '../src/models/Reminder.js';
import { Setting } from '../src/models/Setting.js';
import { Task } from '../src/models/Task.js';
import { Transaction } from '../src/models/Transaction.js';
import { User } from '../src/models/User.js';
import { accountBalances } from '../src/services/financeService.js';
import { dashboardAnalytics, foldCategories } from '../src/services/dashboardAnalyticsService.js';
import { periodBuckets, resolvePeriod } from '../src/services/dashboardPeriod.js';
import { collapseReminders, dashboardToday, rankGoals, upcomingRenewal } from '../src/services/dashboardTodayService.js';

let mongo; let user; let other; let cookie; let bank; let cash; let euro;
const now = new Date('2026-12-12T10:00:00.000Z');
const settings = { timezone: 'Africa/Algiers', defaultCurrency: 'DZD', weekStartsOn: 1 };
const all = { accounts: true, transactions: true, income: true, expense: true, tasks: true, reminders: true, bills: true, subscriptions: true, debts: true, goals: true };
const analytics = (query = {}, can = all, options = {}) => dashboardAnalytics(user._id, query, { settings, can, now, ...options });
const tx = (type, amount, date, extra = {}) => ({ user: user._id, type, amount, date: new Date(date), accountId: bank._id, description: type, category: 'Food', ...extra });

beforeAll(async () => { mongo = await MongoMemoryServer.create(); await connectDatabase(mongo.getUri()); });
afterAll(async () => { await disconnectDatabase(); await mongo.stop(); });
beforeEach(async () => {
  await Promise.all([User, Account, Transaction, Task, Reminder, Bill, Subscription, Goal, Setting, Feature].map((Model) => Model.deleteMany()));
  user = await User.create({ fullName: 'Owner', email: 'insights@example.com', passwordHash: 'unused' });
  other = await User.create({ fullName: 'Other', email: 'insights-other@example.com', passwordHash: 'unused' });
  cookie = `orbit_user=${jwt.sign({ sub: String(user._id), type: 'user' }, env.AUTH_JWT_SECRET, { expiresIn: '1h', issuer: 'orbit' })}`;
  [bank, cash, euro] = await Account.create([
    { user: user._id, name: 'Bank', type: 'bank', currency: 'DZD', openingBalance: 1000 },
    { user: user._id, name: 'Cash', type: 'cash', currency: 'DZD', openingBalance: 0 },
    { user: user._id, name: 'Euro', type: 'bank', currency: 'EUR', openingBalance: 50 },
  ]);
});

describe('periods', () => {
  const range = (query) => { const { from, to, previousFrom, previousTo, granularity } = resolvePeriod(query, 'Africa/Algiers', now); return [from, to, previousFrom, previousTo, granularity]; };
  it('compares each period with its equivalent', () => {
    expect(range({ period: '7d' })).toEqual(['2026-12-06', '2026-12-12', '2026-11-29', '2026-12-05', 'day']);
    expect(range({ period: '30d' })).toEqual(['2026-11-13', '2026-12-12', '2026-10-14', '2026-11-12', 'day']);
    expect(range({ period: 'month' })).toEqual(['2026-12-01', '2026-12-12', '2026-11-01', '2026-11-12', 'day']);
    expect(range({ period: 'year' })).toEqual(['2026-01-01', '2026-12-12', '2025-01-01', '2025-12-12', 'month']);
    expect(range({ period: 'custom', from: '2026-09-01', to: '2026-11-30' })).toEqual(['2026-09-01', '2026-11-30', '2026-06-02', '2026-08-31', 'week']);
  });
  it('never lets a short month overlap the current one', () => {
    const period = resolvePeriod({ period: 'month' }, 'Africa/Algiers', new Date('2026-03-31T10:00:00Z'));
    expect([period.previousFrom, period.previousTo]).toEqual(['2026-02-01', '2026-02-28']);
  });
  it('uses midnight in the person’s timezone', () => {
    expect(resolvePeriod({ period: '7d' }, 'Africa/Algiers', now).start.toISOString()).toBe('2026-12-05T23:00:00.000Z');
    expect(resolvePeriod({ period: '7d' }, 'Africa/Algiers', new Date('2026-12-12T23:30:00Z')).to).toBe('2026-12-13');
  });
  it('covers the whole period without gaps or overlaps', () => {
    for (const query of [{ period: '30d' }, { period: 'year' }, { period: 'custom', from: '2026-08-05', to: '2026-12-01' }]) {
      const period = resolvePeriod(query, 'Africa/Algiers', now);
      const buckets = periodBuckets(period, 0);
      expect([buckets[0].from, buckets.at(-1).to]).toEqual([period.from, period.to]);
      buckets.slice(1).forEach((bucket, index) => expect(Date.parse(bucket.from) - Date.parse(buckets[index].to)).toBe(86400000));
    }
  });
  it('rejects impossible ranges', () => {
    for (const query of [{ period: 'custom' }, { period: 'custom', from: '2026-12-05', to: '2026-12-01' }, { period: 'custom', from: '2020-01-01', to: '2026-12-01' }]) expect(() => resolvePeriod(query, 'Africa/Algiers', now)).toThrow();
  });
});

describe('financial figures', () => {
  beforeEach(async () => {
    await Transaction.create([
      tx('income', 500, '2026-12-10'), tx('expense', 120.1, '2026-12-11'), tx('expense', 80.2, '2026-12-11', { category: 'Transport' }),
      // None of these are income or spending.
      tx('transfer', 300, '2026-12-11', { destinationAccountId: cash._id }), tx('savings_contribution', 50, '2026-12-11', { destinationAccountId: cash._id }), tx('debt_payment_in', 70, '2026-12-11'), tx('adjustment', 10, '2026-12-11'),
      tx('expense', 999, '2026-12-11', { deletedAt: now }), tx('expense', 5, '2026-12-11', { accountId: euro._id }),
      tx('income', 400, '2026-12-01'), tx('expense', 100, '2026-12-01'), tx('expense', 40, '2026-11-20'), tx('income', 10, '2026-10-01'),
      { ...tx('income', 7777, '2026-12-11'), user: other._id },
    ]);
  });
  it('counts only real income and spending, in one currency, for this person', async () => {
    const data = await analytics({ period: '7d' });
    expect(data).toMatchObject({ currency: 'DZD', income: { total: 500 }, expenses: { total: 200.3 } });
    expect(data.categories).toEqual([{ name: 'Food', value: 120.1 }, { name: 'Transport', value: 80.2 }]);
  });
  it('agrees with the ledger: balance, movement, series and categories', async () => {
    for (const query of [{ period: '7d' }, { period: '30d' }, { period: 'month' }, { period: 'year' }]) {
      const data = await analytics(query);
      const accounts = (await accountBalances(user._id, { archived: false })).filter((account) => account.currency === 'DZD');
      expect(data.balance.current).toBeCloseTo(accounts.reduce((total, account) => total + account.currentBalance, 0), 2);
      const total = (key) => data.series.reduce((value, row) => value + row[key], 0);
      expect(total('income')).toBeCloseTo(data.income.total, 2);
      expect(total('expenses')).toBeCloseTo(data.expenses.total, 2);
      expect(data.categories.reduce((value, row) => value + row.value, 0)).toBeCloseTo(data.expenses.total, 2);
    }
    // 500 - 200.3 + 70 received + 10 adjustment; both transfers cancel out.
    expect((await analytics({ period: '7d' })).balance).toMatchObject({ change: 379.7, otherCurrencies: [{ currency: 'EUR', balance: 45 }] });
  });
  it('compares with the previous period only when that period was being recorded', async () => {
    const week = await analytics({ period: '7d' });
    expect(week.income.change).toEqual({ previous: 400, amount: 100, percent: 25 });
    expect(week.expenses.change).toEqual({ previous: 100, amount: 100.3, percent: 100.3 });
    expect((await analytics({ period: 'year' })).income.change).toBeNull();
  });
  it('places late-evening entries on the local day', async () => {
    await Transaction.create(tx('expense', 33, '2026-12-05T23:30:00.000Z'));
    const week = await analytics({ period: '7d' });
    expect(week.series[0]).toMatchObject({ from: '2026-12-06', expenses: 33 });
  });
  it('withholds whatever the plan does not include', async () => {
    const data = await analytics({ period: '7d' }, { ...all, accounts: false, expense: false, tasks: false });
    expect(data).toMatchObject({ balance: null, expenses: null, categories: [], tasks: null, income: { total: 500 } });
    expect(data.series.every((row) => row.expenses === 0)).toBe(true);
  });
  it('reports nothing for an empty workspace instead of inventing a trend', async () => {
    const data = await dashboardAnalytics(other._id, { period: '30d' }, { settings, can: all, now: new Date('2026-11-01T10:00:00Z') });
    expect(data).toMatchObject({ balance: { current: 0, change: 0 }, income: { total: 0, change: null }, expenses: { total: 0, change: null }, categories: [], tasks: { completed: 0, created: 0 } });
  });
});

describe('categories and tasks', () => {
  it('folds the tail and “Other” together without losing money', () => {
    const rows = ['A', 'B', 'C', 'D', 'E', 'F', 'Other'].map((name, index) => ({ name, value: 70 - index * 10 }));
    const folded = foldCategories(rows);
    expect(folded.map((row) => row.name)).toEqual(['A', 'B', 'C', 'D', 'E', 'Other']);
    expect(folded.at(-1)).toEqual({ name: 'Other', value: 30, folded: 2 });
    expect(folded.reduce((total, row) => total + row.value, 0)).toBe(rows.reduce((total, row) => total + row.value, 0));
  });
  it('counts tasks on the day they were created and completed', async () => {
    const at = (date) => new Date(`${date}T12:00:00Z`);
    await Task.insertMany([
      { user: user._id, title: 'a', createdAt: at('2026-12-07'), completedAt: at('2026-12-09'), status: 'completed', updatedAt: now },
      { user: user._id, title: 'b', createdAt: at('2026-12-09'), updatedAt: now },
      { user: user._id, title: 'old', createdAt: at('2026-01-02'), completedAt: at('2026-12-09'), status: 'completed', updatedAt: now },
      { user: other._id, title: 'theirs', createdAt: at('2026-12-09'), updatedAt: now },
    ], { timestamps: false });
    const data = await analytics({ period: '7d' });
    expect(data.tasks).toMatchObject({ completed: 2, created: 2, granularity: 'day' });
    expect(data.tasks.series.find((row) => row.from === '2026-12-09')).toMatchObject({ completed: 2, created: 1 });
    const month = await analytics({ period: '30d' });
    expect(month.tasks.granularity).toBe('week');
    expect(month.tasks.series.reduce((total, row) => total + row.completed, 0)).toBe(2);
  });
});

describe('what comes next', () => {
  const reminder = (title, at, status = 'scheduled', extra = {}) => ({ user: user._id, title, status, trigger: { type: 'datetime', at: new Date(at) }, nextTriggerAt: new Date(at), ...extra });
  const today = (can = all) => dashboardToday(user._id, { settings, can, now });
  it('keeps months-old delivered reminders out of the upcoming list', async () => {
    const stale = Array.from({ length: 20 }, (_, index) => reminder(`September ${index}`, `2026-09-${String(index + 1).padStart(2, '0')}T08:00:00Z`, 'active'));
    await Reminder.create([...stale, reminder('Dentist', '2026-12-14T08:00:00Z'), reminder('Waiting', '2026-12-13T08:00:00Z', 'waiting'), reminder('Done', '2026-12-13T08:00:00Z', 'completed')]);
    const { reminders } = await today();
    expect(reminders.upcoming.map((item) => item.title)).toEqual(['Dentist']);
    expect(reminders.overdue.map((item) => item.title)).toEqual(['September 19', 'September 18', 'September 17']);
    expect(reminders.overdueTotal).toBe(20);
    expect(await Reminder.countDocuments({ user: user._id, status: 'active' })).toBe(20);
  });
  it('shows one row for several cues about the same thing', async () => {
    const entityId = user._id;
    const rows = [reminder('Pay rent', '2026-12-13T08:00:00Z', 'scheduled', { entityType: 'bill', entityId }), reminder('Rent is due', '2026-12-15T08:00:00Z', 'scheduled', { entityType: 'bill', entityId }), reminder('Stretch', '2026-12-13T09:00:00Z'), reminder('stretch ', '2026-12-14T09:00:00Z')];
    expect(collapseReminders(rows, 5).map((item) => [item.title, item.repeats])).toEqual([['Pay rent', 2], ['Stretch', 2]]);
  });
  it('projects renewals forward from an old stored date', () => {
    const day = new Date('2026-12-12T00:00:00Z');
    const next = (nextBillingDate, billingCycle) => upcomingRenewal({ nextBillingDate: new Date(`${nextBillingDate}T00:00:00Z`), billingCycle }, day).toISOString().slice(0, 10);
    expect(next('2026-09-18', 'monthly')).toBe('2026-12-18');
    expect(next('2026-01-31', 'monthly')).toBe('2026-12-31');
    expect(next('2026-12-12', 'monthly')).toBe('2026-12-12');
    expect(next('2026-10-01', 'quarterly')).toBe('2027-01-01');
    expect(next('2026-12-01', 'weekly')).toBe('2026-12-15');
    expect(next('2026-09-18', 'custom')).toBe('2026-09-18');
  });
  it('separates overdue bills from upcoming ones and leaves stored dates alone', async () => {
    await Bill.create([{ user: user._id, name: 'Old', amount: 1, dueDate: '2026-12-01' }, { user: user._id, name: 'Today', amount: 2, dueDate: '2026-12-12' }, { user: user._id, name: 'Paid', amount: 3, dueDate: '2026-12-13', status: 'paid' }]);
    const subscription = await Subscription.create({ user: user._id, name: 'Cloud', amount: 4, nextBillingDate: '2026-09-18', billingCycle: 'monthly' });
    const { planned } = await today();
    expect(planned.upcoming.map((item) => [item.name, item.date.toISOString().slice(0, 10)])).toEqual([['Today', '2026-12-12'], ['Cloud', '2026-12-18']]);
    expect(planned.overdue.map((item) => item.name)).toEqual(['Old']);
    expect((await Subscription.findById(subscription._id)).nextBillingDate.toISOString()).toContain('2026-09-18');
  });
  it('puts goals with a deadline and measurable progress first', () => {
    const goal = (title, percentage, targetDate, status = 'active') => ({ title, status, targetDate, progress: { percentage } });
    expect(rankGoals([goal('simple', null), goal('far', 90), goal('near', 80), goal('soon', 10, '2027-01-01'), goal('done', 100, null, 'completed')]).map((item) => item.title)).toEqual(['soon', 'far', 'near', 'simple']);
  });
});

describe('dashboard API', () => {
  const get = (path, query) => request(app).get(`/api/dashboard/${path}`).query(query || {}).set('Cookie', cookie);
  it('serves both halves and validates the period', async () => {
    expect((await get('today').expect(200)).body.data).toMatchObject({ accounts: 3, tasks: { dueToday: 0, overdue: 0 }, goals: [] });
    expect((await get('analytics').expect(200)).body.data.period.key).toBe('30d');
    await get('analytics', { period: 'century' }).expect(400);
    await get('analytics', { period: 'custom', from: '2026-13-45', to: '2026-12-01' }).expect(400);
    await request(app).get('/api/dashboard/analytics').expect(401);
  });
  it('applies plan restrictions on the server', async () => {
    await Feature.create({ key: 'accounts', name: 'Accounts', icon: 'mdi:wallet', category: 'Finance', type: 'BOOLEAN', scope: 'SECTION', accessMode: 'DISABLED', status: 'ACTIVE' });
    expect((await get('analytics').expect(200)).body.data.balance).toBeNull();
    expect((await get('today').expect(200)).body.data.accounts).toBe(0);
  });
});
