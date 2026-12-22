import mongoose from 'mongoose';

const task = { type: mongoose.Schema.Types.ObjectId, ref: 'Task', required: true };
const unique = (ids) => new Set(ids.map(String)).size === ids.length;
const slot = new mongoose.Schema(
  {
    task,
    day: { type: Number, required: true, min: 0, max: 6, validate: Number.isInteger },
    time: { type: String, default: '', match: /^$|^([01]\d|2[0-3]):[0-5]\d$/ },
  },
  { _id: false },
);

const schema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    week: { type: String, required: true },
    focus: { type: [task], validate: (ids) => ids.length <= 3 && unique(ids) },
    slots: { type: [slot], validate: (slots) => unique(slots.map((row) => row.task)) },
    reflection: { type: String, default: '', maxlength: 2000 },
  },
  { timestamps: true, optimisticConcurrency: true },
);

schema.index({ user: 1, week: 1 }, { unique: true });
export const WeeklyPlan = mongoose.model('WeeklyPlan', schema);
