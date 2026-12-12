import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { BellPlus, BellRing, CalendarDays, MapPin, SlidersHorizontal, Star, Video } from 'lucide-react';
import { cn, displayValue, formatEventDates, formatSoon } from '../../utils/format.js';
import { StatusBadge } from '../ui.jsx';
import { EventCover } from './EventCover.jsx';
import { eventLabel, eventPlace, leadTime } from './eventModel.js';

/** A change of plan matters more than any other label. */
export function EventStatus({ item }) {
  const status = item.verificationStatus === 'unavailable' ? 'unavailable' : ['postponed', 'cancelled'].includes(item.scheduleStatus) ? item.scheduleStatus : null;
  const { t } = useTranslation();
  if (!status) return null;
  return <StatusBadge tone={status === 'cancelled' ? 'danger' : 'warning'}>{status === 'unavailable' ? t('events:panel.unverified') : status}</StatusBadge>;
}

export function EventFacts({ item, className }) {
  const { t, i18n } = useTranslation();
  const place = eventPlace(item, i18n.resolvedLanguage);
  const online = item.format === 'online';
  const soon = formatSoon(item.startsAt);
  return (
    <div className={cn('space-y-1 text-[13px] text-muted', className)}>
      <p className="flex items-start gap-2"><CalendarDays size={15} className="mt-0.5 shrink-0" /><span><span className="sr-only">{t('events:panel.when')}: </span><time dateTime={item.startsAt}>{formatEventDates(item.startsAt, item.endsAt)}</time>{soon && <span className="font-semibold text-primary"> · {soon}</span>}</span></p>
      <p className="flex items-start gap-2">{online ? <Video size={15} className="mt-0.5 shrink-0" /> : <MapPin size={15} className="mt-0.5 shrink-0" />}<span className="line-clamp-1 min-w-0"><span className="sr-only">{t('events:panel.where')}: </span>{online ? displayValue('online') : place || t('events:ui.algeria')}</span></p>
    </div>
  );
}

/** Image, title, when and where, then one action. Everything else lives in the details. */
export function EventCard({ item, subscription, following, next, tagged, can, busy, eager, onOpen, onNotify, onUnfollow, onCustomize }) {
  const { t, i18n } = useTranslation();
  const titleId = useId();
  const topic = eventLabel(item.categories?.[0], i18n.resolvedLanguage) || eventLabel(item.eventType, i18n.resolvedLanguage) || (item.format && displayValue(item.format));
  return (
    <article aria-labelledby={titleId} className="panel group relative flex min-w-0 flex-col overflow-hidden transition-colors hover:border-text/25">
      <div className="relative">
        <EventCover item={item} eager={eager} />
        {(next || (tagged && item.orbitVisibility?.status === 'featured')) && <span className="absolute start-2.5 top-2.5 inline-flex items-center gap-1 rounded-md bg-surface px-2 py-0.5 text-[11px] font-semibold text-text">{!next && <Star size={11} className="fill-primary text-primary" />}{t(next ? 'events:panel.nextUp' : 'events:panel.featured')}</span>}
      </div>
      <div className="flex flex-1 flex-col p-4">
        {topic && <p className="mb-1 truncate text-xs text-muted">{topic}</p>}
        <h3 id={titleId} className="font-display text-[15px] font-semibold leading-snug">
          {/* The title's hit area covers the whole card; buttons below sit above it. */}
          <button type="button" onClick={() => onOpen(item)} className="line-clamp-2 text-start after:absolute after:inset-0 group-hover:underline group-hover:underline-offset-2">{item.title}</button>
        </h3>
        <EventFacts item={item} className="mt-2" />
        {subscription && <p className="mt-2 flex items-start gap-2 text-[13px] text-muted"><BellRing size={15} className="mt-0.5 shrink-0" /><span className="line-clamp-2">{(subscription.reminderOffsetsMinutes || []).map((offset) => leadTime(Number(offset), t)).join(' · ') || t('events:ui.none')}</span></p>}
        <div className="mt-auto flex items-center gap-2 pt-4">
          <EventStatus item={item} />
          {following ? (
            <>
              <span className="flex min-w-0 flex-1 items-center gap-1.5 text-[13px] font-semibold text-success"><BellRing size={15} className="shrink-0" /><span className="truncate">{t('events:panel.following')}</span></span>
              {can.customize && <button type="button" className="icon-btn relative z-10" aria-label={t('events:ui.customize')} title={t('events:panel.customizeNotifications')} aria-describedby={titleId} disabled={busy} onClick={() => onCustomize(item)}><SlidersHorizontal size={16} /></button>}
              <button type="button" className="btn-secondary btn-sm relative z-10" aria-describedby={titleId} disabled={busy} onClick={() => onUnfollow(item)}>{t('events:ui.unfollow')}</button>
            </>
          ) : can.follow && (
            <button type="button" className="btn-secondary relative z-10 min-w-0 flex-1" aria-describedby={titleId} disabled={busy} onClick={() => onNotify(item)}><BellPlus size={16} className="text-primary" />{t('events:ui.notifyMe')}</button>
          )}
        </div>
      </div>
    </article>
  );
}

export function EventCardSkeletons({ count = 6 }) {
  const { t } = useTranslation();
  return (
    <div role="status" aria-label={t('loading')} className="event-grid">
      {Array.from({ length: count }, (_, index) => (
        <div key={index} className="panel overflow-hidden">
          <div className="aspect-[1.6] bg-text/[.06]" />
          <div className="space-y-2.5 p-4"><div className="skeleton h-4 w-4/5" /><div className="skeleton h-3 w-3/5" /><div className="skeleton h-3 w-2/5" /><div className="skeleton !mt-4 h-9 w-full" /></div>
        </div>
      ))}
    </div>
  );
}
