import { Reminder } from '../models/Reminder.js';
import { Task } from '../models/Task.js';

// Production runs with autoIndex off. Creating just these three is idempotent and
// avoids building every other index declared on two large collections at startup.
export async function ensureDashboardIndexes() {
  await Promise.all([
    Task.collection.createIndex({ user: 1, completedAt: 1 }),
    Task.collection.createIndex({ user: 1, createdAt: 1 }),
    Reminder.collection.createIndex({ user: 1, archived: 1, nextTriggerAt: 1 }),
  ]);
}
