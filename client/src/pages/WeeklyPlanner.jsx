import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ArrowDown,
  ArrowUp,
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Pencil,
  Plus,
  RefreshCw,
  Star,
  X,
} from 'lucide-react';
import { plannerToday, shiftDay, sunday } from '../../../shared/plannerDates.js';
import { api } from '../api/client.js';
import { Menu } from '../components/Menu.jsx';
import { PlannerPicker, ScheduleTask } from '../components/PlannerPicker.jsx';
import { TaskToggle } from '../components/TaskRow.jsx';
import { useTasks } from '../components/useTasks.jsx';
import { ErrorState, Modal, SkeletonRows } from '../components/ui.jsx';
import { useApp } from '../context/useApp.js';
import { useData } from '../hooks/useData.js';
import { cn, formatNumber, formatSpan } from '../utils/format.js';

function weekDays(week, today, language) {
  const format = new Intl.DateTimeFormat(language, { timeZone: 'UTC', weekday: 'long' });
  const compact = new Intl.DateTimeFormat(language, { timeZone: 'UTC', weekday: 'short' });
  return Array.from({ length: 7 }, (_, index) => {
    const key = shiftDay(week, index);
    const label = format.format(new Date(key));
    return {
      key,
      label,
      short: compact.format(new Date(key)),
      index,
      today: key === today,
      date: formatNumber(Number(key.slice(-2))),
    };
  });
}

function Reflection({ initial, week }) {
  const { t } = useTranslation();
  const [draft, setDraft] = useState(initial);
  const [error, setError] = useState('');
  const pending = useRef(null);
  const last = useRef(initial);
  const queue = useRef(Promise.resolve());
  const flush = useCallback(() => {
    window.clearTimeout(pending.current);
    if (last.current === draft) return;
    last.current = draft;
    queue.current = queue.current.then(async () => {
      try {
        await api.patch('/weekly-planner/' + week, { action: 'reflect', reflection: draft });
        setError('');
      } catch (failure) {
        if (last.current === draft) {
          last.current = null;
          setError(failure.message);
        }
      }
    });
  }, [draft, week]);
  useEffect(() => {
    pending.current = window.setTimeout(flush, 650);
    return () => window.clearTimeout(pending.current);
  }, [flush]);
  return (
    <div>
      <label className="block">
        <span className="label">{t('planner:reflect')}</span>
        <textarea
          rows={2}
          dir="auto"
          maxLength={2000}
          className="field !h-auto py-2"
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onBlur={flush}
        />
      </label>
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}{' '}
          <button className="btn-link" onClick={flush}>
            {t('common:retry')}
          </button>
        </p>
      )}
    </div>
  );
}

function Review({ plan, atEnd, save, busy, focusRatio, plannedRatio }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(atEnd);
  useEffect(() => {
    if (atEnd) setOpen(true);
  }, [atEnd]);
  const unfinished = plan.tasks.filter((task) => task.status !== 'completed');
  return (
    <section className="border-t border-border px-4 py-2 sm:px-5">
      <button
        className="flex w-full items-center justify-between py-2 text-start"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <span className="card-title">{t('planner:review')}</span>
        <ChevronDown size={16} className={cn(open && 'rotate-180')} />
      </button>
      <div hidden={!open} className="space-y-4 pb-3">
        <div className="flex flex-wrap gap-x-6 gap-y-1 text-sm text-muted">
          <span>
            {t('planner:focus')}{' '}
            <bdi className="font-semibold text-text" dir="ltr">
              {focusRatio}
            </bdi>
          </span>
          <span>
            {t('planner:planned')}{' '}
            <bdi className="font-semibold text-text" dir="ltr">
              {plannedRatio}
            </bdi>
          </span>
        </div>
        <Reflection initial={plan.reflection} week={plan.week} />
        {unfinished.length > 0 && (
          <div>
            <h3 className="label">{t('planner:unfinished')}</h3>
            {open &&
              unfinished.map((task) => (
                <div key={task._id} className="flex items-center gap-2 py-1 text-sm">
                  <span dir="auto" className="min-w-0 flex-1 truncate">
                    {task.title}
                  </span>
                  <Menu
                    label={t('common:panel.actionsFor', { name: task.title })}
                    items={[
                      {
                        label: t('planner:move'),
                        disabled: busy,
                        onSelect: () => save({ action: 'move', taskId: task._id }),
                      },
                      {
                        label: t('planner:back'),
                        disabled: busy,
                        onSelect: () => save({ action: 'remove', taskId: task._id }),
                      },
                    ]}
                  />
                </div>
              ))}
          </div>
        )}
      </div>
    </section>
  );
}

function Week({ week, today }) {
  const { t, i18n } = useTranslation();
  const { toast } = useApp();
  const url = '/weekly-planner/' + week;
  const { data: plan, setData, error, reload } = useData(() => api.get(url).then((result) => result.data), week);
  const tasks = useTasks({ onChanged: reload });
  const [picker, setPicker] = useState(null);
  const [busy, setBusy] = useState(false);
  const [over, setOver] = useState(null);
  const close = () => setPicker(null);
  const days = weekDays(week, today, i18n.resolvedLanguage);
  async function save(change) {
    if (busy) return;
    setBusy(true);
    try {
      const response = await api.patch(url, change);
      setData(response.data);
      close();
      if (change.action === 'move') toast(t('planner:moved'));
      if (change.action === 'remove') toast(t('planner:returned'));
    } catch (failure) {
      const full = change.action === 'move' ? 'planner:moveFull' : 'planner:full';
      toast(
        failure.code === 'FOCUS_FULL'
          ? t(full)
          : failure.code === 'PLAN_CHANGED'
            ? t('planner:changed')
            : failure.message,
        'error',
      );
      await reload();
    } finally {
      setBusy(false);
    }
  }
  if (!plan)
    return error ? (
      <ErrorState icon={CalendarDays} title={t('navigation:planner')} error={error} onRetry={reload} />
    ) : (
      <SkeletonRows />
    );
  const byId = new Map(plan.tasks.map((task) => [task._id, task]));
  const slots = new Map(plan.slots.map((slot) => [slot.task, slot]));
  const ratio = (ids) =>
    formatNumber(ids.filter((id) => byId.get(id)?.status === 'completed').length) + '/' + formatNumber(ids.length);
  const focusRatio = ratio(plan.focus);
  const pickerProps = { target: picker, plan, save, busy, close };
  function row(id, priority = false) {
    const task = byId.get(id);
    const index = plan.focus.indexOf(id);
    const slot = slots.get(id);
    const schedule = () => setPicker({ action: 'edit', taskId: id });
    const command = (action, extra) => () => save({ action, taskId: id, ...extra });
    const items = [
      { label: t('planner:schedule'), icon: CalendarDays, onSelect: schedule },
      { label: t('common:panel.edit'), icon: Pencil, onSelect: () => tasks.edit(task) },
      !priority &&
        index < 0 &&
        plan.focus.length < 3 && { label: t('planner:addFocus'), icon: Star, onSelect: command('focus') },
      priority &&
        index > 0 && {
          label: t('planner:earlier'),
          icon: ArrowUp,
          onSelect: command('reorder', { index: index - 1 }),
        },
      priority &&
        index < plan.focus.length - 1 && {
          label: t('planner:later'),
          icon: ArrowDown,
          onSelect: command('reorder', { index: index + 1 }),
        },
      priority && {
        label: t('planner:replace'),
        icon: RefreshCw,
        onSelect: () => setPicker({ action: 'focus', replace: id }),
      },
      {
        label: t(priority ? 'planner:unfocus' : 'planner:unschedule'),
        icon: X,
        onSelect: command(priority ? 'unfocus' : 'unschedule'),
      },
    ];
    return (
      <div
        key={id}
        className={cn(
          'flex min-w-0 items-start gap-2 py-2.5',
          priority ? 'sm:pe-2' : 'px-3 lg:flex-wrap lg:gap-y-0',
        )}
        draggable={!busy}
        onDragStart={(event) => {
          event.dataTransfer.setData('application/x-orbit-task', id);
          event.dataTransfer.effectAllowed = 'move';
        }}
        onDragEnd={() => setOver(null)}
      >
        <TaskToggle task={task} busy={tasks.busy === id || busy} onToggle={tasks.toggle} />
        <button
          title={t('planner:schedule')}
          className="min-w-0 flex-1 cursor-grab text-start text-sm font-medium [overflow-wrap:anywhere]"
          onClick={schedule}
        >
          <bdi className={cn(task.status === 'completed' && 'text-muted line-through')}>{task.title}</bdi>
          {priority && slot && (
            <span className="block text-xs text-muted">
              {days[slot.day].label} {slot.time}
            </span>
          )}
        </button>
        <div
          className={cn(
            '-my-1.5 -me-1.5 flex items-center gap-1 text-xs',
            !priority && 'lg:-mt-0.5 lg:w-full lg:ps-7 lg:max-xl:ps-0',
          )}
        >
          {!priority && index >= 0 && (
            <Star aria-label={t('planner:focus')} size={13} className="shrink-0 fill-current text-primary" />
          )}
          {!priority && slot.time && (
            <span dir="ltr" className="text-muted">
              {slot.time}
            </span>
          )}
          <Menu
            className="icon-btn ms-auto"
            label={t('common:panel.actionsFor', { name: task.title })}
            items={items}
          />
        </div>
      </div>
    );
  }

  return (
    <>
      {error && (
        <button className="btn-link" onClick={reload}>
          {error} · {t('common:retry')}
        </button>
      )}
      <div className="panel" aria-busy={busy}>
        <section className="px-4 py-4 sm:px-5">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="card-title">{t('planner:focus')}</h2>
            <span className="text-xs text-muted" aria-live="polite">
              {plan.focus.length ? t('planner:progress', { ratio: focusRatio }) : t('planner:limit')}
            </span>
            {plan.focus.length < 3 && picker?.action !== 'focus' && (
              <button className="btn-link ms-auto min-h-8" onClick={() => setPicker({ action: 'focus' })}>
                <Plus size={16} />
                {t('planner:addFocus')}
              </button>
            )}
          </div>
          {!plan.focus.length && <p className="mt-1 text-sm text-muted">{t('planner:prompt')}</p>}
          <div className="grid gap-x-5 sm:grid-cols-3">{plan.focus.map((id) => row(id, true))}</div>
          {picker?.action === 'focus' && (
            <div className="mt-3 max-w-xl">
              <PlannerPicker {...pickerProps} />
            </div>
          )}
        </section>
        <div className="grid lg:grid-cols-7">
          {days.map((day) => {
            const entries = plan.slots
              .filter((slot) => slot.day === day.index)
              .sort((a, b) => (a.time || '24').localeCompare(b.time || '24'));
            return (
              <section
                key={day.key}
                aria-label={day.label}
                aria-current={day.today ? 'date' : undefined}
                onDragOver={(event) => {
                  if (event.dataTransfer.types.includes('application/x-orbit-task')) {
                    event.preventDefault();
                    setOver(day.index);
                  }
                }}
                onDragLeave={(event) => {
                  if (!event.currentTarget.contains(event.relatedTarget)) setOver(null);
                }}
                onDrop={(event) => {
                  event.preventDefault();
                  setOver(null);
                  const taskId = event.dataTransfer.getData('application/x-orbit-task');
                  if (byId.has(taskId)) save({ action: 'schedule', taskId, day: day.index });
                }}
                className={cn(
                  'min-w-0 border-t border-border lg:min-h-64 lg:border-s lg:first:border-s-0',
                  day.today && 'bg-primary/[.035]',
                  over === day.index && 'bg-selected ring-1 ring-inset ring-primary',
                )}
              >
                <div className="flex items-center justify-between px-3 py-2 lg:border-b lg:border-border">
                  <h3 className="flex min-w-0 items-center gap-1.5 text-[13px] font-semibold">
                    <time
                      dateTime={day.key}
                      className={cn(
                        'grid h-7 w-7 shrink-0 place-items-center rounded-full',
                        day.today ? 'bg-primary text-primary-text' : 'text-muted',
                      )}
                    >
                      {day.date}
                    </time>
                    <span className="lg:max-xl:hidden">{day.label}</span>
                    <span className="hidden lg:max-xl:inline">{day.short}</span>
                  </h3>
                  <button
                    className="icon-btn lg:hidden"
                    aria-label={t('planner:addDay', { day: day.label })}
                    onClick={() => setPicker({ action: 'schedule', day: day.index })}
                  >
                    <Plus size={17} />
                  </button>
                </div>
                {entries.map((slot) => row(slot.task))}
                <button
                  className="mx-2 my-1 hidden min-h-9 items-center gap-1 rounded px-2 text-[13px] font-medium text-muted hover:bg-hover hover:text-text lg:inline-flex"
                  aria-label={t('planner:addDay', { day: day.label })}
                  onClick={() => setPicker({ action: 'schedule', day: day.index })}
                >
                  <Plus size={15} />
                  {t('common:add')}
                </button>
              </section>
            );
          })}
        </div>
        <Review
          plan={plan}
          focusRatio={focusRatio}
          plannedRatio={ratio([...slots.keys()])}
          save={save}
          busy={busy}
          atEnd={today >= days[6].key}
        />
      </div>
      <Modal
        open={picker?.action === 'schedule'}
        onClose={close}
        title={t('planner:addDay', { day: days[picker?.day]?.label })}
      >
        {picker?.action === 'schedule' && <PlannerPicker {...pickerProps} />}
      </Modal>
      <Modal
        open={picker?.action === 'edit'}
        onClose={close}
        title={byId.get(picker?.taskId)?.title || t('planner:schedule')}
      >
        {picker?.action === 'edit' && (
          <ScheduleTask
            taskId={picker.taskId}
            slot={slots.get(picker.taskId)}
            days={days}
            busy={busy}
            save={save}
          />
        )}
      </Modal>
      {tasks.dialog}
    </>
  );
}

export default function WeeklyPlanner() {
  const { t } = useTranslation();
  const { settings } = useApp();
  const [now, setNow] = useState(() => new Date());
  const [selected, setSelected] = useState(null);
  useEffect(() => {
    const tick = () => setNow(new Date());
    const timer = window.setInterval(tick, 30000);
    document.addEventListener('visibilitychange', tick);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', tick);
    };
  }, []);
  const today = plannerToday(settings.timezone, now);
  const current = sunday(today);
  const week = selected || current;
  return (
    <>
      <header className="page-header">
        <div>
          <h1 className="page-title">{t('navigation:planner')}</h1>
          <p className="mt-1 text-sm text-muted" aria-live="polite">
            {formatSpan(week, shiftDay(week, 6))}
          </p>
        </div>
        <div className="flex items-center gap-1">
          <button
            className="icon-btn"
            aria-label={t('planner:previous')}
            onClick={() => setSelected(shiftDay(week, -7))}
          >
            <ChevronLeft className="rtl:rotate-180" size={18} />
          </button>
          <button className="btn-secondary btn-sm" onClick={() => setSelected(null)}>
            {t('planner:current')}
          </button>
          <button
            className="icon-btn"
            aria-label={t('planner:next')}
            onClick={() => setSelected(shiftDay(week, 7))}
          >
            <ChevronRight className="rtl:rotate-180" size={18} />
          </button>
        </div>
      </header>
      <Week key={week} week={week} today={today} />
    </>
  );
}
