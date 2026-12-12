import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowDownLeft, ArrowUpRight, TrendingDown, TrendingUp, WalletCards } from 'lucide-react';
import { cn, formatMoney, formatPercent, formatSpan, localDayKey } from '../../utils/format.js';
import { Tabs } from '../ui.jsx';
import { periodKeys } from './periods.js';

/** One control for every period-based figure. Custom dates apply once both ends make sense. */
export function PeriodPicker({ value, onChange }) {
  const { t } = useTranslation();
  const today = localDayKey(new Date());
  const [draft, setDraft] = useState({ from: value.from || `${today.slice(0, 8)}01`, to: value.to || today });
  const custom = value.key === 'custom';
  const valid = (range) => range.from && range.to && range.from <= range.to && Date.parse(range.to) - Date.parse(range.from) < 731 * 86400000;
  const pick = (key) => onChange(key === 'custom' ? { key, ...draft } : { key });
  const edit = (key) => (event) => {
    const next = { ...draft, [key]: event.target.value };
    setDraft(next);
    if (valid(next)) onChange({ key: 'custom', ...next });
  };
  const options = periodKeys.map((key) => [key, t(`dashboard:panel.periods.${key}`)]);
  return (
    <div className="flex flex-col gap-2 max-sm:w-full sm:items-end">
      <Tabs className="max-sm:hidden" label={t('dashboard:panel.period')} value={value.key} onChange={pick} options={options} />
      <select className="field sm:hidden" aria-label={t('dashboard:panel.period')} value={value.key} onChange={(event) => pick(event.target.value)}>{options.map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select>
      {custom && (
        <div className="flex items-center gap-2">
          <input type="date" className="field" aria-label={t('dashboard:panel.from')} max={today} value={draft.from} onChange={edit('from')} />
          <span aria-hidden="true" className="text-muted">–</span>
          <input type="date" className="field" aria-label={t('dashboard:panel.to')} max={today} value={draft.to} aria-invalid={!valid(draft)} onChange={edit('to')} />
        </div>
      )}
    </div>
  );
}

/** Direction comes from the sign, the colour from whether that direction is welcome. */
function Change({ change, period, goodWhenUp }) {
  const { t } = useTranslation();
  if (!change) return <p className="mt-1 text-xs text-muted">{t('dashboard:panel.noComparison')}</p>;
  const { percent } = change;
  const Icon = percent < 0 ? TrendingDown : TrendingUp;
  const tone = percent === 0 ? 'text-muted' : percent > 0 === goodWhenUp ? 'text-success' : 'text-danger';
  return (
    <p className="mt-1 flex flex-wrap items-center gap-x-1.5 text-xs text-muted" title={formatSpan(period.previousFrom, period.previousTo)}>
      <span className={cn('inline-flex items-center gap-1 font-semibold', tone)}><Icon size={13} aria-hidden="true" /><bdi>{formatPercent(percent, { signDisplay: 'exceptZero' })}</bdi></span>
      {t('dashboard:panel.versusPrevious')}
    </p>
  );
}

function Flow({ to, icon: Icon, label, figure, currency, period, goodWhenUp }) {
  return (
    <Link to={to} className="min-w-0 px-4 py-3.5 hover:bg-hover sm:py-4">
      <p className="flex items-center gap-2 text-[13px] text-muted"><span className="grid h-6 w-6 shrink-0 place-items-center rounded-md bg-success/10 text-success"><Icon size={14} aria-hidden="true" /></span>{label}</p>
      <p className="mt-1.5 break-words font-display text-lg font-bold sm:text-xl">{formatMoney(figure.total, currency)}</p>
      <Change change={figure.change} period={period} goodWhenUp={goodWhenUp} />
    </Link>
  );
}

/** Balance is what you have now; income and expenses belong to the chosen period. */
export function FinancialSummary({ data, debts, stale }) {
  const { t } = useTranslation();
  const { balance, income, expenses, currency, period } = data;
  if (!balance && !income && !expenses) return null;
  const owed = (type) => debts.filter((row) => row.type === type && row.total > 0).map((row) => formatMoney(row.total, row.currency)).join(' + ');
  const notes = [owed('payable') && [t('dashboard:ui.youOwe'), owed('payable')], owed('receivable') && [t('dashboard:ui.owedToYou'), owed('receivable')]].filter(Boolean);
  const flows = [income, expenses].filter(Boolean).length;
  return (
    <section aria-label={t('dashboard:panel.finances')} aria-busy={stale} className={cn('panel grid grid-cols-2 overflow-hidden transition-opacity', balance && flows === 2 ? 'sm:grid-cols-[1.5fr_1fr_1fr]' : 'sm:grid-flow-col sm:auto-cols-fr sm:grid-cols-none', stale && 'opacity-60')}>
      {balance && (
        <div className="col-span-2 min-w-0 border-border px-4 py-4 max-sm:border-b sm:col-span-1 sm:border-e">
          <Link to="/panel/money/accounts" className="group block rounded">
            <p className="flex items-center gap-2 text-[13px] text-muted"><WalletCards size={16} aria-hidden="true" /><span className="group-hover:underline">{t('dashboard:panel.totalBalance')}</span> · {t('dashboard:panel.now')}</p>
            <p className="mt-1 break-words font-display text-[28px] font-bold leading-tight sm:text-[32px]">{formatMoney(balance.current, currency)}</p>
          </Link>
          <p className="mt-1 text-xs text-muted"><bdi className={cn('font-semibold', balance.change > 0 ? 'text-success' : balance.change < 0 ? 'text-danger' : '')}>{balance.change > 0 ? '+' : ''}{formatMoney(balance.change, currency)}</bdi> {t('dashboard:panel.inThisPeriod')}{balance.otherCurrencies.length > 0 && <> · {t('dashboard:panel.alsoHeld')} <bdi>{balance.otherCurrencies.map((row) => formatMoney(row.balance, row.currency)).join(' · ')}</bdi></>}</p>
          {notes.length > 0 && <p className="mt-1 flex flex-wrap gap-x-4 text-xs text-muted">{notes.map(([label, value]) => <Link key={label} to="/panel/money/debts" className="hover:underline">{label} <bdi className="font-semibold text-text">{value}</bdi></Link>)}</p>}
        </div>
      )}
      {income && <Flow to="/panel/money/income" icon={ArrowDownLeft} label={t('navigation:income')} figure={income} currency={currency} period={period} goodWhenUp />}
      {expenses && <div className={cn('grid min-w-0', income && 'border-s border-border')}><Flow to="/panel/money/expenses" icon={ArrowUpRight} label={t('navigation:expenses')} figure={expenses} currency={currency} period={period} goodWhenUp={false} /></div>}
    </section>
  );
}

export function SummarySkeleton() {
  const { t } = useTranslation();
  return <div role="status" aria-label={t('loading')} className="panel grid grid-cols-2 gap-6 p-4 sm:grid-cols-[1.5fr_1fr_1fr]">{[0, 1, 2].map((item) => <div key={item} className={cn('space-y-2.5', !item && 'max-sm:col-span-2')}><div className="skeleton h-3 w-24" /><div className="skeleton h-7 w-36 max-w-full" /><div className="skeleton h-3 w-28 max-w-full" /></div>)}</div>;
}
