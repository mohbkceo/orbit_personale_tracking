// Optional, tab-local prefill only. Never put customer details or estimates in a URL.
const key = 'orbit:annual-prefill';

export function saveAnnualDraft(plan, details) {
  try {
    sessionStorage.setItem(
      key,
      JSON.stringify({ plan, details, expires: Date.now() + 10 * 60_000 }),
    );
  } catch {
    // Checkout also works without browser storage.
  }
}

export function readAnnualDraft(plan, consume = false) {
  try {
    const draft = JSON.parse(sessionStorage.getItem(key));
    if (!draft) return;
    if (consume || draft.expires <= Date.now()) sessionStorage.removeItem(key);
    if (draft.plan !== plan || !(draft.expires > Date.now())) return;
    const { fullName, phone, address } = draft.details;
    if (
      [fullName, phone, address].every((field) => typeof field === 'string' && field.length <= 150)
    )
      return { fullName, phone, address };
  } catch {
    // A missing or invalid draft must not block authentication.
  }
}
