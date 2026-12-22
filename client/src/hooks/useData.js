import { useCallback, useEffect, useRef, useState } from 'react';

// `reloadKey` must describe the request (a string or plain values). Functions do
// not serialize, so passing a loader here would never trigger a reload.
export function useData(loader, reloadKey = '') {
  const [data, setData] = useState(null); const [loading, setLoading] = useState(true); const [error, setError] = useState('');
  const loaderRef = useRef(loader); loaderRef.current = loader;
  const hasDataRef = useRef(false);
  const requestRef = useRef(0);
  const stableReloadKey = typeof reloadKey === 'string' ? reloadKey : JSON.stringify(reloadKey);
  const load = useCallback(async () => {
    const request = ++requestRef.current;
    const current = () => request === requestRef.current;
    if (!hasDataRef.current) setLoading(true);
    setError('');
    try {
      const next = await loaderRef.current();
      // A slower, older response must not replace a newer one.
      if (current()) { hasDataRef.current = true; setData(next); }
      return next;
    } catch (err) { if (current()) setError(err.message); return null; }
    finally { if (current()) setLoading(false); }
  }, []);
  useEffect(() => { load(); window.addEventListener('orbit:refresh', load); return () => window.removeEventListener('orbit:refresh', load); }, [load, stableReloadKey]);
  // A mutation response supersedes any read that was already in flight.
  const replace = useCallback((next) => {
    requestRef.current += 1;
    hasDataRef.current = true;
    setData(next);
    setLoading(false);
    setError('');
  }, []);
  return { data, setData: replace, loading, error, reload: load };
}
