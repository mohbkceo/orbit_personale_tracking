import mongoose from 'mongoose';
import { callErp, configured } from './logixErp.js';
import { isAnnualTerm } from '../../../shared/annualOffer.js';

// Only an ERP-issued reference may be matched by the existing verified admin grant.
// No phone-number inference, payment details or customer profile are stored here.
const schema = new mongoose.Schema({
  _id: String,
  subscriptionId: String,
  activatedAt: Date,
  expiresAt: Date,
  nextAttempt: Date,
  attempts: { type: Number, default: 0 },
  state: { type: String, default: 'waiting' },
});
schema.index({ state: 1, nextAttempt: 1 });
export const LogixOrder = mongoose.model('LogixOrder', schema);

export async function rememberOrder(reference) {
  await LogixOrder.updateOne(
    { _id: reference },
    { $setOnInsert: { state: 'waiting' } },
    { upsert: true },
  );
}

export async function queueActivation(grant, session) {
  if (
    !configured() ||
    grant.grantKind !== 'PAYMENT_CONFIRMED' ||
    !grant.paymentReference ||
    !isAnnualTerm(grant.planSnapshot)
  )
    return;
  await LogixOrder.updateOne(
    { _id: grant.paymentReference, state: 'waiting' },
    {
      $set: {
        state: 'pending',
        nextAttempt: new Date(),
        subscriptionId: grant.id,
        activatedAt: grant.activatedAt,
        expiresAt: grant.expiresAt,
      },
    },
    { session },
  );
}

export async function deliverActivation() {
  if (!configured()) return;
  const order = await LogixOrder.findOneAndUpdate(
    { state: 'pending', nextAttempt: { $lte: new Date() } },
    { $set: { nextAttempt: new Date(Date.now() + 60000) }, $inc: { attempts: 1 } },
    { sort: { nextAttempt: 1 }, new: true },
  );
  if (!order) return;
  const { subscriptionId, activatedAt, expiresAt } = order;
  const result = await callErp('POST', '/subscriptions/activated', {
    body: { reference: order.id, subscriptionId, activatedAt, expiresAt },
  });
  if (result.data.activated === true && result.data.reference === order.id) order.state = 'sent';
  else if ([429, 503].includes(result.status)) {
    const delay = Math.max(
      result.retryAfter || 0,
      Math.min(3600, 15 * 2 ** Math.min(8, order.attempts)),
    );
    order.nextAttempt = new Date(Date.now() + 1000 * delay);
  } else order.state = 'review';
  await order.save();
}
