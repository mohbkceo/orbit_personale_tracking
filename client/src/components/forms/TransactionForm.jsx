import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { WalletCards } from 'lucide-react';
import { endpoints } from '../../api/client.js';
import { useApp } from '../../context/useApp.js';
import { useAccounts } from '../../hooks/useAccounts.js';
import { categoryName, todayInput } from '../../utils/format.js';
import { Banner, Disclosure, ModalActions, Tabs } from '../ui.jsx';

const transfers = ['transfer', 'savings_contribution', 'savings_withdrawal'];
const rewards = { income: 'INCOME_RECORDED', expense: 'EXPENSE_RECORDED', savings_contribution: 'SAVINGS_CONTRIBUTED' };

function AccountSelect({ label, accounts, ...props }) {
  return (
    <label>
      <span className="label">{label}</span>
      <select required className="field" {...props}>
        {(accounts || []).map((account) => <option key={account._id} value={account._id}>{account.name}</option>)}
      </select>
    </label>
  );
}

/**
 * Amount and save: everything else has a working default. `types` lists the
 * kinds offered; leave it out when the caller already picked `type`.
 */
export function TransactionForm({ type: fixedType = 'expense', types, onDone, onCancel }) {
  const { t } = useTranslation();
  const { settings, toast, reward } = useApp();
  const accounts = useAccounts();
  const [busy, setBusy] = useState(false);
  const [picked, setPicked] = useState(fixedType);
  const type = types ? picked : fixedType;
  const [form, setForm] = useState({ amount: '', description: '', accountId: '', destinationAccountId: '', category: '', date: todayInput(), notes: '' });
  const set = (key) => (event) => setForm((value) => ({ ...value, [key]: event.target.value }));
  const transfer = transfers.includes(type);
  // The default accounts chosen in Settings apply here too.
  const preferred = settings.telegram?.[type === 'income' ? 'defaultIncomeAccount' : 'defaultExpenseAccount'];
  const accountId = form.accountId || accounts?.find((account) => account._id === preferred)?._id || accounts?.[0]?._id || '';
  const destinationAccountId = form.destinationAccountId || accounts?.find((account) => account._id !== accountId)?._id || '';
  const categories = type === 'income' ? settings.incomeCategories : settings.expenseCategories;
  const currency = accounts?.find((account) => account._id === accountId)?.currency || settings.defaultCurrency || 'DZD';
  useEffect(() => { setForm((value) => ({ ...value, category: '' })); }, [type]);
  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    try {
      const category = form.category.trim();
      await endpoints.create('transactions', {
        type,
        accountId,
        amount: form.amount,
        date: form.date,
        notes: form.notes,
        category: category || 'Other',
        description: form.description.trim() || category || t(`common:values.${type}`),
        destinationAccountId: transfer ? destinationAccountId : null,
      });
      if (!rewards[type] || !reward(rewards[type])) toast(t('finance:ui.transactionRecorded'));
      onDone();
    } catch (error) {
      toast(error.message, 'error');
      setBusy(false);
    }
  }
  const main = ['expense', 'income', 'transfer'].filter((value) => types?.includes(value));
  const rare = (types || []).filter((value) => !main.includes(value));
  return (
    <form onSubmit={submit} className="space-y-4">
      {types && (
        <div className="flex flex-wrap items-center gap-2">
          <Tabs label={t('finance:ui.type')} value={type} onChange={setPicked} options={main.map((value) => [value, t(`common:values.${value}`)])} />
          {rare.length > 0 && (
            <select aria-label={t('finance:panel.otherTypes')} className="field !w-auto max-w-full" value={rare.includes(type) ? type : ''} onChange={(event) => setPicked(event.target.value)}>
              <option value="" disabled>{t('finance:panel.otherTypes')}</option>
              {rare.map((value) => <option key={value} value={value}>{t(`common:values.${value}`)}</option>)}
            </select>
          )}
        </div>
      )}
      {accounts?.length === 0 && (
        <Banner tone="warning" icon={WalletCards}>
          {t('finance:panel.accountNeeded')}{' '}
          <Link to="/panel/money/accounts?add=1" onClick={onCancel} className="font-semibold text-primary hover:underline">{t('finance:ui.addAccount')}</Link>
        </Banner>
      )}
      <label className="block">
        <span className="label">{t('finance:ui.amount')}</span>
        <span className="relative block" dir="ltr">
          <input required autoFocus type="number" inputMode="decimal" min="0.01" step="0.01" className="field !h-12 !pr-14 !text-lg font-semibold tabular-nums" value={form.amount} onChange={set('amount')} placeholder="0" />
          <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-3 grid place-items-center text-xs font-semibold text-muted">{currency}</span>
        </span>
      </label>
      <label className="block">
        <span className="label">{t('finance:ui.description')} <span className="font-normal text-muted">({t('finance:ui.optional')})</span></span>
        <input className="field" maxLength={240} value={form.description} onChange={set('description')} placeholder={t(type === 'expense' ? 'finance:spentOn' : type === 'income' ? 'finance:cameFrom' : 'finance:ui.whatIsThisFor')} />
      </label>
      {transfer && (
        <div className="grid grid-cols-2 gap-3">
          <AccountSelect label={t('finance:ui.fromAccount')} accounts={accounts} value={accountId} onChange={set('accountId')} />
          <AccountSelect label={t('finance:ui.toAccount')} accounts={accounts} value={destinationAccountId} onChange={set('destinationAccountId')} />
        </div>
      )}
      <div className="grid grid-cols-2 gap-3">
        {!transfer && (
          <label>
            <span className="label">{t('finance:ui.category')}</span>
            <input className="field" maxLength={80} list="transaction-categories" value={form.category} onChange={set('category')} placeholder={t('common:values.other')} />
            <datalist id="transaction-categories">{(categories || []).map((value) => <option key={value} value={value} label={categoryName(value)} />)}</datalist>
          </label>
        )}
        <label>
          <span className="label">{t('finance:ui.date')}</span>
          <input required type="date" className="field" value={form.date} onChange={set('date')} />
        </label>
      </div>
      {!transfer && accounts?.length > 1 && <div><AccountSelect label={t('common:account')} accounts={accounts} value={accountId} onChange={set('accountId')} /></div>}
      <Disclosure label={t('finance:panel.addNote')}>
        <textarea aria-label={t('navigation:notes')} className="field" maxLength={2000} rows="2" value={form.notes} onChange={set('notes')} />
      </Disclosure>
      <ModalActions>
        <button type="button" className="btn-secondary" onClick={onCancel}>{t('cancel')}</button>
        <button disabled={busy || !accountId || (transfer && !destinationAccountId)} className="btn-primary">{busy ? t('finance:ui.recording') : t('common:dynamic.addItem', { item: t(`common:values.${type}`) })}</button>
      </ModalActions>
    </form>
  );
}
