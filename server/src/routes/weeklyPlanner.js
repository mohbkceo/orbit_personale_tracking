import { Router } from 'express';
import { z } from 'zod';
import { validate } from '../middleware/validate.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { success } from '../utils/api.js';
import { AppError } from '../utils/AppError.js';
import { editWeek, readWeek } from '../services/weeklyPlanner.js';
import { recordProductEvent } from '../analytics/analyticsService.js';
import { EVENTS } from '../analytics/events.js';

const id = z.string().regex(/^[a-f\d]{24}$/i);
const choice = { taskId: id.optional(), title: z.string().trim().min(1).max(180).optional() };
const change = z
  .discriminatedUnion('action', [
    z.strictObject({ action: z.literal('focus'), ...choice, replace: id.optional() }),
    z.strictObject({
      action: z.literal('schedule'),
      ...choice,
      day: z.int().min(0).max(6),
      time: z
        .string()
        .regex(/^$|^([01]\d|2[0-3]):[0-5]\d$/)
        .optional(),
    }),
    z.strictObject({ action: z.literal('reorder'), taskId: id, index: z.int().min(0).max(2) }),
    z.strictObject({ action: z.enum(['move', 'remove', 'unfocus', 'unschedule']), taskId: id }),
    z.strictObject({ action: z.literal('reflect'), reflection: z.string().max(2000) }),
  ])
  .refine((input) => input.action === 'reflect' || Boolean(input.taskId) !== Boolean(input.title));

export const plannerRoutes = Router();
plannerRoutes.param('week', (_req, _res, next, value) => {
  const valid = z.iso.date().safeParse(value).success && new Date(value).getUTCDay() === 0;
  next(valid ? undefined : new AppError('Choose a Sunday', 422));
});
plannerRoutes.get(
  '/:week',
  asyncHandler(async (req, res) => success(res, await readWeek(req.user._id, req.params.week))),
);
plannerRoutes.patch(
  '/:week',
  validate(change),
  asyncHandler(async (req, res) => {
    const plan = await editWeek(req.user._id, req.params.week, req.body, (task) => {
      void recordProductEvent(EVENTS.TASK_CREATED, `task:${task._id}`, req.user._id, req).catch(
        () => {},
      );
    });
    return success(res, plan);
  }),
);
