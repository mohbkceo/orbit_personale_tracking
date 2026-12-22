import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { endpoints } from '../../api/client.js';
import { useApp } from '../../context/useApp.js';
import { useCapabilities } from '../../context/CapabilitiesContext.js';
import { useData } from '../../hooks/useData.js';
import { todayInput } from '../../utils/format.js';
import { Disclosure, ModalActions } from '../ui.jsx';

// One "reminders" choice stands for the two stored fields.
const reminderFields = {
  automatic: { reminderMode: 'automatic', taskReminderState: 'enabled' },
  custom: { reminderMode: 'custom', taskReminderState: 'muted' },
  off: { reminderMode: 'off', taskReminderState: 'muted' },
};
const reminderChoice = (task, settings) => {
  if (!task) return settings.reminders?.defaultEntityModes?.task || 'automatic';
  if (task.reminderMode === 'custom') return 'custom';
  return task.reminderMode === 'off' || task.taskReminderState === 'muted' ? 'off' : 'automatic';
};

// Mounted only inside the optional details disclosure.
function TaskLink({ resource, value, onChange }) {
  const { t } = useTranslation();
  const { data, error } = useData(() => endpoints.list(resource).then(result => result.data), resource);
  return <label className="min-w-0">
    <span className="label">{t(`navigation:${resource}`)}</span>
    <select className="field" value={value || ''} onChange={onChange} disabled={!data}>
      <option value="">—</option>
      {data?.map(item => <option key={item._id} value={item._id}>{item.title || item.name}</option>)}
    </select>
    {error && <span className="text-xs text-danger">{error}</span>}
  </label>;
}

export function TaskForm({ task, onDone, onCancel }) {
  const access = useCapabilities();
  const { t } = useTranslation();
  const { toast, reward, settings } = useApp();
  const navigate = useNavigate();
  const [initialReminders] = useState(() => reminderChoice(task, settings));
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState(() => ({
    title: task?.title || '',
    description: task?.description || '',
    priority: task?.priority || 'medium',
    status: task?.status || 'todo',
    dueDate: task ? task.dueDate?.slice(0, 10) || '' : todayInput(),
    dueTime: task?.dueTime || '',
    category: task?.category || 'Personal',
    repeat: task?.recurringRule?.frequency || 'never',
    reminders: initialReminders,
    nextAction: task?.nextAction || '',
    estimatedMinutes: task?.estimatedMinutes || '',
  }));
  const set = (key) => (event) => setForm((value) => ({ ...value, [key]: event.target.value }));
  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    try {
      const { repeat, reminders, ...fields } = form;
      const payload = {
        ...fields,
        estimatedMinutes: fields.estimatedMinutes ? Number(fields.estimatedMinutes) : null,
        recurring: repeat !== 'never',
        // An untouched repeat keeps its stored rule, including custom intervals.
        ...(repeat !== 'never' && repeat !== task?.recurringRule?.frequency ? { recurringRule: { frequency: repeat, interval: 1 } } : {}),
        // Unchanged means the server keeps the stored or default choice.
        ...(reminders !== initialReminders ? reminderFields[reminders] : {}),
      };
      const result = task ? await endpoints.update('tasks', task._id, payload) : await endpoints.create('tasks', payload);
      if (task) toast(t('tasks:messages.updated'));
      else if (!reward('TASK_CREATED')) toast(t('tasks:messages.added'));
      onDone(result.data);
      if (reminders === 'custom' && !task) navigate(`/panel/reminders?entityType=task&entityId=${result.data._id}`);
    } catch (error) {
      toast(error.message, 'error');
      setBusy(false);
    }
  }
  return (
    <form onSubmit={submit} className="space-y-4">
      <label className="block">
        <span className="label">{t('tasks:ui.title')}</span>
        <input autoFocus required maxLength={180} className="field" value={form.title} onChange={set('title')} placeholder={t('tasks:ui.whatNeedsDoing')} />
      </label>
      <div className="grid grid-cols-2 gap-3">
        <label>
          <span className="label">{t('tasks:ui.dueDate')}</span>
          <input type="date" className="field" value={form.dueDate} onChange={set('dueDate')} />
        </label>
        <label>
          <span className="label">{t('tasks:ui.priority')}</span>
          <select className="field" value={form.priority} onChange={set('priority')}>
            {['low', 'medium', 'high', 'urgent'].map((value) => <option key={value} value={value}>{t(`common:values.${value}`)}</option>)}
          </select>
        </label>
      </div>
      <Disclosure label={t('goals:unified.moreOptions')}>
        <label className="block">
          <span className="label">{t('tasks:ui.description')}</span>
          <textarea rows="3" maxLength={3000} className="field" value={form.description} onChange={set('description')} placeholder={t('tasks:ui.contextLinksOrNotes')} />
        </label>
        <label className="block">
          <span className="label">{t('tasks:ui.nextAction')}</span>
          <input className="field" value={form.nextAction} onChange={set('nextAction')} placeholder={t('tasks:ui.oneConcreteStep')} maxLength={500} />
        </label>
        <div className="grid grid-cols-2 gap-3">
          {access?.allowed('goals') && (!task?.relatedEntityType || task.relatedEntityType === 'goal') &&
            <TaskLink resource="goals" value={form.goalId === undefined ? task?.relatedEntityId : form.goalId}
              onChange={event => setForm({ ...form, goalId: event.target.value || null })} />}
          {access?.allowed('projects') &&
            <TaskLink resource="projects" value={form.projectId === undefined ? task?.projectId?._id || task?.projectId : form.projectId}
              onChange={event => setForm({ ...form, projectId: event.target.value || null })} />}
          <label>
            <span className="label">{t('tasks:ui.exactTime')}</span>
            <input type="time" className="field" value={form.dueTime} onChange={set('dueTime')} />
          </label>
          <label>
            <span className="label">{t('tasks:ui.estimateMin')}</span>
            <input className="field" type="number" min="1" max="10080" value={form.estimatedMinutes} onChange={set('estimatedMinutes')} />
          </label>
          <label>
            <span className="label">{t('tasks:ui.category')}</span>
            <input className="field" maxLength={80} value={form.category} onChange={set('category')} />
          </label>
          <label>
            <span className="label">{t('tasks:ui.repeat')}</span>
            <select className="field" value={form.repeat} onChange={set('repeat')}>
              {['never', 'daily', 'weekly', 'monthly', 'yearly'].map((value) => <option key={value} value={value}>{t(`tasks:ui.${value}`)}</option>)}
            </select>
          </label>
          {task && (
            <label>
              <span className="label">{t('tasks:ui.status')}</span>
              <select className="field" value={form.status} onChange={set('status')}>
                {['todo', 'in_progress', 'completed', 'cancelled'].map((value) => <option key={value} value={value}>{t(`common:values.${value}`)}</option>)}
              </select>
            </label>
          )}
          <label className={task ? '' : 'col-span-2'}>
            <span className="label">{t('navigation:reminders')}</span>
            <select className="field" value={form.reminders} onChange={set('reminders')}>
              <option value="automatic">{t('tasks:ui.taskDigest')}</option>
              <option value="custom">{t('tasks:ui.manualRemindersOnly')}</option>
              <option value="off">{t('tasks:ui.off')}</option>
            </select>
          </label>
        </div>
        <p className="text-xs text-muted">
          {t(form.reminders === 'automatic' ? 'tasks:ui.includedInScheduledTaskDigests' : form.reminders === 'custom' ? 'tasks:ui.addYourOwnReminderAfterSaving' : 'tasks:ui.noAutomaticTaskReminders')}{' '}
          {task && <Link className="font-semibold text-primary hover:underline" to={`/panel/reminders?entityType=task&entityId=${task._id}`}>{t('tasks:ui.addOrEditAManualReminder')}</Link>}
        </p>
      </Disclosure>
      <ModalActions>
        <button type="button" className="btn-secondary" onClick={onCancel}>{t('cancel')}</button>
        <button className="btn-primary" disabled={busy || !form.title.trim()}>{t(busy ? 'common:saving' : task ? 'common:ui.save' : 'tasks:ui.saveTask')}</button>
      </ModalActions>
    </form>
  );
}
