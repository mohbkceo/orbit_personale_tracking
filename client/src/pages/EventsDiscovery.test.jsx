// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import Events from './Events.jsx';
import { api } from '../api/client.js';
import i18n from '../i18n/index.js';

vi.mock('../api/client.js', () => ({ api: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() } }));

const event = (id, title, extra = {}) => ({
  _id: `event-${id}`, externalId: String(id), title, startsAt: '2030-10-21T09:00:00.000Z', scheduleStatus: 'scheduled', format: 'physical',
  orbitVisibility: { status: 'visible' }, venue: { name: 'CIC' }, wilaya: { slug: 'alger', names: { en: 'Algiers', ar: 'الجزائر', fr: 'Alger' } },
  categories: [{ slug: 'technology', labels: { en: 'Technology', ar: 'التكنولوجيا' } }], providerUrl: `https://www.dzevent.com/events/${id}`, ...extra,
});
const cover = { url: 'https://img.dzevent.com/expo.webp', alt: 'Expo poster', width: 1600, height: 900 };
const admin = {
  integration: { enabled: true }, reminders: { enabled: true, userCanCustomize: true, minOffsetMinutes: 15, maxOffsetMinutes: 43200, maxPerEvent: 3, defaultOffsetsMinutes: [1440, 120] },
  changes: { enabled: true, startTime: true }, delivery: { telegram: true, web: true }, quietHours: { userCanOverride: true },
  userControls: { follow: true, reminderTiming: true, deliveryChannels: true, changeAlerts: true, quietHoursPolicy: true },
};
let catalog; let follows; let controls;
const calls = (path) => api.get.mock.calls.filter(([url]) => url === path);
beforeEach(() => {
  catalog = [event(1, 'Expo', { cover }), event(2, 'Meetup')];
  follows = []; controls = admin;
  api.get.mockImplementation(async (path, options) => {
    if (path === '/events') return { data: catalog, pagination: { page: options.params.page, pages: 2, total: 14 } };
    if (path === '/events/filters') return { data: { wilayas: [{ slug: 'alger', labels: { en: 'Algiers', ar: 'الجزائر' }, count: 3 }, { slug: 'oran', labels: { en: 'Oran', ar: 'وهران' }, count: 1 }], categories: [], types: [], formats: [] } };
    if (path === '/events/following') return { data: follows };
    if (path === '/events/preferences') return { data: { overrides: {}, effective: { reminderOffsetsMinutes: [1440, 120], deliveryChannels: ['telegram'], admin: controls } } };
    return { data: event(path.split('/').at(-1), 'Linked event') };
  });
  api.post.mockResolvedValue({ data: {} }); api.patch.mockResolvedValue({ data: {} }); api.delete.mockResolvedValue({ data: {} });
});
afterEach(async () => { cleanup(); vi.clearAllMocks(); vi.useRealTimers(); await i18n.changeLanguage('en'); });
const mount = (path = '/panel/events') => render(<MemoryRouter initialEntries={[path]}><Events /></MemoryRouter>);
const cardOf = (title) => screen.getByRole('article', { name: title });

describe('event cover images', () => {
  it('shows the provider cover with stable dimensions and an accessible description', async () => {
    mount();
    const image = await screen.findByRole('img', { name: 'Expo poster' });
    expect(image.getAttribute('src')).toBe(cover.url);
    expect([image.getAttribute('width'), image.getAttribute('height')]).toEqual(['1600', '900']);
    expect(image.getAttribute('referrerpolicy')).toBe('no-referrer');
  });
  it('replaces a missing, unsafe or broken cover with neutral artwork', async () => {
    catalog = [event(1, 'Broken', { cover }), event(2, 'Insecure', { cover: { url: 'http://img.dzevent.com/a.png' } }), event(3, 'Script', { cover: { url: 'javascript:alert(1)' } }), event(4, 'None', { cover: null })];
    mount();
    await screen.findByText('Broken');
    for (const title of ['Insecure', 'Script', 'None']) expect(within(cardOf(title)).queryByRole('img')).toBeNull();
    expect(screen.getAllByTestId('event-cover-fallback')).toHaveLength(3);
    fireEvent.error(within(cardOf('Broken')).getByRole('img'));
    expect(within(cardOf('Broken')).queryByRole('img')).toBeNull();
    expect(screen.getAllByTestId('event-cover-fallback')).toHaveLength(4);
  });
  it('loads only the first covers eagerly', async () => {
    catalog = Array.from({ length: 5 }, (_, index) => event(index, `Event ${index}`, { cover: { url: `https://img.dzevent.com/${index}.webp` } }));
    mount();
    await screen.findByText('Event 0');
    expect(screen.getAllByRole('img').map((image) => image.getAttribute('loading'))).toEqual(['eager', 'eager', 'eager', 'lazy', 'lazy']);
  });
});

describe('following', () => {
  const confirm = async (title) => {
    fireEvent.click(within(cardOf(title)).getByRole('button', { name: 'Notify me' }));
    const dialog = screen.getByRole('dialog', { name: 'Event notifications' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Enable notifications' }));
    return dialog;
  };
  it('never shows a follow the server refused', async () => {
    api.post.mockRejectedValue(new Error('Followed event limit reached'));
    mount();
    await screen.findByText('Expo');
    const dialog = await confirm('Expo');
    expect((await within(dialog).findByRole('alert')).textContent).toContain('limit reached');
    expect(within(cardOf('Expo')).queryByText('Following')).toBeNull();
    expect(within(cardOf('Expo')).getByRole('button', { name: 'Notify me' })).toBeTruthy();
  });
  it('sends one request for repeated clicks and updates the card after success', async () => {
    let finish;
    api.post.mockImplementation(() => new Promise((resolve) => { finish = resolve; }));
    mount();
    await screen.findByText('Expo');
    const dialog = await confirm('Expo');
    fireEvent.submit(dialog.querySelector('form'));
    expect(api.post).toHaveBeenCalledTimes(1);
    expect(within(cardOf('Expo')).queryByText('Following')).toBeNull();
    follows = [{ _id: 'f', externalEventId: '1', reminderOffsetsMinutes: [1440], deliveryChannels: ['telegram'], event: catalog[0] }];
    await act(async () => finish({ data: {} }));
    expect(await within(cardOf('Expo')).findByText('Following')).toBeTruthy();
    expect(calls('/events')).toHaveLength(1);
  });
  it('sends only the options that were changed', async () => {
    mount();
    await screen.findByText('Expo');
    fireEvent.click(within(cardOf('Expo')).getByRole('button', { name: 'Notify me' }));
    const dialog = screen.getByRole('dialog', { name: 'Event notifications' });
    const details = dialog.querySelector('details');
    details.open = true; fireEvent(details, new Event('toggle'));
    fireEvent.click(await within(dialog).findByRole('button', { name: '1 day before' }));
    // The last remaining time cannot be switched off.
    expect(within(dialog).getByRole('button', { name: '2 hours before' }).disabled).toBe(true);
    fireEvent.click(within(dialog).getByRole('button', { name: 'Enable notifications' }));
    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/events/1/follow', { defaultReminderOffsetsMinutes: [120] }));
  });
  it('offers nothing the administrator switched off', async () => {
    controls = { ...admin, userControls: { ...admin.userControls, follow: false } };
    mount();
    await screen.findByText('Expo');
    await waitFor(() => expect(calls('/events/preferences')).toHaveLength(1));
    expect(screen.queryByRole('button', { name: 'Notify me' })).toBeNull();
  });
  it('lists followed events with their schedule, soonest first, apart from past ones', async () => {
    const row = (id, title, startsAt) => ({ _id: `f${id}`, externalEventId: String(id), reminderOffsetsMinutes: [120], deliveryChannels: ['telegram'], event: event(id, title, { startsAt }) });
    follows = [row(8, 'Later', '2031-01-01T09:00:00.000Z'), row(9, 'Sooner', '2030-01-01T09:00:00.000Z'), row(7, 'Over', '2020-01-01T09:00:00.000Z')];
    mount('/panel/events?tab=following');
    await screen.findByText('Sooner');
    expect(screen.getAllByRole('article').map((card) => within(card).getByRole('heading').textContent)).toEqual(['Sooner', 'Later']);
    expect(within(cardOf('Sooner')).getByText('Next up')).toBeTruthy();
    expect(within(cardOf('Sooner')).getByText('2 hours before')).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Past events' })).toBeTruthy();
  });
});

describe('search, filters and details', () => {
  it('searches on the server once typing settles and reloads nothing else', async () => {
    mount();
    await screen.findByText('Expo');
    const input = screen.getByRole('textbox', { name: 'Search events, places or topics' });
    for (const value of ['a', 'al', 'alger']) fireEvent.change(input, { target: { value } });
    await waitFor(() => expect(calls('/events')).toHaveLength(2));
    expect(calls('/events')[1][1].params).toEqual({ q: 'alger', page: 1, limit: 12 });
    for (const path of ['/events/following', '/events/preferences', '/events/filters']) expect(calls(path)).toHaveLength(1);
  });
  it('appends pages and starts from the first page when a filter changes', async () => {
    mount();
    await screen.findByText('Expo');
    catalog = [event(3, 'Third')];
    fireEvent.click(screen.getByRole('button', { name: 'Show more events' }));
    await screen.findByText('Third');
    expect(screen.getByText('Expo')).toBeTruthy();
    expect(calls('/events').at(-1)[1].params.page).toBe(2);
    fireEvent.change(screen.getByRole('combobox', { name: 'Wilaya' }), { target: { value: 'oran' } });
    await waitFor(() => expect(calls('/events').at(-1)[1].params).toEqual({ wilaya: 'oran', page: 1, limit: 12 }));
    await waitFor(() => expect(screen.queryByText('Expo')).toBeNull());
  });
  it('opens details beside the catalog and keeps the filters on close', async () => {
    mount();
    await screen.findByText('Expo');
    const wilaya = screen.getByRole('combobox', { name: 'Wilaya' });
    fireEvent.change(wilaya, { target: { value: 'alger' } });
    await waitFor(() => expect(calls('/events')).toHaveLength(2));
    fireEvent.click(screen.getByRole('button', { name: 'Expo' }));
    const details = await screen.findByRole('dialog', { name: 'Expo' });
    expect(within(details).getByRole('link', { name: 'View on DZ Event' }).getAttribute('href')).toBe('https://www.dzevent.com/events/1');
    fireEvent.click(within(details).getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Expo' })).toBeNull());
    expect(wilaya.value).toBe('alger');
    expect(calls('/events')).toHaveLength(2);
  });
  it('loads a linked event that is not on the page', async () => {
    mount('/panel/events?event=77');
    expect(await screen.findByRole('dialog', { name: 'Linked event' })).toBeTruthy();
    expect(calls('/events/77')).toHaveLength(1);
  });
  it('explains an unavailable catalog and lets people retry', async () => {
    const respond = api.get.getMockImplementation();
    api.get.mockImplementation((path, options) => path === '/events' ? Promise.reject(new Error('Event catalog is unavailable')) : respond(path, options));
    mount();
    await screen.findByText('Events are unavailable right now');
    api.get.mockImplementation(respond);
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByText('Expo')).toBeTruthy();
  });
  it('uses localized names instead of provider identifiers in Arabic', async () => {
    await i18n.changeLanguage('ar');
    mount();
    await screen.findByText('Expo');
    const options = within(await screen.findByRole('combobox', { name: 'الولاية' })).getAllByRole('option').map((option) => option.textContent);
    expect(options[0]).toBe('كل الولايات');
    expect(options[1]).toContain('الجزائر');
    expect(within(cardOf('Expo')).getByText('التكنولوجيا')).toBeTruthy();
    expect(within(cardOf('Expo')).getByText(/CIC، الجزائر/)).toBeTruthy();
  });
});
