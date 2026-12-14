import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { configureAuthClient, setAuthTokens } from './api';
import { connectRealtime, disconnectRealtime } from './realtime';
import { listenForNotificationTaps, registerForPush, unregisterForPush } from './push';
import { clearSession, loadSession, saveSession } from './session';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [status, setStatus] = useState('loading');
  const [session, setSession] = useState(null);
  const sessionRef = useRef(null);
  sessionRef.current = session;

  const signOut = useCallback(async () => {
    // Before the tokens go: unregistering is an authed call.
    await unregisterForPush();
    await clearSession();
    setAuthTokens(null);
    disconnectRealtime();
    setSession(null);
    setStatus('signedOut');
  }, []);

  // Keep the API client's token holder in sync, and give it callbacks for
  // rotation (persist the new pair) and unrecoverable failure (sign out).
  useEffect(() => {
    configureAuthClient({
      tokens: session
        ? {
            accessToken: session.accessToken,
            refreshToken: session.refreshToken,
          }
        : null,
      onRefreshed: (t) => {
        const base = sessionRef.current;
        if (!base) return;
        const next = { ...base, ...t };
        setSession(next);
        void saveSession(next);
      },
      onLost: () => {
        void signOut();
      },
    });
  }, [session, signOut]);

  // Realtime connection follows the access token. A refresh rotates the token,
  // which re-runs this and re-handshakes the socket with the fresh one. No
  // cleanup: the socket is a lifetime singleton and only signOut tears it down.
  useEffect(() => {
    if (session?.accessToken) connectRealtime(session.accessToken);
  }, [session?.accessToken]);

  // Push: register once signed in (also re-registers a rotated token on each
  // launch), and route notification taps to the right screen.
  useEffect(() => {
    if (status === 'signedIn') void registerForPush();
  }, [status]);
  useEffect(() => listenForNotificationTaps(), []);

  useEffect(() => {
    let active = true;
    void loadSession().then((s) => {
      if (!active) return;
      // Seed the API client's token holder BEFORE flipping status to
      // signedIn, so the first authed request out of any screen has a token.
      if (s) {
        setAuthTokens({
          accessToken: s.accessToken,
          refreshToken: s.refreshToken,
        });
      }
      setSession(s);
      setStatus(s ? 'signedIn' : 'signedOut');
    });
    return () => {
      active = false;
    };
  }, []);

  const signIn = useCallback(async (next) => {
    await saveSession(next);
    setAuthTokens({
      accessToken: next.accessToken,
      refreshToken: next.refreshToken,
    });
    setSession(next);
    setStatus('signedIn');
  }, []);

  const value = useMemo(
    () => ({ status, session, signIn, signOut }),
    [status, session, signIn, signOut],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within <AuthProvider>');
  return ctx;
}
