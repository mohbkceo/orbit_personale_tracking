import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { app } from '../src/app.js';
import { env } from '../src/config/env.js';
import { connectDatabase, disconnectDatabase } from '../src/config/db.js';
import { User } from '../src/models/User.js';

let mongo; let cookie;
beforeAll(async () => { mongo = await MongoMemoryReplSet.create({ replSet: { count: 1 } }); await connectDatabase(mongo.getUri()); });
afterAll(async () => { await disconnectDatabase(); await mongo.stop(); });
beforeEach(async () => {
  await User.deleteMany();
  const user = await User.create({ fullName: 'Owner', email: 'patch@example.com', passwordHash: 'unused' });
  cookie = `orbit_user=${jwt.sign({ sub: String(user._id), type: 'user' }, env.AUTH_JWT_SECRET, { expiresIn: '1h', issuer: 'orbit' })}`;
});
const send = (method, path, body) => request(app)[method](`/api/${path}`).set('Cookie', cookie).send(body);
const create = async (path, body) => (await send('post', path, body).expect(201)).body.data;
const update = async (path, id, body) => (await send('patch', `${path}/${id}`, body).expect(200)).body.data;

describe('partial updates change only the fields that were sent', () => {
  it('keeps a task intact when it is reopened or muted', async () => {
    const rule = { frequency: 'weekly', interval: 2 };
    const task = await create('tasks', { title: 'Renew hosting', description: 'Invoice 12', priority: 'urgent', category: 'Business', dueTime: '09:30', dueDate: '2030-01-07', recurring: true, recurringRule: rule, tags: ['site'] });
    for (const change of [{ status: 'in_progress' }, { taskReminderState: 'muted' }]) {
      expect(await update('tasks', task._id, change)).toMatchObject({ ...change, description: 'Invoice 12', priority: 'urgent', category: 'Business', dueTime: '09:30', recurring: true, recurringRule: rule, tags: ['site'] });
    }
  });
  it('keeps dates, currency and status on money and planning records', async () => {
    const debt = await create('debts', { personName: 'Karim', type: 'payable', originalAmount: 100, currency: 'EUR', description: 'Desk', date: '2026-01-05' });
    expect(await update('debts', debt._id, { dueDate: '2030-02-01' })).toMatchObject({ currency: 'EUR', description: 'Desk', date: debt.date });
    const subscription = await create('subscriptions', { name: 'Cloud', amount: 10, currency: 'USD', billingCycle: 'yearly', nextBillingDate: '2030-01-01', status: 'paused' });
    expect(await update('subscriptions', subscription._id, { amount: 12 })).toMatchObject({ amount: 12, currency: 'USD', billingCycle: 'yearly', status: 'paused' });
    const account = await create('accounts', { name: 'Bank', type: 'bank', currency: 'EUR', openingBalance: 500 });
    expect(await update('accounts', account._id, { name: 'Main' })).toMatchObject({ name: 'Main', currency: 'EUR', openingBalance: 500 });
  });
  it('still clears a field that is sent empty, and still validates', async () => {
    const task = await create('tasks', { title: 'Trip', dueDate: '2030-01-07' });
    expect((await update('tasks', task._id, { dueDate: null })).dueDate).toBeNull();
    await send('patch', `tasks/${task._id}`, { priority: 'someday' }).expect(422);
  });
});
