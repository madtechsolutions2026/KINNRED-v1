import { Platform } from 'react-native';
import {
  getMessaging,
  getToken,
  deleteToken,
  onMessage,
  onTokenRefresh,
  onNotificationOpenedApp,
  getInitialNotification,
  setBackgroundMessageHandler,
} from '@react-native-firebase/messaging';
import { getApps } from '@react-native-firebase/app';
import notifee, { AndroidImportance, AuthorizationStatus, EventType } from '@notifee/react-native';
import { router } from '@/lib/router';
import { authedFetch } from './api';

/**
 * Push notifications, phone side (backend: DECISIONS.md D-076, D-086).
 *
 * The device registers its Firebase Cloud Messaging token after sign-in and
 * removes it before sign-out, so a shared phone never keeps receiving the
 * previous account's chats. Every failure here is swallowed: push is a
 * nice-to-have and must never break sign-in (e.g. on a simulator, or a build
 * without Firebase config).
 *
 * The server sends FCM messages with a `notification` block (title/body), so
 * Android and iOS draw them in the tray themselves while the app is in the
 * background. While the app is open, realtime already updates the screen, so a
 * foreground message goes into the notification list quietly, with no banner.
 */

const CHANNEL_DEFAULT = 'default'; // must match the backend's android.notification.channel_id
const CHANNEL_QUIET = 'quiet';

let registeredToken = null;
let refreshSub = null;

/** Called from index.js, outside React, so Android can run it headless. */
export function registerBackgroundPushHandler() {
  try {
    // FCM draws background notifications itself; nothing to do with the data.
    setBackgroundMessageHandler(getMessaging(), async () => {});
    notifee.onBackgroundEvent(async () => {});
  } catch {
    // No Firebase config in this build: push stays off.
  }
}

/** False in a build without google-services.json (production, until it is registered in Firebase). */
function hasFirebase() {
  try {
    return getApps().length > 0;
  } catch {
    return false;
  }
}

async function ensureChannels() {
  if (Platform.OS !== 'android') return;
  await notifee.createChannel({ id: CHANNEL_DEFAULT, name: 'Default', importance: AndroidImportance.HIGH });
  await notifee.createChannel({ id: CHANNEL_QUIET, name: 'While the app is open', importance: AndroidImportance.LOW });
}

async function sendToken(token) {
  await authedFetch('/notifications/devices', {
    method: 'POST',
    body: { token, platform: Platform.OS === 'ios' ? 'IOS' : 'ANDROID' },
  });
  registeredToken = token;
}

export async function registerForPush() {
  try {
    if (!hasFirebase()) return; // don't ask for a permission we can't use
    await ensureChannels();

    const settings = await notifee.requestPermission();
    const allowed =
      settings.authorizationStatus === AuthorizationStatus.AUTHORIZED ||
      settings.authorizationStatus === AuthorizationStatus.PROVISIONAL;
    if (!allowed) return;

    const messaging = getMessaging();
    await sendToken(await getToken(messaging));

    // FCM rotates tokens occasionally; keep the server's copy current.
    refreshSub?.();
    refreshSub = onTokenRefresh(messaging, (token) => {
      sendToken(token).catch(() => undefined);
    });
  } catch (e) {
    console.warn('Push registration skipped:', e instanceof Error ? e.message : e);
  }
}

/** Call BEFORE clearing the session — it needs the access token. */
export async function unregisterForPush() {
  refreshSub?.();
  refreshSub = null;
  const token = registeredToken;
  registeredToken = null;
  if (!token) return;
  try {
    await authedFetch('/notifications/devices', { method: 'DELETE', body: { token } });
  } catch {
    // Best effort: the server also prunes tokens FCM rejects.
  }
  // A fresh token for the next account on this phone.
  deleteToken(getMessaging()).catch(() => undefined);
}

/** Where a tapped notification should land. Mirrors the backend's `data.type`. */
function routeFor(data) {
  switch (data?.type) {
    case 'PING_RECEIVED':
      return '/pings';
    case 'PING_ACCEPTED':
    case 'MESSAGE_NEW':
      return typeof data.pingId === 'string' ? `/pings/${data.pingId}` : '/pings';
    case 'CIRCLE_POST':
    case 'CIRCLE_POST_REMINDER':
      return typeof data.circleShortId === 'string' ? `/circles/${data.circleShortId}` : '/circles';
    case 'PLAN_REQUEST':
    case 'PLAN_DECIDED':
      return '/grid';
    case 'VERIFICATION_DECIDED':
      return '/myspace';
    default:
      return null;
  }
}

/** Opens the right screen when a notification is tapped. Returns an unsubscribe. */
export function listenForNotificationTaps() {
  const open = (data) => {
    const path = routeFor(data ?? {});
    if (path) router.push(path);
  };
  const unsubs = [];
  try {
    const messaging = getMessaging();

    // Tray notifications drawn by FCM (app was in the background or closed).
    void getInitialNotification(messaging)
      .then((m) => m && open(m.data))
      .catch(() => undefined);
    unsubs.push(onNotificationOpenedApp(messaging, (m) => open(m.data)));

    // While the app is open: list it quietly (no banner); realtime updates the screen.
    unsubs.push(
      onMessage(messaging, async (m) => {
        if (!m.notification) return;
        await notifee.displayNotification({
          title: m.notification.title,
          body: m.notification.body,
          data: m.data,
          android: { channelId: CHANNEL_QUIET, pressAction: { id: 'default' }, smallIcon: 'ic_notification' },
          ios: { foregroundPresentationOptions: { banner: false, list: true, sound: false, badge: false } },
        });
      }),
    );

    // Taps on those quiet notifications.
    void notifee
      .getInitialNotification()
      .then((n) => n && open(n.notification.data))
      .catch(() => undefined);
    unsubs.push(
      notifee.onForegroundEvent(({ type, detail }) => {
        if (type === EventType.PRESS) open(detail.notification?.data);
      }),
    );
  } catch {
    // No Firebase config in this build.
  }
  return () => unsubs.forEach((u) => u());
}
