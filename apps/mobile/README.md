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
- Xcode 16+ (macOS) for iOS archives; deployment target iOS 15+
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

### CI (GitHub Actions)

| Workflow | Trigger | Secrets |
| --- | --- | --- |
| [ios-pr-validate.yml](../../.github/workflows/ios-pr-validate.yml) | Pull requests touching `apps/mobile` | None (unsigned simulator build) |
| [ios-testflight.yml](../../.github/workflows/ios-testflight.yml) | Manual **workflow_dispatch** on `main` or `release/*` only | App Store Connect API key (see below) |

**Repository secrets** (Settings → Secrets and variables → Actions):

| Secret | Value |
| --- | --- |
| `APP_STORE_CONNECT_KEY_ID` | API key ID (10 characters) |
| `APP_STORE_CONNECT_ISSUER_ID` | Issuer UUID from App Store Connect → Users and Access → Integrations |
| `APP_STORE_CONNECT_PRIVATE_KEY` | Full contents of the `.p8` file (including `BEGIN` / `END` lines). Newlines must be preserved when pasting. |

**Minimum API key role:** **Developer** (Certificates, Identifiers & Profiles plus upload). **App Manager** can upload builds but cannot create signing assets; use **Developer** or **Admin**.

**Run TestFlight upload:** Actions → **iOS TestFlight upload** → Run workflow → choose branch `main` (or `release/...`) → optional marketing version (default `1.0`). Build number is the workflow `run_number` (unique per upload). The workflow does not run on pull requests and never uses `pull_request_target`.

**Signing (default):** The project sets `CODE_SIGN_IDENTITY = iPhone Developer` at the Xcode **project** level, which breaks archive on a team with no registered devices. CI overrides archive to **`Apple Distribution`** + **automatic** signing with `-allowProvisioningUpdates` and your App Store Connect API key, then exports with automatic **App Store** `ExportOptions.plist` (export re-signs for TestFlight). A **temporary keychain** holds identities for that job only. CocoaPods skip signing **on GitHub Actions only** (`Podfile` checks `GITHUB_ACTIONS`); local device builds are unchanged. The workflow checks `applinks:r33l.si` in the archive and verifies the exported IPA before upload.

**Optional secrets (repeatable uploads):** If automatic signing on ephemeral runners is unreliable, add all three secrets below. Use an **RSA 2048** Apple Distribution certificate exported as `.p12` (do not revoke existing portal certificates).

| Secret | Value |
| --- | --- |
| `IOS_DISTRIBUTION_CERTIFICATE_P12_BASE64` | Base64 of the `.p12` file (`base64 -i Certificates.p12 \| pbcopy` on macOS) |
| `IOS_DISTRIBUTION_CERTIFICATE_PASSWORD` | Password used when exporting the `.p12` |
| `IOS_APP_STORE_PROVISIONING_PROFILE_BASE64` | Base64 of the **App Store** provisioning profile for `si.r33l.app` (with Associated Domains), e.g. `base64 -i profile.mobileprovision \| pbcopy` |

When the P12 secret is set, CI imports it into the temp keychain and uses **manual** export signing with that profile. When it is unset, only the three App Store Connect API secrets are required.

**Runners:** `macos-26` with **Xcode 26.4** (see workflow). Upload uses **`xcrun altool --upload-app`** with the App Store Connect API key (same `.p8` as archive/export). Apple deprecated `altool` only for **notarization** (`notarytool` replaces that); App Store / TestFlight uploads via `altool` remain supported. **`iTMSTransporter`** on GitHub-hosted runners now requires the Mac App Store **Transporter** app and is not used in CI.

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