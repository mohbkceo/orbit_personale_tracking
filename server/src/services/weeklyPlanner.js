import { shiftDay, sunday } from '../../../shared/plannerDates.js';
import { WeeklyPlan } from '../models/WeeklyPlan.js';
import { Task } from '../models/Task.js';
import { AppError } from '../utils/AppError.js';
import { escapeRegex } from '../utils/query.js';
import { withUserLock } from './featureLimitService.js';
import { createTask } from './taskService.js';

const visible = (user) => ({ user, archived: false, status: { $ne: 'cancelled' } });
const missing = () => new AppError('Task not found', 404);
const full = () => new AppError('Choose up to 3 focus tasks.', 409, undefined, 'FOCUS_FULL');
const conflict = () =>
  new AppError('Plan changed. Please try again.', 409, undefined, 'PLAN_CHANGED');

// Keep only references. Read task state afresh, including for past weeks.
// Discard archived/cancelled references on the next write without writing on GET.
async function loadPlan(user, week) {
  const plan = (await WeeklyPlan.findOne({ user, week })) || new WeeklyPlan({ user, week });
  const ids = [...plan.focus, ...plan.slots.map((row) => row.task)];
  const tasks = ids.length ? await Task.find({ ...visible(user), _id: { $in: ids } }).lean() : [];
  const valid = new Set(tasks.map((task) => String(task._id)));
  plan.focus = plan.focus.filter((id) => valid.has(String(id)));
  plan.slots = plan.slots.filter((row) => valid.has(String(row.task)));
  return { plan, tasks };
}

export async function readWeek(user, week) {
  const { plan, tasks } = await loadPlan(user, week);
  const { focus, slots, reflection } = plan;
  return { week, focus, slots, reflection, tasks };
}

export async function plannedForDay(user, date) {
  const week = sunday(date);
  const day = new Date(date).getUTCDay();
  const plan = await WeeklyPlan.findOne({ user, week, 'slots.day': day })
    .select('slots focus')
    .lean();
  if (!plan) return [];
  const slots = plan.slots.filter((row) => row.day === day);
  const tasks = await Task.find({
    ...visible(user),
    _id: { $in: slots.map((row) => row.task) },
  }).lean();
  const byId = new Map(tasks.map((task) => [String(task._id), task]));
  return slots
    .filter((row) => byId.has(String(row.task)))
    .sort((a, b) => (a.time || '24:00').localeCompare(b.time || '24:00'))
    .map(({ task, time }) => ({
      ...byId.get(String(task)),
      plannedTime: time,
      weeklyFocus: plan.focus.some((id) => id.equals(task)),
    }));
}

function unschedule(plan, id) {
  plan.slots = plan.slots.filter((row) => !row.task.equals(id));
}

function unfocus(plan, id) {
  plan.focus = plan.focus.filter((value) => !value.equals(id));
}

async function moveForward(plan, task) {
  if (!task || task.status === 'completed') throw conflict();
  const id = task._id;
  const { plan: next } = await loadPlan(plan.user, shiftDay(plan.week, 7));
  const slot = plan.slots.find((row) => row.task.equals(id));
  const focused = plan.focus.some((value) => value.equals(id));
  if (focused && !next.focus.some((value) => value.equals(id))) {
    if (next.focus.length >= 3) throw full();
    next.focus.push(id);
  }
  if (slot && !next.slots.some((row) => row.task.equals(id))) next.slots.push(slot.toObject());
  // Standalone MongoDB also supports this order. A retry after interruption
  // merges with the destination, never deleting the only placement.
  await next.save();
  unschedule(plan, id);
  unfocus(plan, id);
}

async function resolveTask(user, change, onCreated) {
  if (change.taskId) {
    const task = await Task.findOne({ ...visible(user), _id: change.taskId });
    if (!task) throw missing();
    return task._id;
  }
  // A double submit or retry of inline creation must reuse the open task.
  const existing = await Task.findOne({
    user,
    archived: false,
    status: { $in: ['todo', 'in_progress'] },
    title: new RegExp('^' + escapeRegex(change.title) + '$', 'i'),
  }).select('_id');
  if (existing) return existing._id;
  const task = await createTask(user, { title: change.title });
  onCreated?.(task);
  return task._id;
}

export function editWeek(user, week, change, onCreated) {
  // Serialize changes across both weeks for moves and across tabs for quick add.
  return withUserLock(user, 'weekly-planner', async () => {
    const { plan, tasks } = await loadPlan(user, week);
    const { action, taskId } = change;
    if (action === 'reflect') {
      plan.reflection = change.reflection;
    } else if (action === 'focus') {
      const index = change.replace
        ? plan.focus.findIndex((id) => id.equals(change.replace))
        : plan.focus.length;
      if (index < 0) throw conflict();
      if (index >= 3) throw full();
      const id = await resolveTask(user, change, onCreated);
      if (plan.focus.some((value) => value.equals(id))) throw conflict();
      plan.focus.splice(index, 1, id);
    } else if (action === 'schedule') {
      const id = await resolveTask(user, change, onCreated);
      const slot = plan.slots.find((row) => row.task.equals(id));
      if (slot) {
        slot.day = change.day;
        if (change.time !== undefined) slot.time = change.time;
      } else plan.slots.push({ task: id, day: change.day, time: change.time });
    } else {
      const task = tasks.find((item) => item._id.equals(taskId));
      if (!task) throw missing();
      if (action === 'move') await moveForward(plan, task);
      if (action === 'remove' || action === 'unschedule') unschedule(plan, taskId);
      if (action === 'remove' || action === 'unfocus') unfocus(plan, taskId);
      if (action === 'reorder') {
        const from = plan.focus.findIndex((id) => id.equals(taskId));
        if (from < 0 || change.index >= plan.focus.length) throw conflict();
        plan.focus.splice(change.index, 0, ...plan.focus.splice(from, 1));
      }
    }
    await plan.save();
    return readWeek(user, week);
  });
}
