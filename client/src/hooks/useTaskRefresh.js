import { useEffect, useRef } from 'react';

// Other browser tabs publish a timestamp after edits. Bot updates have no
// browser event, so revalidate visible task lists and catch up on tab return.
export function useTaskRefresh(reload, background = reload) {
  const callbacks = useRef();
  callbacks.current = { reload, background };
  useEffect(() => {
    const refresh = () => {
      if (!document.hidden) void callbacks.current.reload();
    };
    const changed = (event) => {
      if (event.key === 'orbit-task-change') refresh();
    };
    const timer = window.setInterval(() => {
      if (!document.hidden) void callbacks.current.background();
    }, 60_000);
    window.addEventListener('storage', changed);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('storage', changed);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, []);
}
