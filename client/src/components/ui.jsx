import { useOrbitReducedMotion } from '../animations/useOrbitReducedMotion.js';
import { ChevronDown, LoaderCircle, Search, X } from 'lucide-react';
import { cn, formatMoney } from '../utils/format.js';
import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { backdrop, drawer, modalDesktop, modalMobile, reduced } from '../animations/motionPresets.js';
import { useTranslation } from 'react-i18next';
import { useDialog } from '../hooks/useDialog.js';

export function PageHeader({ eyebrow, title, description, actions }) {
  return <header className="page-header"><div className="min-w-0">{eyebrow && <p className="eyebrow mb-2">{eyebrow}</p>}<h1 className="page-title">{title}</h1>{description && <p className="mt-1 max-w-2xl text-sm text-muted">{description}</p>}</div>{actions && <div className="flex flex-wrap gap-2">{actions}</div>}</header>;
}

/** A titled surface. `flush` lets list rows run edge to edge. */
export function Card({ title, description, actions, children, flush = false, className = '', ...props }) {
  return <section className={cn('panel min-w-0', className)} {...props}>
    {(title || actions) && <header className={cn('flex min-h-12 items-center justify-between gap-3 px-4 pt-3', flush ? 'pb-2' : 'pb-1')}><div className="min-w-0"><h2 className="card-title">{title}</h2>{description && <p className="mt-0.5 text-xs text-muted">{description}</p>}</div>{actions && <div className="flex shrink-0 items-center gap-1">{actions}</div>}</header>}
    {flush ? children : <div className={cn('px-4 pb-4', !(title || actions) && 'pt-4')}>{children}</div>}
  </section>;
}

const isMobile = () => window.matchMedia?.('(max-width: 639px)').matches ?? false;
const widths = { sm: 'max-w-sm', md: 'max-w-lg', lg: 'max-w-2xl' };

/** Centered dialog on desktop, bottom sheet on mobile. `variant="drawer"` docks it to the side instead. */
export function Modal({ open, onClose, title, label, description, children, wide = false, size, variant = 'dialog' }) {
  const { t, i18n } = useTranslation();
  const reduce = useOrbitReducedMotion();
  const [mobile, setMobile] = useState(isMobile);
  const ref = useDialog(open, onClose);
  useEffect(() => { const media = window.matchMedia?.('(max-width: 639px)'); if (!media) return undefined; const change = () => setMobile(media.matches); media.addEventListener('change', change); return () => media.removeEventListener('change', change); }, []);
  const side = variant === 'drawer' && !mobile;
  const preset = mobile ? modalMobile : side ? drawer(i18n.dir?.() === 'rtl') : modalDesktop;
  return <div className={cn('pointer-events-none fixed inset-0 z-[70] flex justify-center p-0', side ? 'items-stretch sm:justify-end' : 'items-end sm:items-center sm:p-5')}><AnimatePresence>{open && [
    <motion.div key="backdrop" {...(reduce ? reduced(backdrop) : backdrop)} className="pointer-events-auto absolute inset-0 bg-black/45" onMouseDown={onClose} />,
    <motion.section key="dialog" ref={ref} tabIndex={-1} {...(reduce ? reduced(preset) : preset)} role="dialog" aria-modal="true" aria-label={label || title} className={cn('pointer-events-auto relative flex w-full flex-col overflow-y-auto border border-border bg-surface shadow-lift outline-none', side ? 'h-full max-w-md border-y-0 border-e-0' : 'max-h-[92vh] rounded-t-2xl sm:rounded-[var(--orbit-radius)]', !side && widths[size || (wide ? 'lg' : 'md')])}>
      <header className="sticky top-0 z-10 flex items-center justify-between gap-4 border-b border-border bg-surface px-4 py-3 sm:px-5"><div className="min-w-0"><h2 className="break-words font-display text-base font-semibold">{title}</h2>{description && <p className="mt-0.5 text-xs text-muted">{description}</p>}</div><button type="button" className="icon-btn -me-1" onClick={onClose} aria-label={t('close')}><X size={18} /></button></header>
      <div className={cn('flex-1 p-4 sm:p-5', side && 'flex flex-col')}>{children}</div>
    </motion.section>
  ]}</AnimatePresence></div>;
}

/** Dialog footer. Stays visible while a long form scrolls. */
export function ModalActions({ children, className }) {
  return <div className={cn('sticky bottom-0 z-10 -mx-4 -mb-4 mt-5 flex flex-wrap justify-end gap-2 border-t border-border bg-surface px-4 py-3 pb-[max(.75rem,env(safe-area-inset-bottom))] max-sm:[&>.btn-primary]:flex-1 sm:-mx-5 sm:-mb-5 sm:px-5', className)}>{children}</div>;
}

/** Optional fields. Rendered only while open, so nothing hidden can block a submit. */
export function Disclosure({ label, children, defaultOpen = false }) {
  const [open, setOpen] = useState(defaultOpen);
  return <details className="group" open={open} onToggle={(event) => setOpen(event.currentTarget.open)}><summary className="btn-link cursor-pointer list-none py-1 [&::-webkit-details-marker]:hidden">{label}<ChevronDown size={15} className="transition-transform group-open:rotate-180" /></summary>{open && <div className="mt-3 space-y-4">{children}</div>}</details>;
}

/** Filter or view switcher. `options` is a list of [value, label, count?]. */
export function Tabs({ value, onChange, options, label, className }) {
  return <div role="group" aria-label={label} className={cn('tab-list', className)}>{options.map(([id, text, count]) => <button key={id} type="button" className="tab" aria-pressed={value === id} onClick={() => onChange(id)}>{text}{count !== undefined && <span className="text-xs font-medium tabular-nums text-muted">{count}</span>}</button>)}</div>;
}

export function SearchField({ value, onChange, label, className, ...props }) {
  const { t } = useTranslation();
  return <div className={cn('relative min-w-0', className)}><Search aria-hidden="true" className="pointer-events-none absolute inset-y-0 start-3 my-auto text-muted" size={16} /><input type="text" inputMode="search" className="field !ps-9 !pe-9" aria-label={label} placeholder={label} value={value} onChange={(event) => onChange(event.target.value)} {...props} />{value && <button type="button" className="absolute inset-y-0 end-1 my-auto grid h-7 w-7 place-items-center rounded-md text-muted hover:bg-hover" aria-label={t('common:panel.clearSearch')} onClick={() => onChange('')}><X size={15} /></button>}</div>;
}

/** A labelled switch row for settings. */
export function SwitchRow({ label, description, ...props }) {
  return <label className="flex cursor-pointer items-center justify-between gap-4 py-2.5 text-sm"><span className="min-w-0"><span className="block font-medium">{label}</span>{description && <span className="mt-0.5 block text-xs text-muted">{description}</span>}</span><input type="checkbox" role="switch" {...props} /></label>;
}

// Written out in full so Tailwind keeps the classes.
const bannerTones = { neutral: '', danger: 'banner-danger', warning: 'banner-warning', success: 'banner-success' };
export function Banner({ tone = 'neutral', icon: Icon, children, action }) {
  return <div role={tone === 'danger' ? 'alert' : 'status'} className={cn('banner', bannerTones[tone])}>{Icon && <Icon size={18} className="mt-0.5 shrink-0" />}<div className="min-w-0 flex-1 leading-5">{children}</div>{action}</div>;
}

export function EmptyState({ icon: Icon, title, description, action }) {
  return <div className="flex min-h-52 flex-col items-center justify-center px-6 py-10 text-center"><div className="mb-3 text-muted"><Icon size={26} strokeWidth={1.6} /></div><h3 className="font-display font-semibold">{title}</h3>{description && <p className="mt-1 max-w-sm text-sm text-muted">{description}</p>}{action && <div className="mt-4">{action}</div>}</div>;
}

export function ErrorState({ icon, title, error, onRetry }) {
  const { t } = useTranslation();
  return <div role="alert"><EmptyState icon={icon} title={title} description={error} action={<button type="button" className="btn-secondary" onClick={onRetry}>{t('retry')}</button>} /></div>;
}

export function StatusBadge({ children, tone = 'neutral' }) {
  const { t, i18n } = useTranslation();
  const colors = { success: 'bg-success/10 text-success', danger: 'bg-danger/10 text-danger', warning: 'bg-warning/10 text-warning', info: 'bg-selected text-primary', neutral: 'bg-surface-alt text-muted' };
  const value = String(children);
  return <span className={cn('badge', colors[tone])}>{!window.location.pathname.startsWith('/admin') && i18n.exists(`common:values.${value}`) ? t(`common:values.${value}`) : !window.location.pathname.startsWith('/admin') && i18n.exists(`common:status.${value}`) ? t(`common:status.${value}`) : value.replaceAll('_', ' ')}</span>;
}

export function Money({ value, currency, signed, className }) {
  const amount = Number(value) || 0; return <span className={cn('tabular-nums', signed && amount > 0 && 'text-success ', signed && amount < 0 && 'text-danger ', className)}>{signed && amount > 0 ? '+' : ''}{formatMoney(amount, currency)}</span>;
}

export function Spinner({ label }) { const { t } = useTranslation(); return <div className="flex min-h-52 items-center justify-center gap-3 text-sm text-muted"><LoaderCircle className="animate-spin" size={20} />{label || t('loading')}</div>; }

/** Placeholder rows shaped like the list that replaces them. */
export function SkeletonRows({ rows = 5 }) {
  const { t } = useTranslation();
  return <div role="status" aria-label={t('loading')}>{Array.from({ length: rows }, (_, index) => <div key={index} className="list-row"><span className="skeleton h-5 w-5 shrink-0 !rounded-full" /><span className="flex-1 space-y-2 py-1"><span className="skeleton block h-3 w-1/2" /><span className="skeleton block h-2.5 w-1/4" /></span><span className="skeleton h-3 w-14" /></div>)}</div>;
}
export function SkeletonPage() {
  return <div><div className="skeleton mb-6 h-6 w-40" /><div className="panel"><SkeletonRows rows={6} /></div></div>;
}
