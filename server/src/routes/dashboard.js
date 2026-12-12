import { Router } from 'express';
import { asyncHandler } from '../utils/asyncHandler.js';
import { AppError } from '../utils/AppError.js';
import { success } from '../utils/api.js';
import { z } from 'zod';
import { dashboardCharts, dashboardSummary } from '../services/dashboardService.js';
import { dashboardAnalytics } from '../services/dashboardAnalyticsService.js';
import { PERIODS } from '../services/dashboardPeriod.js';
import { dashboardToday } from '../services/dashboardTodayService.js';
import { getSettingsDocument } from '../services/settingsService.js';

export const dashboardRoutes = Router();
const calendarDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional();
const analyticsQuery = z.object({ period: z.enum(PERIODS).default('30d'), from: calendarDay, to: calendarDay });
/** Plan permissions by section. Transaction types use their singular names. */
const permissions = (req) => {
  const allowed = (key) => req.entitlements.decisions[key]?.allowed === true;
  return { ...Object.fromEntries(['accounts', 'transactions', 'income', 'tasks', 'reminders', 'bills', 'subscriptions', 'debts', 'goals'].map((key) => [key, allowed(key)])), expense: allowed('expenses') };
};
dashboardRoutes.get('/today', asyncHandler(async (req, res) => success(res, await dashboardToday(req.user._id, { settings: await getSettingsDocument(req.user._id), can: permissions(req) }))));
dashboardRoutes.get('/analytics', asyncHandler(async (req, res) => {
  const query = analyticsQuery.safeParse(req.query);
  if (!query.success) throw new AppError('Invalid period', 400);
  return success(res, await dashboardAnalytics(req.user._id, query.data, { settings: await getSettingsDocument(req.user._id), can: permissions(req) }));
}));
dashboardRoutes.get('/summary', asyncHandler(async (req, res) => {
  const data = await dashboardSummary(req.user._id);
  const allowed = (key) => req.entitlements.decisions[key]?.allowed;
  if (!allowed('accounts')) { data.accounts = []; data.money.totalBalance = 0; }
  if (!allowed('income')) data.money.income = 0;
  if (!allowed('expenses')) data.money.expenses = 0;
  data.money.net = data.money.income - data.money.expenses;
  if (!allowed('debts')) data.debts = { receivable: 0, payable: 0 };
  if (!allowed('tasks')) data.tasks = { open: 0, overdue: 0, dueToday: 0 };
  if (!allowed('transactions')) data.recentTransactions = [];
  else data.recentTransactions = data.recentTransactions.filter((row) => row.type !== 'income' && row.type !== 'expense' || allowed(row.type === 'income' ? 'income' : 'expenses'));
  data.upcoming = data.upcoming.filter((row) => allowed(row.kind === 'bill' ? 'bills' : 'subscriptions'));
  if (!allowed('goals')) data.goals = [];
  const entity = { Task: 'tasks', Account: 'accounts', Transaction: 'transactions', Debt: 'debts', Bill: 'bills', Subscription: 'subscriptions', Goal: 'goals', Project: 'projects', Habit: 'habits', Note: 'notes', Contact: 'contacts', Wishlist: 'goals' };
  data.activity = data.activity.filter((row) => !entity[row.entityType] || allowed(entity[row.entityType]));
  return success(res, data);
}));
dashboardRoutes.get('/charts', asyncHandler(async (req, res) => {
  const data = await dashboardCharts(req.user._id, Math.min(Number(req.query.months) || 6, 24));
  if (!req.entitlements.decisions.income?.allowed) data.cashflow.forEach((row) => { row.income = 0; });
  if (!req.entitlements.decisions.expenses?.allowed) { data.cashflow.forEach((row) => { row.expenses = 0; }); data.categories = []; }
  return success(res, data);
}));
