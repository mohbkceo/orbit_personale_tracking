import { useCallback, useEffect, useRef, useState } from 'react';

const idOf = (item) => item._id;
const merge = (pages) => [...new Map(pages.flat().map((item) => [idOf(item), item])).values()];

/**
 * A list that grows page by page. `fetchPage(page)` returns { data, pagination };
 * `key` describes the filters, and changing it starts again from page one.
 * Earlier results stay on screen until the new ones arrive.
 */
export function usePaged(fetchPage, key) {
  const [state, setState] = useState({ items: null, page: 0, pagination: null, key: null });
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState('');
  const fetchRef = useRef(fetchPage); fetchRef.current = fetchPage;
  const stateRef = useRef(state); stateRef.current = state;
  const keyRef = useRef(key); keyRef.current = key;
  const requestRef = useRef(0);

  const load = useCallback(async () => {
    const request = ++requestRef.current;
    const pages = stateRef.current.key === keyRef.current ? Math.max(1, stateRef.current.page) : 1;
    setLoading(true); setLoadingMore(false); setError('');
    try {
      const responses = await Promise.all(Array.from({ length: pages }, (_, index) => fetchRef.current(index + 1)));
      if (request !== requestRef.current) return;
      setState({ items: merge(responses.map((response) => response.data)), page: pages, pagination: responses.at(-1).pagination || null, key: keyRef.current });
    } catch (failure) { if (request === requestRef.current) setError(failure.message); }
    finally { if (request === requestRef.current) setLoading(false); }
  }, []);
  const loadMore = useCallback(async () => {
    const request = ++requestRef.current;
    const next = stateRef.current.page + 1;
    setLoadingMore(true); setError('');
    try {
      const response = await fetchRef.current(next);
      if (request !== requestRef.current) return;
      setState((current) => ({ ...current, items: merge([current.items || [], response.data]), page: next, pagination: response.pagination || null }));
    } catch (failure) { if (request === requestRef.current) setError(failure.message); }
    finally { if (request === requestRef.current) setLoadingMore(false); }
  }, []);
  useEffect(() => { load(); }, [load, key]);
  useEffect(() => { window.addEventListener('orbit:refresh', load); return () => window.removeEventListener('orbit:refresh', load); }, [load]);
  return {
    items: state.items, total: state.pagination?.total, error, loadingMore, loadMore, reload: load,
    loading: loading && !state.items,
    refreshing: loading && Boolean(state.items),
    hasMore: Boolean(state.pagination && state.page < state.pagination.pages),
  };
}
