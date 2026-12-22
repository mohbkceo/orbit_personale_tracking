import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Archive, Ban, BellOff, BellRing, Pencil, Play, Star } from 'lucide-react';
import { api, endpoints } from '../api/client.js';
import { useApp } from '../context/useApp.js';
import { useConfirm } from '../context/ConfirmContext.js';
import { TaskForm } from './forms/TaskForm.jsx';
import { Modal } from './ui.jsx';
import { useTaskRefresh } from '../hooks/useTaskRefresh.js';

/** Everything a task list can do, shared by Tasks and the dashboard. */
export function useTasks({ onChanged, focus, onBackgroundRefresh }) {
  const { t } = useTranslation();
  const { toast, reward } = useApp();
  const confirm = useConfirm();
  const [busy, setBusy] = useState(null);
  const [form, setForm] = useState({ open: false, task: null });
  useTaskRefresh(onChanged, onBackgroundRefresh);
  async function run(task, request, message) {
    setBusy(task._id);
    try {
      await request();
      if (message) toast(t(message));
      await onChanged();
      return true;
    } catch (error) {
      toast(error.message, 'error');
      return false;
    } finally {
      setBusy(null);
    }
  }
  const execute = (task, action, message) => run(task, () => endpoints.create(`tasks/${task._id}/execute`, { action }), message);
  const reopen = (task) => run(task, () => endpoints.update('tasks', task._id, { status: 'todo' }), 'tasks:messages.reopened');
  async function toggle(task, done) {
    if (!done) { await reopen(task); return; }
    if (!(await execute(task, 'done'))) return;
    reward('TASK_COMPLETED');
    toast(t('tasks:messages.completed'), 'success', { label: t('common:panel.undo'), onSelect: () => reopen(task) });
  }
  async function archive(task) {
    if (!(await confirm({ title: t('tasks:ui.archiveTask'), message: t('common:dynamic.archiveNamed', { name: task.title }), action: t('common:panel.archive') }))) return;
    await run(task, () => endpoints.remove('tasks', task._id), 'tasks:ui.taskArchived');
  }
  function actions(task) {
    const open = !['completed', 'cancelled'].includes(task.status);
    const reminding = task.reminderMode === 'automatic' && task.taskReminderState !== 'muted';
    const focusable = open && focus?.enabled && focus.items.length < focus.maxTasks && !focus.items.some((item) => item.task?._id === task._id);
    return [
      { label: t('common:panel.edit'), icon: Pencil, onSelect: () => edit(task) },
      focusable && { label: t('dashboard:panel.addToFocus'), icon: Star, onSelect: () => run(task, () => api.post('/daily-focus/today/items', { taskId: task._id }), 'dashboard:panel.addedToFocus') },
      open && task.executionState !== 'started' && { label: t('tasks:ui.start'), icon: Play, onSelect: () => execute(task, 'start', 'tasks:messages.started') },
      open && { label: t('common:status.blocked'), icon: Ban, onSelect: () => execute(task, 'blocked', 'tasks:messages.blocked') },
      open && {
        label: t(reminding ? 'tasks:panel.muteReminders' : 'tasks:panel.unmuteReminders'),
        icon: reminding ? BellOff : BellRing,
        onSelect: () => run(task, () => endpoints.update('tasks', task._id, { taskReminderState: reminding ? 'muted' : 'enabled', ...(reminding ? {} : { reminderMode: 'automatic' }) }), reminding ? 'tasks:messages.remindersMuted' : 'tasks:messages.remindersEnabled'),
      },
      { separator: 'archive' },
      { label: t('common:panel.archive'), icon: Archive, danger: true, onSelect: () => archive(task) },
    ];
  }
  const edit = (task) => setForm({ open: true, task });
  const close = () => setForm((current) => ({ ...current, open: false }));
  const dialog = (
    <Modal open={form.open} onClose={close} title={t(form.task ? 'tasks:messages.edit' : 'tasks:ui.newTask')}>
      {form.open && <TaskForm task={form.task} onCancel={close} onDone={() => { close(); onChanged(); }} />}
    </Modal>
  );
  return { busy, toggle, actions, edit, create: () => edit(null), dialog };
}
