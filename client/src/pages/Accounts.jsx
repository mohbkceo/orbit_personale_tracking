import { useTranslation } from 'react-i18next';
import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Archive, Plus, Wallet } from 'lucide-react';
import { endpoints } from '../api/client.js';
import { useApp } from '../context/useApp.js';
import { useConfirm } from '../context/ConfirmContext.js';
import { useData } from '../hooks/useData.js';
import { cn, formatMoney } from '../utils/format.js';
import { Menu } from '../components/Menu.jsx';
import { Disclosure, EmptyState, ErrorState, Modal, ModalActions, PageHeader, SkeletonRows } from '../components/ui.jsx';

const colors = ['#ff6b25', '#2563eb', '#7c3aed', '#dc6b5d', '#c18b2b'];

function AccountForm({ onClose, onSaved }) {
  const { t } = useTranslation();
  const { toast, settings } = useApp();
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({ name: '', type: 'bank', currency: settings.defaultCurrency || 'DZD', openingBalance: '', color: colors[0] });
  const set = (key) => (event) => setForm((value) => ({ ...value, [key]: event.target.value }));
  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    try {
      await endpoints.create('accounts', { ...form, openingBalance: form.openingBalance || 0 });
      toast(t('finance:ui.accountCreated'));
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
        <span className="label">{t('finance:ui.accountName')}</span>
        <input required autoFocus maxLength={80} className="field" value={form.name} onChange={set('name')} placeholder={t('finance:ui.eGMainBank')} />
      </label>
      <div className="grid grid-cols-2 gap-3">
        <label>
          <span className="label">{t('finance:ui.type')}</span>
          <select className="field" value={form.type} onChange={set('type')}>{['bank', 'cash', 'savings', 'wallet', 'other'].map((value) => <option key={value} value={value}>{t(`common:values.${value}`)}</option>)}</select>
        </label>
        <label>
          <span className="label">{t('finance:panel.currentBalance')}</span>
          <input type="number" inputMode="decimal" step="0.01" className="field" placeholder="0" value={form.openingBalance} onChange={set('openingBalance')} />
        </label>
      </div>
      <Disclosure label={t('goals:unified.moreOptions')}>
        <label className="block">
          <span className="label">{t('finance:ui.currency')}</span>
          <input required minLength="3" maxLength="3" className="field uppercase" value={form.currency} onChange={set('currency')} />
        </label>
        <fieldset>
          <legend className="label">{t('finance:ui.color')}</legend>
          <div className="flex gap-2">
            {colors.map((color, index) => <button type="button" key={color} aria-label={`${t('finance:ui.color')} ${index + 1}`} aria-pressed={form.color === color} onClick={() => setForm((value) => ({ ...value, color }))} className={cn('h-8 w-8 rounded-full', form.color === color && 'ring-2 ring-text ring-offset-2 ring-offset-surface')} style={{ background: color }} />)}
          </div>
        </fieldset>
      </Disclosure>
      <ModalActions>
        <button type="button" className="btn-secondary" onClick={onClose}>{t('cancel')}</button>
        <button disabled={busy || !form.name.trim()} className="btn-primary">{t(busy ? 'finance:ui.creating' : 'finance:ui.createAccount')}</button>
      </ModalActions>
    </form>
  );
}

export default function Accounts() {
  const { t } = useTranslation();
  const { toast, settings } = useApp();
  const confirm = useConfirm();
  const [params, setParams] = useSearchParams();
  const [adding, setAdding] = useState(false);
  const open = adding || params.has('add');
  const close = () => { setAdding(false); if (params.has('add')) setParams({}, { replace: true }); };
  const { data, loading, error, reload } = useData(() => endpoints.list('accounts'), 'accounts');
  const accounts = data?.data || [];
  const total = accounts.reduce((sum, account) => sum + account.currentBalance, 0);
  async function archive(account) {
    if (!(await confirm({ title: t('finance:ui.archiveAccount'), message: t('common:dynamic.archiveAccount', { name: account.name }), action: t('common:panel.archive') }))) return;
    try {
      await endpoints.create(`accounts/${account._id}/archive`, {});
      toast(t('finance:ui.accountArchived'));
      reload();
    } catch (failure) {
      toast(failure.message, 'error');
    }
  }
  const add = <button type="button" className="btn-primary" onClick={() => setAdding(true)}><Plus size={16} />{t('finance:ui.addAccount')}</button>;
  return (
    <>
      <PageHeader title={t('navigation:accounts')} actions={accounts.length > 0 && add} />
      <section className="panel">
        {loading ? <SkeletonRows rows={3} /> : error ? <ErrorState icon={Wallet} title={t('finance:ui.accountsUnavailable')} error={error} onRetry={reload} /> : !accounts.length ? (
          <EmptyState icon={Wallet} title={t('finance:ui.createYourFirstAccount')} description={t('finance:ui.addCashABankAccountOrASavingsWallet')} action={add} />
        ) : (
          <>
            <div className="border-b border-border px-4 py-4">
              <p className="text-xs text-muted">{t('finance:ui.totalAcrossActiveAccounts')}</p>
              <p className="mt-0.5 break-words font-display text-2xl font-bold tabular-nums">{formatMoney(total, settings.defaultCurrency)}</p>
            </div>
            {accounts.map((account) => (
              <div key={account._id} className="list-row">
                <span aria-hidden="true" className="h-8 w-1 shrink-0 rounded-full" style={{ backgroundColor: account.color || colors[0] }} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{account.name}</p>
                  <p className="text-xs text-muted">{t(`common:values.${account.type}`)}</p>
                </div>
                <p className="shrink-0 text-sm font-semibold tabular-nums">{formatMoney(account.currentBalance, account.currency)}</p>
                <Menu label={t('common:panel.actionsFor', { name: account.name })} items={[{ label: t('common:panel.archive'), icon: Archive, danger: true, onSelect: () => archive(account) }]} />
              </div>
            ))}
          </>
        )}
      </section>
      <Modal open={open} onClose={close} title={t('finance:ui.addAccount')}>{open && <AccountForm onClose={close} onSaved={reload} />}</Modal>
    </>
  );
}
