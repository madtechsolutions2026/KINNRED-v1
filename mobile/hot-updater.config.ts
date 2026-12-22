import { existsSync } from 'node:fs';
import { s3Storage } from '@hot-updater/aws';
import { reactNativeCli } from '@hot-updater/react-native/adapter';
import { standaloneRepository } from '@hot-updater/standalone';
import { defineConfig } from 'hot-updater';

/**
 * Publishing over-the-air updates (D-083). Used by `npx hot-updater deploy`,
 * locally or from .github/workflows/ota-update.yml.
 *
 * The server is the API's /hot-updater mount (backend/src/ota/hot-updater.ts);
 * the storage below must be the same bucket the API reads (Railway bucket
 * "durable-organizer"). Credentials come from the environment — locally from
 * mobile/.env.hotupdater (gitignored), in CI from GitHub secrets. Never commit
 * them, and never put them in the app: OTA_ADMIN_TOKEN can publish code to
 * every installed phone.
 */
if (existsSync('.env.hotupdater')) {
  process.loadEnvFile('.env.hotupdater');
}

const required = (name: string): string => {
  const value = process.env[name];
  if (!value) {
    throw new Error(`${name} is missing — set it in mobile/.env.hotupdater (see OTA_UPDATES.md)`);
  }
  return value;
};

const apiUrl = (process.env.OTA_API_URL || 'https://api-production-f32dede0.up.railway.app').replace(/\/+$/, '');

export default defineConfig({
  build: reactNativeCli({ enableHermes: true }),
  storage: s3Storage({
    region: process.env.OTA_STORAGE_REGION || 'auto',
    endpoint: required('OTA_STORAGE_ENDPOINT'),
    forcePathStyle: true,
    credentials: {
      accessKeyId: required('OTA_STORAGE_ACCESS_KEY_ID'),
      secretAccessKey: required('OTA_STORAGE_SECRET_ACCESS_KEY'),
    },
    bucketName: required('OTA_STORAGE_BUCKET'),
  }),
  database: standaloneRepository({
    baseUrl: `${apiUrl}/hot-updater/admin`,
    commonHeaders: {
      Authorization: `Bearer ${required('OTA_ADMIN_TOKEN')}`,
    },
  }),
  // Must match the server, which runs no plugins.
  plugins: [],
  // An update only reaches installs whose versionName matches the target, so
  // bump versionName whenever native code changes (new APK).
  updateStrategy: 'appVersion',
});
