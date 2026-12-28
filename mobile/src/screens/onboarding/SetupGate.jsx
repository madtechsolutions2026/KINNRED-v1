import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, Linking, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@react-native-vector-icons/ionicons';
import LinearGradient from 'react-native-linear-gradient';
import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { KeyboardAware } from '@/components/KeyboardAware';
import { ApiError } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { updateLocation } from '@/lib/grid-api';
import { getCurrentLocation, hasLocationPermission } from '@/lib/location';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { setBootReady } from '@/lib/bootReady';

// Set once this phone has sent a location; after that the app opens straight
// away and refreshes the position in the background.
const SHARED_KEY = 'kinnred.locationShared.v1';
import { useProfile } from '@/lib/profile';
import { updateProfile } from '@/lib/users-api';
import { gradients, radius, spacing, typeScale } from '@/theme/tokens';
import { useTheme } from '@/theme/theme';
import { noWebOutline } from '@/theme/web';

const NAME_MAX = 40;

/**
 * Two things every account needs before it can use Kinnred (D-089):
 *   1. a name, so people know who they are talking to (and the Grid shows
 *      only named profiles), and
 *   2. location, because the Grid is distance-based.
 * Each is a full screen that cannot be skipped. Location is re-checked when
 * the app comes back to the foreground, so turning it off in Settings brings
 * this screen back, and turning it on in Settings lets the person straight in.
 */
export function SetupGate({ children }) {
  const { profile, loading, reload } = useProfile();
  // 'checking' | 'ok' | 'needed'
  const [location, setLocation] = useState('checking');
  const [locError, setLocError] = useState(null);
  const [blocked, setBlocked] = useState(false);
  const [locBusy, setLocBusy] = useState(false);
  const sent = useRef(false);

  /** Reads one fix and stores it. Returns true when the server has it. */
  const shareLocation = useCallback(async (quiet = false) => {
    const loc = await getCurrentLocation();
    if (!loc.ok) {
      if (!quiet) {
        setBlocked(loc.reason === 'blocked');
        setLocError(loc.message);
      }
      return false;
    }
    try {
      await updateLocation(loc.lat, loc.lng);
      sent.current = true;
      if (!quiet) setLocError(null);
      AsyncStorage.setItem(SHARED_KEY, '1').catch(() => {});
      return true;
    } catch (e) {
      if (!quiet) setLocError(e instanceof ApiError ? e.message : 'Couldn’t save your location. Try again.');
      return false;
    }
  }, []);

  const check = useCallback(async () => {
    const allowed = await hasLocationPermission();
    if (allowed === false) {
      setLocation('needed');
      return;
    }
    if (sent.current) {
      setLocation('ok');
      return;
    }
    // Shared before on this phone: open immediately, refresh quietly.
    let sharedBefore = false;
    try {
      sharedBefore = (await AsyncStorage.getItem(SHARED_KEY)) === '1';
    } catch {
      sharedBefore = false;
    }
    if (sharedBefore && allowed) {
      setLocation('ok');
      void shareLocation(true);
      return;
    }
    setLocation((await shareLocation()) ? 'ok' : 'needed');
  }, [shareLocation]);

  useEffect(() => {
    void check();
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') {
        sent.current = false;
        void check();
      }
    });
    return () => sub.remove();
  }, [check]);

  async function allowLocation() {
    if (blocked) {
      await Linking.openSettings();
      return;
    }
    setLocBusy(true);
    const ok = await shareLocation();
    setLocBusy(false);
    if (ok) setLocation('ok');
  }

  const showingBlank = (loading && !profile) || (!(profile && !profile.displayName?.trim()) && location === 'checking');
  useEffect(() => {
    if (!showingBlank) setBootReady(true);
  }, [showingBlank]);

  if (loading && !profile) return <Blank />;
  if (profile && !profile.displayName?.trim()) {
    return <NameStep onSaved={reload} />;
  }
  if (location === 'checking') return <Blank />;
  if (location === 'needed') {
    return (
      <LocationStep busy={locBusy} error={locError} blocked={blocked} onAllow={allowLocation} />
    );
  }
  return children;
}

function Blank() {
  const { colors } = useTheme();
  return (
    <View style={[styles.flex, styles.center, { backgroundColor: colors.bg }]}>
      <ActivityIndicator color={colors.brand} />
    </View>
  );
}

function Hero({ icon }) {
  return (
    <LinearGradient
      colors={gradients.brand}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={styles.hero}
    >
      <Ionicons name={icon} size={44} color="#FFFFFF" />
    </LinearGradient>
  );
}

function NameStep({ onSaved }) {
  const { colors } = useTheme();
  const { signOut } = useAuth();
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const trimmed = name.trim();

  async function save() {
    if (!trimmed || busy) return;
    setBusy(true);
    setError(null);
    try {
      await updateProfile({ displayName: trimmed });
      await onSaved();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Couldn’t save your name. Try again.');
      setBusy(false);
    }
  }

  return (
    <SafeAreaView style={[styles.flex, { backgroundColor: colors.bg }]}>
      <KeyboardAware style={styles.flex}>
        <View style={styles.body}>
          <Hero icon="happy-outline" />
          <AppText variant="display" align="center">
            What should{'\n'}people call you?
          </AppText>
          <AppText variant="body" color="textMuted" align="center">
            Your name is shown on your profile, in chats and in circles. Use the name your friends
            know you by.
          </AppText>
          <TextInput
            value={name}
            onChangeText={(t) => {
              setName(t);
              setError(null);
            }}
            placeholder="Your name"
            placeholderTextColor={colors.textFaint}
            maxLength={NAME_MAX}
            autoFocus
            autoCapitalize="words"
            returnKeyType="done"
            onSubmitEditing={save}
            style={[
              typeScale.headline,
              styles.input,
              {
                color: colors.text,
                backgroundColor: colors.fieldBg,
                borderColor: colors.fieldBorder,
              },
              noWebOutline,
            ]}
          />
          {error ? (
            <AppText variant="footnote" color="danger" align="center">
              {error}
            </AppText>
          ) : null}
        </View>
        <View style={styles.bottom}>
          <Button label="Continue" onPress={save} loading={busy} disabled={!trimmed} />
          <Button label="Sign out" variant="ghost" onPress={signOut} />
        </View>
      </KeyboardAware>
    </SafeAreaView>
  );
}

function LocationStep({ busy, error, blocked, onAllow }) {
  const { colors } = useTheme();
  const { signOut } = useAuth();
  return (
    <SafeAreaView style={[styles.flex, { backgroundColor: colors.bg }]}>
      <View style={styles.body}>
        <Hero icon="location" />
        <AppText variant="display" align="center">
          Find your people{'\n'}nearby
        </AppText>
        <AppText variant="body" color="textMuted" align="center">
          Kinnred shows people by distance, so it needs your location while you use the app.
        </AppText>
        <View
          style={[styles.points, { backgroundColor: colors.surface, borderColor: colors.border }]}
        >
          <Point
            icon="shield-checkmark-outline"
            text="Your exact location is never shown to anyone."
          />
          <Point
            icon="navigate-circle-outline"
            text="Others only see a rounded distance, like “3 km”."
          />
          <Point icon="time-outline" text="We keep only your latest position, never a history." />
        </View>
        {error ? (
          <AppText variant="footnote" color="danger" align="center">
            {error}
          </AppText>
        ) : null}
      </View>
      <View style={styles.bottom}>
        <Button
          label={blocked ? 'Open Settings' : error ? 'Try again' : 'Allow location'}
          onPress={onAllow}
          loading={busy}
        />
        {blocked ? (
          <AppText variant="footnote" color="textMuted" align="center">
            In Settings, tap Permissions → Location → Allow only while using the app.
          </AppText>
        ) : null}
        <Button label="Sign out" variant="ghost" onPress={signOut} />
      </View>
    </SafeAreaView>
  );
}

function Point({ icon, text }) {
  const { colors } = useTheme();
  return (
    <View style={styles.point}>
      <Ionicons name={icon} size={20} color={colors.brand} />
      <AppText variant="footnote" color="textMuted" style={styles.flex}>
        {text}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: { alignItems: 'center', justifyContent: 'center' },
  body: {
    flex: 1,
    justifyContent: 'center',
    gap: spacing[5],
    paddingHorizontal: spacing[7],
  },
  hero: {
    width: 96,
    height: 96,
    borderRadius: 48,
    alignSelf: 'center',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing[3],
  },
  input: {
    borderWidth: StyleSheet.hairlineWidth * 2,
    borderRadius: radius.lg,
    paddingHorizontal: spacing[5],
    paddingVertical: spacing[4],
    textAlign: 'center',
  },
  points: {
    gap: spacing[4],
    padding: spacing[5],
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth * 2,
  },
  point: { flexDirection: 'row', alignItems: 'center', gap: spacing[3] },
  bottom: { paddingHorizontal: spacing[7], paddingBottom: spacing[6], gap: spacing[3] },
});
