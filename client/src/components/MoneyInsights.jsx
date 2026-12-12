import { useTranslation } from 'react-i18next';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ChartColumn } from 'lucide-react';
import { api } from '../api/client.js';
import { paletteColor } from '../appearance/themes.js';
import { useApp } from '../context/useApp.js';
import { useData } from '../hooks/useData.js';
import { categoryName, formatMoney, formatMonth } from '../utils/format.js';
import { Card, ErrorState, Spinner } from './ui.jsx';

function ChartTooltip({ active, payload, label, currency }) {
  const { t } = useTranslation();
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border border-border bg-surface px-3 py-2 text-xs shadow-lift">
      <p className="mb-1 font-semibold">{formatMonth(label)}</p>
      {payload.map((item) => <p key={item.dataKey} className="flex items-center gap-2"><span className="h-2 w-2 rounded-sm" style={{ background: item.color }} />{t(item.dataKey === 'income' ? 'dashboard:chartIncome' : 'dashboard:chartExpenses')} <span className="ms-auto font-semibold tabular-nums">{formatMoney(item.value, currency)}</span></p>)}
    </div>
  );
}

/** Six months of cash flow and this month's spending, on request. */
export default function MoneyInsights({ currency }) {
  const { t, i18n } = useTranslation();
  const { settings, darkMode } = useApp();
  const { data, loading, error, reload } = useData(() => api.get('/dashboard/charts').then((response) => response.data), 'charts');
  const color = (token) => paletteColor(settings.appearance?.preset || 'orbit', darkMode, token);
  if (loading) return <div className="panel"><Spinner /></div>;
  if (error || !data) return <div className="panel"><ErrorState icon={ChartColumn} title={t('finance:panel.insightsUnavailable')} error={error} onRetry={reload} /></div>;
  const rtl = i18n.dir() === 'rtl';
  const largest = Math.max(...data.categories.map((item) => item.value), 1);
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1.6fr_1fr]">
      <Card title={t('dashboard:ui.cashFlow')} description={t('dashboard:ui.incomeVsExpensesLast6Months')} actions={<p className="flex gap-3 text-xs text-muted">{[['income', 'success'], ['expenses', 'primary']].map(([key, token]) => <span key={key} className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-sm" style={{ background: color(token) }} />{t(`navigation:${key}`)}</span>)}</p>}>
        <div className="mt-2 h-52" dir="ltr">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data.cashflow} barGap={2} barCategoryGap="28%" margin={{ top: 4, right: 0, bottom: 0, left: 0 }}>
              <CartesianGrid vertical={false} />
              <XAxis dataKey="month" reversed={rtl} tickFormatter={(month) => formatMonth(month)} axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: color('muted') }} />
              <YAxis orientation={rtl ? 'right' : 'left'} width={52} axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: color('muted') }} tickFormatter={(value) => new Intl.NumberFormat(rtl ? 'ar-DZ' : 'en-DZ', { notation: 'compact' }).format(value)} />
              <Tooltip cursor={{ fill: color('hover') }} content={<ChartTooltip currency={currency} />} />
              <Bar dataKey="income" fill={color('success')} radius={[3, 3, 0, 0]} maxBarSize={22} isAnimationActive={false} />
              <Bar dataKey="expenses" fill={color('primary')} radius={[3, 3, 0, 0]} maxBarSize={22} isAnimationActive={false} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Card>
      <Card title={t('dashboard:ui.spending')} description={t('telegram:thisMonth')}>
        {data.categories.length ? (
          <ul className="mt-2 space-y-2.5">
            {data.categories.slice(0, 7).map((item) => (
              <li key={item.name} className="text-sm">
                <span className="flex justify-between gap-3"><span className="truncate">{categoryName(item.name)}</span><span className="shrink-0 font-medium tabular-nums">{formatMoney(item.value, currency)}</span></span>
                <span className="mt-1 block h-1.5 rounded-full bg-text/[.07]"><span className="block h-full rounded-full bg-primary" style={{ width: `${(item.value / largest) * 100}%` }} /></span>
              </li>
            ))}
          </ul>
        ) : <p className="py-8 text-center text-sm text-muted">{t('dashboard:ui.noExpensesRecordedThisMonth')}</p>}
      </Card>
    </div>
  );
}
