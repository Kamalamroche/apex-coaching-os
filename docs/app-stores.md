# APEX in the App Store and Google Play

`apps/mobile` wraps the APEX web app (the same build Vercel serves) in a real iPhone and Android app
using Capacitor. Coaches and clients then download "APEX Coaching" from the stores instead of using
a website. The website keeps working exactly as before.

**Why Capacitor (new dependency):** it puts the existing web app inside a native app with one shared
codebase, so nothing is rebuilt twice. It's free and open source. Versions are pinned to 8.6.0.

## What it costs

| What | Cost | When |
|---|---|---|
| Apple Developer Program | about £79 a year ($99) | Before the first iPhone upload |
| Google Play Console | about £20 once ($25) | Before the first Android upload |
| Xcode (Mac) and Android Studio | Free | To build the apps |

## Before the first upload (can't be changed later)

- **App ID** `com.apexcoaching.app` in `apps/mobile/capacitor.config.json`. Once an app is in a store,
  its ID is permanent. If the app is renamed first, change this, then run `npx cap sync` again.
- **App name** "APEX Coaching" (the same config file). This one can change later.

## Build it (on Kamal's Mac)

1. Install Xcode from the Mac App Store, and Android Studio from developer.android.com.
2. In the repository folder, run `npm install`.
3. iPhone: `npm run ios -w @apex/mobile`. This builds the web app, copies it in and opens Xcode.
   In Xcode, choose your Apple team under Signing, pick a phone, and press Run.
4. Android: `npm run android -w @apex/mobile`. Android Studio opens. Press Run.
5. To upload: in Xcode use Product → Archive → Distribute App (App Store Connect). In Android Studio use
   Build → Generate Signed Bundle and upload the .aab file in the Play Console.

After any change to the web app, `npm run sync -w @apex/mobile` copies the latest build into both apps.

## Store listing checklist

- Screenshots from a real phone (6.7" iPhone and an Android phone). The demo mode works well for this.
- Privacy policy link: https://apex-coaching-os-web.vercel.app/legal/ (the legal details are still parked).
- Health data: the App Store asks about health and fitness data; answer that it's used for coaching only
  and never sold or used for adverts.
- Apple review: Apple rejects apps that are only a website in a box (guideline 4.2). APEX is a full
  signed-in coaching tool, which usually passes. Native push notifications (below) make it safer.

## Store readiness check (29 Dec 2026)

Done in the code:
- Phone permission texts: camera (form check, rep count, barcode, photos), microphone (voice notes),
  photo library, location (route recording) and motion, in `ios/App/App/Info.plist` and `AndroidManifest.xml`.
  Without them iOS closes the app the first time the camera or microphone opens.
- In-app account deletion (More → Account), privacy controls, no crashes or sideways scrolling on any client page.

Still needed before upload:
1. Apple Developer (£79/yr) and Google Play (£20) accounts.
2. **Sign in with Apple** must be switched on, because the app offers Google sign-in (Apple guideline 4.8).
   The button is built and hidden; it needs the Apple account and the Apple provider set up in Supabase.
3. Legal details (business name, address, support email) on the privacy page, plus a support URL.
4. Final app name before the first upload (the app ID is permanent).
5. A reviewer sign-in (a test client account with sample data) for App Review. Steps below.
6. Custom email sending (Resend on your domain): Supabase's free email limit blocks sign-ups at volume.

## Native push notifications (built 30 Dec 2026)

The store app now uses the phone's own notifications (the `@capacitor/push-notifications` plugin, 8.1.4,
added because web push doesn't run inside a store app on iPhone). Clients switch them on in the same
place as before (More → Account → Notifications, or the welcome steps). Phones are saved in the existing
`push_subscriptions` table, so **no SQL is needed**. The `push` edge function sends iPhones through Apple
and Android phones through Firebase, next to the web pushes it already sends.

One-time setup (once the Apple and Google accounts exist):

1. **Apple push key.** In developer.apple.com → Certificates, IDs & Profiles → Keys, make a key with
   "Apple Push Notifications service (APNs)" ticked and download the `.p8` file (it downloads once).
   Note its Key ID and your Team ID (top right of the developer site).
2. **Firebase for Android.** In console.firebase.google.com make a project, add an Android app with the
   package name `com.apexcoaching.app`, download `google-services.json` and put it in
   `apps/mobile/android/app/`. Then Project settings → Service accounts → Generate new private key
   (a `.json` file).
3. **Supabase secrets.** In Supabase → Edge Functions → Secrets add:
   `APNS_KEY` (the whole text of the `.p8` file), `APNS_KEY_ID`, `APNS_TEAM_ID`, and
   `FCM_SERVICE_ACCOUNT` (the whole text of the service account `.json`). For an iPhone app run straight
   from Xcode also add `APNS_SANDBOX` = `1`; remove it for TestFlight and the App Store.
4. **Redeploy** the `push` function from `supabase/functions/push/index.ts` (Verify JWT stays off).
5. In Xcode the Push Notifications capability is already in the project (`App/App.entitlements`).
   If Xcode shows a signing warning about it, press "Fix" under Signing & Capabilities.
6. Test: in the app, More → Account → Notifications → switch on → Send a test.

Until the secrets are set, web notifications keep working and the app simply reports that phone
push isn't set up yet.

## 18 and over

Creating an account (email, Google or Apple) needs the "I'm 18 or over" box ticked, and the time it was
ticked is saved on the account (`adult_confirmed_at` in the user's metadata). Signing in to an existing
account doesn't ask again. In App Store Connect, set the age rating to match: no under-18s.

## Reviewer test account (for App Review and Google Play)

Apple and Google sign in to check the app, so they need a client account with real-looking data.
Make it once, with your own trainer account:

1. Clients → Invite client, using an email you own, for example `appreview@` your domain
   (or a Gmail address made just for this). Name it "App Review".
2. Open the invite link in a private browser window, create the account with a password, tick 18 or over.
3. Back in your trainer app, give the client a programme (any template) and send one message.
4. As the client, log one workout and one meal so Progress and Food aren't empty.
5. Put the email and password in App Store Connect → App Review Information → Sign-in required, and in
   Play Console → App content → App access. Paste these notes:

> APEX is a coaching app: a personal trainer invites clients, who then follow the programme the trainer
> writes. This test account is a client of a demo trainer. After signing in with the email and password
> above you'll see Today, the training programme (Train), Progress, Food and Messages. Notifications are
> optional and can be switched on in More, Account. Camera, microphone and location are only used when the
> person starts a form check, voice note or run recording.

Keep the account: every update is reviewed again.

## Known gaps (next steps)

- **Email sign-in links** (magic links) point back to the app's own address, so they won't open the app. Signing in with email and
  password inside the app works. Universal links can fix this later.
- **Shared trainer pages** (`/c/<name>`) stay on the website, which is where people find them anyway.
