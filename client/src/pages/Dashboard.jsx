import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { Bell, CalendarDays, CheckCircle2, ChevronRight, CreditCard, Plus, RefreshCw, Send, TrendingUp, WalletCards } from 'lucide-react';
import { calculateGoalProgress } from '../../../shared/goalProgress.js';
import { AnimatedProgress } from '../animations/AnimatedProgress.jsx';
import { api, endpoints } from '../api/client.js';
import { DailyFocusPanel } from '../components/DailyFocusPanel.jsx';
import { loadFocus } from '../components/focus.js';
import { TaskRow } from '../components/TaskRow.jsx';
import { useTasks } from '../components/useTasks.jsx';
import { Card, ErrorState, Money, SkeletonPage } from '../components/ui.jsx';
import { useApp } from '../context/useApp.js';
import { useAuth } from '../context/useAuth.js';
import { useCapabilities } from '../context/CapabilitiesContext.js';
import { useTelegram } from '../context/TelegramContext.js';
import { useData } from '../hooks/useData.js';
import { cn, dayKey, formatDate, formatDay, formatMoment, formatNumber, localDayKey, todayInput } from '../utils/format.js';

/** Ask only for what this plan includes. One failing section never takes the page down. */
async function loadDashboard(allowed) {
  const optional = (feature, request) => allowed(feature) ? request().catch(() => null) : null;
  const [summary, tasks, reminders, following, focus] = await Promise.all([
    api.get('/dashboard/summary').then((response) => response.data),
    optional('tasks', () => endpoints.list('tasks', { view: 'open', limit: 25 }).then((response) => response.data)),
    optional('reminders', () => endpoints.list('reminders', { view: 'open', limit: 15 }).then((response) => response.data)),
    optional('events', () => api.get('/events/following').then((response) => response.data)),
    optional('daily-focus', loadFocus),
  ]);
  return { ...summary, taskItems: tasks, reminders, following, focus };
}

/** Reminders, bills, renewals and followed events as one timeline. */
function agenda({ reminders, upcoming, following }) {
  const now = Date.now();
  const startOfDay = Date.parse(todayInput());
  return [
    // An event you follow is listed itself, so its own reminders would be noise.
    ...(reminders || []).filter((item) => item.metadata?.integration !== 'dzevent' && item.status !== 'waiting').map((item) => ({ id: item._id, icon: Bell, kind: 'reminder', title: item.title, at: item.nextTriggerAt, to: '/panel/reminders', late: new Date(item.nextTriggerAt).getTime() < now })),
    ...(upcoming || []).map((item) => ({ id: item._id, icon: item.kind === 'bill' ? CreditCard : RefreshCw, kind: item.kind, title: item.name, at: item.date, allDay: true, amount: item.amount, currency: item.currency, to: item.kind === 'bill' ? '/panel/planning/bills' : '/panel/planning/subscriptions', late: new Date(item.date).getTime() < startOfDay })),
    ...(following || []).filter((row) => row.event && new Date(row.event.startsAt).getTime() > now).map(({ event }) => ({ id: event._id, icon: CalendarDays, kind: 'event', title: event.title, at: event.startsAt, to: `/panel/events?event=${event.externalId}` })),
  ].sort((a, b) => new Date(a.at) - new Date(b.at)).slice(0, 7);
}

const ViewAll = ({ to, label }) => {
  const { t } = useTranslation();
  return <Link to={to} aria-label={`${t('dashboard:ui.viewAll')}: ${label}`} className="btn-link">{t('dashboard:ui.viewAll')}<ChevronRight size={14} className="rtl-flip" /></Link>;
};
const Quiet = ({ children }) => <p className="px-4 pb-4 text-sm text-muted">{children}</p>;

function ComingUp({ items }) {
  const { t } = useTranslation();
  return (
    <Card flush title={t('dashboard:panel.comingUp')}>
      {items.length ? items.map((item) => (
        <Link key={`${item.kind}-${item.id}`} to={item.to} className="list-row last:rounded-b-[var(--orbit-radius)] hover:bg-hover">
          <item.icon size={17} className="shrink-0 text-muted" aria-label={t(`common:values.${item.kind}`)} />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-medium">{item.title}</span>
            <span className={cn('block text-xs', item.late ? 'font-semibold text-danger' : 'text-muted')}>{item.allDay ? formatDay(dayKey(item.at)) : formatMoment(item.at)}</span>
          </span>
          {item.amount !== undefined && <Money value={item.amount} currency={item.currency} className="shrink-0 text-sm font-medium" />}
        </Link>
      )) : <Quiet>{t('dashboard:panel.nothingComingUp')}</Quiet>}
    </Card>
  );
}

function MoneyCard({ data, currency, allowed, onAdd }) {
  const { t } = useTranslation();
  const { money, debts, accounts } = data;
  const rows = [
    allowed('income') && [t('dashboard:panel.in'), money.income, 'text-success'],
    allowed('expenses') && [t('dashboard:panel.out'), money.expenses, ''],
    allowed('debts') && debts.payable > 0 && [t('dashboard:ui.youOwe'), debts.payable, ''],
    allowed('debts') && debts.receivable > 0 && [t('dashboard:ui.owedToYou'), debts.receivable, ''],
  ].filter(Boolean);
  const canAdd = accounts.length > 0 && allowed('quick-access') && allowed('transactions');
  return (
    <Card title={t('navigation:money')} actions={allowed('transactions') && <ViewAll to="/panel/money/transactions" label={t('navigation:transactions')} />}>
      {allowed('accounts') && (
        <Link to="/panel/money/accounts" className="block rounded">
          <span className="text-xs text-muted">{t('finance:ui.totalAcrossActiveAccounts')}</span>
          <Money value={money.totalBalance} currency={currency} className="mt-0.5 block font-display text-2xl font-bold" />
        </Link>
      )}
      {rows.length > 0 && (
        <dl className="mt-3 space-y-1.5 border-t border-border pt-3 text-sm">
          {rows.map(([label, value, tone]) => <div key={label} className="flex justify-between gap-3"><dt className="text-muted">{label}</dt><dd><Money value={value} currency={currency} className={cn('font-medium', tone)} /></dd></div>)}
        </dl>
      )}
      {canAdd && (
        <div className="mt-4 flex gap-2">
          {allowed('expenses') && <button type="button" className="btn-secondary flex-1" onClick={() => onAdd('expense')}><Plus size={15} />{t('common:values.expense')}</button>}
          {allowed('income') && <button type="button" className="btn-secondary flex-1" onClick={() => onAdd('income')}><Plus size={15} />{t('common:values.income')}</button>}
        </div>
      )}
    </Card>
  );
}

function GoalsCard({ goals }) {
  const { t } = useTranslation();
  return (
    <Card flush title={t('navigation:goals')} actions={<ViewAll to="/panel/planning/goals" label={t('navigation:goals')} />}>
      {goals.map((goal) => {
        const progress = (goal.progress || calculateGoalProgress(goal)).percentage;
        return (
          <Link key={goal._id} to={`/panel/planning/goals?goal=${goal._id}`} className="list-row last:rounded-b-[var(--orbit-radius)] hover:bg-hover">
            <span className="min-w-0 flex-1 truncate text-sm font-medium">{goal.title}</span>
            {progress !== null && <><AnimatedProgress value={progress} label={goal.title} className="h-1.5 w-24 shrink-0 sm:w-40" /><span className="w-10 shrink-0 text-end text-xs tabular-nums text-muted">{formatNumber(Math.round(progress))}%</span></>}
          </Link>
        );
      })}
    </Card>
  );
}

/** Shown until there is something to show: the three things that make Orbit useful. */
function FirstSteps({ data, allowed, onAdd, telegram }) {
  const { t } = useTranslation();
  const steps = [
    allowed('tasks') && { id: 'task', done: data.taskItems?.length > 0, icon: CheckCircle2, onSelect: () => onAdd('task') },
    allowed('accounts') && { id: 'account', done: data.accounts.length > 0, icon: WalletCards, to: '/panel/money/accounts?add=1' },
    { id: 'telegram', done: telegram?.status?.connected, icon: Send, onSelect: () => telegram?.setOpen(true) },
  ].filter(Boolean);
  return (
    <Card flush title={t('dashboard:panel.firstSteps')}>
      {steps.map((step) => {
        const content = <><step.icon size={18} className={step.done ? 'text-success' : 'text-primary'} /><span className="min-w-0 flex-1"><span className={cn('block text-sm font-medium', step.done && 'text-muted line-through')}>{t(`dashboard:panel.steps.${step.id}`)}</span><span className="block text-xs text-muted">{t(`dashboard:panel.steps.${step.id}Detail`)}</span></span><ChevronRight size={16} className="rtl-flip text-muted" /></>;
        const className = 'list-row w-full text-start last:rounded-b-[var(--orbit-radius)] hover:bg-hover';
        return step.to ? <Link key={step.id} to={step.to} className={className}>{content}</Link> : <button key={step.id} type="button" className={className} onClick={step.onSelect}>{content}</button>;
      })}
    </Card>
  );
}

export default function Dashboard() {
  const { t } = useTranslation();
  const { settings, setQuickAddOpen } = useApp();
  const { user } = useAuth();
  const { allowed } = useCapabilities();
  const telegram = useTelegram();
  const { data, loading, error, reload } = useData(() => loadDashboard(allowed), 'dashboard');
  const tasks = useTasks({ onChanged: reload, focus: data?.focus });
  if (loading) return <SkeletonPage />;
  if (error || !data) return <div className="panel"><ErrorState icon={TrendingUp} title={t('dashboard:ui.dashboardUnavailable')} error={error} onRetry={reload} /></div>;

  const currency = settings.defaultCurrency || 'DZD';
  const hour = new Date().getHours();
  const name = user?.fullName?.trim().split(/\s+/)[0];
  const greeting = t(hour < 12 ? 'dashboard:goodMorning' : hour < 18 ? 'dashboard:goodAfternoon' : 'dashboard:goodEvening');
  const today = todayInput();
  // Focus tasks already have their own list above.
  const focused = new Set((data.focus?.items || []).map((item) => item.task?._id));
  const open = (data.taskItems || []).filter((task) => !focused.has(task._id));
  const due = open.filter((task) => task.dueDate && dayKey(task.dueDate) <= today);
  const shown = due.length ? due.slice(0, 8) : open.slice(0, 4);
  const upcoming = agenda(data);
  const fresh = !data.accounts.length && !data.taskItems?.length && !data.goals.length;
  const attention = [data.tasks.dueToday > 0 && t('dashboard:panel.dueToday', { number: formatNumber(data.tasks.dueToday) }), data.tasks.overdue > 0 && t('dashboard:panel.overdue', { number: formatNumber(data.tasks.overdue) })].filter(Boolean);
  return (
    <>
      <header className="page-header">
        <div className="min-w-0">
          <h1 className="page-title">{name ? `${greeting}${t('dashboard:panel.comma')} ${name}` : greeting}</h1>
          <p className="mt-1 text-sm text-muted"><time dateTime={localDayKey(new Date())}>{formatDate(new Date())}</time>{attention.length > 0 && <> · <span className="font-medium text-text">{attention.join(' · ')}</span></>}</p>
        </div>
      </header>
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <div className="min-w-0 space-y-4">
          {fresh && <FirstSteps data={data} allowed={allowed} onAdd={setQuickAddOpen} telegram={telegram} />}
          {!fresh && <DailyFocusPanel focus={data.focus} onChanged={reload} onEdit={tasks.edit} />}
          {!fresh && data.taskItems && (
            <Card flush title={t(due.length ? 'dashboard:panel.todayTasks' : 'dashboard:panel.nextTasks')} actions={<><button type="button" className="icon-btn" aria-label={t('tasks:ui.newTask')} title={t('tasks:ui.newTask')} onClick={tasks.create}><Plus size={17} /></button><ViewAll to="/panel/tasks" label={t('navigation:tasks')} /></>}>
              {shown.length ? shown.map((task) => <TaskRow key={task._id} task={task} busy={tasks.busy === task._id} onToggle={tasks.toggle} onEdit={tasks.edit} actions={tasks.actions(task)} />) : <Quiet>{t(data.taskItems.length ? 'dashboard:panel.allInFocus' : 'dashboard:ui.noOpenTasksAddOneToGetStarted')}</Quiet>}
            </Card>
          )}
          {data.goals.length > 0 && <div className="max-lg:hidden"><GoalsCard goals={data.goals} /></div>}
        </div>
        <div className="space-y-4">
          <ComingUp items={upcoming} />
          {(allowed('accounts') || allowed('transactions')) && <MoneyCard data={data} currency={currency} allowed={allowed} onAdd={setQuickAddOpen} />}
          {data.goals.length > 0 && <div className="lg:hidden"><GoalsCard goals={data.goals} /></div>}
        </div>
      </div>
      {tasks.dialog}
    </>
  );
}
