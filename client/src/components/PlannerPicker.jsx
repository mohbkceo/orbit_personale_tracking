import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Plus, Star, X } from 'lucide-react';
import { endpoints } from '../api/client.js';
import { useDebounced } from '../hooks/useDebounced.js';
import { usePaged } from '../hooks/usePaged.js';
import { useCapabilities } from '../context/CapabilitiesContext.js';
import { ModalActions } from './ui.jsx';

export function PlannerPicker({ target, plan, save, close, busy }) {
  const { t } = useTranslation();
  const [text, setText] = useState('');
  const [time, setTime] = useState('');
  const focus = target.action === 'focus';
  const projects = useCapabilities()?.allowed('projects');
  const search = useDebounced(text.trim(), 180);
  const list = usePaged((page) => endpoints.list('tasks', { view: 'open', search, page, limit: 25 }), search);
  const available = (list.items || []).filter((task) => !focus || !plan.focus.includes(task._id));
  const exact = available.find((task) => task.title.toLowerCase() === text.trim().toLowerCase());
  const choose = (choice) => save({ ...target, ...choice, ...(!focus && time ? { time } : {}) });

  return (
    <form
      onKeyDown={(event) => {
        if (event.key === 'Escape') close();
      }}
      onSubmit={(event) => {
        event.preventDefault();
        if (text.trim() && !busy) choose(exact ? { taskId: exact._id } : { title: text.trim() });
      }}
    >
      <div className="flex flex-wrap items-center gap-2">
        <input
          className="field min-w-36 flex-1 max-sm:basis-full"
          autoFocus
          maxLength={180}
          value={text}
          aria-label={t('planner:search')}
          placeholder={t('planner:search')}
          onChange={(event) => setText(event.target.value)}
        />
        {!focus && (
          <input
            type="time"
            className="field !w-auto"
            value={time}
            title={t('planner:time')}
            aria-label={t('planner:time')}
            onChange={(event) => setTime(event.target.value)}
          />
        )}
        <button disabled={busy || !text.trim()} className="btn-primary">
          <Plus size={16} />
          {t('common:add')}
        </button>
        {focus && (
          <button type="button" className="icon-btn" onClick={close} aria-label={t('common:close')}>
            <X size={18} />
          </button>
        )}
      </div>
      <div className="mt-2 max-h-52 overflow-y-auto" aria-busy={list.loading || list.refreshing}>
        {list.error && (
          <button type="button" className="btn-link" onClick={list.reload}>
            {t('common:retry')}
          </button>
        )}
        {available.map((task) => (
          <button
            key={task._id}
            type="button"
            className="menu-item"
            disabled={busy}
            onClick={() => choose({ taskId: task._id })}
          >
            {plan.focus.includes(task._id) && <Star size={14} aria-label={t('planner:focus')} />}
            <span className="min-w-0 flex-1 truncate" dir="auto">
              {task.title}
            </span>
            {projects && task.projectId?.name && (
              <span className="max-w-[30%] truncate text-muted">{task.projectId.name}</span>
            )}
            {task.dueDate && (
              <span className="text-xs text-muted" dir="ltr">
                {task.dueDate.slice(0, 10)}
              </span>
            )}
          </button>
        ))}
        {list.hasMore && (
          <button className="btn-link" type="button" onClick={list.loadMore} disabled={list.loadingMore}>
            {t('common:more')}
          </button>
        )}
      </div>
    </form>
  );
}

export function ScheduleTask({ taskId, slot, days, save, busy }) {
  const { t } = useTranslation();
  const [day, setDay] = useState(
    slot?.day ??
      Math.max(
        0,
        days.findIndex((item) => item.today),
      ),
  );
  const [time, setTime] = useState(slot?.time || '');
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        save({ action: 'schedule', taskId, day, time });
      }}
    >
      <div className="grid grid-cols-2 gap-3">
        <label>
          <span className="label">{t('planner:day')}</span>
          <select className="field" value={day} onChange={(event) => setDay(Number(event.target.value))}>
            {days.map((item) => (
              <option key={item.key} value={item.index}>
                {item.label}
              </option>
            ))}
          </select>
        </label>
        <label className="min-w-0">
          <span className="label">{t('planner:time')}</span>
          <input
            className="field min-w-0"
            type="time"
            value={time}
            onChange={(event) => setTime(event.target.value)}
          />
        </label>
      </div>
      <ModalActions>
        {slot && (
          <button
            type="button"
            className="btn-ghost"
            disabled={busy}
            onClick={() => save({ action: 'unschedule', taskId })}
          >
            {t('planner:unschedule')}
          </button>
        )}
        <button className="btn-primary" disabled={busy}>
          {t('common:ui.save')}
        </button>
      </ModalActions>
    </form>
  );
}
