import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { BellRing, CalendarSearch, CalendarX2, ListFilter, Settings2, X } from 'lucide-react';
import { api } from '../api/client.js';
import { useApp } from '../context/useApp.js';
import { useData } from '../hooks/useData.js';
import { useDebounced } from '../hooks/useDebounced.js';
import { usePaged } from '../hooks/usePaged.js';
import { cn, displayValue, formatDate, formatNumber } from '../utils/format.js';
import { EmptyState, ErrorState, PageHeader, SearchField, Tabs } from '../components/ui.jsx';
import { EventCard, EventCardSkeletons } from '../components/events/EventCard.jsx';
import { EventDetails } from '../components/events/EventDetails.jsx';
import { NotifyDialog } from '../components/events/EventNotifications.jsx';
import { eventControls, eventLabel } from '../components/events/eventModel.js';

const noFilters = { q: '', wilaya: '', category: '', type: '', format: '' };
const pageSize = 12;

/**
 * The event shown in the drawer. Cards already hold the full record, so the API is only
 * asked for links from elsewhere. The last one is remembered: refiltering behind the
 * drawer, or closing it, must not blank its content.
 */
function useEventDetail(id, known) {
  const [loaded, setLoaded] = useState({ id: null, item: null });
  const last = useRef(null);
  if (known) last.current = known;
  else if (loaded.item && loaded.id === id) last.current = loaded.item;
  const remembered = last.current?.externalId === id;
  useEffect(() => {
    if (!id || remembered) return undefined;
    let current = true;
    api.get(`/events/${encodeURIComponent(id)}`).then((response) => { if (current) setLoaded({ id, item: response.data }); }).catch(() => { if (current) setLoaded({ id, item: null }); });
    return () => { current = false; };
  }, [id, remembered]);
  return { detail: !id || remembered ? last.current : null, missing: Boolean(id) && !remembered && loaded.id === id };
}

function FilterSelect({ name, value, options, onChange }) {
  const { t, i18n } = useTranslation();
  // A single choice would not narrow anything.
  if (!value && (options || []).length < 2) return null;
  return (
    <select className="field min-w-0 max-sm:order-2 max-sm:!w-auto max-sm:flex-[1_1_40%] sm:!w-44" aria-label={t(`events:panel.filters.${name}`)} value={value} onChange={(event) => onChange(event.target.value)}>
      <option value="">{t(`events:panel.filters.${name}All`)}</option>
      {(options || []).map((option) => <option key={option.slug} value={option.slug}>{name === 'format' ? displayValue(option.slug) : eventLabel(option, i18n.resolvedLanguage)} ({formatNumber(option.count)})</option>)}
    </select>
  );
}

export default function Events() {
  const { t } = useTranslation();
  const app = useApp();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [tab, setTab] = useState(params.get('tab') === 'following' ? 'following' : 'discover');
  const [filters, setFilters] = useState(noFilters);
  const [moreFilters, setMoreFilters] = useState(false);
  const [request, setRequest] = useState(null);
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState('');
  const openedHere = useRef(false);
  const working = useRef(false);

  const q = useDebounced(filters.q.trim());
  const query = { ...filters, q };
  const active = Object.fromEntries(Object.entries(query).filter(([, value]) => value));
  // Filters only ever refetch the catalog. Choices, follows and preferences load once.
  const catalog = usePaged((page) => api.get('/events', { params: { ...active, page, limit: pageSize } }), JSON.stringify(active));
  const options = useData(() => api.get('/events/filters').then((response) => response.data), 'filters');
  const follows = useData(() => api.get('/events/following').then((response) => response.data), 'following');
  const preferences = useData(() => api.get('/events/preferences').then((response) => response.data), 'preferences');

  const effective = preferences.data?.effective;
  const can = eventControls(effective?.admin);
  const subscriptions = (follows.data || []).filter((row) => row.event);
  const subscriptionOf = (item) => subscriptions.find((row) => row.externalEventId === item?.externalId);
  const now = Date.now();
  const byStart = (a, b) => new Date(a.event.startsAt) - new Date(b.event.startsAt);
  const upcoming = subscriptions.filter((row) => new Date(row.event.startsAt).getTime() > now).sort(byStart);
  const past = subscriptions.filter((row) => new Date(row.event.startsAt).getTime() <= now).sort((a, b) => byStart(b, a));

  // The open event is part of the address, so it can be linked to and Back closes it.
  const openId = params.get('event');
  const known = openId && ((catalog.items || []).find((item) => item.externalId === openId) || subscriptions.find((row) => row.externalEventId === openId)?.event);
  const { detail, missing } = useEventDetail(openId, known);

  const items = catalog.items || [];
  const filtered = Object.keys(active).length > 0;
  const hiddenFilters = ['type', 'format'].filter((key) => filters[key]).length;
  const featured = filtered ? [] : items.filter((item) => item.orbitVisibility?.status === 'featured');
  const rest = filtered ? items : items.filter((item) => item.orbitVisibility?.status !== 'featured');
  const setFilter = (key) => (value) => setFilters((current) => ({ ...current, [key]: value }));

  const openDetails = (item) => {
    openedHere.current = true;
    setParams((current) => { const next = new URLSearchParams(current); next.set('event', item.externalId); return next; });
  };
  const closeDetails = () => {
    if (openedHere.current) { openedHere.current = false; navigate(-1); return; }
    setParams((current) => { const next = new URLSearchParams(current); next.delete('event'); return next; }, { replace: true });
  };
  const ask = (item, edit = false) => { setError(''); setRequest((current) => ({ id: (current?.id || 0) + 1, open: true, item, edit, subscription: edit ? subscriptionOf(item) : null })); };
  const dismiss = () => { setRequest((current) => ({ ...current, open: false })); setError(''); };

  /** Run one change at a time; the interface only updates after the server has accepted it. */
  async function change(item, send) {
    if (working.current) return false;
    working.current = true;
    setBusy(item.externalId);
    setError('');
    try {
      const response = await send();
      if (!(await follows.reload()) && response.data?.externalEventId) {
        // Saved, but the list could not be refreshed: show what the server returned.
        follows.setData((rows) => [...(rows || []).filter((row) => row.externalEventId !== item.externalId), ...(response.data.status === 'active' ? [{ ...response.data, event: item }] : [])]);
      }
      return true;
    } catch (failure) {
      setError(failure.message);
      return false;
    } finally {
      working.current = false;
      setBusy(null);
    }
  }
  async function submit(payload) {
    const { item, edit } = request;
    const path = `/events/${item.externalId}/follow`;
    if (!(await change(item, () => edit ? api.patch(path, payload) : api.post(path, payload)))) return;
    dismiss();
    app?.toast(t(edit ? 'events:panel.saved' : 'events:panel.followed'));
  }
  async function unfollow(item) {
    const previous = subscriptionOf(item);
    const path = `/events/${item.externalId}/follow`;
    if (!(await change(item, () => api.delete(path)))) return;
    const restore = {
      ...(can.timing && previous?.reminderOffsetsMinutes?.length ? { defaultReminderOffsetsMinutes: previous.reminderOffsetsMinutes } : {}),
      ...(can.channels && previous?.deliveryChannels?.length ? { deliveryChannels: previous.deliveryChannels } : {}),
    };
    app?.toast(t('events:panel.unfollowed'), 'success', new Date(item.startsAt) > new Date() ? { label: t('common:panel.undo'), onSelect: () => change(item, () => api.post(path, restore)) } : null);
  }

  const card = (item, index, extra) => (
    <EventCard key={item._id} item={item} following={Boolean(subscriptionOf(item))} can={can} busy={busy === item.externalId} eager={index < 3} tagged={filtered} onOpen={openDetails} onNotify={ask} onUnfollow={unfollow} onCustomize={(value) => ask(value, true)} {...extra} />
  );
  return (
    <>
      <PageHeader
        title={t('events:title')}
        description={t('events:panel.intro')}
        actions={<Link to="/panel/settings?tab=events" aria-label={t('events:panel.preferences')} className="btn-secondary max-sm:!w-11 max-sm:!px-0"><Settings2 size={16} /><span className="max-sm:hidden">{t('events:panel.preferences')}</span></Link>}
      />
      <Tabs className="mb-3" label={t('events:title')} value={tab} onChange={setTab} options={[['discover', t('events:ui.discover')], ['following', t('events:panel.following'), formatNumber(upcoming.length)]]} />
      {error && !request?.open && <div role="alert" className="banner banner-danger mb-4"><span className="flex-1">{error}</span><button type="button" aria-label={t('close')} onClick={() => setError('')}><X size={16} /></button></div>}

      {tab === 'discover' && (
        <>
          <div role="search" className="mb-5 space-y-2">
            <div className="flex flex-wrap gap-2">
              <SearchField className="min-w-56 flex-1" value={filters.q} onChange={setFilter('q')} label={t('events:panel.search')} />
              <FilterSelect name="wilaya" value={filters.wilaya} options={options.data?.wilayas} onChange={setFilter('wilaya')} />
              <FilterSelect name="category" value={filters.category} options={options.data?.categories} onChange={setFilter('category')} />
              {((options.data?.types || []).length > 1 || (options.data?.formats || []).length > 1) && <button type="button" aria-label={t('events:panel.moreFilters')} className={cn('btn-secondary max-sm:order-1 max-sm:!w-11 max-sm:!px-0', hiddenFilters > 0 && '!border-primary')} aria-expanded={moreFilters} onClick={() => setMoreFilters(!moreFilters)}><ListFilter size={16} /><span className="max-sm:hidden">{t('events:panel.moreFilters')}</span>{hiddenFilters > 0 && <span className="max-sm:hidden">({formatNumber(hiddenFilters)})</span>}</button>}
              {Object.values(filters).some(Boolean) && <button type="button" className="btn-ghost max-sm:order-3" onClick={() => setFilters(noFilters)}><X size={16} />{t('events:panel.clearFilters')}</button>}
            </div>
            {moreFilters && (
              <div className="flex gap-2">
                <FilterSelect name="type" value={filters.type} options={options.data?.types} onChange={setFilter('type')} />
                <FilterSelect name="format" value={filters.format} options={options.data?.formats} onChange={setFilter('format')} />
              </div>
            )}
          </div>
          {catalog.loading ? <EventCardSkeletons /> : catalog.error && !items.length ? (
            <div className="panel"><ErrorState icon={CalendarX2} title={t('events:panel.unavailable')} error={catalog.error} onRetry={catalog.reload} /></div>
          ) : !items.length ? (
            <div className="panel">
              {filtered
                ? <EmptyState icon={CalendarSearch} title={t('events:panel.noMatches')} description={t('events:panel.noMatchesDetail')} action={<button type="button" className="btn-secondary" onClick={() => setFilters(noFilters)}>{t('events:panel.clearFilters')}</button>} />
                : <EmptyState icon={CalendarSearch} title={t('events:panel.empty')} description={t('events:panel.emptyDetail')} />}
            </div>
          ) : (
            <div aria-busy={catalog.refreshing} className={cn('space-y-8 transition-opacity', catalog.refreshing && 'opacity-60')}>
              {featured.length > 0 && (
                <section aria-labelledby="featured-events">
                  <h2 id="featured-events" className="mb-3 font-display text-base font-semibold">{t('events:panel.featuredEvents')}</h2>
                  <div className="event-grid">{featured.map((item, index) => card(item, index))}</div>
                </section>
              )}
              {rest.length > 0 && (
                <section aria-labelledby="upcoming-events">
                  <h2 id="upcoming-events" className="mb-3 font-display text-base font-semibold" aria-live="polite">{filtered ? t('events:panel.results', { number: formatNumber(catalog.total ?? rest.length) }) : t('events:panel.upcomingEvents')}</h2>
                  <div className="event-grid">{rest.map((item, index) => card(item, index + featured.length))}</div>
                </section>
              )}
              {catalog.error && <p role="alert" className="text-center text-sm text-danger">{catalog.error}</p>}
              {catalog.hasMore && <div className="text-center"><button type="button" className="btn-secondary" disabled={catalog.loadingMore} onClick={catalog.loadMore}>{t(catalog.loadingMore ? 'loading' : 'events:panel.loadMore')}</button></div>}
            </div>
          )}
        </>
      )}

      {tab === 'following' && (
        follows.loading ? <EventCardSkeletons count={3} /> : follows.error && !follows.data ? (
          <div className="panel"><ErrorState icon={BellRing} title={t('events:panel.unavailable')} error={follows.error} onRetry={follows.reload} /></div>
        ) : !subscriptions.length ? (
          <div className="panel"><EmptyState icon={BellRing} title={t('events:ui.youAreNotFollowingAnyEventsYet')} description={t('events:panel.followingHint')} action={<button type="button" className="btn-primary" onClick={() => setTab('discover')}>{t('events:panel.browse')}</button>} /></div>
        ) : (
          <div className="space-y-8">
            {upcoming.length > 0 && (
              <section aria-labelledby="followed-events">
                <h2 id="followed-events" className="mb-3 font-display text-base font-semibold">{t('events:panel.upcomingEvents')}</h2>
                <div className="event-grid">{upcoming.map((row, index) => card(row.event, index, { subscription: row, next: index === 0 }))}</div>
              </section>
            )}
            {past.length > 0 && (
              <section aria-labelledby="past-events">
                <h2 id="past-events" className="mb-3 font-display text-base font-semibold">{t('events:panel.pastEvents')}</h2>
                <div className="panel">
                  {past.map((row) => (
                    <div key={row._id} className="list-row">
                      <button type="button" className="min-w-0 flex-1 text-start" onClick={() => openDetails(row.event)}><span className="block truncate text-sm font-medium">{row.event.title}</span><span className="block text-xs text-muted">{formatDate(row.event.startsAt)}</span></button>
                      <button type="button" className="btn-ghost btn-sm" disabled={busy === row.externalEventId} onClick={() => unfollow(row.event)}>{t('events:ui.unfollow')}</button>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </div>
        )
      )}

      <EventDetails
        open={Boolean(openId)}
        item={detail}
        loading={Boolean(openId) && !detail && !missing}
        subscription={subscriptionOf(detail)}
        can={can}
        busy={Boolean(detail) && busy === detail.externalId}
        onClose={closeDetails}
        onNotify={ask}
        onUnfollow={unfollow}
        onCustomize={(item) => ask(item, true)}
      />
      <NotifyDialog request={request} effective={effective} can={can} busy={Boolean(request) && busy === request.item.externalId} error={error} onClose={dismiss} onSubmit={submit} />
    </>
  );
}
