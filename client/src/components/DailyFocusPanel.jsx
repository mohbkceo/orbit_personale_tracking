import { useTranslation } from 'react-i18next';
import { useState } from 'react';
import { Ban, Check, Play, X } from 'lucide-react';
import { api } from '../api/client.js';
import { useApp } from '../context/useApp.js';
import { formatNumber } from '../utils/format.js';
import { TaskRow } from './TaskRow.jsx';
import { Card } from './ui.jsx';

/** Today's few priorities. `focus` comes from `loadFocus`; renders nothing when the feature is switched off. */
export function DailyFocusPanel({ focus, onChanged, onEdit }) {
  const { t } = useTranslation();
  const { toast, reward } = useApp();
  const [title, setTitle] = useState('');
  const [busy, setBusy] = useState(false);
  if (!focus || (!focus.enabled && !focus.items?.length)) return null;
  const items = focus.items.filter((item) => item.task);
  const full = focus.items.length >= focus.maxTasks;
  async function run(request) {
    setBusy(true);
    try { await request(); await onChanged(); return true; }
    catch (failure) { toast(failure.message, 'error'); return false; }
    finally { setBusy(false); }
  }
  const execute = (task, action) => run(() => api.post(`/tasks/${task._id}/execute`, { action }));
  async function complete(task, done) {
    if (!done) { await run(() => api.patch(`/tasks/${task._id}`, { status: 'todo' })); return; }
    const last = items.length > 0 && items.filter((item) => item.task.status !== 'completed').length === 1;
    if (await execute(task, 'done')) reward(last ? 'DAILY_GOALS_COMPLETED' : 'TASK_COMPLETED', last ? `${formatNumber(items.length)} / ${formatNumber(items.length)}` : undefined);
  }
  async function add(event) {
    event.preventDefault();
    if (await run(() => api.post('/daily-focus/today/items', { title: title.trim() }))) setTitle('');
  }
  return <Card flush title={t('dashboard:ui.todaysFocus')} actions={<>
    {items.length > 0 && <span className="text-xs font-medium tabular-nums text-muted">{t('dashboard:focusProgress', { completed: formatNumber(focus.progress?.completed || 0), total: formatNumber(focus.progress?.total || 0) })}</span>}
    {focus.enabled && !focus.planningCompleted && items.length > 0 && <button type="button" className="btn-link ms-2" disabled={busy} onClick={() => run(() => api.post('/daily-focus/today/done'))}>{t('dashboard:ui.donePlanning')}</button>}
  </>}>
    {items.map(({ task }) => <TaskRow key={task._id} task={task} busy={busy} onToggle={complete} onEdit={onEdit} actions={[
      task.status !== 'completed' && task.executionState !== 'started' && { label: t('dashboard:ui.start'), icon: Play, onSelect: () => execute(task, 'start') },
      task.status !== 'completed' && { label: t('common:status.blocked'), icon: Ban, onSelect: () => execute(task, 'blocked') },
      { label: t('dashboard:panel.removeFromFocus'), icon: X, onSelect: () => run(() => api.delete(`/daily-focus/today/items/${task._id}`)) },
    ]} />)}
    {!items.length && <p className="px-4 pb-1 text-sm text-muted">{t('dashboard:panel.focusHint', { maximum: formatNumber(focus.maxTasks) })}</p>}
    {focus.enabled && !full && <form onSubmit={add} className="flex items-center gap-2 px-4 py-3">
      <input className="field min-w-0" value={title} onChange={(event) => setTitle(event.target.value)} aria-label={t('dashboard:panel.addPriority')} placeholder={t('dashboard:panel.addPriority')} maxLength={180} />
      <button className="btn-secondary" disabled={busy || !title.trim()}><Check size={16} className="sm:hidden" /><span className="max-sm:sr-only">{t('add')}</span></button>
    </form>}
  </Card>;
}
