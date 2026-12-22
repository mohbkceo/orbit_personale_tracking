import { useTranslation } from 'react-i18next';
import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Ban, Bell, CalendarDays, CheckCheck, Clock3, ExternalLink, Pencil, Plus, Repeat2, X } from 'lucide-react';
import { api, endpoints } from '../api/client.js';
import { useApp } from '../context/useApp.js';
import { useCapabilities } from '../context/CapabilitiesContext.js';
import { useConfirm } from '../context/ConfirmContext.js';
import { useData } from '../hooks/useData.js';
import { useTaskRefresh } from '../hooks/useTaskRefresh.js';
import { cn, displayValue, formatMoment, formatNumber } from '../utils/format.js';
import { ReminderForm } from '../components/forms/ReminderForm.jsx';
import { Menu } from '../components/Menu.jsx';
import { EmptyState, ErrorState, Modal, PageHeader, SkeletonRows, StatusBadge, Tabs } from '../components/ui.jsx';

const links = {
  task: '/panel/tasks',
  debt: '/panel/money/debts',
  bill: '/panel/planning/bills',
  subscription: '/panel/planning/subscriptions',
  goal: '/panel/planning/goals',
};
const features = { task: 'tasks', debt: 'debts', bill: 'bills', subscription: 'subscriptions', goal: 'goals' };
const closed = ['completed', 'cancelled', 'expired', 'suppressed'];
const priorities = ['urgent', 'high', 'medium', 'low'];
const groupNames = ['now', 'upcoming', 'recurring', 'snoozed', 'waiting'];

function groupOf(item, now) {
  if (item.status === 'waiting') return 'waiting';
  if (item.status === 'snoozed') return 'snoozed';
  if (item.status === 'active' || new Date(item.nextTriggerAt).getTime() <= now) return 'now';
  return item.trigger?.type === 'recurring' ? 'recurring' : 'upcoming';
}
/** Tomorrow keeps the same time of day; the others count from now. */
const later = () => {
  const at = (minutes) => new Date(Date.now() + minutes * 60000);
  return [['halfHour', at(30)], ['twoHours', at(120)], ['tomorrow', at(1440)]];
};

function ReminderRow({ item, group, busy, onAction, onEdit }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { allowed } = useCapabilities();
  const event = item.metadata?.integration?.startsWith('dzevent');
  // Paying a bill or a debt happens on its own page, so "done" would be misleading here.
  const financial = ['debt', 'bill', 'subscription'].includes(item.entityType);
  const resolved = closed.includes(item.status);
  const Icon = event ? CalendarDays : item.trigger?.type === 'recurring' ? Repeat2 : Bell;
  const open = () => navigate(event ? `/panel/events${item.metadata.externalEventId ? `?event=${item.metadata.externalEventId}` : ''}` : links[item.entityType]);
  const canOpen = event ? allowed('events') : links[item.entityType] && allowed(features[item.entityType]);
  const source = event ? t('reminders:ui.dzEventEventNotification') : [item.entityType !== 'custom' && t(`common:values.${item.entityType}`), item.source === 'automatic' && t('common:values.automatic')].filter(Boolean).join(' · ');
  const detail = item.metadata?.integration === 'dzevent' ? `${t('reminders:ui.eventStarts')} ${formatMoment(item.metadata.eventStartsAt)}` : item.message;
  return (
    <div className={cn('list-row items-start', group === 'now' && 'bg-selected/50')}>
      <Icon size={17} className={cn('mt-0.5 shrink-0', group === 'now' ? 'text-primary' : 'text-muted')} />
      <div className="min-w-0 flex-1">
        <p className={cn('break-words text-sm font-medium', resolved && 'text-muted')}>{item.title}</p>
        <p className="mt-0.5 text-xs text-muted"><span className={cn(group === 'now' && 'font-semibold text-primary')}>{formatMoment(item.nextTriggerAt)}</span>{source && ` · ${source}`}</p>
        {detail && <p className="mt-0.5 line-clamp-2 whitespace-pre-line text-xs text-muted">{detail}</p>}
        {item.metadata?.explanation && (
          <details className="mt-1 text-xs text-muted">
            <summary className="w-fit cursor-pointer hover:text-text">{t('reminders:ui.whyThisReminder')}</summary>
            <p className="mt-1 max-w-md whitespace-pre-line">{[item.metadata.explanation, item.metadata.lastDecision].filter(Boolean).join('\n')}</p>
          </details>
        )}
      </div>
      {['high', 'urgent'].includes(item.priority) && !resolved && <span className="max-sm:hidden"><StatusBadge tone={item.priority === 'urgent' ? 'danger' : 'warning'}>{item.priority}</StatusBadge></span>}
      {resolved && <StatusBadge tone={item.status === 'completed' ? 'success' : 'neutral'}>{item.status}</StatusBadge>}
      <div className="flex shrink-0 items-center gap-1">
        {!resolved && group === 'waiting' && <button type="button" className="btn-secondary btn-sm" disabled={busy} onClick={() => onAction(item, 'resume')}>{t('reminders:ui.resume')}</button>}
        {!resolved && group !== 'waiting' && (
          <>
            {financial && canOpen ? <button type="button" className="btn-secondary btn-sm" onClick={open}>{t('reminders:ui.openItem')}</button> : !financial && <button type="button" className="btn-secondary btn-sm" disabled={busy} onClick={() => onAction(item, 'complete')}>{t(item.entityType === 'goal' ? 'reminders:ui.reviewed' : 'telegram:actionDone')}</button>}
            <Menu label={`${t('reminders:ui.later')}: ${item.title}`} trigger={<Clock3 size={17} />} items={later().map(([key, until]) => ({ label: t(`reminders:panel.later.${key}`), onSelect: () => onAction(item, 'snooze', { until }) }))} />
          </>
        )}
        <Menu label={t('common:panel.actionsFor', { name: item.title })} items={[
          !event && { label: t('common:panel.edit'), icon: Pencil, onSelect: () => onEdit(item) },
          canOpen && !(financial && !resolved && group !== 'waiting') && { label: t(event ? 'reminders:ui.viewEvent' : 'reminders:ui.openItem'), icon: ExternalLink, onSelect: open },
          !resolved && group !== 'waiting' && { separator: 'block' },
          ...(!resolved && group !== 'waiting' ? ['waiting_for_info', 'waiting_for_someone', 'not_enough_time', 'other'].map((reason) => ({ label: t(`reminders:panel.block.${reason}`), icon: Ban, onSelect: () => onAction(item, 'block', { reason }) })) : []),
          !resolved && { separator: 'cancel' },
          !resolved && { label: t('reminders:panel.cancelReminder'), icon: X, danger: true, onSelect: () => onAction(item, 'cancel') },
        ]} />
      </div>
    </div>
  );
}

/** Shown when arriving from a task, bill, debt… to manage that item's reminders. */
function EntityPlan({ entityType, entityId, count, onChanged, onClear }) {
  const { t } = useTranslation();
  const { toast } = useApp();
  const [entity, setEntity] = useState(null);
  const [busy, setBusy] = useState(false);
  const base = `/reminders/entity/${entityType}/${entityId}`;
  useEffect(() => {
    api.get(`${base}/mode`).then((result) => setEntity(result.data)).catch((error) => toast(error.message, 'error'));
  }, [base, toast]);
  async function run(request, message) {
    setBusy(true);
    try {
      const result = await request();
      if (result.data?.mode) setEntity(result.data);
      await onChanged();
      toast(t(message));
    } catch (error) {
      toast(error.message, 'error');
    } finally {
      setBusy(false);
    }
  }
  if (!entity) return null;
  const task = entityType === 'task';
  return (
    <section className="panel mb-4 flex flex-wrap items-center justify-between gap-3 p-4">
      <div className="min-w-0">
        <h2 className="break-words text-sm font-semibold">{t('reminders:panel.planFor', { name: entity.title })}</h2>
        <p className="mt-0.5 text-xs text-muted">{displayValue(entityType)} · {t('reminders:panel.openCount', { number: formatNumber(count) })}</p>
        {task && <p className="mt-1 max-w-lg text-xs text-muted">{t('reminders:ui.taskDigestDeliveryIsManagedInTasksYouCanAddAManualReminderHere')}</p>}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <select aria-label={t('reminders:ui.reminderMode')} disabled={busy} className="field !w-auto" value={entity.mode} onChange={(event) => run(() => api.patch(`${base}/mode`, { mode: event.target.value }), 'reminders:ui.reminderModeUpdated')}>
          <option value="automatic">{t(task ? 'reminders:ui.taskDigest' : 'reminders:ui.automatic')}</option>
          <option value="custom">{t(task ? 'reminders:ui.manualOnly' : 'reminders:ui.custom')}</option>
          <option value="off">{t('reminders:ui.off')}</option>
        </select>
        {entity.mode === 'automatic' && !task && <button type="button" className="btn-secondary" disabled={busy} onClick={() => run(() => api.post(`${base}/regenerate`), 'reminders:ui.automaticDefaultsRestored')}>{t('reminders:ui.restoreDefaults')}</button>}
        <button type="button" className="btn-ghost" onClick={onClear}>{t('reminders:panel.showAll')}</button>
      </div>
    </section>
  );
}

export default function Reminders() {
  const { t } = useTranslation();
  const { toast } = useApp();
  const confirm = useConfirm();
  const [params, setParams] = useSearchParams();
  const entityType = features[params.get('entityType')] ? params.get('entityType') : null;
  const entityId = params.get('entityId');
  const link = entityType && entityId ? { entityType, entityId } : null;
  const [view, setView] = useState('open');
  const [form, setForm] = useState({ open: false, reminder: null });
  const [busy, setBusy] = useState(null);
  const { data, loading, error, reload } = useData(
    () => Promise.all(['open', 'history'].map((kind) => endpoints.list('reminders', { view: kind, limit: 100, ...(link || {}) }))).then(([open, history]) => ({ open: open.data, history: history.data })),
    `${entityType}:${entityId}`,
  );
  useTaskRefresh(reload);
  const { open = [], history = [] } = data || {};
  const now = Date.now();
  const groups = Object.fromEntries(groupNames.map((name) => [name, []]));
  for (const item of open) groups[groupOf(item, now)].push(item);
  groups.now.sort((a, b) => priorities.indexOf(a.priority) - priorities.indexOf(b.priority));
  async function action(item, kind, body) {
    if (kind === 'cancel' && !(await confirm({ title: t('reminders:panel.cancelReminder'), message: item.title, action: t('reminders:panel.cancelReminder') }))) return;
    setBusy(item._id);
    try {
      if (kind === 'cancel') await endpoints.remove('reminders', item._id);
      else await api.post(`/reminders/${item._id}/${kind}`, body || {});
      toast(t('reminders:ui.reminderUpdated'));
      await reload();
    } catch (failure) {
      toast(failure.message, 'error');
    } finally {
      setBusy(null);
    }
  }
  const create = () => setForm({ open: true, reminder: null });
  const close = () => setForm((current) => ({ ...current, open: false }));
  const row = (group) => (item) => <ReminderRow key={item._id} item={item} group={group} busy={busy === item._id} onAction={action} onEdit={(reminder) => setForm({ open: true, reminder })} />;
  return (
    <>
      <PageHeader title={t('reminders:title')} actions={<button type="button" className="btn-primary" onClick={create}><Plus size={16} />{t('reminders:ui.newReminder')}</button>} />
      {link && <EntityPlan key={`${entityType}:${entityId}`} {...link} count={open.length} onChanged={reload} onClear={() => setParams({})} />}
      <section className="panel">
        <div className="border-b border-border p-2"><Tabs label={t('reminders:title')} value={view} onChange={setView} options={[['open', t('reminders:panel.open')], ['history', t('reminders:panel.history')]]} /></div>
        {loading ? <SkeletonRows /> : error && !data ? (
          <ErrorState icon={Bell} title={t('reminders:panel.unavailable')} error={error} onRetry={reload} />
        ) : view === 'history' ? (
          history.length ? history.map(row('history')) : <EmptyState icon={CheckCheck} title={t('reminders:panel.noHistory')} />
        ) : !open.length ? (
          <EmptyState icon={Bell} title={t('reminders:ui.noRemindersYet')} description={t('reminders:ui.createAStandaloneReminderOrAddADatedTask')} />
        ) : (
          groupNames.filter((name) => groups[name].length).map((name) => (
            <section key={name}>
              <h2 className="border-b border-border bg-surface-alt px-4 py-1.5 text-xs font-semibold text-muted">{t(`reminders:panel.groups.${name}`)}</h2>
              {groups[name].map(row(name))}
            </section>
          ))
        )}
      </section>
      <Modal open={form.open} onClose={close} title={t(form.reminder ? 'reminders:panel.editReminder' : 'reminders:ui.newReminder')}>
        {form.open && <ReminderForm key={form.reminder?._id || 'new'} reminder={form.reminder} initialLink={link} onCancel={close} onDone={() => { close(); reload(); }} />}
      </Modal>
    </>
  );
}
