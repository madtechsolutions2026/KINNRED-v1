# Debugging Kinnred — plain-English guide

This is the "something is broken, where do I look?" guide. It doesn't replace
CLAUDE.md (the safety rules) or DECISIONS.md (why things are the way they are).
It tells you which file to open first.

## The four pieces

| Piece | Folder | Language | Runs where |
|---|---|---|---|
| API server | `backend/` | NestJS, **TypeScript** | Railway (`api-production-ffe7.up.railway.app`) |
| Worker (photos, sweeps, push) | `backend/` (`src/worker.ts`) | same code, second process | Railway, separate service |
| Mobile app | `mobile/` | React Native (no Expo), **plain JS** | phones |
| Admin dashboard | `admin/` | React + Vite, **plain JS** | static site |

The backend stays TypeScript on purpose: Prisma generates a typed database
client and NestJS reads types for validation, so plain JS there would break
more than it simplifies. You never need to *write* tricky types. Copy the
pattern of the file next to the one you're editing.

## First moves for any bug

1. **Reproduce it and note the exact error text.** The API always answers JSON
   like `{"statusCode":404,"message":"..."}`. The app usually shows that message.
2. **Backend logs.** Railway → service → Logs. Every request is logged by pino
   with its URL and status. Search for the user's short id or the URL.
3. **Is it the app or the server?** Run the backend locally and call the same
   endpoint in Swagger at `http://localhost:3000/docs` (Swagger is switched off
   in production on purpose). If it works there, suspect the mobile code or a
   production env setting.
4. **Run the tests:** `cd backend && npm test`. They take under 10 seconds,
   and a failing test usually names the broken rule.

## Where each feature lives

Backend paths are under `backend/src/`. Every module has the same shape:
`*.controller.ts` (URLs) → `*.service.ts` (logic) → `dto/` (what input is
allowed) → `*.spec.ts` (tests).

| Feature | Backend | Mobile | Common causes |
|---|---|---|---|
| Phone login / OTP | `modules/auth` | `app/(auth)/phone.jsx`, `verify.jsx`, `src/lib/auth.jsx` | SMS provider not set (mock refuses production); hourly per-phone limit hit (429); staging allow-list (`STAGING_TEST_PHONES`) |
| Store-review login | `modules/auth/auth.service.ts` `requestOtp` | — | `REVIEW_LOGIN_PHONE`/`CODE` unset, or the reviewer typed the number without +91 |
| Profile, settings, QR | `modules/users` | `app/(app)/myspace/*` | validation error text in the 400 response says which field |
| Account deletion | `users.service.ts` `deleteMyAccount`, `media.service.ts` `deleteAllForOwner` | `myspace/delete.jsx` | storage failures are only logged (search logs for "storage objects failed") |
| Photos upload | `modules/media` + worker | `myspace/photos.jsx`, `src/lib/media-api.js` | photo stuck "processing" = **worker not running**; wrong `STORAGE_*` keys |
| Photo blur / lock | `common/visibility` | `PersonCard.jsx` | Never patch the rule per screen. `VisibilityService` is the only place it is decided |
| Grid (nearby people) | `modules/grid` | `app/(app)/grid/*`, `src/lib/location.js` | location permission denied; user switched off "Show me in the Grid" |
| Pings & chat | `modules/pings` | `app/(app)/pings/*`, `src/lib/pings.jsx` | blocked pair looks like "not available" on purpose; realtime not connecting = check `src/lib/realtime.js` URL |
| Blocks | `common/blocks` | Block in chat ⋯ menu, ReportSheet | Blocks hide in **both** directions. That's intended |
| Circles | `modules/circles` | `app/(app)/circles/*` | creating needs `isVerified`; incognito circles return 404 to non-members on purpose |
| Reports | `modules/reports`, admin `listReports`/`resolveReport` | `src/components/ReportSheet.jsx` | 404 = reporter can't see that item (by design); 429 = >10 reports a minute |
| Verification (KYC) | `modules/verification` | none in app yet | `KYC_PROVIDER=mock` crashes production at boot → set `manual` |
| Push notifications | `modules/notifications`, `src/lib/push.js` | — | release build has no `google-services.json` yet (see STORE_LAUNCH.md) |
| Plans | `modules/plans` | `PlansPanel.jsx` | — |
| Admin dashboard | `modules/admin` | `admin/src/pages/*` | 503 = `ADMIN_JWT_SECRET` unset; CORS error = add the dashboard URL to `CORS_ORIGINS` |

## Errors you'll actually see

- **Server won't start, "Invalid environment configuration".** The message lists
  each bad variable. Compare `.env` to `backend/.env.example`.
- **"MockKycProvider must never run in production".** Set `KYC_PROVIDER=manual`.
- **Release build talks to the wrong server.** It uses `PRODUCTION_API_URL` in
  `mobile/src/lib/api.js` unless `KINNRED_API_URL` was set when it was built.
- **`Prisma ... does not exist` / column errors.** A migration wasn't applied:
  run `npm run db:deploy` against that database.
- **Photo never appears.** The worker is down, or its `STORAGE_*` env differs from the API's.
- **Push works on preview, not on release.** Release package `app.kinnred.mobile`
  isn't registered in Firebase yet (no `android/app/src/production/google-services.json`).
- **No pushes at all.** The worker needs `PUSH_PROVIDER=fcm` and `FCM_SERVICE_ACCOUNT_JSON`.

## Changing the database

1. Edit `backend/prisma/schema.prisma`.
2. `npm run db:migrate -- --name what_changed` (local) creates a migration folder.
3. `npm run db:generate` refreshes the typed client.
4. On Railway nothing to do: `scripts/start-railway.cjs` runs `prisma migrate deploy`
   on every start, for both the API and the worker.

Never edit an old migration that has already run in production. Add a new one.

## Useful commands

```bash
# backend
npm run start:dev          # API on :3000, reloads on save
npm run start:worker:dev   # worker, second terminal
npm test                   # all unit tests
npm run typecheck          # type errors without building
npm run db:studio          # browse the database in a web page

# mobile
npm start                  # Metro dev server
npm run android            # build + install the preview debug app on a phone
npm run bundle:check       # quick "does it compile" check (see mobile/ANDROID_STUDIO.md)

# admin
npm run dev                # http://localhost:5173
npm run build              # production build into dist/
```

## Golden rules (short version of CLAUDE.md)

- Photo visibility is decided only in `VisibilityService`.
- Every new list or screen must hide blocked people (`BlocksService`).
- A blocked or hidden thing must look exactly like "doesn't exist" (404).
- KYC images never go through the normal media bucket or any user-facing URL.
- Exact location never leaves the server; only the fuzzed point is used.
