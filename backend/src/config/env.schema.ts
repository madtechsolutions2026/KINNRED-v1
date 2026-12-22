import { z } from 'zod';

/**
 * Origins allowed automatically outside production when CORS_ORIGINS is unset.
 *
 * 8081 is the Expo/Metro web dev server; 19006 is the older Expo web port,
 * kept because a stale `expo start` can still land there. Both loopback
 * spellings are listed because the browser treats them as distinct origins,
 * and which one you get depends on how the dev server printed its URL.
 *
 * Deliberately NOT applied in production: a hardcoded localhost allowlist that
 * silently survives into a deployment is how a dev convenience becomes a
 * permanent hole.
 */
export const DEV_CORS_ORIGINS = [
  'http://localhost:8081',
  'http://127.0.0.1:8081',
  'http://localhost:19006',
  'http://127.0.0.1:19006',
] as const;

/**
 * The environment contract.
 *
 * This schema is the single source of truth for configuration (DECISIONS.md
 * D-003). The AppConfig type is *inferred* from it, so config access is typed
 * end-to-end and a key that is not declared here cannot be read.
 *
 * Validation runs at boot and throws. See `validateEnv` for why that is
 * non-negotiable rather than a nice-to-have.
 */
export const envSchema = z
  .object({
    // --- Runtime -------------------------------------------------------------
    NODE_ENV: z
      .enum(['development', 'test', 'production'])
      .default('development'),

    // Env vars are always strings; coerce, then constrain to a real port range
    // so a typo'd "300O" fails at boot instead of binding somewhere unexpected.
    PORT: z.coerce.number().int().min(1).max(65535).default(3000),

    LOG_LEVEL: z
      .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace'])
      .default('info'),

    /// How much to trust `X-Forwarded-*` headers — i.e. how many reverse
    /// proxies sit in front of the API.
    ///
    /// This is load-bearing for security, not a perf knob. TLS is terminated at
    /// a proxy (see deploy/Caddyfile), so every request arrives from the
    /// proxy's IP. Without this, `req.ip` is the proxy for everyone and the
    /// per-IP ThrottlerGuard collapses into one shared bucket — the OTP and
    /// write-endpoint rate limits stop working. `req.protocol` also stays
    /// "http", so any "is this HTTPS?" check is wrong.
    ///
    /// Values: `false` (dev, direct connection — the default and fail-safe:
    /// forwarded headers are ignored, so a client cannot spoof its IP), a
    /// positive integer = number of trusted proxy hops (use `1` behind exactly
    /// one Caddy/nginx), or an Express preset like `loopback`. Never set `true`
    /// in production — it trusts the header from anyone.
    TRUST_PROXY: z
      .string()
      .default('false')
      .transform((raw): boolean | number | string => {
        const v = raw.trim().toLowerCase();
        if (v === 'false' || v === '') return false;
        if (v === 'true') return true;
        const n = Number(v);
        return Number.isInteger(n) && n >= 0 ? n : raw.trim();
      }),

    /// Browser origins permitted to call the API, comma-separated.
    ///
    /// Native clients do not enforce CORS, so this went unset until the React
    /// Native *web* build (`mobile/`, react-native-web) became the first
    /// browser client — at which point every request failed at the preflight.
    ///
    /// An EMPTY list is the correct production value for a mobile-only
    /// deployment: it permits no browser origin at all, which is fail-closed.
    /// When unset outside production it falls back to DEV_CORS_ORIGINS, so
    /// local web dev works without ceremony while production still has to be
    /// explicit.
    CORS_ORIGINS: z
      .string()
      .default('')
      .transform((raw) =>
        raw
          .split(',')
          .map((origin) => origin.trim())
          .filter(Boolean),
      ),

    // --- Database ------------------------------------------------------------
    // Prisma needs a postgres:// or postgresql:// URL. Checking the prefix here
    // turns an obscure Prisma runtime error into an explicit boot failure.
    DATABASE_URL: z
      .string()
      .min(1, 'DATABASE_URL is required')
      .refine(
        (url) =>
          url.startsWith('postgres://') || url.startsWith('postgresql://'),
        'DATABASE_URL must be a postgres:// or postgresql:// connection string',
      ),

    // --- Redis ---------------------------------------------------------------
    REDIS_HOST: z.string().min(1).default('localhost'),
    REDIS_PORT: z.coerce.number().int().min(1).max(65535).default(6379),
    // Empty locally (Memurai, no auth). Optional rather than defaulted to '' so
    // we can distinguish "not set" from "deliberately blank" at the call site.
    REDIS_PASSWORD: z.string().optional(),

    // --- Queue ---------------------------------------------------------------
    QUEUE_PREFIX: z.string().min(1).default('kinnred'),

    // --- Auth (S1) -----------------------------------------------------------
    // No default, and a hard minimum length. A signing key with a fallback
    // default is the single most dangerous kind of config: every deployment
    // that forgets to set it shares the same key, and anyone who reads the
    // source can mint valid tokens for any user.
    JWT_SECRET: z
      .string()
      .min(
        32,
        'JWT_SECRET must be at least 32 characters — generate one, do not invent it',
      ),

    /// Short-lived on purpose: an access token cannot be revoked, so its
    /// blast radius is bounded only by how quickly it expires.
    ///
    /// The regex is not decoration — jsonwebtoken accepts a `ms`-style duration,
    /// and an unparseable value ("15min") is interpreted as *milliseconds*,
    /// silently producing tokens that expire almost immediately.
    JWT_ACCESS_TTL: z
      .string()
      .regex(
        /^\d+[smhd]$/,
        'JWT_ACCESS_TTL must look like 15m, 3600s, 2h or 7d',
      )
      .default('15m'),

    /// Long-lived, but revocable — refresh tokens are tracked in the database
    /// as families and can be withdrawn (see RefreshTokenFamily).
    JWT_REFRESH_TTL: z
      .string()
      .regex(/^\d+[smhd]$/, 'JWT_REFRESH_TTL must look like 30d, 12h or 900s')
      .default('30d'),

    /// OTP lifetime. Short window shrinks the guessing budget.
    OTP_TTL_SECONDS: z.coerce.number().int().min(30).max(900).default(300),

    /// Wrong guesses before the challenge is dead. With 6 digits this is what
    /// makes brute force infeasible: 5 tries against 1,000,000 codes.
    OTP_MAX_ATTEMPTS: z.coerce.number().int().min(1).max(10).default(5),

    /// Max OTP requests per phone number per hour. This is the SMS cost-abuse
    /// control — without it, one script can bill you for unlimited messages.
    OTP_MAX_PER_PHONE_PER_HOUR: z.coerce.number().int().min(1).default(3),

    /// Fixed OTP code for local development, so you don't have to read the log
    /// on every login. When set — and ONLY outside production — `requestOtp`
    /// issues THIS code for every phone instead of a random one. The challenge
    /// row, TTL, attempt cap, single-use and rate limits are all unchanged;
    /// only the code's source changes.
    ///
    /// Rejected at boot in production (refine below): a constant login code
    /// there is a skeleton key to every account. Leave it BLANK in `.env` and
    /// login falls back to the random code in the log, exactly as before.
    DEV_FIXED_OTP: z
      .string()
      .regex(/^\d{6}$/, 'DEV_FIXED_OTP must be exactly 6 digits')
      .optional(),

    /// App Store / Play review login (D-080). Store reviewers cannot receive
    /// an SMS, so ONE phone number may log in with a fixed code that is typed
    /// into the review notes. Allowed in production on purpose, and safe
    /// because it unlocks only that one demo account: every other number still
    /// gets a random SMS code. The usual attempt cap, single-use and per-phone
    /// hourly limit still apply, so the code cannot be brute-forced. Set both
    /// or neither; unset them once the app is approved if you like.
    REVIEW_LOGIN_PHONE: z.preprocess(
      (v) => (v === '' ? undefined : v),
      z
        .string()
        .regex(/^\+[1-9]\d{7,14}$/, 'REVIEW_LOGIN_PHONE must be an E.164 number, e.g. +919000000001')
        .optional(),
    ),
    REVIEW_LOGIN_CODE: z.preprocess(
      (v) => (v === '' ? undefined : v),
      z
        .string()
        .regex(/^\d{6}$/, 'REVIEW_LOGIN_CODE must be exactly 6 digits')
        .refine(
          (c) => !/^(\d)\1{5}$/.test(c) && !['123456', '654321', '012345'].includes(c),
          'REVIEW_LOGIN_CODE is too easy to guess',
        )
        .optional(),
    ),

    // Explicitly separate cloud test deployments from real-user production.
    APP_STAGE: z.enum(['local', 'staging', 'production']).default('local'),
    // Explicit opt-in for an open demo; phone numbers are not verified identities.
    STAGING_OPEN_REGISTRATION: z.enum(['false', 'true']).default('false').transform((value) => value === 'true'),
    STAGING_TEST_PHONES: z.string().default('').transform((raw) => raw.split(',').map((p) => p.trim()).filter(Boolean))
      .refine((phones) => phones.every((p) => /^\+[1-9]\d{7,14}$/.test(p)), 'STAGING_TEST_PHONES must contain E.164 numbers'),

    // --- Object storage (S2) -------------------------------------------------
    // Named STORAGE_* rather than R2_* on purpose. Cloudflare R2 is the choice
    // today, but it is S3-compatible, so moving to AWS S3 or a local MinIO is an
    // endpoint + credential change and nothing else (DECISIONS.md D-026).
    //
    // R2: https://<ACCOUNT_ID>.r2.cloudflarestorage.com
    STORAGE_ENDPOINT: z.string().url('STORAGE_ENDPOINT must be a full URL'),

    /// R2 ignores region but the S3 SDK requires one; "auto" is R2's convention.
    STORAGE_REGION: z.string().min(1).default('auto'),

    // Profile media and KYC documents live in SEPARATE buckets with SEPARATE
    // credentials (CLAUDE.md §2.4). This is the whole point: a leaked or
    // over-broad media token must not be able to reach biometric ID documents.
    // Do not "simplify" these into one shared credential.
    STORAGE_MEDIA_BUCKET: z.string().min(1),
    STORAGE_MEDIA_ACCESS_KEY_ID: z.string().min(1),
    STORAGE_MEDIA_SECRET_ACCESS_KEY: z.string().min(1),

    STORAGE_KYC_BUCKET: z.string().min(1),
    STORAGE_KYC_ACCESS_KEY_ID: z.string().min(1),
    STORAGE_KYC_SECRET_ACCESS_KEY: z.string().min(1),

    /// TTL for presigned READ URLs. Capped at 5 minutes by CLAUDE.md §2.1: a
    /// presigned URL is a bearer capability that keeps working until it expires,
    /// even if the owner blocks the viewer or re-locks their photos in between.
    STORAGE_READ_TTL_SECONDS: z.coerce
      .number()
      .int()
      .min(30)
      .max(300)
      .default(300),

    /// TTL for presigned UPLOAD URLs. Longer than reads — a phone on a poor
    /// connection needs time to finish — but still bounded.
    STORAGE_UPLOAD_TTL_SECONDS: z.coerce
      .number()
      .int()
      .min(60)
      .max(3600)
      .default(900),

    /// Hard ceiling on a single upload, enforced twice: declared up front in the
    /// presigned URL's content-length condition, and re-checked against the
    /// actual object by the worker. The client is never trusted about size.
    MEDIA_MAX_UPLOAD_BYTES: z.coerce
      .number()
      .int()
      .min(1024)
      .default(10 * 1024 * 1024),

    // --- Verification / KYC (S4) ---------------------------------------------
    /// Which KYC adapter to use. Vendor is still undecided (CLAUDE.md §6).
    ///  - `manual`: the team approves each request on the admin dashboard
    ///    (D-081). The production setting until a vendor is signed.
    ///  - `mock`: development only; refuses to run in production, so this
    ///    cannot be left on `mock` by accident.
    KYC_PROVIDER: z.enum(['mock', 'manual']).default('mock'),

    /// HMAC secret for inbound provider webhooks. No default and a 32-char
    /// minimum, same reasoning as JWT_SECRET: a shared fallback secret means
    /// anyone who reads the source can forge an approval and self-verify.
    KYC_WEBHOOK_SECRET: z
      .string()
      .min(32, 'KYC_WEBHOOK_SECRET must be at least 32 characters'),

    /// How long a PENDING verification may wait before the sweep expires it.
    /// Generous — real vendors can take hours for manual review.
    KYC_REQUEST_TTL_HOURS: z.coerce.number().int().min(1).max(168).default(72),

    // --- Pings (S5) ----------------------------------------------------------
    /// New outbound pings per user per rolling day.
    ///
    /// This is the harassment control on the 1:1 surface. Unlike OTP there is no
    /// per-message cost to us, so the limit exists purely to bound how many
    /// strangers one account can contact — which is the abuse pattern, not
    /// volume itself. Counted in Redis so it holds across API instances.
    ///
    /// Only NEW connections count; accepting a request or replying in an open
    /// thread does not consume the budget.
    PING_MAX_PER_DAY: z.coerce.number().int().min(1).max(1000).default(30),

    // --- Grid (S7) -----------------------------------------------------------
    /// Seed for the per-user location offset (CLAUDE.md §2.2). No default and a
    /// 32-char minimum, same reasoning as JWT_SECRET: a shared fallback would
    /// mean anyone who reads the source can recompute every user's offset and
    /// subtract it, which turns the fuzzed point straight back into the exact
    /// one. This is the secret that makes the fuzzing worth anything.
    ///
    /// Rotating it re-fuzzes everyone, but only as each user's next location
    /// write lands — stored offsets are not backfilled. Rotate slowly and
    /// rarely: each rotation hands a patient observer a second independent
    /// sample of the same person, which is exactly the averaging attack the
    /// determinism exists to prevent.
    GRID_LOCATION_SALT: z
      .string()
      .min(32, 'GRID_LOCATION_SALT must be at least 32 characters'),

    /// Bounds of the displacement, in meters. The offset is drawn deterministic-
    /// ally from this range per user and then never changes for that user.
    GRID_FUZZ_MIN_METERS: z.coerce
      .number()
      .int()
      .min(50)
      .max(5000)
      .default(100),
    GRID_FUZZ_MAX_METERS: z.coerce
      .number()
      .int()
      .min(50)
      .max(5000)
      .default(300),

    /// Write debounce (CLAUDE.md §4). A location write is persisted only when the
    /// user has moved further than this OR this many seconds have passed. Below
    /// the fuzz radius by design — movement smaller than the offset is not even
    /// observable through the Grid, so persisting it buys nothing and costs a row
    /// version, index churn and WAL.
    GRID_DEBOUNCE_METERS: z.coerce.number().int().min(0).max(5000).default(100),
    GRID_DEBOUNCE_SECONDS: z.coerce.number().int().min(0).max(3600).default(60),

    /// How recently a location must have been written for its owner to count as
    /// "online". Must stay comfortably above GRID_DEBOUNCE_SECONDS, or an active
    /// user flickers offline between two persisted writes.
    GRID_ONLINE_WINDOW_SECONDS: z.coerce
      .number()
      .int()
      .min(60)
      .max(3600)
      .default(300),

    // --- Circles (S8) ------------------------------------------------------
    /// How many circles one user may own (be the ADMIN of an ACTIVE membership
    /// for) at once. Circle creation is already gated on `isVerified`, which is
    /// the real limiter; this is a second bound so a single verified account
    /// cannot spawn circles without limit. Counted from the database, not
    /// Redis — the number is small and read once per creation.
    CIRCLE_MAX_OWNED: z.coerce.number().int().min(1).max(1000).default(25),

    // --- Circles II (S9) --------------------------------------------------
    /// How far ahead a circle post may be scheduled, or a reminder set, in
    /// days. Bounds the delay on the BullMQ job — an unbounded `scheduledFor`
    /// lets one request park a job in Redis for years. Enforced in the service
    /// against both `scheduledFor` and `reminderAt`.
    CIRCLE_SCHEDULE_MAX_DAYS: z.coerce
      .number()
      .int()
      .min(1)
      .max(365)
      .default(90),

    /// S10 push delivery adapter (D-076, D-082). `log` writes the would-be
    /// push to the worker log and sends nothing; `fcm` delivers through
    /// Firebase Cloud Messaging (Android, and iOS via FCM's APNs bridge);
    /// `expo` is the old Expo push relay, kept only for app builds older than
    /// D-082.
    PUSH_PROVIDER: z.enum(['log', 'fcm', 'expo']).default('log'),

    /// Firebase service-account key (JSON, or the same JSON base64-encoded).
    /// Required when PUSH_PROVIDER=fcm. Firebase console -> Project settings ->
    /// Service accounts -> Generate new private key.
    FCM_SERVICE_ACCOUNT_JSON: z.string().min(1).optional(),

    /// Optional. Only needed if "enhanced push security" is turned on for the
    /// Expo project; without it the Expo push API accepts unauthenticated sends.
    EXPO_ACCESS_TOKEN: z.string().min(1).optional(),

    /// Admin dashboard (D-077). A SEPARATE secret from JWT_SECRET, so an app
    /// token can never verify as an admin token and leaking one secret does not
    /// hand over the other surface.
    ///
    /// Optional outside production: unset means the admin API answers 503 and
    /// nothing else changes, so an existing local/staging .env keeps booting.
    /// Required when APP_STAGE=production (refine below).
    ADMIN_JWT_SECRET: z
      .string()
      .min(
        32,
        'ADMIN_JWT_SECRET must be at least 32 characters — generate one, do not invent it',
      )
      .optional(),

    /// Admin sessions are short and non-refreshable: an admin signs in again.
    ADMIN_SESSION_TTL: z
      .string()
      .regex(/^\d+[smhd]$/, 'ADMIN_SESSION_TTL must look like 8h, 60m or 1d')
      .default('8h'),

    /// Over-the-air app updates (Hot Updater, D-083), served by this API at
    /// /hot-updater. All-or-nothing (refine below): unset means OTA is off and
    /// nothing else changes. OTA_DATABASE_URL is its OWN database on the same
    /// server, so Hot Updater's tables never appear as drift to Prisma.
    OTA_DATABASE_URL: z
      .string()
      .regex(/^postgres(ql)?:\/\//, 'OTA_DATABASE_URL must be a postgres:// connection string')
      .optional(),
    OTA_STORAGE_ENDPOINT: z.string().url().optional(),
    OTA_STORAGE_REGION: z.string().min(1).default('auto'),
    OTA_STORAGE_BUCKET: z.string().min(1).optional(),
    OTA_STORAGE_ACCESS_KEY_ID: z.string().min(1).optional(),
    OTA_STORAGE_SECRET_ACCESS_KEY: z.string().min(1).optional(),
    /// Bearer token for deploys/rollbacks (the hot-updater CLI). Never shipped
    /// in the app — the app only reads the public update routes.
    OTA_ADMIN_TOKEN: z
      .string()
      .min(32, 'OTA_ADMIN_TOKEN must be at least 32 characters — generate one')
      .optional(),
  })
  // Cross-field checks. Per-field bounds cannot express these, and each one
  // fails silently at runtime rather than loudly: an inverted fuzz range
  // produces a NEGATIVE displacement (the exact point, mirrored — no privacy at
  // all), and an online window shorter than the debounce makes active users
  // flicker offline between writes.
  .refine((c) => c.GRID_FUZZ_MIN_METERS <= c.GRID_FUZZ_MAX_METERS, {
    path: ['GRID_FUZZ_MIN_METERS'],
    message:
      'GRID_FUZZ_MIN_METERS must not exceed GRID_FUZZ_MAX_METERS — an inverted range produces a negative offset, which is not fuzzing',
  })
  .refine((c) => c.GRID_ONLINE_WINDOW_SECONDS > c.GRID_DEBOUNCE_SECONDS, {
    path: ['GRID_ONLINE_WINDOW_SECONDS'],
    message:
      'GRID_ONLINE_WINDOW_SECONDS must exceed GRID_DEBOUNCE_SECONDS, or an active user appears offline between two persisted writes',
  })
  // A wildcard origin is never valid here. This API is bearer-token
  // authenticated, so `*` would let any site on the internet drive a
  // request with a token it obtained by other means, and it makes the
  // allowlist unauditable. Rejected in every environment, not just
  // production, because "temporarily" widening it in dev is exactly how it
  // reaches a deployment.
  .refine((c) => !c.CORS_ORIGINS.includes('*'), {
    path: ['CORS_ORIGINS'],
    message:
      'CORS_ORIGINS must not contain "*" — list the exact origins that need browser access',
  })
  // `trust proxy: true` trusts an X-Forwarded-For from ANY caller, so a client
  // can claim any IP and walk straight past the per-IP rate limits. Behind a
  // known proxy the correct value is the hop count (`1` for one Caddy/nginx).
  // Fine in dev where nothing is proxied; a real hole in production.
  .refine((c) => !(c.NODE_ENV === 'production' && c.TRUST_PROXY === true), {
    path: ['TRUST_PROXY'],
    message:
      'TRUST_PROXY must not be "true" in production — set it to the number of proxy hops (e.g. 1 behind one reverse proxy), or forwarded IPs can be spoofed past the rate limiter',
  })
  // A constant OTP is a development convenience and a production skeleton key —
  // every account would share one login code. Rejected in every non-dev
  // environment, and the auth service double-checks NODE_ENV before using it.
  .refine((c) => !(c.NODE_ENV === 'production' && c.DEV_FIXED_OTP), {
    path: ['DEV_FIXED_OTP'],
    message:
      'DEV_FIXED_OTP must not be set in production — a constant OTP makes every account trivially accessible',
  })
  .refine((c) => !!c.REVIEW_LOGIN_PHONE === !!c.REVIEW_LOGIN_CODE, {
    path: ['REVIEW_LOGIN_CODE'],
    message: 'REVIEW_LOGIN_PHONE and REVIEW_LOGIN_CODE must be set together',
  })
  .refine((c) => c.APP_STAGE !== 'staging' || c.STAGING_OPEN_REGISTRATION || c.STAGING_TEST_PHONES.length > 0, {
    path: ['STAGING_TEST_PHONES'], message: 'Staging authentication requires an explicit test-phone allowlist',
  })
  .refine((c) => !c.STAGING_OPEN_REGISTRATION || (c.APP_STAGE === 'staging' && c.NODE_ENV === 'development' && !!c.DEV_FIXED_OTP), {
    path: ['STAGING_OPEN_REGISTRATION'], message: 'Open demo registration requires staging, development mode and an explicit fixed OTP',
  })
  .refine(
    (c) => {
      const set = [c.OTA_DATABASE_URL, c.OTA_STORAGE_ENDPOINT, c.OTA_STORAGE_BUCKET, c.OTA_STORAGE_ACCESS_KEY_ID, c.OTA_STORAGE_SECRET_ACCESS_KEY, c.OTA_ADMIN_TOKEN].filter(Boolean).length;
      return set === 0 || set === 6;
    },
    {
      path: ['OTA_DATABASE_URL'],
      message: 'OTA settings are all-or-nothing: set OTA_DATABASE_URL, OTA_STORAGE_ENDPOINT, OTA_STORAGE_BUCKET, OTA_STORAGE_ACCESS_KEY_ID, OTA_STORAGE_SECRET_ACCESS_KEY and OTA_ADMIN_TOKEN together',
    },
  )
  .refine((c) => !c.OTA_DATABASE_URL || c.OTA_DATABASE_URL !== c.DATABASE_URL, {
    path: ['OTA_DATABASE_URL'],
    message: 'OTA_DATABASE_URL must be a separate database from DATABASE_URL, or Prisma will see Hot Updater tables as drift',
  })
  .refine((c) => c.APP_STAGE !== 'production' || !!c.ADMIN_JWT_SECRET, {
    path: ['ADMIN_JWT_SECRET'],
    message: 'ADMIN_JWT_SECRET is required in production',
  })
  .refine((c) => c.ADMIN_JWT_SECRET !== c.JWT_SECRET, {
    path: ['ADMIN_JWT_SECRET'],
    message:
      'ADMIN_JWT_SECRET must differ from JWT_SECRET — a shared secret lets an app token pass as an admin token',
  })
  .refine((c) => c.APP_STAGE !== 'production' || c.NODE_ENV === 'production', {
    path: ['NODE_ENV'], message: 'The production stage must use NODE_ENV=production',
  })
  // Fill the development fallback here rather than in main.ts, so config stays
  // the single source of truth (D-003) and the effective allowlist is
  // inspectable as one value.
  .transform((c) => ({
    ...c,
    CORS_ORIGINS:
      c.CORS_ORIGINS.length > 0
        ? c.CORS_ORIGINS
        : c.NODE_ENV === 'production'
          ? []
          : [...DEV_CORS_ORIGINS],
  }));

export type AppConfig = z.infer<typeof envSchema>;

/**
 * A `ms`-style duration string, e.g. `15m`.
 *
 * jsonwebtoken types `expiresIn` as `number | StringValue`, where StringValue
 * comes from the `ms` package — a transitive dependency we should not import
 * from directly. Declaring the shape here lets the config values satisfy that
 * signature without a bare `any` cast, and the regexes above guarantee the
 * runtime value actually matches.
 */
export type DurationString = `${number}${'s' | 'm' | 'h' | 'd'}`;

/**
 * Boot-time validation, wired into ConfigModule's `validate` hook.
 *
 * Fails fast and loudly, by design. The alternative — booting with an absent
 * or malformed value and discovering it later — means the failure surfaces
 * inside a request path. In this codebase those paths handle phone numbers,
 * exact coordinates, and KYC references, so a half-configured process is a
 * worse outcome than no process.
 *
 * Errors are aggregated so you fix every problem in one pass rather than
 * restarting once per missing variable.
 */
export function validateEnv(raw: Record<string, unknown>): AppConfig {
  const parsed = envSchema.safeParse(raw);

  if (!parsed.success) {
    const problems = parsed.error.issues
      .map(
        (issue) => `  - ${issue.path.join('.') || '(root)'}: ${issue.message}`,
      )
      .join('\n');

    throw new Error(
      `Invalid environment configuration:\n${problems}\n\n` +
        `Compare your .env against .env.example. The app will not start until these are fixed.`,
    );
  }

  return parsed.data;
}
