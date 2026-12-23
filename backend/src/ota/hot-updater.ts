import { createHotUpdater, toNodeHandler } from '@hot-updater/server';
import { kyselyAdapter } from '@hot-updater/server/adapters/kysely';
import { s3Storage } from '@hot-updater/aws';
import { Kysely, PostgresDialect } from 'kysely';
import { Pool } from 'pg';
import { json, type NextFunction, type Request, type Response, type Express } from 'express';
import { timingSafeEqual } from 'node:crypto';

/**
 * Over-the-air app updates (Hot Updater, self-hosted — D-083).
 *
 * The mobile app asks /hot-updater on launch whether a newer JS bundle exists
 * for its version and channel, and downloads it straight from object storage
 * through a presigned URL. Native changes still need a new APK; only JS and
 * assets travel this way.
 *
 * Why it lives inside the API rather than its own service: Railway's plan
 * caps the number of services. It shares nothing with the app's data — its
 * own database (OTA_DATABASE_URL), its own bucket, its own admin token — and
 * it mounts as plain Express middleware outside Nest's /api prefix, guards
 * and validation, none of which apply to it.
 *
 * This file is also the CLI's server definition: `hot-updater db migrate
 * dist/ota/hot-updater.js` loads it and reads the exported `hotUpdater`
 * (scripts/start-railway.cjs runs that before the API starts).
 */

const env = process.env;

/** True when every OTA setting is present (the env schema enforces all-or-nothing). */
export const otaEnabled = Boolean(
  env.OTA_DATABASE_URL &&
    env.OTA_STORAGE_ENDPOINT &&
    env.OTA_STORAGE_BUCKET &&
    env.OTA_STORAGE_ACCESS_KEY_ID &&
    env.OTA_STORAGE_SECRET_ACCESS_KEY &&
    env.OTA_ADMIN_TOKEN,
);

/**
 * Client routes are public on purpose. They only ever hand out the app's own
 * JS bundle, which ships inside every APK anyway, so a client key baked into
 * the app would protect nothing. What matters is the admin side (publishing
 * and rolling back updates), which `mountOta` puts behind OTA_ADMIN_TOKEN.
 *
 * The storage settings must match mobile/hot-updater.config.ts exactly.
 */
export const hotUpdater = otaEnabled
  ? createHotUpdater({
      database: kyselyAdapter({
        db: new Kysely<object>({
          dialect: new PostgresDialect({
            pool: new Pool({ connectionString: env.OTA_DATABASE_URL, max: 3 }),
          }),
        }),
        provider: 'postgresql',
      }),
      clientAccess: 'public',
      storage: s3Storage({
        region: env.OTA_STORAGE_REGION || 'auto',
        endpoint: env.OTA_STORAGE_ENDPOINT,
        // Railway buckets accept path-style, the same as the app's media
        // buckets (StorageService uses forcePathStyle too).
        forcePathStyle: true,
        credentials: {
          accessKeyId: env.OTA_STORAGE_ACCESS_KEY_ID as string,
          secretAccessKey: env.OTA_STORAGE_SECRET_ACCESS_KEY as string,
        },
        bucketName: env.OTA_STORAGE_BUCKET as string,
      }),
    })
  : null;

/** Constant-time bearer check, so the token cannot be guessed byte by byte. */
function adminAuth(token: string) {
  const expected = Buffer.from(`Bearer ${token}`);
  return (req: Request, res: Response, next: NextFunction): void => {
    const given = Buffer.from(req.get('authorization') ?? '');
    if (given.length !== expected.length || !timingSafeEqual(given, expected)) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    next();
  };
}

/**
 * Mounts /hot-updater on the Express instance. Must run BEFORE app.listen():
 * Nest registers its not-found handler during init, and middleware added
 * after that is never reached.
 */
export function mountOta(express: Express): boolean {
  if (!hotUpdater || !env.OTA_ADMIN_TOKEN) return false;
  // These routes sit in front of Nest, so Nest's body parser has not run for
  // them, and toNodeHandler only forwards an already-parsed `req.body`.
  // Without this parser a publish arrives with an empty body ("Unexpected end
  // of JSON input"). Reads (GET) were unaffected, which is why testing them
  // alone did not show it.
  //
  // Wrapped, NOT passed directly: Nest skips registering its own global JSON
  // parser if any router layer is named "jsonParser" (isMiddlewareApplied in
  // ExpressAdapter) — and express.json() returns exactly that name. Passing it
  // directly silently disabled body parsing for the WHOLE API (every POST
  // arrived empty). The wrapper's name keeps Nest's check from matching.
  const jsonBody = json({ limit: '1mb' });
  const parseJson = function otaJsonBody(req: Request, res: Response, next: NextFunction) {
    jsonBody(req, res, next);
  };
  express.use('/hot-updater/admin', adminAuth(env.OTA_ADMIN_TOKEN), parseJson, toNodeHandler(hotUpdater.handlers.admin));
  express.use('/hot-updater', parseJson, toNodeHandler(hotUpdater.handlers.client));
  return true;
}
