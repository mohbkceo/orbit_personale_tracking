import { useTranslation } from 'react-i18next';
import { lazy, Suspense, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Archive, ArrowDownLeft, ArrowLeftRight, ArrowUpRight, ChartColumn, Download, Plus, ReceiptText } from 'lucide-react';
import { endpoints } from '../api/client.js';
import { useApp } from '../context/useApp.js';
import { useCapabilities } from '../context/CapabilitiesContext.js';
import { useConfirm } from '../context/ConfirmContext.js';
import { useDebounced } from '../hooks/useDebounced.js';
import { usePaged } from '../hooks/usePaged.js';
import { categoryName, cn, formatDay, formatMoney, localDayKey } from '../utils/format.js';
import { TransactionForm } from '../components/forms/TransactionForm.jsx';
import { Menu } from '../components/Menu.jsx';
import { EmptyState, ErrorState, Modal, Money, PageHeader, SearchField, SkeletonRows, Spinner, Tabs } from '../components/ui.jsx';

// The chart library only loads for people who open the insights.
const Insights = lazy(() => import('../components/MoneyInsights.jsx'));
const inflow = ['income', 'debt_payment_in'];
const outflow = ['expense', 'debt_payment_out'];
const modes = [['all', 'transactions', '/panel/money/transactions'], ['expense', 'expenses', '/panel/money/expenses'], ['income', 'income', '/panel/money/income']];

export default function Transactions({ mode = 'all' }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { settings, toast } = useApp();
  const { allowed } = useCapabilities();
  const confirm = useConfirm();
  const [params, setParams] = useSearchParams();
  const [query, setQuery] = useState(params.get('q') || '');
  const [category, setCategory] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [insights, setInsights] = useState(false);
  const search = useDebounced(query.trim());
  const list = usePaged((page) => endpoints.list('transactions', { type: mode === 'all' ? undefined : mode, search: search || undefined, category: category || undefined, limit: 50, page }), JSON.stringify([mode, search, category]));
  const items = list.items || [];
  const currency = settings.defaultCurrency || 'DZD';
  const tabs = modes.filter(([, feature]) => allowed(feature));
  const filtered = Boolean(search || category);
  const categories = [...new Set([...(mode === 'income' ? [] : settings.expenseCategories || []), ...(mode === 'expense' ? [] : settings.incomeCategories || [])])];
  // Creating goes through the transactions endpoint, which also checks each type.
  const types = ['expense', 'income', 'transfer', 'savings_contribution', 'savings_withdrawal', 'adjustment'].filter((type) => type === 'expense' ? allowed('expenses') : type === 'income' ? allowed('income') : true);
  const canAdd = allowed('transactions') && allowed('accounts');
  const days = [];
  for (const item of items) {
    const day = localDayKey(item.date);
    if (days.at(-1)?.day !== day) days.push({ day, rows: [] });
    days.at(-1).rows.push(item);
  }
  const total = (types) => items.reduce((sum, item) => types.includes(item.type) ? sum + item.amount : sum, 0);
  async function archive(item) {
    if (!(await confirm({ title: t('finance:panel.archiveTransaction'), message: t('common:dynamic.archiveNamed', { name: item.description }), action: t('common:panel.archive') }))) return;
    try {
      await endpoints.remove('transactions', item._id);
      toast(t('finance:ui.transactionArchived'));
      list.reload();
    } catch (error) {
      toast(error.message, 'error');
    }
  }
  const changeQuery = (value) => {
    setQuery(value);
    if (params.has('q')) setParams({}, { replace: true });
  };
  return (
    <>
      <PageHeader
        title={t('navigation:transactions')}
        actions={
          <>
            {allowed('dashboard') && <button type="button" className="btn-secondary" aria-expanded={insights} onClick={() => setInsights(!insights)}><ChartColumn size={16} />{t('finance:panel.insights')}</button>}
            {allowed('export-data') && <a href="/api/export/transactions?format=csv" className="btn-secondary max-sm:hidden"><Download size={16} />{t('finance:panel.export')}</a>}
            {canAdd && <button type="button" className="btn-primary" onClick={() => setFormOpen(true)}><Plus size={16} />{t('finance:panel.record')}</button>}
          </>
        }
      />
      {insights && <div className="mb-4"><Suspense fallback={<div className="panel"><Spinner /></div>}><Insights currency={currency} /></Suspense></div>}
      <section className="panel" aria-busy={list.refreshing}>
        <div className="flex flex-col gap-2 border-b border-border p-2 lg:flex-row lg:items-center lg:justify-between">
          {tabs.length > 1 ? <Tabs label={t('navigation:transactions')} value={mode} onChange={(id) => { setCategory(''); navigate(modes.find(([value]) => value === id)[2]); }} options={tabs.map(([id]) => [id, t(`finance:panel.modes.${id}`)])} /> : <span />}
          <div className="flex min-w-0 gap-2">
            <SearchField className="flex-1 lg:w-60" value={query} onChange={changeQuery} label={t('finance:panel.search')} />
            <select className="field !w-auto max-w-[45%]" aria-label={t('finance:ui.category')} value={category} onChange={(event) => setCategory(event.target.value)}>
              <option value="">{t('finance:ui.allCategories')}</option>
              {categories.map((value) => <option key={value} value={value}>{categoryName(value)}</option>)}
            </select>
          </div>
        </div>
        {items.length > 0 && (
          <p className="flex flex-wrap gap-x-5 gap-y-1 border-b border-border px-4 py-2.5 text-xs text-muted">
            {mode !== 'expense' && <span>{t('finance:panel.totalIn')} <Money value={total(inflow)} currency={currency} className="font-semibold text-success" /></span>}
            {mode !== 'income' && <span>{t('finance:panel.totalOut')} <Money value={total(outflow)} currency={currency} className="font-semibold text-text" /></span>}
            {mode === 'all' && <span>{t('dashboard:ui.net')} <Money value={total(inflow) - total(outflow)} currency={currency} className="font-semibold text-text" /></span>}
            {list.hasMore && <span>{t('finance:panel.shownOnly')}</span>}
          </p>
        )}
        {list.loading ? <SkeletonRows rows={7} /> : list.error && !list.items ? (
          <ErrorState icon={ReceiptText} title={t('finance:ui.couldNotLoadTheLedger')} error={list.error} onRetry={list.reload} />
        ) : !items.length ? (
          <EmptyState icon={ReceiptText} title={t(filtered ? 'finance:ui.noMatchingTransactions' : 'dashboard:ui.noTransactionsYet')} description={filtered ? undefined : t('finance:ui.recordAMoneyMovementToBeginYourLedger')} action={!filtered && canAdd && <button type="button" className="btn-primary" onClick={() => setFormOpen(true)}>{t('finance:panel.record')}</button>} />
        ) : (
          <div className={cn('transition-opacity', list.refreshing && 'opacity-60')}>
            {days.map(({ day, rows }) => (
              <section key={day}>
                <h2 className="border-b border-border bg-surface-alt px-4 py-1.5 text-xs font-semibold text-muted">{formatDay(day)}</h2>
                {rows.map((item) => {
                  const positive = inflow.includes(item.type);
                  const transfer = !positive && !outflow.includes(item.type);
                  const Icon = transfer ? ArrowLeftRight : positive ? ArrowDownLeft : ArrowUpRight;
                  const account = [item.accountId?.name, item.destinationAccountId?.name].filter(Boolean);
                  return (
                    <div key={item._id} className="list-row">
                      <Icon size={17} aria-label={t(`common:values.${item.type}`)} className={cn('shrink-0', positive ? 'text-success' : 'text-muted')} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium">{item.description}</p>
                        <p className="truncate text-xs text-muted">{categoryName(item.category)}{account.length > 0 && <> · {account[0]}{account[1] && <> <span aria-hidden="true" className="rtl-flip inline-block">→</span> {account[1]}</>}</>}</p>
                      </div>
                      <p className={cn('shrink-0 text-sm font-semibold tabular-nums', positive && 'text-success')}>{positive ? '+' : transfer ? '' : '−'}{formatMoney(item.amount, item.accountId?.currency || currency)}</p>
                      <Menu label={t('common:panel.actionsFor', { name: item.description })} items={[{ label: t('common:panel.archive'), icon: Archive, danger: true, onSelect: () => archive(item) }]} />
                    </div>
                  );
                })}
              </section>
            ))}
          </div>
        )}
        {list.hasMore && <div className="border-t border-border p-3 text-center"><button type="button" className="btn-secondary" disabled={list.loadingMore} onClick={list.loadMore}>{t(list.loadingMore ? 'loading' : 'common:panel.loadMore')}</button></div>}
      </section>
      <Modal open={formOpen} onClose={() => setFormOpen(false)} title={t('finance:ui.recordTransaction')}>
        {formOpen && <TransactionForm type={mode === 'all' ? types[0] : mode} types={types} onCancel={() => setFormOpen(false)} onDone={() => { setFormOpen(false); list.reload(); }} />}
      </Modal>
    </>
  );
}
