import { useTranslation } from 'react-i18next';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Archive, ArrowDownLeft, ArrowUpRight, Bell, HandCoins, Plus } from 'lucide-react';
import { endpoints } from '../api/client.js';
import { useApp } from '../context/useApp.js';
import { useCapabilities } from '../context/CapabilitiesContext.js';
import { useConfirm } from '../context/ConfirmContext.js';
import { useAccounts } from '../hooks/useAccounts.js';
import { useData } from '../hooks/useData.js';
import { cn, dayKey, formatDay, formatMoney, todayInput } from '../utils/format.js';
import { Menu } from '../components/Menu.jsx';
import { Disclosure, EmptyState, ErrorState, Modal, ModalActions, Money, PageHeader, SkeletonRows, StatusBadge, Tabs } from '../components/ui.jsx';
import { AnimatedProgress } from '../animations/AnimatedProgress.jsx';

function DebtForm({ onClose, onSaved }) {
  const { t } = useTranslation();
  const { settings, toast, reward } = useApp();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({ personName: '', type: 'receivable', originalAmount: '', currency: settings.defaultCurrency || 'DZD', description: '', date: todayInput(), dueDate: '', reminderMode: settings.reminders?.defaultEntityModes?.debt || 'automatic' });
  const set = (key) => (event) => setForm((value) => ({ ...value, [key]: event.target.value }));
  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    try {
      const result = await endpoints.create('debts', form);
      if (!reward('DEBT_CREATED')) toast(t('debts:ui.debtCreated'));
      onSaved();
      onClose();
      if (form.reminderMode === 'custom') navigate(`/panel/reminders?entityType=debt&entityId=${result.data._id}`);
    } catch (error) {
      toast(error.message, 'error');
      setBusy(false);
    }
  }
  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="grid grid-cols-2 gap-2">
        {[['receivable', ArrowDownLeft, 'debts:ui.theyOweMe'], ['payable', ArrowUpRight, 'debts:ui.iOweThem']].map(([type, Icon, label]) => (
          <button key={type} type="button" className="choice" aria-pressed={form.type === type} onClick={() => setForm((value) => ({ ...value, type }))}><Icon size={16} />{t(label)}</button>
        ))}
      </div>
      <label className="block">
        <span className="label">{t('debts:ui.person')}</span>
        <input required autoFocus maxLength={120} className="field" value={form.personName} onChange={set('personName')} placeholder={t('common:name')} />
      </label>
      <div className="grid grid-cols-2 gap-3">
        <label>
          <span className="label">{t('debts:ui.amount')}</span>
          <input required type="number" inputMode="decimal" min="0.01" step="0.01" className="field font-semibold" value={form.originalAmount} onChange={set('originalAmount')} placeholder="0" />
        </label>
        <label>
          <span className="label">{t('debts:ui.dueDate')}</span>
          <input type="date" className="field" value={form.dueDate} onChange={set('dueDate')} />
        </label>
      </div>
      <Disclosure label={t('goals:unified.moreOptions')}>
        <label className="block">
          <span className="label">{t('debts:ui.whatFor')}</span>
          <input className="field" maxLength={500} value={form.description} onChange={set('description')} />
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label>
            <span className="label">{t('debts:ui.created')}</span>
            <input required type="date" className="field" value={form.date} onChange={set('date')} />
          </label>
          <label>
            <span className="label">{t('navigation:reminders')}</span>
            <select className="field" value={form.reminderMode} onChange={set('reminderMode')}>{['automatic', 'custom', 'off'].map((value) => <option key={value} value={value}>{t(`common:values.${value}`)}</option>)}</select>
          </label>
        </div>
      </Disclosure>
      <p className="text-xs text-muted">{t('debts:ui.creatingADebtDoesNotChangeAnAccountBalance')}</p>
      <ModalActions>
        <button type="button" className="btn-secondary" onClick={onClose}>{t('cancel')}</button>
        <button disabled={busy || !form.personName.trim()} className="btn-primary">{t(busy ? 'common:saving' : 'debts:ui.createDebt')}</button>
      </ModalActions>
    </form>
  );
}

function PaymentForm({ debt, onClose, onSaved }) {
  const { t } = useTranslation();
  const { toast, reward } = useApp();
  const accounts = useAccounts();
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({ amount: debt.remainingAmount, accountId: '', date: todayInput(), notes: '' });
  const accountId = form.accountId || accounts?.[0]?._id || '';
  const set = (key) => (event) => setForm((value) => ({ ...value, [key]: event.target.value }));
  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    try {
      const result = await endpoints.create(`debts/${debt._id}/payments`, { ...form, accountId });
      if (result.data.remainingAmount !== 0 || !reward('DEBT_PAID')) toast(t('debts:ui.paymentRecordedInTheLedger'));
      onSaved();
      onClose();
    } catch (error) {
      toast(error.message, 'error');
      setBusy(false);
    }
  }
  return (
    <form onSubmit={submit} className="space-y-4">
      <label className="block">
        <span className="label">{t('debts:ui.amount')}</span>
        <input autoFocus required max={debt.remainingAmount} min="0.01" step="0.01" type="number" inputMode="decimal" className="field !h-12 !text-lg font-semibold" value={form.amount} onChange={set('amount')} />
      </label>
      <div className="grid grid-cols-2 gap-3">
        <label>
          <span className="label">{t('common:account')}</span>
          <select required className="field" value={accountId} onChange={set('accountId')}>{(accounts || []).map((account) => <option key={account._id} value={account._id}>{account.name}</option>)}</select>
        </label>
        <label>
          <span className="label">{t('debts:ui.date')}</span>
          <input required type="date" className="field" value={form.date} onChange={set('date')} />
        </label>
      </div>
      {accounts?.length === 0 && <p className="text-sm text-muted">{t('finance:panel.accountNeeded')}</p>}
      <ModalActions>
        <button type="button" className="btn-secondary" onClick={onClose}>{t('cancel')}</button>
        <button disabled={busy || !accountId} className="btn-primary">{t(busy ? 'debts:ui.recording' : 'debts:ui.recordPayment')}</button>
      </ModalActions>
    </form>
  );
}

const tones = { overdue: 'danger', partial: 'warning', paid: 'success' };

export default function Debts() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { settings, toast } = useApp();
  const { allowed } = useCapabilities();
  const confirm = useConfirm();
  const [adding, setAdding] = useState(false);
  const [paying, setPaying] = useState(null);
  const [type, setType] = useState('');
  // Everything loads once, so the tab totals stay right and switching is instant.
  const { data, loading, error, reload } = useData(() => endpoints.list('debts', { limit: 100 }), 'debts');
  const debts = data?.data || [];
  const currency = settings.defaultCurrency || 'DZD';
  const total = (kind) => debts.reduce((sum, debt) => debt.type === kind ? sum + debt.remainingAmount : sum, 0);
  const visible = debts.filter((debt) => !type || debt.type === type).sort((a, b) => (a.remainingAmount === 0) - (b.remainingAmount === 0));
  async function archive(debt) {
    if (!(await confirm({ title: t('debts:panel.archiveDebt'), message: t('common:dynamic.archiveNamed', { name: debt.personName }), action: t('common:panel.archive') }))) return;
    try {
      await endpoints.remove('debts', debt._id);
      toast(t('debts:panel.archived'));
      reload();
    } catch (failure) {
      toast(failure.message, 'error');
    }
  }
  const add = <button type="button" className="btn-primary" onClick={() => setAdding(true)}><Plus size={16} />{t('debts:ui.addDebt')}</button>;
  return (
    <>
      <PageHeader title={t('debts:title')} actions={debts.length > 0 && add} />
      <section className="panel">
        {loading ? <SkeletonRows rows={4} /> : error ? <ErrorState icon={HandCoins} title={t('debts:ui.debtsUnavailable')} error={error} onRetry={reload} /> : !debts.length ? (
          <EmptyState icon={HandCoins} title={t('debts:ui.noOpenDebts')} description={t('debts:ui.addAReceivableOrPayableToTrackItHere')} action={add} />
        ) : (
          <>
            <dl className="grid grid-cols-2 border-b border-border">
              {[['receivable', 'debts:ui.owedToYou', 'text-success'], ['payable', 'debts:ui.youOwe', '']].map(([kind, label, tone]) => (
                <div key={kind} className="min-w-0 border-border px-4 py-4 first:border-e"><dt className="text-xs text-muted">{t(label)}</dt><dd><Money value={total(kind)} currency={currency} className={cn('mt-0.5 block break-words font-display text-xl font-bold sm:text-2xl', tone)} /></dd></div>
              ))}
            </dl>
            <div className="border-b border-border p-2"><Tabs label={t('debts:title')} value={type} onChange={setType} options={[['', t('goals:unified.filters.all')], ['receivable', t('debts:ui.owedToYou')], ['payable', t('debts:ui.youOwe')]]} /></div>
            {visible.map((debt) => {
              const paid = debt.remainingAmount === 0;
              const day = dayKey(debt.dueDate);
              const progress = 100 - (debt.remainingAmount / debt.originalAmount) * 100;
              return (
                <div key={debt._id} className="list-row flex-wrap sm:flex-nowrap">
                  <div className="min-w-0 flex-1 basis-40">
                    <p className="flex items-center gap-2"><span className={cn('truncate text-sm font-medium', paid && 'text-muted')}>{debt.personName}</span>{tones[debt.status] && <StatusBadge tone={tones[debt.status]}>{debt.status}</StatusBadge>}</p>
                    <p className="truncate text-xs text-muted">{[t(debt.type === 'receivable' ? 'debts:ui.owesYou' : 'debts:ui.youOwe'), debt.description, !paid && day && `${t('debts:ui.due')} ${formatDay(day)}`].filter(Boolean).join(' · ')}</p>
                  </div>
                  <div className="w-auto shrink-0 text-end sm:w-44">
                    <Money value={paid ? debt.originalAmount : debt.remainingAmount} currency={debt.currency} className={cn('text-sm font-semibold', paid && 'text-muted')} />
                    {progress > 0 && !paid && <><AnimatedProgress value={progress} label={t('debts:panel.repaid')} className="mt-1.5 h-1" /><p className="mt-1 text-[11px] text-muted">{t('debts:ui.of')} {formatMoney(debt.originalAmount, debt.currency)}</p></>}
                  </div>
                  <div className="flex shrink-0 items-center justify-end gap-1 max-sm:w-full">
                    {!paid && <button type="button" onClick={() => setPaying(debt)} className="btn-secondary btn-sm max-sm:flex-1">{t('debts:ui.addPayment')}</button>}
                    <Menu label={t('common:panel.actionsFor', { name: debt.personName })} items={[
                      !paid && allowed('reminders') && { label: t('navigation:reminders'), icon: Bell, onSelect: () => navigate(`/panel/reminders?entityType=debt&entityId=${debt._id}`) },
                      { label: t('common:panel.archive'), icon: Archive, danger: true, onSelect: () => archive(debt) },
                    ]} />
                  </div>
                </div>
              );
            })}
            {!visible.length && <p className="px-4 py-10 text-center text-sm text-muted">{t('tasks:ui.nothingHere')}</p>}
          </>
        )}
      </section>
      <Modal open={adding} onClose={() => setAdding(false)} title={t('debts:ui.addDebt')}>{adding && <DebtForm onClose={() => setAdding(false)} onSaved={reload} />}</Modal>
      <Modal open={Boolean(paying)} onClose={() => setPaying(null)} title={t('debts:ui.recordPayment')} description={paying && `${paying.personName} · ${t('debts:ui.remaining')}: ${formatMoney(paying.remainingAmount, paying.currency)}`}>{paying && <PaymentForm debt={paying} onClose={() => setPaying(null)} onSaved={reload} />}</Modal>
    </>
  );
}
