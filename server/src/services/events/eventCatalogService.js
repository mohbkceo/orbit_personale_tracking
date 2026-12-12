import { DzEvent } from '../../models/DzEvent.js';
import { AppError } from '../../utils/AppError.js';
import { escapeRegex } from '../../utils/query.js';
import { getEventSettings } from './eventSettingsService.js';

// The provider uses both words for an event people attend.
const inPerson = ['physical', 'in-person'];
const formatValues = (format) => inPerson.includes(format) ? inPerson : [format];

// Letters people commonly type without their accents or hamza.
const variants = ['aàâäá', 'cç', 'eéèêë', 'iîïí', 'oôöó', 'uùûüú', 'اأإآ', 'هة', 'يى'];
const combiningMarks = /[̀-ͯ]/g;
/** A literal, case-insensitive search that also ignores accents. User input never acts as a pattern. */
export function searchPattern(query) {
  const plain = query.normalize('NFD').replace(combiningMarks, '').normalize('NFC');
  const source = Array.from(plain, (char) => {
    const letters = variants.find((group) => group.includes(char.toLowerCase()));
    return letters ? `[${letters}]` : escapeRegex(char);
  }).join('');
  return new RegExp(source, 'i');
}

const searchable = ['title', 'venue.name', 'wilaya.names.fr', 'wilaya.names.en', 'wilaya.names.ar', 'categories.labels.fr', 'categories.labels.en', 'categories.labels.ar'];

/** Upcoming events this installation may show, narrowed by the requested filters. */
export async function eventCatalogFilter({ wilaya, category, type, format, q } = {}) {
  const { value: settings } = await getEventSettings();
  const { catalog } = settings;
  if (!settings.integration.enabled || !catalog.enabled) throw new AppError('Event catalog is unavailable', 503);
  const filter = { provider: 'dzevent', 'orbitVisibility.status': { $ne: 'hidden' }, startsAt: { $gt: new Date() }, scheduleStatus: { $ne: 'cancelled' } };
  const constraints = [
    ['wilaya.slug', wilaya && [wilaya], catalog.allowedWilayas],
    ['categories.slug', category && [category], catalog.allowedCategories],
    ['eventType.slug', type && [type], catalog.allowedTypes],
    ['format', format && formatValues(format), catalog.allowedFormats],
  ];
  for (const [path, requested, allowed] of constraints) {
    const values = requested && allowed.length ? requested.filter((value) => allowed.includes(value)) : requested;
    if (values && !values.length) throw new AppError('Filter is outside the allowed catalog', 400);
    if (values) filter[path] = { $in: values };
    else if (allowed.length) filter[path] = { $in: allowed };
  }
  if (q) {
    const match = searchPattern(q);
    filter.$or = searchable.map((path) => ({ [path]: match }));
  }
  return filter;
}

const countBy = (slug, labels) => [
  { $match: { [slug]: { $nin: [null, ''] } } },
  { $group: { _id: `$${slug}`, labels: { $first: `$${labels}` }, count: { $sum: 1 } } },
  { $sort: { count: -1, _id: 1 } },
  { $limit: 100 },
];
const option = (row) => ({ slug: row._id, ...(row.labels ? { labels: row.labels } : {}), count: row.count });

/** Choices that lead somewhere: values used by upcoming events, with the provider's own labels. */
export async function eventFilterOptions() {
  const match = await eventCatalogFilter();
  const { value: settings } = await getEventSettings();
  const [result] = await DzEvent.aggregate([
    { $match: match },
    { $facet: {
      wilayas: countBy('wilaya.slug', 'wilaya.names'),
      types: countBy('eventType.slug', 'eventType.labels'),
      categories: [{ $unwind: '$categories' }, ...countBy('categories.slug', 'categories.labels')],
      formats: [
        { $match: { format: { $nin: [null, ''] } } },
        { $group: { _id: { $cond: [{ $in: ['$format', inPerson] }, 'physical', '$format'] }, count: { $sum: 1 } } },
        { $sort: { count: -1 } },
      ],
    } },
  ]);
  // An event can carry several categories; only the permitted ones are offered.
  const permitted = settings.catalog.allowedCategories;
  return {
    wilayas: result.wilayas.map(option),
    types: result.types.map(option),
    categories: result.categories.filter((row) => !permitted.length || permitted.includes(row._id)).map(option),
    formats: result.formats.map(option),
  };
}
