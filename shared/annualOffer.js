export const ANNUAL_PRICE = 2500;

// Contacting sales or reading transfer instructions never confirms payment.
export function annualPaymentMethod(enabled, sales) {
  if (enabled === true) return 'slickpay';
  if (sales?.ccpInstructions?.trim()) return 'ccp';
  const number = sales?.whatsappNumber?.replace(/\D/g, '');
  if (
    sales?.whatsappEnabled !== false &&
    sales?.whatsappMessage?.trim() &&
    /^[1-9]\d{7,14}$/.test(number)
  )
    return 'whatsapp';
  return null;
}

export function isAnnualTerm(plan) {
  return (
    (plan?.durationUnit === 'YEAR' && plan.durationValue === 1) ||
    (plan?.durationUnit === 'MONTH' && plan.durationValue === 12) ||
    (plan?.durationUnit === 'DAY' && plan.durationValue === 365)
  );
}

export function matchesAnnualOffer(plan) {
  return (
    isAnnualTerm(plan) &&
    plan.kind !== 'FREE' &&
    plan.slug !== 'free' &&
    plan.status !== 'INACTIVE' &&
    plan.public?.visible !== false &&
    plan.price?.currency === 'DZD' &&
    plan.price.amount === ANNUAL_PRICE
  );
}

export function selectAnnualPlan(plans) {
  if (!Array.isArray(plans)) return null;
  const annual = plans.filter((p) => /^[a-f\d]{24}$/i.test(p?.id) && isAnnualTerm(p));
  // Prefer the seeded Plus plan. Never guess between ambiguous offers.
  const target = annual.find((p) => p.slug === 'plus') ?? (annual.length === 1 ? annual[0] : null);
  return matchesAnnualOffer(target) ? target : null;
}

export function isAnnualCheckout(next) {
  if (!next?.startsWith('/checkout?')) return false;
  const query = new URLSearchParams(next.slice('/checkout?'.length));
  return query.get('offer') === 'annual' && /^[a-f\d]{24}$/i.test(query.get('plan'));
}
