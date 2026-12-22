import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc.js';
import timezone from 'dayjs/plugin/timezone.js';
import { Task } from '../models/Task.js';
import { Project } from '../models/Personal.js';
import { Goal } from '../models/Planning.js';
import { AppError } from '../utils/AppError.js';
import { escapeRegex, pagination } from '../utils/query.js';
import { recordActivity } from './activityService.js';
import { cancelEntityReminders, regenerateAutomaticReminderPlan, resolveEntityReminders } from './reminders/reminderService.js';
import { getSettingsDocument } from './settingsService.js';
import { getAutomationSettings } from './automationSettings.service.js';
import { localDateTime, nextOccurrence } from './reminders/reminderTime.js';
import { withFeatureLimit } from './featureLimitService.js';
import { assertFeature, canAccess } from './entitlementService.js';

dayjs.extend(utc); dayjs.extend(timezone);

export async function materializeNextTaskOccurrence(userId, task) {
  if (!task.recurring || !task.recurringRule?.frequency || !task.dueDate || task.nextOccurrenceId || task.recurrenceEnded) return null;
  const settings = await getSettingsDocument(userId);
  let next = nextOccurrence(localDateTime(task.dueDate, task.dueTime || '09:00', settings.timezone), task.recurringRule, settings.timezone);
  // If the server was offline, create only the next relevant occurrence, not a backlog.
  for (let step = 0; step < 1000 && next && dayjs(next).tz(settings.timezone).isBefore(dayjs().tz(settings.timezone), 'day'); step += 1) next = nextOccurrence(next, task.recurringRule, settings.timezone);
  if (!next) {
    task.recurrenceEnded = true;
    await task.save();
    return null;
  }
  const day = dayjs(next).tz(settings.timezone).format('YYYY-MM-DD');
  const seriesId = task.seriesId || task._id;
  let following;
  try {
    const projectId = task.projectId && (await canAccess(userId, 'projects')).allowed && await Project.exists({ _id: task.projectId, user: userId }) ? task.projectId : null;
    const goalId = task.relatedEntityType === 'goal' && task.relatedEntityId &&
      (await canAccess(userId, 'goals')).allowed &&
      await Goal.exists({ _id: task.relatedEntityId, user: userId, deletedAt: null })
      ? task.relatedEntityId : undefined;
    following = await createTask(userId, { goalId, title: task.title, description: task.description, nextAction: task.nextAction, estimatedMinutes: task.estimatedMinutes, status: 'todo', priority: task.priority, dueDate: new Date(`${day}T00:00:00.000Z`), dueTime: task.dueTime, category: task.category, projectId, recurring: true, recurringRule: task.recurringRule.toObject(), tags: task.tags, reminderMode: task.reminderMode, taskReminderState: task.taskReminderState, seriesId, occurrenceKey: day, createdVia: 'system' });
  } catch (error) {
    if (error.code !== 11000) throw error;
    following = await Task.findOne({ user: userId, seriesId, occurrenceKey: day });
  }
  task.nextOccurrenceId = following._id;
  await task.save();
  return following;
}

async function taskLinks(userId, input) {
  if (input.projectId) await assertFeature(userId, 'projects');
  if (input.projectId && !(await Project.exists({ _id: input.projectId, user: userId }))) throw new AppError('Project not found', 404);
  if (input.goalId === undefined) return input;
  const { goalId, ...fields } = input;
  await assertFeature(userId, 'goals');
  if (goalId && !(await Goal.exists({ _id: goalId, user: userId, deletedAt: null }))) throw new AppError('Goal not found', 404);
  return { ...fields, relatedEntityType: goalId ? 'goal' : null, relatedEntityId: goalId };
}

export async function createTask(userId, input) {
  input = await taskLinks(userId, input);
  const settings = await getSettingsDocument(userId);
  const mode = input.reminderMode || settings.reminders?.defaultEntityModes?.task || 'automatic';
  const automation = await getAutomationSettings();
  const enabled = mode === 'automatic' && settings.reminders?.enabled !== false && settings.reminders?.automaticEnabled !== false && automation.general.enabled && automation.taskReminderDigest.enabled;
  const task = await withFeatureLimit(userId, 'active-tasks-limit', Task,
    { archived: false, status: { $in: ['todo', 'in_progress'] } },
    () => Task.create({ ...input, user: userId, reminderMode: mode, taskReminderState: input.taskReminderState || (enabled ? 'enabled' : 'muted') }));
  await recordActivity(userId, { action: 'created', entityType: 'Task', entityId: task._id, description: task.title, newData: task.toObject(), source: input.createdVia });
  await regenerateAutomaticReminderPlan(userId, 'task', task._id);
  return task;
}

export async function listTasks(userId, query = {}) {
  const { page, limit, skip } = pagination(query);
  const filter = { user: userId, archived: false };
  const todayStart = dayjs().startOf('day').toDate();
  const todayEnd = dayjs().endOf('day').toDate();
  if (query.view === 'today') filter.dueDate = { $gte: todayStart, $lte: todayEnd };
  if (query.view === 'upcoming') filter.dueDate = { $gt: todayEnd };
  if (query.view === 'overdue') { filter.dueDate = { $lt: todayStart }; filter.status = { $nin: ['completed', 'cancelled'] }; }
  if (query.view === 'completed') filter.status = 'completed';
  if (query.view === 'open') filter.status = { $in: ['todo', 'in_progress'] };
  if (query.status) filter.status = query.status;
  if (query.priority) filter.priority = query.priority;
  if (query.search) filter.title = new RegExp(escapeRegex(query.search), 'i');
  const find = (extra, sort, from, count) => Task.find({ ...filter, ...extra }).populate({ path: 'projectId', match: { user: userId } }).sort(sort).skip(from).limit(count);
  if (query.view === 'open' && !filter.dueDate) {
    // Soonest first, undated last. A plain sort would put undated tasks before overdue ones.
    const dated = { dueDate: { $ne: null } };
    const [datedTotal, total] = await Promise.all([Task.countDocuments({ ...filter, ...dated }), Task.countDocuments(filter)]);
    const first = skip < datedTotal ? await find(dated, { dueDate: 1, createdAt: -1 }, skip, limit) : [];
    const rest = first.length < limit ? await find({ dueDate: null }, { createdAt: -1 }, Math.max(0, skip - datedTotal), limit - first.length) : [];
    return { data: [...first, ...rest], pagination: { page, limit, total, pages: Math.ceil(total / limit) } };
  }
  const newestFirst = query.view === 'completed';
  const [data, total] = await Promise.all([
    find({}, newestFirst ? { completedAt: -1 } : { status: 1, dueDate: 1, createdAt: -1 }, skip, limit),
    Task.countDocuments(filter),
  ]);
  return { data, pagination: { page, limit, total, pages: Math.ceil(total / limit) } };
}

export async function updateTask(userId, id, input) {
  const current = await Task.findOne({ _id: id, user: userId });
  if (!current) throw new AppError('Task not found', 404);
  input = await taskLinks(userId, input);
  const previousStatus = current.status;
  Object.assign(current, input);
  if (['dueDate', 'dueTime', 'recurring', 'recurringRule'].some((key) => key in input)) current.recurrenceEnded = false;
  if (input.status === 'completed' && previousStatus !== 'completed') current.completedAt = new Date();
  if (input.status && input.status !== 'completed') current.completedAt = null;
  if (input.status === 'completed') current.executionState = 'completed';
  if (input.status === 'cancelled') current.executionState = 'cancelled';
  if (input.status === 'todo' && ['completed', 'cancelled'].includes(previousStatus)) current.executionState = 'idle';
  if (!['todo', 'in_progress'].includes(previousStatus) && ['todo', 'in_progress'].includes(current.status) && !current.archived) {
    await withFeatureLimit(userId, 'active-tasks-limit', Task, { archived: false, status: { $in: ['todo', 'in_progress'] } }, () => current.save());
  } else await current.save();
  await recordActivity(userId, { action: input.status === 'completed' ? 'completed' : 'updated', entityType: 'Task', entityId: current._id, description: current.title, previousData: { status: previousStatus }, newData: input });
  if (current.status === 'completed') {
    await resolveEntityReminders(userId, 'task', current._id);
    if (previousStatus !== 'completed') await materializeNextTaskOccurrence(userId, current);
  }
  else if (current.status === 'cancelled') await cancelEntityReminders(userId, 'task', current._id);
  else if (['dueDate', 'dueTime', 'priority', 'status', 'recurring', 'recurringRule', 'reminderMode', 'nextAction'].some((key) => key in input)) {
    await regenerateAutomaticReminderPlan(userId, 'task', current._id);
  }
  return current;
}

export async function archiveTask(userId, id) {
  const task = await Task.findOneAndUpdate({ _id: id, user: userId }, { archived: true }, { new: true });
  if (!task) throw new AppError('Task not found', 404);
  await recordActivity(userId, { action: 'archived', entityType: 'Task', entityId: task._id, description: task.title });
  await cancelEntityReminders(userId, 'task', task._id);
  return task;
}
