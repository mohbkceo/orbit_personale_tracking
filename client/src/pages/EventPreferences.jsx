import { useTranslation } from 'react-i18next';
import { useState } from 'react';
import { CalendarX2, X } from 'lucide-react';
import { api } from '../api/client.js';
import { useApp } from '../context/useApp.js';
import { useData } from '../hooks/useData.js';
import { Card, ErrorState, SkeletonRows, SwitchRow } from '../components/ui.jsx';
import { NotificationOptions } from '../components/events/EventNotifications.jsx';
import { eventControls, eventLabel, notificationPayload, notificationSettings, prettySlug } from '../components/events/eventModel.js';
import { displayValue } from '../utils/format.js';

const interests = { wilayas: 'wilaya', categories: 'category', types: 'type', formats: 'format' };

/** Pick from names people recognise; the stored identifiers never show. */
function InterestPicker({ name, selected, options, onChange }) {
  const { t, i18n } = useTranslation();
  const labelOf = (slug) => {
    if (name === 'formats') return displayValue(slug);
    const option = options.find((entry) => entry.slug === slug);
    return option ? eventLabel(option, i18n.resolvedLanguage) : prettySlug(slug);
  };
  const available = options.filter((option) => !selected.includes(option.slug));
  return (
    <div>
      <span className="label">{t(`events:panel.filters.${interests[name]}`)}</span>
      <select className="field" aria-label={t(`events:panel.filters.${interests[name]}`)} disabled={!available.length} value="" onChange={(event) => onChange([...selected, event.target.value])}>
        <option value="" disabled>{t(selected.length ? 'events:panel.addAnother' : `events:panel.filters.${interests[name]}All`)}</option>
        {available.map((option) => <option key={option.slug} value={option.slug}>{labelOf(option.slug)}</option>)}
      </select>
      {selected.length > 0 && (
        <ul className="mt-2 flex flex-wrap gap-1.5">
          {selected.map((slug) => (
            <li key={slug} className="inline-flex items-center gap-1 rounded-md bg-surface-alt py-1 pe-1 ps-2.5 text-xs font-medium">
              {labelOf(slug)}
              <button type="button" className="grid h-6 w-6 place-items-center rounded hover:bg-hover" aria-label={t('events:panel.removeInterest', { name: labelOf(slug) })} onClick={() => onChange(selected.filter((value) => value !== slug))}><X size={13} /></button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default function EventPreferences() {
  const { t } = useTranslation();
  const { data, loading, error, reload } = useData(() => Promise.all([api.get('/events/preferences'), api.get('/events/filters').catch(() => ({ data: {} }))]).then(([preferences, options]) => ({ ...preferences.data, options: options.data || {} })), 'event-preferences');
  if (loading) return <div className="panel"><SkeletonRows rows={4} /></div>;
  if (error || !data) return <div className="panel"><ErrorState icon={CalendarX2} title={t('events:panel.unavailable')} error={error} onRetry={reload} /></div>;
  return <PreferencesForm data={data} onSaved={reload} />;
}

function PreferencesForm({ data, onSaved }) {
  const { t } = useTranslation();
  const { toast } = useApp();
  const { admin } = data.effective;
  const controls = admin.userControls;
  const can = eventControls(admin);
  const [busy, setBusy] = useState(false);
  const read = () => ({
    discovery: data.effective.discoveryEnabled,
    notifications: notificationSettings(null, data.effective),
    ...Object.fromEntries(Object.keys(interests).map((key) => [key, data.overrides[key] || []])),
  });
  const [initial, setInitial] = useState(read);
  const [form, setForm] = useState(initial);
  const set = (key) => (value) => setForm((current) => ({ ...current, [key]: value }));
  const canDiscover = admin.discovery.enabled && controls.discoveryToggle;
  const editableInterests = controls.interests ? Object.keys(interests).filter((key) => controls[key]) : [];
  const changed = (key) => JSON.stringify(form[key]) !== JSON.stringify(initial[key]);
  // Send only what changed, and only what the administrator lets people change.
  const payload = {
    ...(canDiscover && changed('discovery') ? { discoveryEnabled: form.discovery } : {}),
    ...Object.fromEntries(editableInterests.filter(changed).map((key) => [key, form[key]])),
    ...notificationPayload(form.notifications, initial.notifications, can),
  };
  async function save(event) {
    event.preventDefault();
    setBusy(true);
    try {
      await api.patch('/events/preferences', payload);
      setInitial(form);
      toast(t('events:panel.preferencesSaved'));
      onSaved();
    } catch (failure) {
      toast(failure.message, 'error');
    } finally {
      setBusy(false);
    }
  }
  if (!canDiscover && !can.customize) return <Card title={t('events:title')}><p className="pt-1 text-sm text-muted">{t('events:panel.managed')}</p></Card>;
  return (
    <form onSubmit={save} className="space-y-4">
      {can.customize && (
        <Card title={t('events:panel.defaultNotifications')} description={t('events:panel.defaultNotificationsHelp')}>
          <div className="space-y-5 pt-3"><NotificationOptions admin={admin} can={can} value={form.notifications} onChange={set('notifications')} /></div>
        </Card>
      )}
      {canDiscover && (
        <Card title={t('events:panel.suggestions')} description={t('events:ui.discoverySuggestsEventsOnlyEventsYouFollowCreateScheduledEventRe')}>
          <SwitchRow label={t('events:ui.discoveryNotifications')} checked={form.discovery} onChange={(event) => set('discovery')(event.target.checked)} />
          {form.discovery && editableInterests.length > 0 && (
            <div className="grid gap-4 border-t border-border pt-4 sm:grid-cols-2">{editableInterests.map((key) => <InterestPicker key={key} name={key} selected={form[key]} options={data.options[key] || []} onChange={set(key)} />)}</div>
          )}
        </Card>
      )}
      <button className="btn-primary" disabled={busy || !Object.keys(payload).length}>{t(busy ? 'common:saving' : 'events:ui.saveEventPreferences')}</button>
    </form>
  );
}
