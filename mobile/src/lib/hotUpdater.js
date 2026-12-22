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
