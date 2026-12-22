import { useTranslation } from 'react-i18next';
import { Check, Repeat2 } from 'lucide-react';
import { categoryName, cn, dayKey, formatDay, todayInput } from '../utils/format.js';
import { Menu } from './Menu.jsx';
import { StatusBadge } from './ui.jsx';

const states = { blocked: 'warning', started: 'info' };

/** One task: one click completes it, the title opens it, everything else is in the menu. */
export function TaskRow({ task, busy, onToggle, onEdit, actions }) {
  const { t } = useTranslation();
  const done = task.status === 'completed';
  const closed = done || task.status === 'cancelled';
  const day = dayKey(task.dueDate);
  const overdue = !closed && day && day < todayInput();
  const state = task.status === 'cancelled' ? 'cancelled' : !done && (states[task.executionState] ? task.executionState : task.status === 'in_progress' ? 'in_progress' : null);
  const detail = [task.nextAction && `${t('tasks:ui.next')} ${task.nextAction}`, categoryName(task.category)].filter(Boolean)[0];
  return <div className="list-row">
    <TaskToggle task={task} busy={busy} onToggle={onToggle} />
    <button type="button" onClick={() => onEdit?.(task)} disabled={!onEdit} className="min-w-0 flex-1 rounded text-start">
      <span dir="auto" className={cn('block truncate text-sm font-medium', closed && 'text-muted line-through')}>{task.title}</span>
      <span className="mt-0.5 flex min-w-0 items-center gap-1.5 text-xs text-muted">
        {task.plannedTime !== undefined && <span className="shrink-0 text-primary">{t('planner:today')}{task.plannedTime && ` · ${task.plannedTime}`}</span>}
        {day && <span className={cn('shrink-0', overdue && 'font-semibold text-danger')}>{formatDay(day)}{task.dueTime && ` · ${task.dueTime}`}</span>}
        {task.recurring && <Repeat2 size={12} className="shrink-0" aria-label={t('tasks:ui.repeat')} />}
        {day && detail && <span aria-hidden="true">·</span>}
        <span dir="auto" className="truncate">{detail}</span>
      </span>
    </button>
    {!closed && ['high', 'urgent'].includes(task.priority) && <StatusBadge tone={task.priority === 'urgent' ? 'danger' : 'warning'}>{task.priority}</StatusBadge>}
    {state && <span className="max-sm:hidden"><StatusBadge tone={states[state] || (state === 'in_progress' ? 'info' : 'neutral')}>{state}</StatusBadge></span>}
    {actions && <Menu items={actions} label={t('common:panel.actionsFor', { name: task.title })} />}
  </div>;
}

export function TaskToggle({ task, busy, onToggle }) {
  const { t } = useTranslation();
  const done = task.status === 'completed';
  return <button type="button" disabled={busy || task.status === 'cancelled'} onClick={() => onToggle(task, !done)} aria-label={`${t(done ? 'tasks:reopenTask' : 'tasks:completeTask')}: ${task.title}`} className="group/check -m-2.5 grid h-10 w-10 shrink-0 place-items-center">
    <span className={cn('grid h-5 w-5 place-items-center rounded-full border-[1.5px] transition-colors', done ? 'border-primary bg-primary text-primary-text' : 'border-text/35 text-transparent group-hover/check:border-primary group-hover/check:text-primary')}><Check size={12} strokeWidth={3} /></span>
  </button>;
}
