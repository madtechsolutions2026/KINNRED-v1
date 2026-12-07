import { Platform } from 'react-native';
import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { authedFetch } from './api';

/**
 * Push notifications, phone side (backend: DECISIONS.md D-076).
 *
 * Registers this device's Expo push token after sign-in and removes it before
 * sign-out, so a shared phone never keeps receiving the previous account's
 * chats. Every failure here is swallowed: push is a nice-to-have and must never
 * break sign-in (e.g. on a simulator, or an Android build without FCM config).
 */

// While the app is open, realtime already updates the screen — show no banner.
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: false,
    shouldShowList: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
});

let registeredToken: string | null = null;

function projectId(): string | undefined {
  const extra = Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined;
  return extra?.eas?.projectId ?? Constants.easConfig?.projectId;
}

export async function registerForPush(): Promise<void> {
  try {
    if (Platform.OS === 'web') return;

    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('default', {
        name: 'Default',
        importance: Notifications.AndroidImportance.HIGH,
      });
    }

    let { status } = await Notifications.getPermissionsAsync();
    if (status !== 'granted') {
      ({ status } = await Notifications.requestPermissionsAsync());
    }
    if (status !== 'granted') return;

    const { data: token } = await Notifications.getExpoPushTokenAsync({
      projectId: projectId(),
    });
    await authedFetch('/notifications/devices', {
      method: 'POST',
      body: { token, platform: Platform.OS === 'ios' ? 'IOS' : 'ANDROID' },
    });
    registeredToken = token;
  } catch (e) {
    console.warn('Push registration skipped:', e instanceof Error ? e.message : e);
  }
}

/** Call BEFORE clearing the session — it needs the access token. */
export async function unregisterForPush(): Promise<void> {
  const token = registeredToken;
  registeredToken = null;
  if (!token) return;
  try {
    await authedFetch('/notifications/devices', { method: 'DELETE', body: { token } });
  } catch {
    // Best effort: the server also prunes tokens the push service rejects.
  }
}

/** Where a tapped notification should land. Mirrors the backend's `data.type`. */
function routeFor(data: Record<string, unknown>): string | null {
  switch (data.type) {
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
export function listenForNotificationTaps(): () => void {
  const open = (r: Notifications.NotificationResponse | null) => {
    if (!r) return;
    const path = routeFor(r.notification.request.content.data ?? {});
    if (path) router.push(path as never);
  };
  // The tap that cold-started the app, if any.
  void Notifications.getLastNotificationResponseAsync().then(open).catch(() => undefined);
  const sub = Notifications.addNotificationResponseReceivedListener(open);
  return () => sub.remove();
}
