import { expect, it } from 'vitest';
import { selectAnnualPlan, isAnnualCheckout } from '../../../shared/annualOffer.js';

const plus = {
  id: 'a'.repeat(24),
  slug: 'plus',
  durationValue: 365,
  durationUnit: 'DAY',
  price: { currency: 'DZD', amount: 2500 },
};
it('resolves the annual ID independently of ordering and supports equivalent durations', () => {
  for (const [durationValue, durationUnit] of [
    [1, 'YEAR'],
    [12, 'MONTH'],
    [365, 'DAY'],
  ]) {
    const plan = { ...plus, durationValue, durationUnit };
    expect(selectAnnualPlan([{ ...plus, durationValue: 30 }, plan])).toEqual(plan);
  }
  expect(isAnnualCheckout('/checkout?plan=' + plus.id + '&offer=annual&utm_source=ad')).toBe(true);
  expect(isAnnualCheckout('/checkout?plan=' + plus.id)).toBe(false);
});

it('rejects unavailable, changed or ambiguous offers', () => {
  for (const change of [
    { id: '' },
    { kind: 'FREE' },
    { status: 'INACTIVE' },
    { public: { visible: false } },
    { durationValue: 30 },
    { price: { amount: 2499, currency: 'DZD' } },
    { price: { amount: 2500, currency: 'USD' } },
  ])
    expect(selectAnnualPlan([{ ...plus, ...change }])).toBeNull();
  expect(
    selectAnnualPlan([
      { ...plus, slug: 'one' },
      { ...plus, slug: 'two' },
    ]),
  ).toBeNull();
  expect(selectAnnualPlan([])).toBeNull();
});
