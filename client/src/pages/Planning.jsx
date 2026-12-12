import { useTranslation } from 'react-i18next';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, Check, CreditCard, ExternalLink, Plus, RefreshCw } from 'lucide-react';
import { endpoints } from '../api/client.js';
import { useApp } from '../context/useApp.js';
import { useCapabilities } from '../context/CapabilitiesContext.js';
import { useAccounts } from '../hooks/useAccounts.js';
import { useData } from '../hooks/useData.js';
import { cn, dayKey, displayValue, formatDay, formatMoney, todayInput } from '../utils/format.js';
import { Menu } from '../components/Menu.jsx';
import { Disclosure, EmptyState, ErrorState, Modal, ModalActions, Money, PageHeader, SkeletonRows, StatusBadge, SwitchRow } from '../components/ui.jsx';
import Goals from './Goals.jsx';

const icons = { bills: CreditCard, subscriptions: RefreshCw };
const perMonth = { weekly: 52 / 12, monthly: 1, quarterly: 1 / 3, yearly: 1 / 12, custom: 1 };

function ItemForm({ kind, onClose, onSaved }) {
  const { t } = useTranslation();
  const { settings, toast } = useApp();
  const navigate = useNavigate();
  const accounts = useAccounts();
  const [busy, setBusy] = useState(false);
  const bills = kind === 'bills';
  const entity = bills ? 'bill' : 'subscription';
  const dateKey = bills ? 'dueDate' : 'nextBillingDate';
  const [form, setForm] = useState(() => ({
    name: '', amount: '', accountId: '', [dateKey]: todayInput(),
    reminderMode: settings.reminders?.defaultEntityModes?.[entity] || 'automatic',
    ...(bills ? { category: 'Bills', autoCreateExpense: true } : { category: 'Subscriptions', currency: settings.defaultCurrency || 'DZD', billingCycle: 'monthly', website: '' }),
  }));
  const accountId = form.accountId || accounts?.[0]?._id || '';
  const set = (key) => (event) => setForm((value) => ({ ...value, [key]: event.target.type === 'checkbox' ? event.target.checked : event.target.value }));
  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    try {
      const result = await endpoints.create(kind, { ...form, accountId });
      toast(t('common:dynamic.itemCreated', { item: t(`common:values.${entity}`) }));
      onSaved();
      onClose();
      if (form.reminderMode === 'custom') navigate(`/panel/reminders?entityType=${entity}&entityId=${result.data._id}`);
    } catch (error) {
      toast(error.message, 'error');
      setBusy(false);
    }
  }
  return (
    <form onSubmit={submit} className="space-y-4">
      <label className="block">
        <span className="label">{t('common:name')}</span>
        <input required autoFocus className="field" value={form.name} onChange={set('name')} />
      </label>
      <div className="grid grid-cols-2 gap-3">
        <label>
          <span className="label">{t('goals:ui.amount')}</span>
          <input required type="number" inputMode="decimal" min="0.01" step="0.01" className="field font-semibold" placeholder="0" value={form.amount} onChange={set('amount')} />
        </label>
        <label>
          <span className="label">{t(bills ? 'goals:ui.dueDate' : 'goals:ui.nextRenewal')}</span>
          <input required type="date" className="field" value={form[dateKey]} onChange={set(dateKey)} />
        </label>
        {!bills && (
          <label className={accounts?.length > 1 ? '' : 'col-span-2'}>
            <span className="label">{t('goals:ui.billingCycle')}</span>
            <select className="field" value={form.billingCycle} onChange={set('billingCycle')}>{['weekly', 'monthly', 'quarterly', 'yearly', 'custom'].map((value) => <option key={value} value={value}>{t(`common:values.${value}`)}</option>)}</select>
          </label>
        )}
        {accounts?.length > 1 && (
          <label className={bills ? 'col-span-2' : ''}>
            <span className="label">{t('common:account')}</span>
            <select className="field" value={accountId} onChange={set('accountId')}>{accounts.map((account) => <option key={account._id} value={account._id}>{account.name}</option>)}</select>
          </label>
        )}
      </div>
      <Disclosure label={t('goals:unified.moreOptions')}>
        <label className="block">
          <span className="label">{t('navigation:reminders')}</span>
          <select className="field" value={form.reminderMode} onChange={set('reminderMode')}>{['automatic', 'custom', 'off'].map((value) => <option key={value} value={value}>{t(`common:values.${value}`)}</option>)}</select>
          <span className="mt-1 block text-xs text-muted">{t(form.reminderMode === 'automatic' ? 'goals:ui.smartRemindersAreCreatedAfterSaving' : form.reminderMode === 'custom' ? 'goals:ui.addYourOwnRemindersAfterSaving' : 'goals:ui.noAutomaticReminders')}</span>
        </label>
        {bills ? <SwitchRow label={t('goals:ui.createAnExpenseWhenMarkedPaid')} checked={form.autoCreateExpense} onChange={set('autoCreateExpense')} /> : (
          <label className="block">
            <span className="label">{t('goals:ui.website')}</span>
            <input type="url" className="field" value={form.website} onChange={set('website')} placeholder="https://" />
          </label>
        )}
      </Disclosure>
      <ModalActions>
        <button type="button" className="btn-secondary" onClick={onClose}>{t('cancel')}</button>
        <button disabled={busy || !form.name.trim()} className="btn-primary">{t(busy ? 'common:saving' : 'goals:ui.save')}</button>
      </ModalActions>
    </form>
  );
}

export default function Planning({ kind }) {
  return kind === 'goals' ? <Goals /> : <PlanningItems kind={kind} />;
}

function PlanningItems({ kind }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { settings, toast } = useApp();
  const { allowed } = useCapabilities();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(null);
  const { data, loading, error, reload } = useData(() => endpoints.list(kind), kind);
  const bills = kind === 'bills';
  const entity = bills ? 'bill' : 'subscription';
  const Icon = icons[kind];
  const title = t(`goals:sections.${kind}.title`);
  const dateOf = (item) => bills ? item.dueDate : item.nextBillingDate;
  const items = [...(data?.data || [])].sort((a, b) => (a.status === 'paid') - (b.status === 'paid') || new Date(dateOf(a)) - new Date(dateOf(b)));
  const active = items.filter((item) => !['paid', 'paused', 'cancelled'].includes(item.status));
  const sum = active.reduce((total, item) => total + item.amount * (bills ? 1 : perMonth[item.billingCycle] || 1), 0);
  async function pay(item) {
    setBusy(item._id);
    try {
      await endpoints.create(`bills/${item._id}/pay`, {});
      toast(t('goals:ui.billPaidAndLedgerUpdated'));
      await reload();
    } catch (failure) {
      toast(failure.message, 'error');
    } finally {
      setBusy(null);
    }
  }
  const add = <button type="button" className="btn-primary" onClick={() => setOpen(true)}><Plus size={16} />{t('common:dynamic.addItem', { item: t(`goals:sections.${kind}.singular`) })}</button>;
  return (
    <>
      <PageHeader title={title} actions={items.length > 0 && add} />
      <section className="panel">
        {loading ? <SkeletonRows rows={4} /> : error ? <ErrorState icon={Icon} title={t('common:dynamic.itemUnavailable', { item: title })} error={error} onRetry={reload} /> : !items.length ? (
          <EmptyState icon={Icon} title={t('common:dynamic.noItemsYet', { item: title })} description={t(`goals:sections.${kind}.description`)} action={add} />
        ) : (
          <>
            <dl className="flex flex-wrap gap-x-10 gap-y-3 border-b border-border px-4 py-4">
              <div><dt className="text-xs text-muted">{t(bills ? 'goals:panel.stillToPay' : 'goals:ui.monthlyEquivalent')}</dt><dd><Money value={sum} currency={settings.defaultCurrency} className="mt-0.5 block font-display text-2xl font-bold" /></dd></div>
              {!bills && <div><dt className="text-xs text-muted">{t('goals:ui.annualRunRate')}</dt><dd><Money value={sum * 12} currency={settings.defaultCurrency} className="mt-0.5 block font-display text-2xl font-bold" /></dd></div>}
            </dl>
            {items.map((item) => {
              const paid = item.status === 'paid';
              const day = dayKey(dateOf(item));
              const late = !paid && day < todayInput();
              const website = /^https?:\/\//i.test(item.website || '') && item.website;
              return (
                <div key={item._id} className="list-row">
                  <div className="min-w-0 flex-1">
                    <p className={cn('truncate text-sm font-medium', paid && 'text-muted')}>{item.name}</p>
                    <p className={cn('truncate text-xs', late ? 'font-semibold text-danger' : 'text-muted')}>{bills ? formatDay(day) : t('goals:renewsOn', { cycle: displayValue(item.billingCycle), date: formatDay(day) })}</p>
                  </div>
                  {['paid', 'overdue', 'paused', 'cancelled'].includes(item.status) && <span className={cn(item.status === 'overdue' && 'max-sm:hidden')}><StatusBadge tone={paid ? 'success' : item.status === 'overdue' ? 'danger' : 'neutral'}>{item.status}</StatusBadge></span>}
                  <p className={cn('shrink-0 text-sm font-semibold tabular-nums', paid && 'text-muted')}>{formatMoney(item.amount, item.currency || settings.defaultCurrency)}</p>
                  {bills && !paid && <button type="button" className="btn-secondary btn-sm max-sm:!w-10 max-sm:!px-0" disabled={busy === item._id} aria-label={`${t('goals:ui.markPaid')}: ${item.name}`} onClick={() => pay(item)}><Check size={15} /><span className="max-sm:hidden">{t('goals:ui.markPaid')}</span></button>}
                  <Menu label={t('common:panel.actionsFor', { name: item.name })} items={[
                    allowed('reminders') && { label: t('navigation:reminders'), icon: Bell, onSelect: () => navigate(`/panel/reminders?entityType=${entity}&entityId=${item._id}`) },
                    website && { label: t('goals:panel.openWebsite'), icon: ExternalLink, onSelect: () => window.open(website, '_blank', 'noopener,noreferrer') },
                  ]} />
                </div>
              );
            })}
          </>
        )}
      </section>
      <Modal open={open} onClose={() => setOpen(false)} title={t('common:dynamic.addItem', { item: t(`goals:sections.${kind}.singular`) })}>{open && <ItemForm key={kind} kind={kind} onClose={() => setOpen(false)} onSaved={reload} />}</Modal>
    </>
  );
}
