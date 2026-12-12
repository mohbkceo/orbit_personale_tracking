import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { MongoMemoryServer } from 'mongodb-memory-server';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { app } from '../src/app.js';
import { env } from '../src/config/env.js';
import { connectDatabase, disconnectDatabase } from '../src/config/db.js';
import { User } from '../src/models/User.js';
import { EventSettings } from '../src/models/EventSettings.js';
import { DzEvent } from '../src/models/DzEvent.js';
import { Task } from '../src/models/Task.js';
import { Reminder } from '../src/models/Reminder.js';
import { updateEventSettings } from '../src/services/events/eventSettingsService.js';

let mongo;
let cookie;
let user;
const get = (path, params = {}) => request(app).get(path).query(params).set('Cookie', cookie);
const catalog = (params) => get('/api/events', params);
const titles = (res) => res.body.data.map((item) => item.title).sort();
const week = 7 * 86400000;
const label = (slug, en, ar, fr) => ({ slug, labels: { en, ar, fr } });
const tech = label('technology', 'Technology', 'التكنولوجيا', 'Technologie');
const art = label('culture', 'Culture', 'الثقافة', 'Culture');
const alger = { slug: 'alger', names: { en: 'Algiers', ar: 'الجزائر', fr: 'Alger' } };
const oran = { slug: 'oran', names: { en: 'Oran', ar: 'وهران', fr: 'Oran' } };
const foire = 'Foire de la Production Algérienne';
const salon = 'Salon (2027) C++';

beforeAll(async () => { mongo = await MongoMemoryServer.create(); await connectDatabase(mongo.getUri()); });
afterAll(async () => { await disconnectDatabase(); await mongo.stop(); });
beforeEach(async () => {
  await Promise.all([User.deleteMany(), EventSettings.deleteMany(), DzEvent.deleteMany(), Task.deleteMany(), Reminder.deleteMany()]);
  user = await User.create({ fullName: 'Reader', email: 'reader@example.com', passwordHash: 'unused' });
  cookie = `orbit_user=${jwt.sign({ sub: String(user._id), type: 'user' }, env.AUTH_JWT_SECRET, { expiresIn: '1h', issuer: 'orbit' })}`;
  const startsAt = new Date(Date.now() + week);
  await DzEvent.create([
    { externalId: '1', title: foire, startsAt, wilaya: alger, categories: [tech], format: 'physical', cover: { url: 'https://img.dzevent.com/a.webp', width: 1600, height: 900 } },
    { externalId: '2', title: salon, startsAt, wilaya: oran, categories: [tech, art], format: 'in-person', venue: { name: 'Palais des Congrès' } },
    { externalId: '3', title: 'Webinar', startsAt, wilaya: alger, categories: [art], format: 'online' },
    { externalId: '4', title: 'Hidden Algérienne', startsAt, wilaya: alger, categories: [tech], orbitVisibility: { status: 'hidden' } },
    { externalId: '5', title: 'Past Algérienne', startsAt: new Date(Date.now() - week), wilaya: alger, categories: [tech] },
  ].map((item) => ({ provider: 'dzevent', ...item })));
});

describe('event catalog search', () => {
  it('covers title, place and category across the visible catalog, ignoring accents', async () => {
    expect(titles(await catalog({ q: 'algerienne' }).expect(200))).toEqual([foire]);
    expect(titles(await catalog({ q: 'congres' }))).toEqual([salon]);
    expect(titles(await catalog({ q: 'وهران' }))).toEqual([salon]);
    expect(titles(await catalog({ q: 'technologie', wilaya: 'alger' }))).toEqual([foire]);
  });
  it('treats the text literally and limits its length', async () => {
    expect(titles(await catalog({ q: '(2027) C++' }).expect(200))).toEqual([salon]);
    expect(titles(await catalog({ q: '.*' }).expect(200))).toEqual([]);
    await catalog({ q: 'a'.repeat(81) }).expect(400);
  });
  it('is paginated on the server and returns the provider cover', async () => {
    const page = await catalog({ q: 'a', limit: 1, page: 2 }).expect(200);
    expect(page.body.pagination).toMatchObject({ page: 2, limit: 1, total: 3, pages: 3 });
    expect((await catalog({ q: 'foire' })).body.data[0].cover).toEqual({ url: 'https://img.dzevent.com/a.webp', width: 1600, height: 900 });
  });
});

describe('event filter options', () => {
  it('lists labelled choices from upcoming visible events and merges in-person formats', async () => {
    const { body } = await get('/api/events/filters').expect(200);
    expect(body.data.wilayas).toEqual([
      { slug: 'alger', labels: alger.names, count: 2 },
      { slug: 'oran', labels: oran.names, count: 1 },
    ]);
    expect(body.data.formats).toEqual([{ slug: 'physical', count: 2 }, { slug: 'online', count: 1 }]);
    expect(titles(await catalog({ format: 'physical' }))).toEqual([foire, salon]);
  });
  it('stays inside the Admin catalog restrictions, like search does', async () => {
    await updateEventSettings({ catalog: { allowedWilayas: ['oran'], allowedCategories: ['technology'] } });
    expect(titles(await catalog({ q: 'foire' }).expect(200))).toEqual([]);
    expect(titles(await catalog())).toEqual([salon]);
    const { body } = await get('/api/events/filters').expect(200);
    expect(body.data.wilayas.map((row) => row.slug)).toEqual(['oran']);
    expect(body.data.categories.map((row) => row.slug)).toEqual(['technology']);
    await catalog({ wilaya: 'alger' }).expect(400);
    await updateEventSettings({ catalog: { enabled: false } });
    await get('/api/events/filters').expect(503);
    await catalog().expect(503);
  });
});

describe('list views used by the panel', () => {
  it('returns open tasks soonest first with undated ones last, across pages', async () => {
    const day = (offset) => new Date(Date.now() + offset * 86400000);
    await Task.create([
      { title: 'undated' },
      { title: 'later', dueDate: day(5) },
      { title: 'late', dueDate: day(-2), status: 'in_progress' },
      { title: 'done', dueDate: day(-3), status: 'completed' },
      { title: 'dropped', status: 'cancelled' },
    ].map((task) => ({ user: user._id, ...task })));
    const names = (res) => res.body.data.map((task) => task.title);
    const first = await get('/api/tasks', { view: 'open', limit: 2 }).expect(200);
    expect(names(first)).toEqual(['late', 'later']);
    expect(first.body.pagination).toMatchObject({ total: 3, pages: 2 });
    expect(names(await get('/api/tasks', { view: 'open', limit: 2, page: 2 }))).toEqual(['undated']);
  });
  it('separates open reminders from history', async () => {
    const reminder = (title, status) => ({ user: user._id, title, status, trigger: { type: 'datetime', at: new Date() }, nextTriggerAt: new Date() });
    await Reminder.create([reminder('next', 'scheduled'), reminder('blocked', 'waiting'), reminder('old', 'completed')]);
    const names = (res) => res.body.data.map((item) => item.title).sort();
    expect(names(await get('/api/reminders', { view: 'open' }).expect(200))).toEqual(['blocked', 'next']);
    expect(names(await get('/api/reminders', { view: 'history' }))).toEqual(['old']);
    await get('/api/reminders', { view: 'nope' }).expect(400);
  });
});
