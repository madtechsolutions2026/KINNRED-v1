# Local Kindred backend

Local setup prepared on 2026-11-06.

- API: http://127.0.0.1:3000
- API on current Wi-Fi: http://192.168.1.6:3000
- Health: /health
- API routes: /api/v1
- PostgreSQL 16 + PostGIS: Ubuntu-24.04 cluster 16/kindred, port 5434, database kindred_dev.
- Redis: separate local instance on port 6380, data /var/lib/kindred-redis.
- Environment: backend/.env (ignored by Git); generated development secrets.
- Development SMS code: 000000. SMS is mocked; no messages are sent.

## Restart

First start the existing Ubuntu database cluster and existing Redis instance if they are stopped.
Do not reset the database or change the Windows PostgreSQL service.

From backend/, in separate terminals:

    node -r dotenv/config dist/main.js
    node -r dotenv/config dist/worker.js

Preloading dotenv preserves the configured browser origin allowlist.
After source changes: npm run db:generate, npm run build, then restart.
Apply future checked-in migrations only to this development database with npm run db:deploy.

## Mobile app

The debug app (no Expo since D-082) calls the API on the computer running Metro,
port 3000. Over USB: `adb reverse tcp:3000 tcp:3000`. To force an address, start
Metro with `KINNRED_API_URL=http://192.168.1.6:3000 npm start -- --reset-cache`.
If the Wi-Fi IP changes, update that, backend CORS_ORIGINS and the storage
endpoint, then restart. See mobile/ANDROID_STUDIO.md.

## Storage status

A local RustFS process is listening on port 9000, with generated administrator
credentials in the local runtime directory under ride-for-you/output/kindred-runtime.
Separate application buckets, users and policies were NOT created: automatic
approval review rejected that permission-changing step. Photo uploads require
approval and completion of that setup. Login, registration, profiles and API
health use the running PostgreSQL and Redis services independently of storage.

## Validation performed

- Prisma client generated and Nest build passed.
- All nine checked-in database migrations applied successfully.
- Health returns HTTP 200 / status ok on localhost and the current Wi-Fi address.
- Protected profile endpoint returns 401 without credentials.
- Browser CORS allows the local web origin on port 8083 (from the Expo era; the app no longer has a web build).
- Synthetic OTP request and verification return registration_required.

No production or existing project databases were used.
