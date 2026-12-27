# R33L mobile (Capacitor)

Native iOS and Android shells load production from `https://r33l.si` on every Vercel deploy. The in-app `cntnt_session` cookie stays first-party on `r33l.si`.

## Apple identity (MARVELUS INTEL LLC)

| Field | Value |
| --- | --- |
| Apple Developer Team ID | `3Y9N9F52S4` |
| Organization | MARVELUS INTEL LLC |
| Bundle ID | `si.r33l.app` |
| Universal Links `appID` | `3Y9N9F52S4.si.r33l.app` |

App Store Connect Vendor ID `95430332` is for console billing; signing uses Team ID `3Y9N9F52S4` above.

## Prerequisites

- Node 22 (repo root `npm ci`)
- Xcode 16+ (macOS) for iOS archives
- Android Studio with SDK 35+ for Android builds
- Apple Developer Program membership and App Store Connect app record for `si.r33l.app`

## One-time setup

1. Install workspace deps from the repo root:

   ```bash
   npm ci
   ```

2. Build the storefront plugin (TypeScript):

   ```bash
   npm run build --workspace @r33l/storefront-country
   ```

3. Replace `PLACEHOLDER_SHA256_CERT_FINGERPRINT` in `apps/web/public/.well-known/assetlinks.json` with your release keystore SHA-256 (from `keytool -list -v -keystore your-release.keystore`).

4. Generate brand icon and splash sources, then sync native projects:

   ```bash
   cd apps/mobile
   npm run assets:generate
   npm run icons:generate --prefix ../..
   npx @capacitor/assets generate --iconBackgroundColor "#121110" --splashBackgroundColor "#f2f0eb"
   npx cap sync
   ```

Universal Links are already configured in `apps/web/public/.well-known/apple-app-site-association` for Team `3Y9N9F52S4` and bundle `si.r33l.app`.

## iOS archive and TestFlight

1. Open the iOS project:

   ```bash
   cd apps/mobile
   npx cap open ios
   ```

2. The **R33L** target should show `DEVELOPMENT_TEAM = 3Y9N9F52S4` and bundle identifier `si.r33l.app` (set in `App.xcodeproj`). Confirm your Apple ID can sign for MARVELUS INTEL LLC.

3. Associated Domains entitlement includes `applinks:r33l.si` (see `ios/App/App/App.entitlements`). Enable the capability in Xcode if it is not active yet.

4. Product → Archive, then upload to App Store Connect and distribute via TestFlight.

## Android release build

1. ```bash
   cd apps/mobile
   npx cap open android
   ```

2. Configure signing in Android Studio, verify `applicationId` is `si.r33l.app`, and add the Digital Asset Links fingerprint from step 3 above.

3. Build → Generate Signed Bundle / APK for Play Console internal testing.

## Routine sync after native dependency changes

```bash
cd apps/mobile
npx cap sync
```

`capacitor.config.ts` already points `server.url` at `https://r33l.si` with `allowNavigation` for `r33l.si` and `*.r33l.si`. You normally do not need to rebuild the web app into `www/`; that folder is a offline fallback only.