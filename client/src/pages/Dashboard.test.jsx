// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import Dashboard from './Dashboard.jsx';
import { agenda } from '../components/dashboard/agenda.js';
import { api, endpoints } from '../api/client.js';
import i18n from '../i18n/index.js';

const app = vi.hoisted(() => ({ settings: { defaultCurrency: 'DZD' }, darkMode: false, toast: vi.fn(), reward: vi.fn(), setQuickAddOpen: vi.fn() }));
const plan = vi.hoisted(() => ({ locked: [] }));
vi.mock('../context/useApp.js', () => ({ useApp: () => app }));
vi.mock('../context/useAuth.js', () => ({ useAuth: () => ({ user: { fullName: 'Amina Benali' } }) }));
vi.mock('../context/CapabilitiesContext.js', () => ({ useCapabilities: () => ({ allowed: (key) => !plan.locked.includes(key) }) }));
vi.mock('../api/client.js', () => ({ api: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() }, endpoints: { list: vi.fn(), create: vi.fn(), update: vi.fn(), remove: vi.fn() } }));
// jsdom has no layout, so Recharts draws nothing; each chart's data table carries the same numbers.
vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });

const ahead = (days) => new Date(Date.now() + days * 86400000).toISOString();
const reminder = (title, days, extra) => ({ _id: title, title, entityType: 'custom', at: ahead(days), repeats: 1, ...extra });
const figures = (key, extra) => ({
  period: { key, from: '2026-11-13', to: '2026-12-12', previousFrom: '2026-10-14', previousTo: '2026-11-12', granularity: 'day' }, currency: 'DZD',
  balance: { current: 497350, accounts: 2, change: -1200, otherCurrencies: [{ currency: 'EUR', balance: 45 }] },
  income: { total: key === '7d' ? 100 : 125000, change: { previous: 100000, amount: 25000, percent: 25 } }, expenses: { total: 42750, change: { previous: 21375, amount: 21375, percent: 100 } },
  series: [{ from: '2026-12-12', to: '2026-12-12', income: 125000, expenses: 42750 }], categories: [{ name: 'Food', value: 42750 }], tasks: { completed: 4, created: 6, granularity: 'week', series: [{ from: '2026-11-30', to: '2026-12-06', completed: 1, created: 4 }, { from: '2026-12-07', to: '2026-12-12', completed: 3, created: 2 }] }, ...extra,
});
let today; let analytics;
beforeEach(() => {
  plan.locked = [];
  localStorage.clear();
  today = {
    accounts: 2, tasks: { dueToday: 1, overdue: 3 }, activeGoals: 1, debts: [{ type: 'payable', currency: 'DZD', total: 4500 }],
    reminders: { upcoming: [reminder('Dentist', 2)], overdue: [reminder('September call', -80, { repeats: 5 })], overdueTotal: 14 }, planned: { upcoming: [], overdue: [] },
    goals: [{ _id: 'g1', title: 'Laptop', currency: 'DZD', currentAmount: 250, targetAmount: 1000, progress: { progressType: 'money', percentage: 25 } }],
  };
  analytics = (key) => figures(key);
  api.get.mockImplementation(async (path, options) => {
    if (path === '/dashboard/today') return { data: today };
    if (path === '/dashboard/analytics') return { data: analytics(options.params.period) };
    return { data: path === '/daily-focus/today' ? { enabled: true, items: [], maxTasks: 3 } : [] };
  });
  api.post.mockResolvedValue({ data: {} });
  endpoints.list.mockResolvedValue({ data: [{ _id: 't1', title: 'Pay rent', status: 'todo', dueDate: ahead(1) }] });
});
afterEach(async () => { cleanup(); vi.clearAllMocks(); await i18n.changeLanguage('en'); });
const mount = async () => { render(<MemoryRouter><Dashboard /></MemoryRouter>); await screen.findByText('Next tasks'); await screen.findByRole('region', { name: 'Financial overview' }); };
const summary = () => screen.getByRole('region', { name: 'Financial overview' });
const periods = () => api.get.mock.calls.filter(([path]) => path === '/dashboard/analytics').map(([, options]) => options.params.period);

it('leads with today’s plan, even for undated tasks, without repeating tasks', async () => {
  today.plannedTasks = [
    { _id: 't2', title: 'Book flights', status: 'todo', plannedTime: '09:30' },
    { _id: 't1', title: 'Pay rent', status: 'todo', plannedTime: '' },
  ];
  await mount();
  expect(screen.getByText('Planned today · 09:30')).toBeTruthy();
  expect(screen.getAllByText('Pay rent')).toHaveLength(1);
  expect(screen.getByText('Book flights')).toBeTruthy();
});

describe('financial overview and period', () => {
  it('shows the present balance beside period totals, and names other currencies instead of adding them', async () => {
    await mount();
    const text = summary().textContent;
    expect(text).toContain('Total balance');
    expect(text).toMatch(/now/);
    expect(text).toContain('497,350');
    expect(text).toMatch(/Also.*45/);
    expect(text).toContain('+25%');
    // Spending more is not good news, whatever the arrow says.
    expect(within(summary()).getByText('+100%').parentElement.className).toContain('text-danger');
    expect(within(summary()).getByText('+25%').parentElement.className).toContain('text-success');
  });
  it('refetches only the figures when the period changes, and remembers the choice', async () => {
    await mount();
    expect(periods()).toEqual(['30d']);
    const before = api.get.mock.calls.length;
    fireEvent.click(screen.getByRole('button', { name: '7 days' }));
    await waitFor(() => expect(summary().textContent).toMatch(/DZD\s100No|DZD\s100\+/));
    expect(periods()).toEqual(['30d', '7d']);
    expect(api.get.mock.calls.length).toBe(before + 1);
    expect(localStorage.getItem('orbit-dashboard-period')).toBe('7d');
  });
  it('says so when there is nothing to compare or chart', async () => {
    analytics = (key) => figures(key, { income: { total: 0, change: null }, expenses: { total: 0, change: null }, series: [{ from: '2026-12-12', to: '2026-12-12', income: 0, expenses: 0 }], categories: [], tasks: { completed: 0, created: 0, series: [] } });
    await mount();
    expect(within(summary()).getAllByText('No earlier data to compare')).toHaveLength(2);
    for (const text of [/No income or expenses in this period/, 'No expenses in this period.', /No tasks were created or completed/]) expect(screen.getByText(text)).toBeTruthy();
    expect(screen.queryByRole('table')).toBeNull();
  });
  it('gives every chart the same numbers as a readable table', async () => {
    await mount();
    const rows = async (name) => within(await screen.findByRole('table', { name })).getAllByRole('row').map((row) => row.textContent);
    expect((await rows('Financial activity'))[1]).toMatch(/Dec 12, 2026.*125,000.*42,750/);
    expect(await rows('Productivity')).toHaveLength(3);
    expect(screen.getByText('100%', { selector: 'li span' })).toBeTruthy();
  });
  it('keeps the rest of the page when the figures fail', async () => {
    const respond = api.get.getMockImplementation();
    api.get.mockImplementation((path, options) => path === '/dashboard/analytics' ? Promise.reject(new Error('Offline')) : respond(path, options));
    render(<MemoryRouter><Dashboard /></MemoryRouter>);
    expect(await screen.findByText('Figures could not be loaded')).toBeTruthy();
    expect(screen.getByText('Pay rent')).toBeTruthy();
  });
});

describe('quick actions', () => {
  it('opens each form directly', async () => {
    await mount();
    const region = screen.getByRole('region', { name: 'Quick actions' });
    for (const [name, kind] of [['Add task', 'task'], ['Add expense', 'expense'], ['Add income', 'income'], ['Set reminder', 'reminder'], ['Create goal', 'goal'], ['Transfer between accounts', 'transfer'], ['Create project', 'project']]) {
      fireEvent.click(within(region).getByRole('button', { name }));
      expect(app.setQuickAddOpen).toHaveBeenLastCalledWith(kind);
    }
    expect(within(region).getByRole('link', { name: 'Discover events' }).getAttribute('href')).toBe('/panel/events');
  });
  it('leaves out what the plan or the workspace cannot do', async () => {
    plan.locked = ['projects', 'events', 'expenses'];
    today.accounts = 1;
    await mount();
    const region = screen.getByRole('region', { name: 'Quick actions' });
    expect(within(region).getAllByRole('button').map((button) => button.getAttribute('aria-label'))).toEqual(['Add task', 'Add income', 'Set reminder', 'Create goal']);
    expect(within(region).queryByRole('link')).toBeNull();
  });
});

describe('coming up', () => {
  it('lists overdue reminders apart from upcoming ones and can finish one', async () => {
    await mount();
    const overdue = screen.getByRole('region', { name: 'Overdue' });
    expect(within(overdue).getByText('Overdue (14)')).toBeTruthy();
    expect(within(overdue).getByText(/5 reminders/)).toBeTruthy();
    expect(within(overdue).queryByText('Dentist')).toBeNull();
    fireEvent.click(within(overdue).getByRole('button', { name: 'Done: September call' }));
    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/reminders/September call/complete', {}));
  });
  it('never lets the past into the upcoming list', () => {
    const event = (title, days) => ({ event: { _id: title, externalId: title, title, startsAt: ahead(days) } });
    const result = agenda({ reminders: today.reminders, planned: { upcoming: [{ _id: 'b', kind: 'bill', name: 'Internet', date: ahead(1) }], overdue: [{ _id: 'o', kind: 'bill', name: 'Power', date: ahead(-3) }] }, following: [event('Past expo', -1), event('Expo', 5)] });
    expect(result.upcoming.map((item) => item.title)).toEqual(['Internet', 'Dentist', 'Expo']);
    expect(result.overdue.map((item) => [item.title, Boolean(item.canFinish)])).toEqual([['Power', false], ['September call', true]]);
    expect(result.overdueTotal).toBe(15);
  });
});

describe('goals and new workspaces', () => {
  it('links every goal bar to its goal', async () => {
    await mount();
    const bar = screen.getByRole('progressbar', { name: 'Laptop' });
    expect(bar.getAttribute('aria-valuenow')).toBe('25');
    expect(bar.closest('a').getAttribute('href')).toBe('/panel/planning/goals?goal=g1');
  });
  it('guides an empty workspace instead of showing empty charts', async () => {
    Object.assign(today, { accounts: 0, activeGoals: 0, goals: [], reminders: { upcoming: [], overdue: [], overdueTotal: 0 } });
    endpoints.list.mockResolvedValue({ data: [] });
    render(<MemoryRouter><Dashboard /></MemoryRouter>);
    expect(await screen.findByText('Start here')).toBeTruthy();
    expect(screen.queryByRole('button', { name: '7 days' })).toBeNull();
    expect(screen.queryByRole('region', { name: 'Financial overview' })).toBeNull();
  });
  it('renders in Arabic', async () => {
    await i18n.changeLanguage('ar');
    render(<MemoryRouter><Dashboard /></MemoryRouter>);
    expect(await screen.findByRole('region', { name: 'نظرة مالية' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'إضافة مصروف' })).toBeTruthy();
    expect(screen.getByText(/متأخرة \(14\)/)).toBeTruthy();
  });
});
