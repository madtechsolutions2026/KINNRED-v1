import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { ApiError } from './api';
import { getMyProfile } from './users-api';
import { useAuth } from './auth';

const ProfileContext = createContext(null);

export function ProfileProvider({ children }) {
  const { status } = useAuth();
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const reload = useCallback(async () => {
    setError(null);
    try {
      const p = await getMyProfile();
      setProfile(p);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Couldn’t load your profile.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (status === 'signedIn') {
      setLoading(true);
      void reload();
    } else if (status === 'signedOut') {
      setProfile(null);
      setLoading(false);
    }
  }, [status, reload]);

  const value = useMemo(
    () => ({ profile, loading, error, reload, set: setProfile }),
    [profile, loading, error, reload],
  );

  return <ProfileContext.Provider value={value}>{children}</ProfileContext.Provider>;
}

export function useProfile() {
  const ctx = useContext(ProfileContext);
  if (!ctx) throw new Error('useProfile must be used within <ProfileProvider>');
  return ctx;
}
