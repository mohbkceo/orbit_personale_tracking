import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc.js';
import timezone from 'dayjs/plugin/timezone.js';
import customParseFormat from 'dayjs/plugin/customParseFormat.js';
import { endpoints } from '../../api/client.js';
import { useApp } from '../../context/useApp.js';
import { useCapabilities } from '../../context/CapabilitiesContext.js';
import { Disclosure, ModalActions, SwitchRow } from '../ui.jsx';

dayjs.extend(utc);
dayjs.extend(timezone);
dayjs.extend(customParseFormat);

const resources = { task: 'tasks', debt: 'debts', bill: 'bills', subscription: 'subscriptions', goal: 'goals' };

export function ReminderForm({ reminder, initialLink, onDone, onCancel }) {
  const { t, i18n } = useTranslation();
  const { toast, settings } = useApp();
  const { allowed } = useCapabilities();
  const zone = settings.timezone || 'Africa/Algiers';
  const [form, setForm] = useState(() => {
    const local = reminder ? dayjs(reminder.nextTriggerAt).tz(zone) : dayjs().tz(zone).add(1, 'hour');
    const recurrence = reminder?.trigger?.recurrence;
    return {
      title: reminder?.title || '',
      message: reminder?.message || '',
      date: local.format('YYYY-MM-DD'),
      time: local.format('HH:mm'),
      repeat: recurrence?.frequency || 'never',
      recurrenceInterval: recurrence?.interval || 1,
      recurrenceDaysOfWeek: recurrence?.daysOfWeek || [],
      recurrenceDayOfMonth: recurrence?.dayOfMonth || local.date(),
      recurrenceEndDate: recurrence?.endDate ? dayjs(recurrence.endDate).tz(zone).format('YYYY-MM-DD') : '',
      priority: reminder?.priority || 'medium',
      entityType: reminder?.entityType || initialLink?.entityType || 'custom',
      entityId: reminder?.entityId || initialLink?.entityId || '',
      requireAcknowledgement: reminder?.requireAcknowledgement || false,
      followUpEnabled: reminder?.followUp?.enabled || false,
      followUpDelay: reminder?.followUp?.delayMinutes || 1440,
      followUpMax: reminder?.followUp?.maxCount || 1,
      deliveryChannels: reminder?.deliveryChannels || ['telegram', 'web'],
    };
  });
  const [entities, setEntities] = useState([]);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (form.entityType === 'custom') return;
    endpoints
      .list(resources[form.entityType], { limit: 100 })
      .then((result) => setEntities(result.data || []))
      .catch((error) => toast(error.message, 'error'));
  }, [form.entityType, toast]);
  const set = (key) => (event) => setForm((value) => ({ ...value, [key]: event.target.type === 'checkbox' ? event.target.checked : event.target.value }));
  const repeats = form.repeat !== 'never';

  function recurrence(startDate) {
    return {
      frequency: form.repeat,
      interval: Number(form.recurrenceInterval),
      startDate,
      ...(form.repeat === 'weekly' && form.recurrenceDaysOfWeek.length ? { daysOfWeek: form.recurrenceDaysOfWeek } : {}),
      ...(form.repeat === 'monthly' ? { dayOfMonth: Number(form.recurrenceDayOfMonth) } : {}),
      ...(form.recurrenceEndDate ? { endDate: dayjs.tz(`${form.recurrenceEndDate} 23:59`, 'YYYY-MM-DD HH:mm', zone).toDate() } : {}),
    };
  }
  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    try {
      const local = dayjs.tz(`${form.date} ${form.time}`, 'YYYY-MM-DD HH:mm', zone);
      // Clock changes skip some local times.
      if (local.format('YYYY-MM-DD HH:mm') !== `${form.date} ${form.time}`) throw new Error(t('reminders:panel.invalidTime'));
      const when = local.toDate();
      const payload = {
        title: form.title,
        message: form.message,
        entityType: form.entityType,
        entityId: form.entityType === 'custom' ? null : form.entityId,
        priority: form.priority,
        requireAcknowledgement: form.requireAcknowledgement,
        followUp: { enabled: !repeats && form.followUpEnabled, delayMinutes: Number(form.followUpDelay), maxCount: Number(form.followUpMax) },
        deliveryChannels: form.deliveryChannels,
        trigger: { type: repeats ? 'recurring' : 'datetime', at: when, timezone: zone, ...(repeats ? { recurrence: recurrence(when) } : {}) },
        nextTriggerAt: when,
      };
      if (reminder) await endpoints.update('reminders', reminder._id, payload);
      else await endpoints.create('reminders', payload);
      toast(t(reminder ? 'reminders:ui.reminderUpdated' : 'reminders:ui.reminderCreated'));
      onDone();
    } catch (error) {
      toast(error.message, 'error');
      setBusy(false);
    }
  }
  // 7 January 2024 was a Sunday, matching the stored 0-6 week.
  const weekday = (index) => new Intl.DateTimeFormat(i18n.resolvedLanguage === 'ar' ? 'ar-DZ' : 'en-DZ', { weekday: 'short', timeZone: 'UTC' }).format(new Date(Date.UTC(2024, 0, 7 + index)));
  const toggleDay = (index) => setForm((value) => ({ ...value, recurrenceDaysOfWeek: value.recurrenceDaysOfWeek.includes(index) ? value.recurrenceDaysOfWeek.filter((entry) => entry !== index) : [...value.recurrenceDaysOfWeek, index] }));
  const linkable = Object.keys(resources).filter((key) => key === form.entityType || allowed(resources[key]));
  return (
    <form onSubmit={submit} className="space-y-4">
      <label className="block">
        <span className="label">{t('reminders:ui.whatShouldIRemindYouAbout')}</span>
        <input required autoFocus maxLength={180} className="field" value={form.title} onChange={set('title')} />
      </label>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <label>
          <span className="label">{t('reminders:ui.date')}</span>
          <input required type="date" className="field" value={form.date} onChange={set('date')} />
        </label>
        <label>
          <span className="label">{t('reminders:panel.time')}</span>
          <input required type="time" className="field" value={form.time} onChange={set('time')} />
        </label>
        <label className="max-sm:col-span-2">
          <span className="label">{t('reminders:ui.repeat')}</span>
          <select className="field" value={form.repeat} onChange={set('repeat')}>
            {['never', 'daily', 'weekly', 'monthly', 'yearly'].map((key) => <option key={key} value={key}>{t(`tasks:ui.${key}`)}</option>)}
          </select>
        </label>
      </div>
      {form.repeat === 'weekly' && (
        <fieldset>
          <legend className="label">{t('reminders:ui.daysOfWeek')}</legend>
          <div className="flex flex-wrap gap-1.5">
            {[0, 1, 2, 3, 4, 5, 6].map((index) => (
              <button key={index} type="button" className="choice !px-2.5" aria-pressed={form.recurrenceDaysOfWeek.includes(index)} onClick={() => toggleDay(index)}>{weekday(index)}</button>
            ))}
          </div>
        </fieldset>
      )}
      <Disclosure label={t('goals:unified.moreOptions')} defaultOpen={Boolean(initialLink)}>
        <div className="grid grid-cols-2 gap-3">
          <label>
            <span className="label">{t('reminders:ui.linkedTo')}</span>
            <select className="field" value={form.entityType} onChange={(event) => setForm((value) => ({ ...value, entityType: event.target.value, entityId: '' }))}>
              <option value="custom">{t('reminders:ui.nothing')}</option>
              {linkable.map((key) => <option key={key} value={key}>{t(`common:values.${key}`)}</option>)}
            </select>
          </label>
          <label>
            <span className="label">{t('reminders:ui.priority')}</span>
            <select className="field" value={form.priority} onChange={set('priority')}>
              {['low', 'medium', 'high', 'urgent'].map((key) => <option key={key} value={key}>{t(`common:values.${key}`)}</option>)}
            </select>
          </label>
        </div>
        {form.entityType !== 'custom' && (
          <label className="block">
            <span className="label">{t('reminders:ui.item')}</span>
            <select required className="field" value={form.entityId} onChange={set('entityId')}>
              <option value="">{t('reminders:ui.chooseItem')}</option>
              {entities.map((item) => <option key={item._id} value={item._id}>{item.title || item.name || item.personName}</option>)}
            </select>
          </label>
        )}
        <label className="block">
          <span className="label">{t('reminders:ui.context')}</span>
          <textarea className="field" rows="2" maxLength={2000} value={form.message} onChange={set('message')} />
        </label>
        {repeats && (
          <div className="grid grid-cols-2 gap-3">
            <label>
              <span className="label">{t('reminders:ui.repeatEvery')}</span>
              <input className="field" type="number" min="1" max="365" value={form.recurrenceInterval} onChange={set('recurrenceInterval')} />
            </label>
            <label>
              <span className="label">{t('reminders:ui.lastDateOptional')}</span>
              <input className="field" type="date" value={form.recurrenceEndDate} onChange={set('recurrenceEndDate')} />
            </label>
            {form.repeat === 'monthly' && (
              <label>
                <span className="label">{t('reminders:ui.dayOfMonth')}</span>
                <input className="field" type="number" min="1" max="31" value={form.recurrenceDayOfMonth} onChange={set('recurrenceDayOfMonth')} />
              </label>
            )}
          </div>
        )}
        <div>
          <SwitchRow label={t('reminders:ui.telegramDelivery')} checked={form.deliveryChannels.includes('telegram')} onChange={(event) => setForm((value) => ({ ...value, deliveryChannels: event.target.checked ? ['telegram', 'web'] : ['web'] }))} />
          <SwitchRow label={t('reminders:ui.requireAcknowledgement')} checked={form.requireAcknowledgement} onChange={set('requireAcknowledgement')} />
          {!repeats && <SwitchRow label={t('reminders:ui.followUpIfStillOpen')} checked={form.followUpEnabled} onChange={set('followUpEnabled')} />}
        </div>
        {!repeats && form.followUpEnabled && (
          <div className="grid grid-cols-2 gap-3">
            <label>
              <span className="label">{t('reminders:ui.afterMinutes')}</span>
              <input className="field" type="number" min="30" max="10080" value={form.followUpDelay} onChange={set('followUpDelay')} />
            </label>
            <label>
              <span className="label">{t('reminders:ui.maximumFollowUps')}</span>
              <input className="field" type="number" min="0" max="3" value={form.followUpMax} onChange={set('followUpMax')} />
            </label>
          </div>
        )}
        <p className="text-xs text-muted">{t('reminders:panel.timezone', { zone })}</p>
      </Disclosure>
      <ModalActions>
        <button type="button" className="btn-secondary" onClick={onCancel}>{t('cancel')}</button>
        <button className="btn-primary" disabled={busy || !form.title.trim()}>{t(busy ? 'common:saving' : reminder ? 'reminders:ui.saveReminder' : 'reminders:ui.createReminder')}</button>
      </ModalActions>
    </form>
  );
}
