import { AnalyticsEvent } from '../models/AnalyticsEvent.js';
import { ANNUAL_PRICE } from '../../../shared/annualOffer.js';
import { EVENTS } from './events.js';

// Cohort by visitor, including purchases on a later session in the same interval.
// A payment event is unique by order ID and emitted only by confirmPaidOrder.
export async function annualReport(from, to) {
  const [counts] = await AnalyticsEvent.aggregate([
    {
      $match: {
        name: EVENTS.PAGE_VIEWED,
        source: 'web',
        path: { $in: ['/lp/annual', '/lp/annual/'] },
        occurredAt: { $gte: from, $lt: to },
        visitorId: { $type: 'string' },
      },
    },
    { $group: { _id: '$visitorId', firstView: { $min: '$occurredAt' } } },
    {
      $lookup: {
        from: AnalyticsEvent.collection.name,
        localField: '_id',
        foreignField: 'visitorId',
        let: { start: '$firstView' },
        pipeline: [
          {
            $match: {
              name: EVENTS.PAYMENT_CONFIRMED,
              source: 'server',
              'properties.annual': true,
              'properties.environment': 'production',
              'properties.value': ANNUAL_PRICE,
              'properties.currency': 'DZD',
              occurredAt: { $lt: to },
              $expr: { $gte: ['$occurredAt', '$$start'] },
            },
          },
          { $count: 'orders' },
        ],
        as: 'payments',
      },
    },
    {
      $group: {
        _id: null,
        visitors: { $sum: 1 },
        purchases: { $sum: { $first: '$payments.orders' } },
      },
    },
  ]);
  const { visitors = 0, purchases = 0 } = counts || {};
  return { visitors, purchases, conversionRate: visitors ? purchases / visitors : null };
}
