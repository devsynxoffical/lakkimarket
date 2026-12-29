import { useCallback, useEffect, useRef, useState } from 'react';
import { useToast } from '../context/ToastContext';

const REFRESH_MS = 10_000;

/**
 * Loads data when the page opens or `deps` change, then keeps it up to date in
 * the background: every few seconds while the tab is visible, and at once when
 * the admin comes back to the tab. Background updates show no spinner and no
 * errors, so the page never flickers.
 */
export function useLiveData<T>(
  fetchData: () => Promise<T>,
  apply: (data: T) => void,
  deps: unknown[],
  errorText: string,
) {
  const { notify } = useToast();
  const [loading, setLoading] = useState(true);
  const latest = useRef({ fetchData, apply });
  latest.current = { fetchData, apply };
  // Only the newest request may change the page.
  const newest = useRef(0);
  const busy = useRef(false);

  const run = useCallback(
    async (background: boolean) => {
      if (background && busy.current) return;
      const id = ++newest.current;
      if (!background) {
        busy.current = true;
        setLoading(true);
      }
      try {
        const data = await latest.current.fetchData();
        if (id === newest.current) latest.current.apply(data);
      } catch (err) {
        if (!background && id === newest.current) {
          notify(err instanceof Error ? err.message : errorText, 'error');
        }
      } finally {
        if (!background && id === newest.current) {
          busy.current = false;
          setLoading(false);
        }
      }
    },
    [notify, errorText],
  );

  useEffect(() => {
    void run(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [run, ...deps]);

  useEffect(() => {
    const update = () => {
      if (document.visibilityState === 'visible') void run(true);
    };
    const timer = setInterval(update, REFRESH_MS);
    document.addEventListener('visibilitychange', update);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', update);
      newest.current += 1;
      busy.current = false;
    };
  }, [run]);

  /** After a change: gets the new data without a spinner. */
  const reload = useCallback(() => run(true), [run]);
  return { loading, reload };
}

/** The text after the admin stops typing. */
export function useDebounced(value: string, delayMs = 400) {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value.trim()), delayMs);
    return () => clearTimeout(timer);
  }, [value, delayMs]);
  return settled;
}
