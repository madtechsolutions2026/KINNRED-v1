import { AppState } from 'react-native';
import { HotUpdater } from '@hot-updater/react-native';
import { PRODUCTION_API_URL } from '@/lib/api';

/**
 * Over-the-air updates (D-083). The API serves them at /hot-updater.
 *
 * On launch the app asks whether a newer JS bundle exists for its version
 * (versionName in android/app/build.gradle) and channel (preview / production,
 * set per flavor in the AndroidManifest). A newer bundle downloads in the
 * background and is used from the next launch; one published with
 * --force-update reloads the app as soon as it has downloaded.
 *
 * Only JS and images travel this way. A change to native code (a new native
 * library, a permission, Gradle) needs a new APK AND a versionName bump, so
 * older installs never receive JS that expects native code they lack.
 *
 * No client key: the update routes only hand out the app's own bundle, which
 * every APK already contains. The admin token that publishes updates never
 * ships in the app.
 */
export const hotUpdater = HotUpdater.init({
  baseURL: `${(process.env.KINNRED_API_URL || PRODUCTION_API_URL).replace(/\/+$/, '')}/hot-updater`,
  onError: (error) => {
    // An update failing must never break the app: it keeps running the bundle
    // it has. Logged only.
    console.warn('Hot Updater:', error);
  },
});

/**
 * Also check whenever the app comes back to the foreground (D-104), not only
 * at a cold start. Pushes publish as force updates, so a found update is
 * downloaded and the app reloads straight away: a change pushed while
 * someone has the app open reaches them the next time they switch back to
 * it. Throttled to one check a minute; failures are ignored (the app keeps
 * its current bundle). Release builds only.
 */
const MIN_GAP_MS = 60_000;
let lastCheck = Date.now();
let checking = false;

async function checkNow() {
  if (checking || Date.now() - lastCheck < MIN_GAP_MS) return;
  checking = true;
  lastCheck = Date.now();
  try {
    const update = await hotUpdater.checkForUpdate({ updateStrategy: 'appVersion' });
    if (!update) return;
    const ok = await update.updateBundle();
    if (ok !== false && update.shouldForceUpdate) await hotUpdater.reload();
  } catch (error) {
    console.warn('Hot Updater (foreground):', error);
  } finally {
    checking = false;
  }
}

export function startForegroundUpdateChecks() {
  if (__DEV__) return () => {};
  const sub = AppState.addEventListener('change', (state) => {
    if (state === 'active') void checkNow();
  });
  return () => sub.remove();
}
