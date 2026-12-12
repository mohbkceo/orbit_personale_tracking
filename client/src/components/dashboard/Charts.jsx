import { memo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { chartPalette } from '../../appearance/charts.js';
import { categoryName, cn, formatCompact, formatMoney, formatNumber, formatPercent, formatSpan, formatTick } from '../../utils/format.js';

const useRtl = () => useTranslation().i18n.dir() === 'rtl';

function Legend({ items }) {
  return <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">{items.map(([label, color]) => <li key={label} className="flex items-center gap-1.5"><span aria-hidden="true" className="h-2 w-2 rounded-sm" style={{ background: color }} />{label}</li>)}</ul>;
}

/** Same readout everywhere: the interval, then each value beside its series. */
function Readout({ title, rows }) {
  const rtl = useRtl();
  return (
    <div dir={rtl ? 'rtl' : 'ltr'} className="min-w-36 rounded-lg border border-border bg-surface px-3 py-2 text-xs text-text shadow-lift">
      <p className="mb-1 text-muted">{title}</p>
      {rows.map(([label, value, color]) => <p key={label} className="flex items-center gap-2 leading-5">{color && <span aria-hidden="true" className="h-0.5 w-3 rounded-full" style={{ background: color }} />}<span className="text-muted">{label}</span><span className="ms-auto ps-3 font-semibold tabular-nums">{value}</span></p>)}
    </div>
  );
}
const SeriesTooltip = ({ active, payload, rows }) => active && payload?.length ? <Readout title={formatSpan(payload[0].payload.from, payload[0].payload.to)} rows={rows(payload[0].payload)} /> : null;

/** The same numbers as a table, for screen readers. */
function DataTable({ caption, head, rows }) {
  return <table className="sr-only"><caption>{caption}</caption><thead><tr>{head.map((cell) => <th key={cell} scope="col">{cell}</th>)}</tr></thead><tbody>{rows.map((row) => <tr key={row[0]}>{row.map((cell, index) => index ? <td key={index}>{cell}</td> : <th key={index} scope="row">{cell}</th>)}</tr>)}</tbody></table>;
}

function axes({ colors, rtl, granularity, format }) {
  const tick = { fontSize: 11, fill: colors.axis };
  return [
    <CartesianGrid key="grid" vertical={false} stroke={colors.grid} />,
    <XAxis key="x" dataKey="from" reversed={rtl} tickFormatter={(key) => formatTick(key, granularity)} axisLine={false} tickLine={false} tick={tick} tickMargin={8} minTickGap={24} />,
    <YAxis key="y" orientation={rtl ? 'right' : 'left'} width={44} axisLine={false} tickLine={false} tick={tick} tickCount={4} allowDecimals={false} tickFormatter={format} />,
  ];
}

export const ActivityChart = memo(function ActivityChart({ series, granularity, currency, income, expenses, dark }) {
  const { t } = useTranslation();
  const rtl = useRtl();
  const colors = chartPalette(dark);
  const keys = [income && 'income', expenses && 'expenses'].filter(Boolean);
  const label = { income: t('dashboard:chartIncome'), expenses: t('dashboard:chartExpenses') };
  const money = (value) => formatMoney(value, currency);
  return (
    <>
      <Legend items={keys.map((key) => [label[key], colors[key]])} />
      <div className="mt-3 h-52" dir="ltr" aria-hidden="true">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={series} margin={{ top: 6, right: rtl ? 0 : 6, bottom: 0, left: rtl ? 6 : 0 }}>
            {axes({ colors, rtl, granularity, format: formatCompact })}
            <Tooltip cursor={{ stroke: colors.axis, strokeWidth: 1, strokeOpacity: 0.5 }} content={<SeriesTooltip rows={(row) => [...keys.map((key) => [label[key], money(row[key]), colors[key]]), ...(keys.length > 1 ? [[t('dashboard:ui.net'), money(row.income - row.expenses)]] : [])]} />} />
            {keys.map((key) => <Area key={key} type="monotone" dataKey={key} stroke={colors[key]} strokeWidth={2} fill={colors[key]} fillOpacity={0.1} dot={series.length < 3 ? { r: 4, fill: colors[key], fillOpacity: 1, strokeWidth: 0 } : false} activeDot={{ r: 4, fill: colors[key], stroke: colors.surface, strokeWidth: 2 }} isAnimationActive={false} />)}
          </AreaChart>
        </ResponsiveContainer>
      </div>
      <DataTable caption={t('dashboard:panel.activity')} head={[t('dashboard:panel.period'), ...keys.map((key) => label[key])]} rows={series.map((row) => [formatSpan(row.from, row.to), ...keys.map((key) => money(row[key]))])} />
    </>
  );
});

export const CategoryChart = memo(function CategoryChart({ categories, total, currency, dark }) {
  const { t } = useTranslation();
  const [active, setActive] = useState(null);
  const colors = chartPalette(dark);
  const color = (item, index) => item.name === 'Other' ? colors.other : colors.slices[index];
  const share = (value) => value / total < 0.01 ? `<${formatPercent(1)}` : formatPercent((value / total) * 100);
  const name = (item) => item.folded > 1 ? t('dashboard:panel.otherCategories', { number: formatNumber(item.folded) }) : categoryName(item.name);
  return (
    <div className="flex flex-col items-center gap-4 sm:flex-row lg:flex-col xl:flex-row">
      <div className="relative h-40 w-40 shrink-0" dir="ltr" aria-hidden="true">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie data={categories} dataKey="value" nameKey="name" startAngle={90} endAngle={-270} innerRadius="66%" outerRadius="100%" stroke={colors.surface} strokeWidth={2} isAnimationActive={false} onMouseEnter={(_, index) => setActive(index)} onMouseLeave={() => setActive(null)}>
              {categories.map((item, index) => <Cell key={item.name} fill={color(item, index)} fillOpacity={active === null || active === index ? 1 : 0.35} />)}
            </Pie>
            <Tooltip allowEscapeViewBox={{ x: true, y: true }} wrapperStyle={{ zIndex: 10 }} content={({ active: open, payload }) => open && payload?.length ? <Readout title={name(payload[0].payload)} rows={[[share(payload[0].value), formatMoney(payload[0].value, currency)]]} /> : null} />
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 grid place-content-center px-6 text-center">
          <span className="text-[11px] text-muted">{t('dashboard:panel.totalSpent')}</span>
          <span className="font-display text-sm font-bold leading-5">{total >= 1e6 ? formatMoney(total, currency, true) : formatMoney(total, currency)}</span>
        </div>
      </div>
      <ul className="w-full min-w-0 flex-1 space-y-0.5 text-[13px]">
        {categories.map((item, index) => (
          <li key={item.name} onMouseEnter={() => setActive(index)} onMouseLeave={() => setActive(null)} className={cn('-mx-1.5 flex items-center gap-2 rounded px-1.5 py-1', active === index && 'bg-hover')}>
            <span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-sm" style={{ background: color(item, index) }} />
            <span className="min-w-0 flex-1 truncate">{name(item)}</span>
            <span className="shrink-0 font-medium tabular-nums">{formatMoney(item.value, currency)}</span>
            <span className="w-9 shrink-0 text-end text-xs tabular-nums text-muted">{share(item.value)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
});

export const ProductivityChart = memo(function ProductivityChart({ series, granularity, dark }) {
  const { t } = useTranslation();
  const rtl = useRtl();
  const colors = chartPalette(dark);
  const label = { completed: t('dashboard:panel.completed'), created: t('dashboard:panel.created') };
  const keys = ['completed', 'created'];
  return (
    <>
      <Legend items={keys.map((key) => [label[key], colors[key]])} />
      <div className="mt-3 h-44" dir="ltr" aria-hidden="true">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={series} barGap={2} barCategoryGap="28%" margin={{ top: 6, right: 0, bottom: 0, left: 0 }}>
            {axes({ colors, rtl, granularity, format: formatNumber })}
            <Tooltip cursor={{ fill: colors.cursor }} content={<SeriesTooltip rows={(row) => keys.map((key) => [label[key], formatNumber(row[key]), colors[key]])} />} />
            {(rtl ? [...keys].reverse() : keys).map((key) => <Bar key={key} dataKey={key} fill={colors[key]} radius={[4, 4, 0, 0]} maxBarSize={20} isAnimationActive={false} />)}
          </BarChart>
        </ResponsiveContainer>
      </div>
      <DataTable caption={t('dashboard:panel.productivity')} head={[t('dashboard:panel.period'), ...keys.map((key) => label[key])]} rows={series.map((row) => [formatSpan(row.from, row.to), ...keys.map((key) => formatNumber(row[key]))])} />
    </>
  );
});
