import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { ApiError } from './api';
import { useAuth } from './auth';
import { onRealtime } from './realtime';
import { listMyCircles } from './circles-api';

const CirclesContext = createContext(null);

export function CirclesProvider({ children }) {
  const { status } = useAuth();
  const [mine, setMine] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [unread, setUnread] = useState(new Set());
  const inFlight = useRef(null);

  const reload = useCallback(async () => {
    if (inFlight.current) return inFlight.current;
    const run = (async () => {
      try {
        setMine(await listMyCircles());
        setError(null);
      } catch (e) {
        setError(e instanceof ApiError ? e.message : 'Couldn’t load your circles.');
      } finally {
        setLoading(false);
        inFlight.current = null;
      }
    })();
    inFlight.current = run;
    return run;
  }, []);

  useEffect(() => {
    if (status === 'signedIn') {
      setLoading(true);
      void reload();
    } else if (status === 'signedOut') {
      setMine([]);
      setUnread(new Set());
      setLoading(false);
    }
  }, [status, reload]);

  const markUnread = useCallback((shortId) => {
    setUnread((cur) => {
      if (cur.has(shortId)) return cur;
      const next = new Set(cur);
      next.add(shortId);
      return next;
    });
  }, []);

  const markSeen = useCallback((shortId) => {
    setUnread((cur) => {
      if (!cur.has(shortId)) return cur;
      const next = new Set(cur);
      next.delete(shortId);
      return next;
    });
  }, []);

  useEffect(() => {
    if (status !== 'signedIn') return;
    const offs = [
      onRealtime('circle:post:new', (e) => markUnread(e.circle.publicShortId)),
      onRealtime('circle:post:reminder', (e) => markUnread(e.circle.publicShortId)),
      onRealtime('circle:message:new', (e) => markUnread(e.circle.publicShortId)),
      onRealtime('circle:chat:disabled', () => void reload()),
    ];
    return () => offs.forEach((off) => off());
  }, [status, markUnread, reload]);

  const value = useMemo(
    () => ({
      mine,
      loading,
      error,
      unread,
      badgeCount: unread.size,
      reload,
      markSeen,
    }),
    [mine, loading, error, unread, reload, markSeen],
  );

  return <CirclesContext.Provider value={value}>{children}</CirclesContext.Provider>;
}

export function useCircles() {
  const ctx = useContext(CirclesContext);
  if (!ctx) throw new Error('useCircles must be used within <CirclesProvider>');
  return ctx;
}
