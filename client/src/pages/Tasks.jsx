import { useTranslation } from 'react-i18next';
import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CalendarCheck2, ListFilter, Plus } from 'lucide-react';
import { endpoints } from '../api/client.js';
import { useApp } from '../context/useApp.js';
import { useCapabilities } from '../context/CapabilitiesContext.js';
import { useData } from '../hooks/useData.js';
import { useDebounced } from '../hooks/useDebounced.js';
import { usePaged } from '../hooks/usePaged.js';
import { cn, dayKey, todayInput } from '../utils/format.js';
import { DailyFocusPanel } from '../components/DailyFocusPanel.jsx';
import { loadFocus } from '../components/focus.js';
import { TaskRow } from '../components/TaskRow.jsx';
import { useTasks } from '../components/useTasks.jsx';
import { EmptyState, ErrorState, PageHeader, SearchField, SkeletonRows, Tabs } from '../components/ui.jsx';

/** Open tasks read as a plan: what slipped, what is due today, what comes next. */
function byDue(tasks) {
  const today = todayInput();
  const groups = { overdue: [], today: [], upcoming: [], undated: [] };
  for (const task of tasks) {
    const day = dayKey(task.dueDate);
    groups[!day ? 'undated' : day < today ? 'overdue' : day === today ? 'today' : 'upcoming'].push(task);
  }
  return Object.entries(groups).filter(([, rows]) => rows.length);
}

/** Type a title and press Enter: a task due today. */
function InlineAdd({ onAdded }) {
  const { t } = useTranslation();
  const { toast, reward } = useApp();
  const [title, setTitle] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(event) {
    event.preventDefault();
    if (!title.trim()) return;
    setBusy(true);
    try {
      await endpoints.create('tasks', { title: title.trim(), dueDate: todayInput() });
      setTitle('');
      if (!reward('TASK_CREATED')) toast(t('tasks:messages.added'));
      await onAdded();
    } catch (error) {
      toast(error.message, 'error');
    } finally {
      setBusy(false);
    }
  }
  return (
    <form onSubmit={submit} className="flex items-center gap-3 border-b border-border px-4 py-2">
      <Plus aria-hidden="true" size={18} className="shrink-0 text-muted" />
      <input className="h-9 min-w-0 flex-1 rounded bg-transparent text-base outline-none placeholder:text-muted sm:text-sm" value={title} onChange={(event) => setTitle(event.target.value)} maxLength={180} aria-label={t('tasks:panel.quickAdd')} placeholder={t('tasks:panel.quickAdd')} />
      {title.trim() && <button className="btn-secondary btn-sm" disabled={busy}>{t('add')}</button>}
    </form>
  );
}

export default function Tasks() {
  const { t } = useTranslation();
  const { allowed } = useCapabilities();
  const [params, setParams] = useSearchParams();
  const initialQuery = params.get('q') || '';
  // A search result can point at a finished task, so start from everything.
  const [view, setView] = useState(initialQuery ? 'all' : 'open');
  const [query, setQuery] = useState(initialQuery);
  const search = useDebounced(query.trim());
  const focusAllowed = allowed('daily-focus');
  const focus = useData(() => focusAllowed ? loadFocus() : null, `focus-${focusAllowed}`);
  const list = usePaged((page) => endpoints.list('tasks', { view: view === 'all' ? undefined : view, search: search || undefined, limit: 50, page }), JSON.stringify([view, search]));
  const reload = () => Promise.all([list.reload(), focus.reload()]);
  const tasks = useTasks({ onChanged: reload, focus: focus.data });
  // Today's focus has its own list above, so its tasks are not repeated below it.
  const showFocus = view === 'open' && !search;
  const focused = new Set(showFocus ? (focus.data?.items || []).map((item) => item.task?._id) : []);
  const items = (list.items || []).filter((task) => !focused.has(task._id));
  const groups = view === 'open' ? byDue(items) : [['all', items]];
  const changeQuery = (value) => {
    setQuery(value);
    if (params.has('q')) setParams({}, { replace: true });
  };
  return (
    <>
      <PageHeader
        title={t('tasks:title')}
        actions={<button className="btn-primary" onClick={tasks.create}><Plus size={16} />{t('tasks:ui.newTask')}</button>}
      />
      <div className="space-y-4">
        {showFocus && <DailyFocusPanel focus={focus.data} onChanged={reload} onEdit={tasks.edit} />}
        <section className="panel" aria-busy={list.refreshing}>
          <div className="flex flex-col gap-2 border-b border-border p-2 sm:flex-row sm:items-center sm:justify-between">
            <Tabs label={t('tasks:title')} value={view} onChange={setView} options={['open', 'completed', 'all'].map((id) => [id, t(`tasks:panel.views.${id}`)])} />
            <SearchField className="sm:w-64" value={query} onChange={changeQuery} label={t('tasks:ui.searchTasks')} />
          </div>
          {showFocus && <InlineAdd onAdded={reload} />}
          {list.loading ? <SkeletonRows /> : list.error && !list.items ? (
            <ErrorState icon={ListFilter} title={t('tasks:ui.couldNotLoadTasks')} error={list.error} onRetry={list.reload} />
          ) : !items.length ? (
            <EmptyState icon={CalendarCheck2} title={t(search ? 'tasks:panel.noMatches' : 'tasks:ui.nothingHere')} description={search ? undefined : t(view === 'completed' ? 'tasks:emptyCompleted' : 'tasks:emptyCurrent')} />
          ) : (
            <div className={cn('transition-opacity', list.refreshing && 'opacity-60')}>
              {groups.map(([id, rows]) => (
                <section key={id} aria-label={id === 'all' ? undefined : t(`tasks:panel.groups.${id}`)}>
                  {id !== 'all' && <h2 className={cn('border-b border-border bg-surface-alt px-4 py-1.5 text-xs font-semibold', id === 'overdue' ? 'text-danger' : 'text-muted')}>{t(`tasks:panel.groups.${id}`)}</h2>}
                  {rows.map((task) => <TaskRow key={task._id} task={task} busy={tasks.busy === task._id} onToggle={tasks.toggle} onEdit={tasks.edit} actions={tasks.actions(task)} />)}
                </section>
              ))}
            </div>
          )}
          {list.hasMore && <div className="border-t border-border p-3 text-center"><button className="btn-secondary" disabled={list.loadingMore} onClick={list.loadMore}>{t(list.loadingMore ? 'loading' : 'common:panel.loadMore')}</button></div>}
        </section>
      </div>
      {tasks.dialog}
    </>
  );
}
