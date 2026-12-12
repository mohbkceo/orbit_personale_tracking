import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Send } from 'lucide-react';
import { useTelegram } from '../../context/TelegramContext.js';
import { formatNumber } from '../../utils/format.js';
import { Banner, Disclosure, Modal, ModalActions } from '../ui.jsx';
import { changeFields, leadTime, notificationPayload, notificationSettings, offsetChoices } from './eventModel.js';

const channelNames = { telegram: 'events:panel.channels.telegram', web: 'events:panel.channels.web' };
const toggled = (list, value) => list.includes(value) ? list.filter((entry) => entry !== value) : [...list, value];

/** Timing, channels, change alerts and quiet hours, limited to what the administrator allows. */
export function NotificationOptions({ admin, can, value, onChange }) {
  const { t } = useTranslation();
  const limit = admin?.reminders?.maxPerEvent || 10;
  const channels = ['telegram', 'web'].filter((channel) => admin?.delivery?.[channel]);
  const fields = changeFields.filter((key) => admin?.changes?.[key]);
  const set = (key, next) => onChange({ ...value, [key]: next });
  return (
    <>
      {can.timing && (
        <fieldset>
          <legend className="label">{t('events:panel.remindMe')}</legend>
          <div className="flex flex-wrap gap-2">
            {offsetChoices(admin, value.offsets).map((offset) => {
              const selected = value.offsets.includes(offset);
              // At least one, at most the platform limit.
              const locked = selected ? value.offsets.length === 1 : value.offsets.length >= limit;
              return <button key={offset} type="button" className="choice disabled:cursor-not-allowed disabled:opacity-60" aria-pressed={selected} disabled={locked} onClick={() => set('offsets', toggled(value.offsets, offset).sort((a, b) => b - a))}>{leadTime(offset, t)}</button>;
            })}
          </div>
          <p className="mt-1.5 text-xs text-muted">{t('events:panel.maxTimes', { number: formatNumber(limit) })}</p>
        </fieldset>
      )}
      {can.channels && channels.length > 1 && (
        <fieldset>
          <legend className="label">{t('events:panel.sendTo')}</legend>
          <div className="flex flex-wrap gap-2">
            {channels.map((channel) => (
              <label key={channel} className="choice"><input type="checkbox" checked={value.channels.includes(channel)} disabled={value.channels.length === 1 && value.channels[0] === channel} onChange={() => set('channels', toggled(value.channels, channel))} />{t(channelNames[channel])}</label>
            ))}
          </div>
        </fieldset>
      )}
      {can.changes && fields.length > 0 && (
        <fieldset>
          <legend className="label">{t('events:panel.alertOnChange')}</legend>
          <div className="grid gap-x-4 gap-y-2.5 sm:grid-cols-2">
            {fields.map((key) => <label key={key} className="flex items-center gap-2.5 text-sm"><input type="checkbox" checked={value.changeAlerts[key] ?? true} onChange={(event) => set('changeAlerts', { ...value.changeAlerts, [key]: event.target.checked })} />{t(`events:panel.changes.${key}`)}</label>)}
          </div>
        </fieldset>
      )}
      {can.quiet && (
        <label className="block">
          <span className="label">{t('events:panel.duringQuietHours')}</span>
          <select className="field" value={value.quietPolicy} onChange={(event) => set('quietPolicy', event.target.value)}>
            {['move_earlier', 'deliver_exact', 'skip'].map((policy) => <option key={policy} value={policy}>{t(`events:panel.quiet.${policy}`)}</option>)}
          </select>
        </label>
      )}
    </>
  );
}

/**
 * Shows exactly what will be sent before anything is switched on.
 * Confirming with the defaults takes one click; options stay folded until asked for.
 */
export function NotifyDialog({ request, ...props }) {
  // Each request starts from its own saved choices.
  return request ? <NotifyContent key={request.id} request={request} {...props} /> : null;
}
function NotifyContent({ request, effective, can, busy, error, onClose, onSubmit }) {
  const { t } = useTranslation();
  const telegram = useTelegram();
  const [initial] = useState(() => notificationSettings(request.subscription, effective));
  const [value, setValue] = useState(initial);
  const needsTelegram = value.channels.includes('telegram') && telegram?.status && !telegram.status.connected;
  const payload = notificationPayload(value, initial, can);
  const unchanged = request.edit && !Object.keys(payload).length;
  return (
    <Modal open={request.open} onClose={busy ? () => {} : onClose} label={t('events:ui.eventNotifications')} title={t(request.edit ? 'events:panel.customizeNotifications' : 'events:panel.getNotified')} description={request.item.title}>
        <form className="space-y-5" onSubmit={(event) => { event.preventDefault(); onSubmit(payload); }}>
          {!request.edit && (
            <dl className="space-y-3 text-sm">
              <div>
                <dt className="text-xs text-muted">{t('events:ui.youllBeReminded')}</dt>
                <dd><ul className="mt-1 space-y-0.5 font-medium">{value.offsets.map((offset) => <li key={offset}>✓ {leadTime(offset, t)}</li>)}</ul></dd>
              </div>
              <div><dt className="text-xs text-muted">{t('events:panel.sentVia')}</dt><dd className="mt-1 font-medium">{value.channels.map((channel) => channelNames[channel] ? t(channelNames[channel]) : channel).join(' · ') || t('events:ui.none')}</dd></div>
            </dl>
          )}
          {needsTelegram && <Banner tone="warning" icon={Send} action={<button type="button" className="btn-link shrink-0" onClick={() => telegram.setOpen(true)}>{t('settings:ui.connectTelegram')}</button>}>{t('events:panel.telegramNeeded')}</Banner>}
          {can.customize && (request.edit
            ? <NotificationOptions admin={effective?.admin} can={can} value={value} onChange={setValue} />
            : <Disclosure label={t('events:panel.customizeNotifications')}><NotificationOptions admin={effective?.admin} can={can} value={value} onChange={setValue} /></Disclosure>)}
          {error && <Banner tone="danger">{error}</Banner>}
          <ModalActions>
            <button type="button" className="btn-secondary" disabled={busy} onClick={onClose}>{t('common:cancel')}</button>
            <button className="btn-primary" disabled={busy || unchanged || !value.offsets.length || !value.channels.length}>{t(busy ? 'common:saving' : request.edit ? 'events:ui.saveNotifications' : 'events:ui.enableNotifications')}</button>
          </ModalActions>
        </form>
    </Modal>
  );
}
