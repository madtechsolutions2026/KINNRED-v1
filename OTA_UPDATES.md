# Over-the-air (OTA) app updates

JS and image changes reach installed phones without a new APK (DECISIONS.md D-083).

## How it works

1. You push to the `no-expo` branch with changes under `mobile/`.
2. GitHub Actions (`.github/workflows/ota-update.yml`) builds the JS bundle and
   publishes it to the **preview** channel.
3. Every installed **Kinnred Preview** app checks on launch, downloads the
   update, and reloads.

The store app (`production` channel) never receives these. To publish to it, run
the workflow by hand: GitHub → Actions → **OTA update** → Run workflow →
channel `production`.

## What OTA cannot update

Anything native: files in `mobile/android` or `mobile/ios`, a new library with
native code, permissions, the app icon, Firebase config. For those:

1. bump `versionName` in `mobile/android/app/build.gradle` (e.g. 1.1.0 → 1.2.0)
2. build a new APK and install it

The workflow stops with an error if a push changes native files, so you notice.
Old installs keep the last update made for their version.

## One-time setup: GitHub secrets

GitHub → the repository → Settings → Secrets and variables → Actions →
New repository secret. Copy each value from Railway (project **kinnred**):

| Secret | Where in Railway |
|---|---|
| `OTA_ADMIN_TOKEN` | **api** service → Variables → `OTA_ADMIN_TOKEN` |
| `OTA_STORAGE_ENDPOINT` | bucket **durable-organizer** → Credentials → Endpoint |
| `OTA_STORAGE_REGION` | same tab → Region |
| `OTA_STORAGE_BUCKET` | same tab → Bucket name |
| `OTA_STORAGE_ACCESS_KEY_ID` | same tab → Access key ID |
| `OTA_STORAGE_SECRET_ACCESS_KEY` | same tab → Secret access key |

Do not paste these into chat or commit them. `OTA_ADMIN_TOKEN` can publish
code to every installed phone.

## Publishing from your PC instead

Create `mobile/.env.hotupdater` (gitignored) with the six values above, then:

```powershell
cd D:\Projects\kindred\mobile
npx hot-updater deploy -p android -c preview -f
```

`-f` makes phones reload as soon as the update downloads; without it they
switch on the next app start.

## Rolling back

```powershell
npx hot-updater bundle list
npx hot-updater bundle --help
```

Disable the bad bundle or roll back; phones return to the previous one.
