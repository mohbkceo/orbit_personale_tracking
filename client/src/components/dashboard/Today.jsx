import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, BellPlus, CalendarDays, Check, CheckCircle2, ChevronRight, FolderPlus, ListTodo, Send, Target, WalletCards } from 'lucide-react';
import { api } from '../../api/client.js';
import { useApp } from '../../context/useApp.js';
import { cn, dayKey, formatDate, formatDay, formatMoment, formatMoney, formatNumber, formatPercent } from '../../utils/format.js';
import { Card, Money } from '../ui.jsx';
import { agenda } from './agenda.js';

export function ViewAll({ to, label, text }) {
  const { t } = useTranslation();
  return <Link to={to} aria-label={`${text || t('dashboard:ui.viewAll')}: ${label}`} className="btn-link">{text || t('dashboard:ui.viewAll')}<ChevronRight size={14} className="rtl-flip" /></Link>;
}

// [Quick Add kind, icon, sections it needs], most used first.
const actions = [
  ['task', ListTodo, ['tasks']],
  ['expense', ArrowUpRight, ['expenses', 'accounts', 'transactions']],
  ['income', ArrowDownLeft, ['income', 'accounts', 'transactions']],
  ['reminder', BellPlus, ['reminders']],
  ['goal', Target, ['goals']],
  ['transfer', ArrowLeftRight, ['accounts', 'transactions']],
  ['project', FolderPlus, ['projects']],
];

/** Each tile opens its form straight away. Only what the plan includes is offered. */
export function QuickActions({ allowed, accounts, onAdd }) {
  const { t } = useTranslation();
  const open = allowed('quick-access') ? actions.filter(([kind, , needs]) => needs.every(allowed) && (kind !== 'transfer' || accounts > 1)) : [];
  const events = allowed('events');
  const count = open.length + (events ? 1 : 0);
  if (!count) return null;
  // Full rows at every width: one on desktop, two at most on a tablet, three or four across on a phone.
  const grid = { '--all': count, '--half': count > 6 ? Math.ceil(count / 2) : count, '--phone': count % 4 === 0 || count === 7 ? 4 : Math.min(count, 3) };
  const tile = 'panel flex min-h-16 min-w-0 flex-col items-center justify-center gap-1.5 px-1 py-2.5 text-center text-xs font-medium hover:bg-hover sm:min-h-11 sm:flex-row sm:gap-2 sm:px-3 sm:text-[13px]';
  return (
    <section aria-label={t('dashboard:panel.quickActions')} style={grid} className="grid grid-cols-[repeat(var(--phone),minmax(0,1fr))] gap-2 sm:grid-cols-[repeat(var(--half),minmax(0,1fr))] lg:grid-cols-[repeat(var(--all),minmax(0,1fr))]">
      {open.map(([kind, Icon]) => <button key={kind} type="button" className={tile} aria-label={t(`dashboard:panel.actions.${kind}Full`)} title={t(`dashboard:panel.actions.${kind}Full`)} onClick={() => onAdd(kind)}><Icon size={17} aria-hidden="true" className="shrink-0 text-primary" /><span className="max-w-full truncate">{t(`dashboard:panel.actions.${kind}`)}</span></button>)}
      {events && <Link to="/panel/events" className={tile} aria-label={t('dashboard:panel.actions.eventsFull')} title={t('dashboard:panel.actions.eventsFull')}><CalendarDays size={17} aria-hidden="true" className="shrink-0 text-primary" /><span className="max-w-full truncate">{t('dashboard:panel.actions.events')}</span></Link>}
    </section>
  );
}

function AgendaRow({ item, currency, late, busy, onFinish }) {
  const { t } = useTranslation();
  return (
    <div className="list-row last:rounded-b-[var(--orbit-radius)] hover:bg-hover">
      <Link to={item.to} className="flex min-w-0 flex-1 items-center gap-3 rounded">
        <item.icon size={17} className={cn('shrink-0', late ? 'text-danger' : 'text-muted')} aria-label={t(`common:values.${item.kind}`)} />
        <span className="min-w-0 flex-1">
          <span dir="auto" className="block truncate text-sm font-medium">{item.title}</span>
          <span className={cn('block text-xs', late ? 'text-danger' : 'text-muted')}>{item.allDay ? formatDay(dayKey(item.at)) : formatMoment(item.at)}{item.repeats > 1 && <span className="text-muted"> · {t('dashboard:panel.repeats', { number: formatNumber(item.repeats) })}</span>}</span>
        </span>
        {item.amount !== undefined && <Money value={item.amount} currency={item.currency || currency} className="shrink-0 text-sm font-medium" />}
      </Link>
      {late && item.canFinish && <button type="button" className="icon-btn -my-1" disabled={busy} aria-label={`${t('telegram:actionDone')}: ${item.title}`} title={t('telegram:actionDone')} onClick={() => onFinish(item)}><Check size={17} /></button>}
    </div>
  );
}

export function ComingUp({ data, currency, onChanged }) {
  const { t } = useTranslation();
  const { toast } = useApp();
  const [busy, setBusy] = useState(null);
  const { upcoming, overdue, overdueTotal } = agenda(data);
  async function finish(item) {
    setBusy(item.id);
    try {
      await api.post(`/reminders/${item.id}/complete`, {});
      toast(t('reminders:ui.reminderUpdated'));
      await onChanged();
    } catch (error) {
      toast(error.message, 'error');
    } finally {
      setBusy(null);
    }
  }
  return (
    <Card flush title={t('dashboard:panel.comingUp')}>
      {upcoming.length ? upcoming.map((item) => <AgendaRow key={`${item.kind}-${item.id}`} item={item} currency={currency} />) : <p className="px-4 pb-4 text-sm text-muted">{t(overdue.length ? 'dashboard:panel.nothingScheduled' : 'dashboard:panel.nothingComingUp')}</p>}
      {overdue.length > 0 && (
        <section aria-label={t('common:values.overdue')}>
          <header className="flex items-center justify-between gap-3 border-y border-border bg-surface-alt px-4 py-1.5"><h3 className="text-xs font-semibold text-danger">{t('dashboard:panel.overdueCount', { number: formatNumber(overdueTotal) })}</h3>{data.reminders && <ViewAll to="/panel/reminders" label={t('navigation:reminders')} />}</header>
          {overdue.map((item) => <AgendaRow key={`${item.kind}-${item.id}`} item={item} currency={currency} late busy={busy === item.id} onFinish={finish} />)}
        </section>
      )}
    </Card>
  );
}

/** Horizontal bars you can open. Progress is always today's, whatever period is selected. */
export function GoalProgress({ goals, total, onAdd, className }) {
  const { t } = useTranslation();
  const detail = (goal) => {
    const { progress } = goal;
    if (progress.progressType === 'money') return goal.targetAmount > 0 ? `${formatMoney(goal.currentAmount, goal.currency)} ${t('goals:ui.of')} ${formatMoney(goal.targetAmount, goal.currency)}` : formatMoney(goal.currentAmount, goal.currency);
    if (progress.progressType === 'steps') return t('goals:unified.stepCount', { completed: formatNumber(progress.completedSteps), total: formatNumber(progress.totalSteps) });
    return goal.targetDate ? t('goals:unified.dueDate', { date: formatDate(goal.targetDate) }) : t('goals:unified.methods.simple');
  };
  return (
    <Card className={className} title={t('dashboard:panel.goalProgress')} description={t('dashboard:panel.asOfToday')} actions={total > 0 && <ViewAll to="/panel/planning/goals" label={t('navigation:goals')} />}>
      {goals.length ? (
        <ul className="-mx-2 pt-1">
          {goals.map((goal) => {
            const { percentage } = goal.progress;
            return (
              <li key={goal._id}>
                <Link to={`/panel/planning/goals?goal=${goal._id}`} title={goal.title} className="block rounded-lg px-2 py-2 hover:bg-hover">
                  <span className="flex items-baseline justify-between gap-3 text-sm"><span dir="auto" className="truncate font-medium">{goal.title}</span>{percentage !== null && <span className="shrink-0 text-xs font-semibold tabular-nums">{formatPercent(percentage)}</span>}</span>
                  {percentage !== null && <span role="progressbar" aria-label={goal.title} aria-valuemin="0" aria-valuemax="100" aria-valuenow={Math.round(percentage)} className="my-1.5 block h-2 rounded-full bg-primary/15"><span className="block h-full rounded-full bg-primary" style={{ width: `${Math.min(100, percentage)}%` }} /></span>}
                  <span className="block truncate text-xs text-muted"><bdi>{detail(goal)}</bdi></span>
                </Link>
              </li>
            );
          })}
        </ul>
      ) : <div className="py-8 text-center text-sm text-muted"><p>{t('dashboard:panel.noGoals')}</p>{onAdd && <button type="button" className="btn-secondary mt-3" onClick={() => onAdd('goal')}><Target size={16} />{t('goals:unified.addGoal')}</button>}</div>}
    </Card>
  );
}

/** Shown until there is something to show: the three things that make Orbit useful. */
export function FirstSteps({ allowed, onAdd, telegram }) {
  const { t } = useTranslation();
  const steps = [
    allowed('tasks') && { id: 'task', icon: CheckCircle2, onSelect: () => onAdd('task') },
    allowed('accounts') && { id: 'account', icon: WalletCards, to: '/panel/money/accounts?add=1' },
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
