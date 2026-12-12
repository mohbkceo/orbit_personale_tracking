import { useEffect, useState } from 'react';
import { endpoints } from '../api/client.js';

/** Active accounts for a form. `null` while loading, `[]` when there are none. */
export function useAccounts(enabled = true) {
  const [accounts, setAccounts] = useState(null);
  useEffect(() => {
    if (!enabled) return undefined;
    let current = true;
    endpoints.list('accounts').then((response) => { if (current) setAccounts(response.data); }).catch(() => { if (current) setAccounts([]); });
    return () => { current = false; };
  }, [enabled]);
  return accounts;
}
