# Kinnred — store launch checklist

What's done in code and what only you can do. Tick top to bottom; the order
matters because some steps take days.

## Already done in code (14 Dec 2026)

- [x] In-app **Delete account** (Myspace → bottom → Delete account), backend `DELETE /users/me` (D-078)
- [x] Public deletion page `kinnred-landing/delete-account.html` (Google Play asks for this URL)
- [x] **Report** people, circles, posts and messages, with "Also block" (D-079)
- [x] Admin dashboard **Reports** page: review, dismiss, or act and suspend in one step
- [x] **Reviewer login** without SMS: `REVIEW_LOGIN_PHONE` + `REVIEW_LOGIN_CODE` (D-080)
- [x] **Manual verification** mode `KYC_PROVIDER=manual`, safe in production (D-081)
- [x] Tappable Terms / Guidelines / Privacy on the sign-in screen and in Myspace, plus "Contact support"
- [x] Permissions trimmed: no microphone, location "while using" only, no background location
- [x] iPhone-only (`TARGETED_DEVICE_FAMILY = 1`), encryption export flag set (`ITSAppUsesNonExemptEncryption: false`)
- [x] Production build gets the API URL (`PRODUCTION_API_URL` in `mobile/src/lib/api.js`)
- [x] Design-preview screen redirects away in release builds

## Blockers only you can clear

### 1. SMS provider: start now, it takes days
Real users can't log in until this is done: the mock SMS provider refuses production.
- Pick **MSG91** (cheapest in India) or **Twilio** (simpler, pricier).
- India needs **DLT registration** (entity + sender ID + OTP template) through the
  provider. Allow 3–7 working days.
- Send me the provider choice. I'll write the adapter; you paste keys into Railway only.

### 2. Developer accounts
- **Google Play Console**: $25 one-time. A *personal* account must run a
  **closed test with at least 12 testers, opted in for 14 days in a row**, before
  it can apply for production. Internal testing does **not** count. An
  *organization* account (needs a D-U-N-S number) skips this.
- **Apple Developer Program**: $99/year. Enrol as an organization if you can.
  Individual accounts show your personal name as the seller.

### 3. Production server settings (Railway → API and worker → Variables)
```
APP_STAGE=production
NODE_ENV=production
KYC_PROVIDER=manual
REVIEW_LOGIN_PHONE=+91XXXXXXXXXX   # a number that is NOT a real user
REVIEW_LOGIN_CODE=XXXXXX           # 6 digits, not 000000/123456
ADMIN_JWT_SECRET=<64 random hex>   # required in production
CORS_ORIGINS=<your admin dashboard URL>
```
Both API and worker need the same values. Migrations run by themselves on deploy.

Is `api-production-ffe7.up.railway.app` your real production server? I put it
in the production build because it's the only one. If you'll use a proper
domain (e.g. `api.kinnred.com`), change `PRODUCTION_API_URL` in `mobile/src/lib/api.js` before building.

### 4. Push notifications for the release app
Firebase currently knows only the preview app (`app.kinnred.preview`).
- Firebase console → add Android app `app.kinnred.mobile` → download its
  `google-services.json` → save it as `mobile/android/app/src/production/google-services.json`.
- Apple: create an **APNs key** in the developer portal and upload it in the Firebase console
  (Project settings → Cloud Messaging); add `GoogleService-Info.plist` to `mobile/ios/Kinnred`.

### 5. Website
Deploy `kinnred-landing` so these open on a phone:
`kinnred.com/terms.html`, `/privacy.html`, `/guidelines.html`, `/delete-account.html`.
The guidelines page must say there is **no tolerance for abusive content or users**
(Apple 1.2). Check it says that.

### 6. Demo account for reviewers
1. Set the two `REVIEW_LOGIN_*` variables (step 3).
2. Log in with that number on your own phone and finish sign-up (name, photo, bio)
   so the reviewer lands on a real profile.
3. From a second account (another phone), ping the demo account and send a message,
   so the reviewer finds a chat to test Report and Block on.

## Build and submit

No EAS any more (D-082). Full steps, including the upload key and version code,
are in `mobile/ANDROID_STUDIO.md`.

```bash
cd mobile
npm install
npm run android:release           # -> android/app/build/outputs/bundle/productionRelease/*.aab
```

Upload the `.aab` in Play Console (closed-testing track). iOS: archive in Xcode on a
Mac and upload to TestFlight from the Organizer.

## Store listing answers

**Both stores**
- Age rating **18+ / 17+**: user-generated content, unrestricted chat with
  strangers, dating-adjacent.
- Privacy policy URL: `https://kinnred.com/privacy.html`
- Support email: madtechsolutions.in@gmail.com
- Screenshots: 6.7" iPhone (1290×2796) and Android phone. No iPad needed.

**Google Play: Data safety form.** Collected: phone number, name, photos,
approximate and precise location, date of birth, messages, device ID (push).
Shared with third parties: none (storage and SMS providers count as "service
providers", not sharing). Encrypted in transit: yes. Users can request deletion:
yes, with the delete-account URL.

**Apple: App Privacy labels.** Same items; mark contact info, location, user
content and identifiers as **linked to the user**, **not used for tracking**.

**Apple: App Review notes** (paste and fill in):
```
Sign-in uses a one-time SMS code. Demo account for review:
  Phone: +91 XXXXX XXXXX   Code: XXXXXX  (no SMS is sent to this number)
Report: open any profile → "Report or block"; in a chat → ⋯ → Report;
  long-press a message to report it; flag icon on circles and posts.
Block: chat ⋯ menu, or the "Also block" switch when reporting.
Delete account: Myspace tab → scroll down → Delete account.
Reports are reviewed by our moderation team within 24 hours.
Location is used only while the app is open, to show people nearby.
```

## Daily, once live
- Admin → **Reports**: clear the OPEN queue at least once a day. Apple expects
  action on reports within 24 hours.
- Admin → **Verification**: approve or reject pending requests.

## Known gaps (not store blockers)
- **No verify-yourself screen in the app yet**, so nobody can get verified and
  create circles. The app already says circle creation needs verification.
  The backend already accepts submissions (`POST /verification`); the app needs a
  selfie + ID upload screen. The admin side can only decide submitted requests.
- Manual verification can't see the selfie (D-081). Decide whether to show
  KYC images to admins, or sign a vendor.
- `REVIEW_LOGIN_*` can stay set after approval (reviewers re-check updates), but
  rotate the code if you ever share it beyond the store notes.
