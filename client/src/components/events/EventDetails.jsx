import { useTranslation } from 'react-i18next';
import { BellPlus, BellRing, CalendarX2, ExternalLink, Globe, Info } from 'lucide-react';
import { displayValue, formatMoment } from '../../utils/format.js';
import { Banner, EmptyState, Modal, ModalActions, Spinner } from '../ui.jsx';
import { EventCover } from './EventCover.jsx';
import { EventFacts, EventStatus } from './EventCard.jsx';
import { eventLabel, leadTime, safeLink } from './eventModel.js';

/** Docks beside the catalog, so filters and scroll position stay exactly where they were. */
export function EventDetails({ open, item, loading, subscription, can, busy, onClose, onNotify, onUnfollow, onCustomize }) {
  const { t, i18n } = useTranslation();
  const language = i18n.resolvedLanguage;
  const tags = item ? [eventLabel(item.eventType, language), ...(item.categories || []).map((category) => eventLabel(category, language)), item.format && displayValue(item.format)].filter(Boolean) : [];
  const source = safeLink(item?.providerUrl);
  const website = safeLink(item?.website);
  const past = item && new Date(item.startsAt).getTime() <= Date.now();
  const spans = item?.endsAt && new Date(item.endsAt) > new Date(item.startsAt);
  return (
    <Modal open={open} onClose={onClose} variant="drawer" title={t('events:panel.details')} label={item?.title || t('events:panel.details')}>
      {loading ? <Spinner /> : !item ? (
        <EmptyState icon={CalendarX2} title={t('events:panel.gone')} description={t('events:panel.goneDetail')} action={<button type="button" className="btn-secondary" onClick={onClose}>{t('common:close')}</button>} />
      ) : (
        <>
          <EventCover item={item} natural eager className="rounded-lg border border-border" />
          <div className="mb-5 mt-4 space-y-4">
            <div>
              <h3 className="break-words font-display text-lg font-bold leading-snug">{item.title}</h3>
              {tags.length > 0 && <p className="mt-1 text-[13px] text-muted">{[...new Set(tags)].join(' · ')}</p>}
            </div>
            {(item.verificationStatus === 'unavailable' || item.scheduleStatus !== 'scheduled') && item.scheduleStatus && <Banner tone="warning" icon={Info}><EventStatus item={item} /> {t('events:panel.checkSource')}</Banner>}
            <div className="text-text">
              <EventFacts item={item} className="!text-sm !text-text" />
              {spans && <p className="ms-[23px] mt-0.5 text-xs text-muted">{t('events:panel.startsEnds', { start: formatMoment(item.startsAt), end: formatMoment(item.endsAt) })}</p>}
              {item.venue?.address && <p className="ms-[23px] mt-0.5 text-xs text-muted">{item.venue.address}</p>}
            </div>
            {subscription && (
              <div className="flex items-start gap-2.5 rounded-lg bg-surface-alt p-3 text-sm">
                <BellRing size={16} className="mt-0.5 shrink-0 text-success" />
                <div className="min-w-0 flex-1"><p className="font-semibold">{t('events:panel.following')}</p><p className="text-xs text-muted">{(subscription.reminderOffsetsMinutes || []).map((offset) => leadTime(Number(offset), t)).join(' · ')}</p></div>
                {can.customize && !past && <button type="button" className="btn-link" onClick={() => onCustomize(item)}>{t('events:ui.customize')}</button>}
              </div>
            )}
            {item.description && <p dir="auto" className="whitespace-pre-line break-words text-sm leading-6">{item.description}</p>}
            {(source || website) && (
              <div className="flex flex-wrap gap-x-5 gap-y-2">
                {source && <a className="btn-link" href={source} target="_blank" rel="noopener noreferrer"><ExternalLink size={15} />{t('events:panel.viewSource')}</a>}
                {website && <a className="btn-link" href={website} target="_blank" rel="noopener noreferrer"><Globe size={15} />{t('events:panel.website')}</a>}
              </div>
            )}
          </div>
          {!past && (subscription || can.follow) && (
            <ModalActions className="!mt-auto">
              {subscription
                ? <button type="button" className="btn-secondary" disabled={busy} onClick={() => onUnfollow(item)}>{t('events:ui.unfollow')}</button>
                : <button type="button" className="btn-primary flex-1" disabled={busy} onClick={() => onNotify(item)}><BellPlus size={16} />{t('events:ui.notifyMe')}</button>}
            </ModalActions>
          )}
        </>
      )}
    </Modal>
  );
}
