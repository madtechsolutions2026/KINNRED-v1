# Building Kinnred (plain React Native, no Expo)

Since D-082 the app is a normal React Native project. `android/` and `ios/` are
real source folders checked into Git — edit them directly; nothing regenerates
them. There is no `expo start`, `expo prebuild`, EAS build or EAS update.

## Build variants

| Variant | App id | Name on phone | Push | Use it for |
|---|---|---|---|---|
| `previewDebug` | `app.kinnred.preview` | Kinnred Preview | ✅ | day-to-day work, talks to Metro |
| `previewRelease` | `app.kinnred.preview` | Kinnred Preview | ✅ | test APK for beta testers |
| `productionRelease` | `app.kinnred.mobile` | Kinnred | ❌ until Firebase has this app id | Play Store |

The preview app installs beside the store app. Its Firebase file is
`android/app/src/preview/google-services.json`. For push in the store app, add
`app.kinnred.mobile` in the Firebase console and save its file as
`android/app/src/production/google-services.json`.

## Open in Android Studio (this Windows PC)

From `mobile/`: `powershell -File ./scripts/open-android-studio.ps1`, then open
`D:/Projects/kindred/mobile/android`. In **Build → Select Build Variant**, pick
`previewDebug`.

## Run on a phone

1. `npm install` in `mobile/` (first time, and after pulling dependency changes).
2. Connect the phone by cable, turn on USB debugging, approve this computer.
   `adb devices` must list it as `device`.
3. Start Metro: `npm start` (port 8081).
4. `adb reverse tcp:8081 tcp:8081`
5. Press Run in Android Studio, or from `mobile/`: `npm run android`.

The debug app talks to the API on the computer running Metro, port 3000
(`adb reverse tcp:3000 tcp:3000` for a USB phone). To use the cloud API from a
debug build instead, start Metro with it:

```powershell
$env:KINNRED_API_URL="https://api.13-236-170-15.sslip.io"; npm start -- --reset-cache
```

`--reset-cache` matters: the URL is baked in when Metro bundles.

## Test APK for beta testers

```bash
cd mobile/android
./gradlew assemblePreviewRelease
# -> app/build/outputs/apk/preview/release/app-preview-release.apk
```

Release builds use `PRODUCTION_API_URL` in `src/lib/api.js` unless
`KINNRED_API_URL` is set in the shell that runs Gradle.

Testers who had the old Expo build are signed out once after updating (the
session moved to the Android keystore) and must log in again.

## Play Store build

1. **Upload key.** If an earlier version was uploaded to Play through EAS, the
   upload key lives on Expo's servers: run `npx eas-cli credentials -p android`
   once and download the keystore. If nothing was uploaded yet, make a new key
   with `keytool`. Keep the keystore and its passwords out of Git.
2. Create `android/keystore.properties` (ignored by Git):
   ```
   storeFile=../kinnred-upload.keystore
   storePassword=...
   keyAlias=...
   keyPassword=...
   ```
   Without it, release builds are signed with the debug key — fine for a test
   APK, refused by Play.
3. **Version code.** Every upload needs a higher number than the last one in
   Play Console. It defaults to 100; pass a higher one when needed:
   `./gradlew bundleProductionRelease -PkinnredVersionCode=101`
4. Upload `app/build/outputs/bundle/productionRelease/app-production-release.aab`
   in Play Console.

## Quick checks without a phone

From `mobile/`: `npm run bundle:check` (does the JS compile for Android and iOS)
and `npm run lint`.

## iOS

Needs a Mac with Xcode: `cd ios && bundle install && bundle exec pod install`,
then open `Kinnred.xcworkspace`. For push, add `GoogleService-Info.plist` to
`ios/Kinnred` and upload an APNs key in the Firebase console.

## Memory on this PC

`android/gradle.properties` uses a 1.5 GB Gradle heap, one worker and no
parallel builds for the 8 GB PC. If a build fails with `OutOfMemoryError`, raise
`-Xmx` to 2048m. A physical phone avoids the emulator's 4 GB memory need.
