import { useCallback, useEffect, useRef, useState } from 'react';

// Only the achievement page polls; a failed refresh retains the last successful data.
export function useAchievementCatalog() {
  const [state, setState] = useState({ status: 'loading', data: [], refreshing: false, refreshedAt: null, stale: false });
  const refreshRef = useRef(() => {});
  useEffect(() => {
    let disposed = false;
    let controller = null;
    let busy = false;
    let timer;
    const refresh = async () => {
      if (disposed || busy) return;
      busy = true;
      controller = new AbortController();
      setState(old => ({ ...old, refreshing: true }));
      const timeout = setTimeout(() => controller?.abort(), 15000);
      try {
        const response = await fetch('/api/search/catalog', { signal: controller.signal, cache: 'no-store' });
        if (!response.ok) throw Error('catalog unavailable');
        const data = await response.json();
        if (!Array.isArray(data) || data.some(row => !row || typeof row.id !== 'string')) throw Error('invalid catalog');
        if (!disposed) setState({ status: 'ready', data, refreshing: false, refreshedAt: new Date().toISOString(), stale: false });
      } catch {
        if (!disposed) setState(old => ({ ...old, status: old.refreshedAt ? 'ready' : 'error', refreshing: false, stale: Boolean(old.refreshedAt) }));
      } finally {
        clearTimeout(timeout);
        busy = false;
        if (!disposed) timer = setTimeout(() => { if (!document.hidden) refresh(); else schedule(); }, 60000);
      }
    };
    const schedule = () => { clearTimeout(timer); timer = setTimeout(() => { if (!document.hidden) refresh(); else schedule(); }, 60000); };
    const runNow = () => { clearTimeout(timer); refresh(); };
    const onVisible = () => { if (!document.hidden) runNow(); };
    refreshRef.current = runNow;
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', runNow);
    refresh();
    return () => { disposed = true; clearTimeout(timer); controller?.abort(); document.removeEventListener('visibilitychange', onVisible); window.removeEventListener('focus', runNow); refreshRef.current = () => {}; };
  }, []);
  const refresh = useCallback(() => refreshRef.current(), []);
  return { ...state, refresh };
}
