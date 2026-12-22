import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { MongoMemoryServer } from 'mongodb-memory-server';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { app } from '../src/app.js';
import { env } from '../src/config/env.js';
import { connectDatabase, disconnectDatabase } from '../src/config/db.js';
import { Setting } from '../src/models/Setting.js';
import { Task } from '../src/models/Task.js';
import { User } from '../src/models/User.js';
import { WeeklyPlan } from '../src/models/WeeklyPlan.js';
import { Feature } from '../src/models/Feature.js';
import { Goal } from '../src/models/Planning.js';
import { Project } from '../src/models/Personal.js';
import { executeTask } from '../src/services/taskExecution.service.js';
import { plannedForDay } from '../src/services/weeklyPlanner.js';
import { plannerToday, shiftDay, sunday } from '../../shared/plannerDates.js';
import { sendSummaries } from '../src/jobs/summaryWorker.js';
import { sendTelegramNotification } from '../src/telegram/notifier.js';
import { executeIntent } from '../src/telegram/commandHandlers.js';
import { dashboardSummary } from '../src/services/dashboardService.js';

vi.mock('../src/telegram/notifier.js', () => ({ sendTelegramNotification: vi.fn() }));
let mongo, user, other, cookie;
const week = '2026-12-27';
const next = '2027-01-03';
const path = (date) => '/api/weekly-planner/' + date;
const patch = (body, date = week) =>
  request(app).patch(path(date)).set('Cookie', cookie).send(body);
const get = (date = week) => request(app).get(path(date)).set('Cookie', cookie);
const task = (title, owner = user) => Task.create({ title, user: owner._id });

beforeAll(async () => {
  mongo = await MongoMemoryServer.create();
  await connectDatabase(mongo.getUri());
  await WeeklyPlan.init();
});
afterAll(async () => {
  await disconnectDatabase();
  await mongo.stop();
});
beforeEach(async () => {
  await Promise.all([User, Setting, Task, WeeklyPlan, Feature].map((Model) => Model.deleteMany()));
  [user, other] = await User.create(
    ['owner', 'other'].map((fullName) => ({
      fullName,
      email: fullName + '@example.com',
      passwordHash: 'unused',
    })),
  );
  cookie =
    'orbit_user=' +
    jwt.sign({ sub: String(user._id), type: 'user' }, env.AUTH_JWT_SECRET, {
      expiresIn: '1h',
      issuer: 'orbit',
    });
});

describe('weekly planner', () => {
  it('uses local Sunday boundaries across year and DST changes', () => {
    const now = new Date('2026-03-08T07:00:00Z');
    expect(sunday(plannerToday('America/Los_Angeles', now))).toBe('2026-03-01');
    expect(sunday(plannerToday('Asia/Tokyo', now))).toBe('2026-03-08');
    expect(shiftDay(week, 7)).toBe(next);
    expect(sunday('2027-01-02')).toBe(week);
  });
  it('rejects invalid weeks, slots, permissions and foreign references', async () => {
    await request(app).get(path(week)).expect(401);
    await get('2026-02-29').expect(422);
    await get('2026-12-28').expect(422);
    await patch({ action: 'schedule', day: 7, title: 'Invalid' }).expect(422);
    await patch({ action: 'schedule', day: 1, time: '24:10', title: 'Invalid' }).expect(422);
    await patch({ action: 'focus', taskId: (await task('Secret', other)).id }).expect(404);
    expect(await WeeklyPlan.countDocuments()).toBe(0);
    await Feature.create({
      key: 'tasks',
      name: 'Tasks',
      icon: 'mdi:check',
      category: 'Productivity',
      type: 'BOOLEAN',
      scope: 'SECTION',
      accessMode: 'DISABLED',
      status: 'ACTIVE',
    });
    await get().expect(403);
    await patch({ action: 'focus', title: 'Blocked' }).expect(403);
  });
  it('serializes simultaneous adds, caps focus, reorders and replaces', async () => {
    const results = await Promise.all(
      ['A', 'B', 'C', 'D'].map((title) => patch({ action: 'focus', title })),
    );
    expect(results.map((r) => r.status).sort()).toEqual([200, 200, 200, 409]);
    expect(await WeeklyPlan.countDocuments()).toBe(1);
    expect(await Task.countDocuments()).toBe(3);
    const [a, b, c] = (await get()).body.data.focus;
    expect((await patch({ action: 'reorder', taskId: c, index: 0 })).body.data.focus).toEqual([
      c,
      a,
      b,
    ]);
    const { focus } = (await patch({ action: 'focus', replace: a, title: 'E' })).body.data;
    expect(focus).toEqual([c, expect.any(String), b]);
    expect(focus).not.toContain(a);
  });
  it('moves without copying, keeps review separate and never rolls over implicitly', async () => {
    const id = (await patch({ action: 'focus', title: 'One' }).expect(200)).body.data.focus[0];
    await patch({ action: 'schedule', day: 6, title: 'One', time: '12:00' }).expect(200);
    const result = await patch({ action: 'schedule', taskId: id, day: 3 }).expect(200);
    expect(result.body.data.slots).toEqual([{ task: id, day: 3, time: '12:00' }]);
    await patch({ action: 'reflect', reflection: 'Start earlier' }).expect(200);
    expect((await get(next)).body.data.tasks).toEqual([]);
    expect((await patch({ action: 'move', taskId: id })).body.data).toMatchObject({
      reflection: 'Start earlier',
      tasks: [],
    });
    expect((await get(next)).body.data).toMatchObject({
      focus: [id],
      slots: result.body.data.slots,
      reflection: '',
    });
    await patch({ action: 'remove', taskId: id }, next).expect(200);
    expect((await get(next)).body.data.tasks).toEqual([]);
    expect(await Task.countDocuments()).toBe(1);
  });
  it('leaves both weeks intact when the destination is full and rejects a completed move', async () => {
    for (const title of ['A', 'B', 'C']) await patch({ action: 'focus', title }, next).expect(200);
    const id = (await patch({ action: 'focus', title: 'D' })).body.data.focus[0];
    await patch({ action: 'move', taskId: id }).expect(409);
    expect((await get()).body.data.focus).toEqual([id]);
    expect((await get(next)).body.data.focus).toHaveLength(3);
    await executeTask(user.id, id, 'done');
    await patch({ action: 'move', taskId: id }).expect(409);
  });
  it('synchronizes task execution, reopen, dashboard, Telegram and archive', async () => {
    const timezone = 'Pacific/Kiritimati';
    const now = new Date();
    const today = plannerToday(timezone, now);
    const at = new Intl.DateTimeFormat('en-GB', {
      timeZone: timezone,
      hour: '2-digit',
      minute: '2-digit',
    }).format(now);
    const settings = await Setting.create({
      user: user._id,
      timezone,
      language: 'en',
      telegram: { dailySummaryEnabled: true, dailySummaryTime: at },
    });
    const date = sunday(today);
    const id = (
      await patch(
        { action: 'schedule', day: new Date(today).getUTCDay(), title: 'A < B', time: '09:00' },
        date,
      ).expect(200)
    ).body.data.tasks[0]._id;
    expect(
      (await request(app).get('/api/dashboard/today').set('Cookie', cookie)).body.data
        .plannedTasks[0]._id,
    ).toBe(id);
    expect((await dashboardSummary(user.id, { timezone })).tasks.overdue).toBe(0);
    expect((await executeIntent(user.id, { intent: 'SHOW_TODAY' }, settings)).text).toContain(
      '• 09:00 A &lt; B',
    );
    await executeTask(user._id, id, 'done', { channel: 'telegram' });
    expect((await get(date)).body.data.tasks[0].status).toBe('completed');
    await sendSummaries(user._id, now);
    await sendSummaries(user._id, now);
    expect(sendTelegramNotification).toHaveBeenCalledTimes(1);
    expect(sendTelegramNotification.mock.calls[0][1].message).toContain('✓ 09:00 A &lt; B');
    await request(app)
      .patch('/api/tasks/' + id)
      .set('Cookie', cookie)
      .send({ status: 'todo' })
      .expect(200);
    expect((await plannedForDay(user._id, today))[0]).toMatchObject({
      status: 'todo',
      dueDate: null,
    });
    await request(app)
      .delete('/api/tasks/' + id)
      .set('Cookie', cookie)
      .expect(200);
    expect((await get(date)).body.data.tasks).toEqual([]);
  });
  it('validates optional task links and preserves them when planning', async () => {
    await Feature.create(
      ['goals', 'projects'].map((key) => ({
        key,
        name: key,
        icon: 'mdi:check',
        category: 'Productivity',
        type: 'BOOLEAN',
        scope: 'SECTION',
        accessMode: 'FREE',
        status: 'ACTIVE',
      })),
    );
    const [own, foreign] = await Goal.create(
      [user, other].map((owner) => ({ user: owner._id, title: 'Learn', type: 'personal' })),
    );
    const project = await Project.create({ user: user._id, name: 'Study' });
    const post = (goalId) =>
      request(app)
        .post('/api/tasks')
        .set('Cookie', cookie)
        .send({ title: 'Read', goalId, projectId: project.id });
    await post(foreign.id).expect(404);
    const created = await post(own.id).expect(201);
    const { tasks } = (await patch({ action: 'focus', taskId: created.body.data._id })).body.data;
    expect(tasks[0]).toMatchObject({
      relatedEntityId: own.id,
      relatedEntityType: 'goal',
      projectId: project.id,
    });
  });
});
