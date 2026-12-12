import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Briefcase, CalendarDays, Cpu, GraduationCap, HeartPulse, Music, Palette, Sprout, Trophy } from 'lucide-react';
import { cn } from '../../utils/format.js';
import { eventCover } from './eventModel.js';

// Matched against category and type slugs, in the provider's languages.
const visuals = [
  [/music|musique|concert|jazz/, Music],
  [/sport|marathon|football/, Trophy],
  [/tech|numeri|digital|informati|startup/, Cpu],
  [/agri|environ/, Sprout],
  [/sante|health|medic/, HeartPulse],
  [/art|cultur|film|cinema|theat|expo-photo/, Palette],
  [/educ|formation|workshop|atelier|conf|scien|academ/, GraduationCap],
  [/business|affaires|econom|industr|commerce|salon|exhibition|foire/, Briefcase],
];

/** Neutral artwork for events without a usable image. It never pretends to show the event. */
function Placeholder({ item }) {
  const slugs = [...(item.categories || []).map((category) => category?.slug), item.eventType?.slug].filter(Boolean).join(' ').toLowerCase();
  const Icon = visuals.find(([pattern]) => pattern.test(slugs))?.[1] || CalendarDays;
  return (
    <span data-testid="event-cover-fallback" aria-hidden="true" className="absolute inset-0 grid place-items-center overflow-hidden bg-selected text-primary">
      <svg viewBox="0 0 320 200" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 h-full w-full" fill="none" stroke="currentColor">
        <g opacity=".22" strokeWidth="1.2">
          <ellipse cx="160" cy="100" rx="64" ry="64" />
          <ellipse cx="160" cy="100" rx="118" ry="46" transform="rotate(-24 160 100)" />
          <ellipse cx="160" cy="100" rx="186" ry="76" transform="rotate(-24 160 100)" />
        </g>
        <circle cx="267" cy="54" r="5" fill="currentColor" stroke="none" opacity=".75" />
        <circle cx="62" cy="122" r="3.5" fill="currentColor" stroke="none" opacity=".45" />
      </svg>
      <Icon size={30} strokeWidth={1.6} className="relative" />
    </span>
  );
}

/**
 * The event's own picture in a box whose size never depends on loading.
 * `natural` keeps the picture's proportions (details); otherwise it is cropped to 16:10 (cards).
 */
export function EventCover({ item, natural = false, eager = false, className }) {
  const { t } = useTranslation();
  const cover = eventCover(item);
  const [failed, setFailed] = useState(null);
  const usable = cover && failed !== cover.src;
  // Very tall posters and very wide banners are kept within readable limits.
  const ratio = natural && usable && cover.width ? Math.min(2.2, Math.max(0.9, cover.width / cover.height)) : 1.6;
  return (
    <div className={cn('relative w-full overflow-hidden bg-surface-alt', className)} style={{ aspectRatio: ratio }}>
      {usable ? (
        <img
          key={cover.src}
          src={cover.src}
          alt={cover.alt || t('events:panel.coverAlt', { title: item.title })}
          width={cover.width || 1600}
          height={cover.height || 1000}
          loading={eager ? 'eager' : 'lazy'}
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setFailed(cover.src)}
          className={cn('absolute inset-0 h-full w-full', natural ? 'object-contain' : 'object-cover')}
        />
      ) : <Placeholder item={item} />}
    </div>
  );
}
