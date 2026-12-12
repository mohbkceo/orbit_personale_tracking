import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Bell, CalendarDays, Download, Globe2, Palette, Send, ShieldCheck, TriangleAlert, UserRound } from 'lucide-react';
import { api, endpoints } from '../api/client.js';
import { useApp } from '../context/useApp.js';
import { useAuth } from '../context/useAuth.js';
import { useCapabilities } from '../context/CapabilitiesContext.js';
import { useTelegram } from '../context/TelegramContext.js';
import { Banner, Card, Disclosure, ErrorState, PageHeader, SkeletonPage, StatusBadge, SwitchRow } from '../components/ui.jsx';
import { AppearancePicker } from '../appearance/AppearancePicker.jsx';
import { normalizeAppearance } from '../appearance/themes.js';
import { LanguageSelector } from '../i18n/LanguageSelector.jsx';
import { cn, displayValue, formatDate, formatDateTime, formatNumber } from '../utils/format.js';
import EventPreferences from './EventPreferences.jsx';

const tabs = [
  ['general', Globe2],
  ['appearance', Palette],
  ['reminders', Bell],
  ['telegram', Send],
  ['events', CalendarDays, 'events'],
  ['account', UserRound],
];
// The part of the settings document this page edits and saves together.
const editable = ['name', 'timezone', 'defaultCurrency', 'dateFormat', 'weekStartsOn', 'appearance', 'expenseCategories', 'incomeCategories', 'telegram', 'reminders'];
const pick = (form) => Object.fromEntries(editable.map((key) => [key, form[key]]));
const timezones = () => { try { return Intl.supportedValuesOf('timeZone'); } catch { return []; } };

function TimeRange({ label, start, end, onStart, onEnd, disabled }) {
  const { t } = useTranslation();
  return (
    <fieldset disabled={disabled}>
      <legend className="label">{label}</legend>
      <div className="flex items-center gap-2">
        <input className="field" type="time" aria-label={`${label}: ${t('settings:ui.activeFrom')}`} value={start} onChange={onStart} />
        <span aria-hidden="true" className="text-muted">–</span>
        <input className="field" type="time" aria-label={`${label}: ${t('settings:ui.activeUntil')}`} value={end} onChange={onEnd} />
      </div>
    </fieldset>
  );
}

function General({ form, set }) {
  const { t } = useTranslation();
  const zones = useMemo(timezones, []);
  return (
    <>
      <Card title={t('language')} description={t('settings:languageHelp')}><div className="pt-2"><LanguageSelector /></div></Card>
      <Card title={t('settings:generalPreferences')} description={t('settings:generalDescription')}>
        <div className="grid gap-4 pt-2 sm:grid-cols-2">
          <label><span className="label">{t('settings:workspaceName')}</span><input className="field" maxLength={100} value={form.name || ''} onChange={set('name')} /></label>
          <label><span className="label">{t('timezone')}</span><input className="field" list="timezones" value={form.timezone || ''} onChange={set('timezone')} /><datalist id="timezones">{zones.map((zone) => <option key={zone} value={zone} />)}</datalist></label>
          <label><span className="label">{t('defaultCurrency')}</span><input minLength="3" maxLength="3" className="field uppercase" value={form.defaultCurrency || ''} onChange={set('defaultCurrency')} /></label>
          <label><span className="label">{t('dateFormat')}</span><select className="field" value={form.dateFormat || 'DD MMM YYYY'} onChange={set('dateFormat')}><option value="DD MMM YYYY">{t('settings:ui.ddMmmYyyy')}</option><option value="MM/DD/YYYY">{t('settings:ui.mmDdYyyy')}</option><option value="YYYY-MM-DD">{t('settings:ui.yyyyMmDd')}</option></select></label>
        </div>
      </Card>
    </>
  );
}

function ReminderSettings({ form, onReminder }) {
  const { t } = useTranslation();
  const reminders = form.reminders || {};
  const enabled = reminders.enabled ?? true;
  return (
    <>
      <Card title={t('settings:reminders')} description={t('settings:ui.chooseWhetherScheduledRemindersAndTaskDigestsAreSent')}>
        <div className="divide-y divide-border pt-1">
          <SwitchRow label={t('settings:ui.remindersEnabled')} checked={enabled} onChange={onReminder('enabled')} />
          <SwitchRow label={t('settings:ui.automaticReminders')} disabled={!enabled} checked={reminders.automaticEnabled ?? true} onChange={onReminder('automaticEnabled')} />
          <SwitchRow label={t('settings:panel.deliverTelegram')} disabled={!enabled} checked={reminders.deliveryChannels?.telegram ?? true} onChange={onReminder('telegram', 'deliveryChannels')} />
          <SwitchRow label={t('settings:panel.deliverWeb')} disabled={!enabled} checked={reminders.deliveryChannels?.web ?? true} onChange={onReminder('web', 'deliveryChannels')} />
        </div>
      </Card>
      <Card title={t('settings:ui.activeAndQuietHours')} description={t('common:dynamic.scheduledIn', { time: form.timezone })}>
        <div className="space-y-3 pt-2">
          <TimeRange label={t('settings:panel.activeHours')} start={reminders.activeHours?.start || '08:00'} end={reminders.activeHours?.end || '22:00'} onStart={onReminder('start', 'activeHours')} onEnd={onReminder('end', 'activeHours')} />
          <SwitchRow label={t('settings:ui.quietHoursEnabled')} checked={reminders.quietHours?.enabled ?? true} onChange={onReminder('enabled', 'quietHours')} />
          {(reminders.quietHours?.enabled ?? true) && <TimeRange label={t('settings:panel.quietHours')} start={reminders.quietHours?.start || '22:00'} end={reminders.quietHours?.end || '08:00'} onStart={onReminder('start', 'quietHours')} onEnd={onReminder('end', 'quietHours')} />}
        </div>
      </Card>
      <div className="panel p-4">
        <Disclosure label={t('settings:panel.advancedReminders')}>
          <SwitchRow label={t('settings:ui.incompleteFollowUps')} description={t('settings:ui.keepIncompleteCuesUsefulWithoutRepeatedNoise')} checked={reminders.incompleteFollowUpsEnabled ?? true} onChange={onReminder('incompleteFollowUpsEnabled')} />
          <div className="grid gap-4 sm:grid-cols-2">
            <label><span className="label">{t('settings:ui.maximumAutomaticFollowUps')}</span><input className="field" type="number" min="0" max="5" value={reminders.maxAutomaticFollowUps ?? 2} onChange={onReminder('maxAutomaticFollowUps')} /></label>
            <label><span className="label">{t('settings:ui.minimumSpacingMinutes')}</span><input className="field" type="number" min="0" max="1440" value={reminders.minimumReminderSpacingMinutes ?? 120} onChange={onReminder('minimumReminderSpacingMinutes')} /></label>
          </div>
          <fieldset>
            <legend className="text-sm font-semibold">{t('settings:ui.defaultEntityBehavior')}</legend>
            <p className="mb-3 mt-0.5 text-xs text-muted">{t('settings:ui.existingItemsMayHaveTheirOwnReminderMode')}</p>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {['task', 'debt', 'bill', 'subscription', 'goal'].map((type) => (
                <label key={type}><span className="label">{displayValue(type)}</span><select className="field" value={reminders.defaultEntityModes?.[type] || 'automatic'} onChange={onReminder(type, 'defaultEntityModes')}>{['automatic', 'custom', 'off'].map((mode) => <option key={mode} value={mode}>{displayValue(mode)}</option>)}</select></label>
              ))}
            </div>
          </fieldset>
        </Disclosure>
      </div>
    </>
  );
}

function TelegramSettings({ form, accounts, onTelegram }) {
  const { t } = useTranslation();
  const { toast } = useApp();
  const { status, setOpen } = useTelegram();
  const [promotional, setPromotional] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => { api.get('/message-preferences').then((result) => setPromotional(result.data.promotionalTelegram)).catch(() => {}); }, []);
  async function savePromotional(event) {
    const next = event.target.checked;
    setBusy(true);
    try { setPromotional((await api.put('/message-preferences', { promotionalTelegram: next })).data.promotionalTelegram); }
    catch (error) { toast(error.message, 'error'); }
    finally { setBusy(false); }
  }
  const telegram = form.telegram || {};
  return (
    <>
      <section className="panel flex flex-wrap items-center justify-between gap-3 p-4">
        <div className="min-w-0">
          <h2 className="card-title flex items-center gap-2">{t('settings:telegram')}<StatusBadge tone={status?.connected ? 'success' : 'neutral'}>{t(status?.connected ? 'common:connected' : 'common:notConnected')}</StatusBadge></h2>
          <p className="mt-1 text-xs text-muted">{status?.connected ? <><bdi dir="ltr">@{status.telegramUsername || t('settings:ui.telegramUser')}</bdi> · {t('settings:ui.linked2')} {formatDate(status.linkedAt)}</> : t('settings:ui.sendOrdinaryMessagesToOrbitFromTelegram')}</p>
        </div>
        <button type="button" className={status?.connected ? 'btn-secondary' : 'btn-primary'} onClick={() => setOpen(true)}>{t(status?.connected ? 'settings:ui.manageConnection' : 'settings:ui.connectTelegram')}</button>
      </section>
      <Card title={t('settings:panel.telegramAccounts')} description={t('settings:panel.telegramAccountsHelp')}>
        <div className="grid gap-4 pt-2 sm:grid-cols-2">
          {[['defaultExpenseAccount', 'settings:ui.defaultExpenseAccount'], ['defaultIncomeAccount', 'settings:ui.defaultIncomeAccount']].map(([key, label]) => (
            <label key={key}><span className="label">{t(label)}</span><select className="field" value={telegram[key] || ''} onChange={onTelegram(key)}><option value="">{t('settings:ui.chooseAccount')}</option>{accounts.map((account) => <option key={account._id} value={account._id}>{account.name}</option>)}</select></label>
          ))}
        </div>
      </Card>
      {status?.connected && (!telegram.defaultExpenseAccount || !telegram.defaultIncomeAccount) && (
        <Banner tone="warning" icon={TriangleAlert}>
          {!telegram.defaultExpenseAccount && <p>{t('settings:ui.chooseADefaultExpenseAccountForTelegramExpensesAndOutgoingDebtPa')}</p>}
          {!telegram.defaultIncomeAccount && <p>{t('settings:ui.chooseADefaultIncomeAccountForTelegramSalesIncomeAndIncomingDebt')}</p>}
        </Banner>
      )}
      <Card title={t('settings:ui.scheduledSummaries')} description={t('settings:ui.sentInYourConfiguredTimezone')}>
        <div className="divide-y divide-border pt-1">
          {[['morningSummaryEnabled', 'morningSummaryTime', 'settings:panel.morningSummary'], ['dailySummaryEnabled', 'dailySummaryTime', 'settings:panel.dailyWrapUp']].map(([enabled, time, label]) => (
            <div key={enabled} className="flex min-h-14 flex-wrap items-center gap-x-4">
              <div className="flex-1"><SwitchRow label={t(label)} checked={Boolean(telegram[enabled])} onChange={onTelegram(enabled)} /></div>
              {telegram[enabled] && <input type="time" aria-label={t(label)} className="field !w-32" value={telegram[time] || ''} onChange={onTelegram(time)} />}
            </div>
          ))}
        </div>
      </Card>
      <Card title={t('settings:promotionalTelegramTitle')} description={t('settings:promotionalTelegramDescription')}><SwitchRow label={t('settings:promotionalTelegramConsent')} checked={promotional} disabled={busy} onChange={savePromotional} /></Card>
      <div className="panel p-4">
        <Disclosure label={t('settings:ui.quickSyntax')}>
          <div className="space-y-2 text-sm text-muted">
            <p>{t('settings:ui.tTaskDinIncomingDebtDoutOutgoingDebtSSaleEExpenseIIncome')}</p>
            <p className="font-mono text-xs leading-6" dir="auto">{t('settings:ui.tCallSupplierTomorrow')}<br />{t('settings:ui.dinAhmed5000')}<br />{t('settings:ui.s12500StandX3')}</p>
          </div>
        </Disclosure>
      </div>
    </>
  );
}

function AccountSettings() {
  const { t } = useTranslation();
  const { toast } = useApp();
  const { user, access, refresh, logout } = useAuth();
  const { allowed } = useCapabilities();
  const [busy, setBusy] = useState(false);
  const subscription = access?.subscription;
  const remaining = subscription?.expiresAt && Math.max(0, Math.ceil((new Date(subscription.expiresAt).getTime() - Date.now()) / 86400000));
  async function saveGender(event) {
    setBusy(true);
    try { await api.patch('/auth/me', { gender: event.target.value }); await refresh(); toast(t('settings:ui.profileUpdated')); }
    catch (error) { toast(error.message, 'error'); }
    finally { setBusy(false); }
  }
  const row = (label, value) => <div className="flex flex-wrap justify-between gap-x-6 gap-y-0.5 py-2.5 text-sm"><dt className="text-muted">{label}</dt><dd className="min-w-0 break-words font-medium">{value}</dd></div>;
  return (
    <>
      <Card title={t('settings:panel.profile')}>
        <dl className="divide-y divide-border">
          {row(t('settings:ui.name'), user?.fullName)}
          {row(t('auth:phone'), <bdi dir="ltr">{user?.phone || '—'}</bdi>)}
          {row(t('settings:ui.email'), user?.email || '—')}
        </dl>
        {!user?.email && <p className="mb-3 text-xs text-muted">{t('auth:recoveryLimitation')}</p>}
        <label className="mt-2 block max-w-xs"><span className="label">{t('settings:ui.aboutYou')}</span><select className="field" disabled={busy} value={user?.gender || ''} onChange={saveGender}><option value="" disabled>{t('settings:ui.chooseGender')}</option><option value="MALE">{t('settings:ui.male')}</option><option value="FEMALE">{t('settings:ui.female')}</option></select><span className="mt-1 block text-xs text-muted">{t('settings:ui.usedOnlyToOrderWorkspaceStyleRecommendations')}</span></label>
      </Card>
      <Card title={t('settings:ui.plan')} actions={<Link to="/subscribe" className="btn-secondary btn-sm">{t('subscribe:explorePlans')}</Link>}>
        <dl className="divide-y divide-border">
          {row(t('settings:ui.plan'), subscription?.planSnapshot?.name || t('settings:ui.free'))}
          {row(t('settings:ui.access'), displayValue(access?.eligible ? 'active' : access?.reason || 'no_access'))}
          {subscription?.activatedAt && row(t('settings:ui.activated'), formatDateTime(subscription.activatedAt))}
          {row(t('settings:ui.expires'), subscription?.expiresAt ? `${formatDate(subscription.expiresAt)} · ${t('settings:panel.daysLeft', { number: formatNumber(remaining) })}` : t('settings:ui.never'))}
        </dl>
      </Card>
      {allowed('export-data') && (
        <Card title={t('settings:ui.exportYourData')} description={t('settings:ui.onlyYourOwnRecordsAreIncluded')}>
          <div className="flex flex-wrap gap-2 pt-2">
            {[['transactions', 'navigation:transactions'], ['debts', 'navigation:debts'], ['tasks', 'navigation:tasks']].filter(([key]) => allowed(key)).map(([resource, label]) => <a key={resource} href={`/api/export/${resource}?format=csv`} className="btn-secondary"><Download size={15} />{t('settings:panel.csv', { name: t(label) })}</a>)}
            <a href="/api/export/all" className="btn-secondary"><Download size={15} />{t('settings:panel.backup')}</a>
          </div>
        </Card>
      )}
      <Card title={t('settings:ui.accountSecurity')} actions={<button type="button" className="btn-secondary btn-sm" onClick={logout}>{t('logout')}</button>}>
        <div className="space-y-2 pt-1 text-sm leading-6 text-muted">
          <p>{t('settings:ui.orbitUsesAPasswordProtectedAccountAndAnHttponlySessionCookieYour')}</p>
          <p>{t('settings:ui.accessIsCheckedOnEveryProtectedApiRequestExpirationDoesNotEraseY')}</p>
          <p>{t('settings:ui.theTelegramBotTokenIsManagedByThePlatformAndIsNeverShownInUserSe')}</p>
        </div>
      </Card>
    </>
  );
}

export default function Settings() {
  const { t } = useTranslation();
  const { toast, setSettings } = useApp();
  const { user } = useAuth();
  const { allowed } = useCapabilities();
  const [params, setParams] = useSearchParams();
  const available = tabs.filter(([, , feature]) => !feature || allowed(feature));
  const tab = available.some(([id]) => id === params.get('tab')) ? params.get('tab') : 'general';
  const [saved, setSaved] = useState(null);
  const [form, setForm] = useState(null);
  const [accounts, setAccounts] = useState([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const savedAppearance = useRef(null);
  const receive = (value) => {
    const next = { ...value, appearance: normalizeAppearance(value.appearance, value.theme) };
    savedAppearance.current = next.appearance;
    setSaved(next);
    setForm(next);
  };
  const load = () => {
    setError('');
    Promise.all([api.get('/settings'), endpoints.list('accounts').catch(() => ({ data: [] }))])
      .then(([settings, list]) => { receive(settings.data); setAccounts(list.data); })
      .catch((failure) => setError(failure.message));
  };
  useEffect(load, []);
  // Preview a theme live; leaving without saving puts the saved one back.
  useEffect(() => { if (form?.appearance) setSettings((current) => ({ ...current, appearance: form.appearance })); }, [form?.appearance, setSettings]);
  useEffect(() => () => { if (savedAppearance.current) setSettings((current) => ({ ...current, appearance: savedAppearance.current })); }, [setSettings]);
  const dirty = useMemo(() => Boolean(form && saved) && JSON.stringify(pick(form)) !== JSON.stringify(pick(saved)), [form, saved]);
  const read = (event) => event.target.type === 'checkbox' ? event.target.checked : event.target.value;
  const set = (key) => (event) => { const value = read(event); setForm((current) => ({ ...current, [key]: value })); };
  const onTelegram = (key) => (event) => { const value = read(event); setForm((current) => ({ ...current, telegram: { ...current.telegram, [key]: value } })); };
  const onReminder = (key, group) => (event) => {
    const value = read(event);
    setForm((current) => ({ ...current, reminders: group ? { ...current.reminders, [group]: { ...current.reminders?.[group], [key]: value } } : { ...current.reminders, [key]: value } }));
  };
  async function save() {
    setBusy(true);
    try {
      const response = await api.patch('/settings', pick(form));
      receive(response.data);
      setSettings(response.data);
      toast(t('saved'));
    } catch (failure) {
      toast(failure.message, 'error');
    } finally {
      setBusy(false);
    }
  }
  if (error) return <div className="panel"><ErrorState icon={ShieldCheck} title={t('unavailable')} error={error} onRetry={load} /></div>;
  if (!form) return <SkeletonPage />;
  return (
    <>
      <PageHeader title={t('settings:title')} />
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[200px_minmax(0,720px)]">
        <nav aria-label={t('settings:title')} className="tab-list lg:sticky lg:top-20 lg:flex-col">
          {available.map(([id, Icon]) => (
            <button key={id} type="button" aria-current={tab === id ? 'page' : undefined} onClick={() => setParams(id === 'general' ? {} : { tab: id }, { replace: true })} className={cn('tab lg:w-full', tab === id && 'text-text')}>
              <Icon size={16} className={tab === id ? 'text-primary' : ''} />
              {t(`settings:${id === 'account' ? 'accountAccess' : id}`)}
            </button>
          ))}
        </nav>
        <div className="min-w-0 space-y-4">
          {tab === 'general' && <General form={form} set={set} />}
          {tab === 'appearance' && <Card title={t('settings:appearance')} description={t('settings:ui.previewYourWorkspaceNowThenSaveYourChanges')}><div className="pt-3"><AppearancePicker appearance={form.appearance} gender={user?.gender} onChange={(appearance) => setForm((value) => ({ ...value, appearance }))} /></div></Card>}
          {tab === 'reminders' && <ReminderSettings form={form} onReminder={onReminder} />}
          {tab === 'telegram' && <TelegramSettings form={form} accounts={accounts} onTelegram={onTelegram} />}
          {tab === 'events' && <EventPreferences />}
          {tab === 'account' && <AccountSettings />}
        </div>
      </div>
      {dirty && (
        <div role="region" aria-label={t('settings:panel.unsaved')} className="fixed inset-x-0 bottom-16 z-40 flex justify-center px-4 pb-3 lg:bottom-0 lg:ps-[224px]">
          <div className="flex w-full max-w-xl items-center gap-2 rounded-[var(--orbit-radius)] border border-border bg-surface py-2 pe-2 ps-4 shadow-lift">
            <p className="min-w-0 flex-1 truncate text-sm font-medium">{t('settings:panel.unsaved')}</p>
            <button type="button" className="btn-secondary" disabled={busy} onClick={() => setForm(saved)}>{t('settings:panel.discard')}</button>
            <button type="button" className="btn-primary" disabled={busy} onClick={save}>{t(busy ? 'saving' : 'save')}</button>
          </div>
        </div>
      )}
    </>
  );
}
