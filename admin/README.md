# Kinnred Admin

Web dashboard for platform operators: overview stats, user search and suspension,
the verification review queue, circle takedowns, the audit log and admin
accounts. Talks only to the backend's `/api/v1/admin` routes (DECISIONS.md D-077).

## Run locally

```bash
cd admin
cp .env.example .env          # VITE_API_URL=http://localhost:3000
npm install
npm run dev                   # http://localhost:5173
```

Backend side, once:

1. Set `ADMIN_JWT_SECRET` in `backend/.env` (48+ random chars, different from `JWT_SECRET`):
   `node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"`
2. Add the dashboard origin to `CORS_ORIGINS`, e.g. `CORS_ORIGINS=http://localhost:5173`
   (setting it replaces the dev defaults, so keep any mobile-web origins you use too).
3. `npm run db:deploy` to apply the migration, then `npm run build`.
4. Create the first owner: `npm run admin:create -- --email you@company.com --name "You"`.
   It prints a one-time password. Sign in, then change it under **Account**.

## Deploy

`npm run build` produces a static site in `dist/`. Host it anywhere static
(Railway static service, Cloudflare Pages, Netlify). Set `VITE_API_URL` at
build time to the API's public URL, and add the dashboard's origin to the
backend's `CORS_ORIGINS`. Configure the host to serve `index.html` for unknown
paths (single-page app routing).

## What it deliberately can't do

- Show photos (profile or KYC), exact locations, or message content.
- Show full phone numbers (last four digits only).

Each of these needs a product decision first (CLAUDE.md §2.1, §2.2, §2.4).
