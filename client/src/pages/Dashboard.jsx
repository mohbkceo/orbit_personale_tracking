import { lazy, Suspense, useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Plus, TrendingUp } from 'lucide-react';
import { api, endpoints } from '../api/client.js';
import { DailyFocusPanel } from '../components/DailyFocusPanel.jsx';
import { FinancialSummary, PeriodPicker, SummarySkeleton } from '../components/dashboard/Finance.jsx';
import { periodKeys } from '../components/dashboard/periods.js';
import { ComingUp, FirstSteps, GoalProgress, QuickActions, ViewAll } from '../components/dashboard/Today.jsx';
import { loadFocus } from '../components/focus.js';
import { TaskRow } from '../components/TaskRow.jsx';
import { useTasks } from '../components/useTasks.jsx';
import { Card, ErrorState, SkeletonPage } from '../components/ui.jsx';
import { useApp } from '../context/useApp.js';
import { useAuth } from '../context/useAuth.js';
import { useCapabilities } from '../context/CapabilitiesContext.js';
import { useTelegram } from '../context/TelegramContext.js';
import { useData } from '../hooks/useData.js';
import { cn, formatDate, formatNumber, formatSpan, localDayKey } from '../utils/format.js';

// Recharts is the heaviest thing on this page, so it arrives after everything you can act on.
const chart = (name) => lazy(() => import('../components/dashboard/Charts.jsx').then((module) => ({ default: module[name] })));
const ActivityChart = chart('ActivityChart');
const CategoryChart = chart('CategoryChart');
const ProductivityChart = chart('ProductivityChart');

/** Present-time data. Ask only for what this plan includes; one failure never takes the page down. */
async function loadToday(allowed) {
  const optional = (feature, request) => allowed(feature) ? request().catch(() => null) : null;
  const [today, tasks, following, focus] = await Promise.all([
    api.get('/dashboard/today').then((response) => response.data),
    optional('tasks', () => endpoints.list('tasks', { view: 'open', limit: 25 }).then((response) => response.data)),
    optional('events', () => api.get('/events/following').then((response) => response.data)),
    optional('daily-focus', loadFocus),
  ]);
  return { ...today, openTasks: tasks, following, focus };
}

const storageKey = 'orbit-dashboard-period';
const savedPeriod = () => {
  try {
    const key = localStorage.getItem(storageKey);
    return { key: key !== 'custom' && periodKeys.includes(key) ? key : '30d' };
  } catch { return { key: '30d' }; }
};

function ChartCard({ title, description, stale, empty, emptyText, height, children, actions, className }) {
  return (
    <Card title={title} description={description} actions={actions} className={className} aria-busy={stale}>
      <div className={cn('pt-2 transition-opacity', stale && 'opacity-60')}>
        {empty ? <p className="grid place-content-center px-6 text-center text-sm text-muted" style={{ minHeight: 120 }}>{emptyText}</p> : <Suspense fallback={<div className="skeleton" style={{ height }} />}>{children}</Suspense>}
      </div>
    </Card>
  );
}

function TasksCard({ data, tasks }) {
  const { t } = useTranslation();
  // Focus tasks already have their own list beside this one.
  const focused = new Set((data.focus?.items || []).map((item) => item.task?._id));
  const planned = (data.plannedTasks || []).filter(task => !focused.has(task._id));
  const plannedIds = new Set(planned.map(task => task._id));
  const open = data.openTasks.filter(task => !focused.has(task._id) && !plannedIds.has(task._id));
  const shown = [...planned, ...open].slice(0, 5);
  return (
    <Card flush title={t('dashboard:panel.nextTasks')} actions={<><button type="button" className="icon-btn" aria-label={t('tasks:ui.newTask')} title={t('tasks:ui.newTask')} onClick={tasks.create}><Plus size={17} /></button><ViewAll to="/panel/tasks" label={t('navigation:tasks')} /></>}>
      {shown.length ? shown.map((task) => <TaskRow key={task._id} task={task} busy={tasks.busy === task._id} onToggle={tasks.toggle} onEdit={tasks.edit} actions={tasks.actions(task)} />) : <p className="px-4 pb-4 text-sm text-muted">{t(data.openTasks.length ? 'dashboard:panel.allInFocus' : 'dashboard:ui.noOpenTasksAddOneToGetStarted')}</p>}
    </Card>
  );
}

export default function Dashboard() {
  const { t } = useTranslation();
  const { darkMode, setQuickAddOpen, settings } = useApp();
  const { user } = useAuth();
  const { allowed } = useCapabilities();
  const telegram = useTelegram();
  const [period, setPeriod] = useState(savedPeriod);
  const choosePeriod = useCallback((next) => {
    setPeriod(next);
    try { localStorage.setItem(storageKey, next.key); } catch { /* Storage may be disabled. */ }
  }, []);
  const request = JSON.stringify(period);
  const day = useData(() => loadToday(allowed), 'today');
  // Changing the period refetches this one request; the previous figures stay, dimmed, until it lands.
  const insight = useData(() => api.get('/dashboard/analytics', { params: { period: period.key, from: period.from, to: period.to } }).then((response) => ({ ...response.data, request })), request);
  const reload = () => Promise.all([day.reload(), insight.reload()]);
  const tasks = useTasks({ onChanged: reload, onBackgroundRefresh: day.reload, focus: day.data?.focus });

  if (day.loading) return <SkeletonPage />;
  if (!day.data) return <div className="panel"><ErrorState icon={TrendingUp} title={t('dashboard:ui.dashboardUnavailable')} error={day.error} onRetry={reload} /></div>;

  const data = day.data;
  const figures = insight.data;
  const stale = Boolean(figures) && figures.request !== request;
  const hour = new Date().getHours();
  const name = user?.fullName?.trim().split(/\s+/)[0];
  const greeting = t(hour < 12 ? 'dashboard:goodMorning' : hour < 18 ? 'dashboard:goodAfternoon' : 'dashboard:goodEvening');
  const attention = [data.tasks.dueToday > 0 && t('dashboard:panel.dueToday', { number: formatNumber(data.tasks.dueToday) }), data.tasks.overdue > 0 && t('dashboard:panel.overdue', { number: formatNumber(data.tasks.overdue) })].filter(Boolean);
  const header = (
    <div className="min-w-0">
      <h1 className="page-title">{name ? `${greeting}${t('dashboard:panel.comma')} ${name}` : greeting}</h1>
      <p className="mt-1 text-sm text-muted"><time dateTime={localDayKey(new Date())}>{formatDate(new Date())}</time>{attention.length > 0 && <> · <span className="font-medium text-text">{attention.join(' · ')}</span></>}</p>
    </div>
  );
  const quickActions = <QuickActions allowed={allowed} accounts={data.accounts} onAdd={setQuickAddOpen} />;
  const quickAccess = allowed('quick-access');

  // A new workspace has no history to chart, so it gets a way to begin instead.
  if (!data.accounts && !data.openTasks?.length && !data.activeGoals) {
    return (
      <>
        <header className="page-header">{header}</header>
        <div className="grid grid-cols-1 gap-4">
          <FirstSteps allowed={allowed} onAdd={setQuickAddOpen} telegram={telegram} />
          {quickActions}
          <ComingUp data={data} onChanged={reload} />
        </div>
        {tasks.dialog}
      </>
    );
  }

  const range = figures && formatSpan(figures.period.from, figures.period.to);
  const showFocus = Boolean(data.focus && (data.focus.enabled || data.focus.items?.length));
  const columns = 'grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]';
  return (
    <>
      <header className="page-header">{header}<PeriodPicker value={period} onChange={choosePeriod} /></header>
      <div className="flex flex-col gap-4">
        {!figures && (insight.error ? <div className="panel"><ErrorState icon={TrendingUp} title={t('dashboard:panel.figuresUnavailable')} error={insight.error} onRetry={insight.reload} /></div> : <SummarySkeleton />)}
        {figures && insight.error && <p role="alert" className="banner banner-danger">{insight.error}<button type="button" className="btn-link ms-auto" onClick={insight.reload}>{t('retry')}</button></p>}
        {figures && <FinancialSummary data={figures} debts={data.debts} stale={stale} />}
        {quickActions}

        {/* On a phone, what to do next comes before the charts. */}
        {(figures?.income || figures?.expenses) && (
          <div className={cn(columns, 'max-lg:order-1')}>
            <ChartCard title={t('dashboard:panel.activity')} description={range} stale={stale} height={232} empty={!figures.series.some((row) => row.income || row.expenses)} emptyText={t('dashboard:panel.noActivity')}>
              <ActivityChart series={figures.series} granularity={figures.period.granularity} currency={figures.currency} income={Boolean(figures.income)} expenses={Boolean(figures.expenses)} dark={darkMode} />
            </ChartCard>
            {figures.expenses && (
              <ChartCard title={t('dashboard:panel.spending')} description={range} stale={stale} height={200} empty={!figures.categories.length} emptyText={t('dashboard:panel.noSpending')} actions={<ViewAll to="/panel/money/expenses" label={t('navigation:expenses')} />}>
                <CategoryChart categories={figures.categories} total={figures.expenses.total} currency={figures.currency} dark={darkMode} />
              </ChartCard>
            )}
          </div>
        )}
        {/* Two balanced columns; on a phone they dissolve into one list, ordered by urgency. */}
        <div className={cn(columns, 'items-start max-lg:contents')}>
          <div className="flex min-w-0 flex-col gap-4 max-lg:contents">
            {showFocus && <DailyFocusPanel focus={data.focus} onChanged={reload} onEdit={tasks.edit} />}
            {data.openTasks && <TasksCard data={data} tasks={tasks} />}
            {figures?.tasks && (
              <ChartCard className="max-lg:order-3" title={t('dashboard:panel.productivity')} description={range} stale={stale} height={200} empty={!figures.tasks.completed && !figures.tasks.created} emptyText={t('dashboard:panel.noTaskHistory')} actions={<p className="text-end text-xs text-muted">{t('dashboard:panel.doneInPeriod', { number: formatNumber(figures.tasks.completed) })}{data.tasks.overdue > 0 && <> · <span className="font-semibold text-danger">{t('dashboard:panel.overdueNow', { number: formatNumber(data.tasks.overdue) })}</span></>}</p>}>
                <ProductivityChart series={figures.tasks.series} granularity={figures.tasks.granularity} dark={darkMode} />
              </ChartCard>
            )}
          </div>
          <div className="flex min-w-0 flex-col gap-4 max-lg:contents">
            <ComingUp data={data} currency={settings.defaultCurrency} onChanged={reload} />
            {allowed('goals') && <GoalProgress className="max-lg:order-2" goals={data.goals} total={data.activeGoals} onAdd={quickAccess ? setQuickAddOpen : null} />}
          </div>
        </div>
      </div>
      {tasks.dialog}
    </>
  );
}
