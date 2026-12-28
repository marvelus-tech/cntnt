import type { LegalSection } from "../components/LegalDocument";
import { PRODUCT_DISPLAY_NAME } from "../lib/brand";

const EFFECTIVE = "28 December 2026";
const OPERATOR = "MARVELUS INTEL LLC";

export const PRIVACY_META = {
  title: `${PRODUCT_DISPLAY_NAME} Privacy Policy`,
  description:
    "How R33L by MARVELUS INTEL LLC collects, uses, stores, and shares information when you use the website, iOS app, Studio, billing, and related services.",
  canonicalPath: "/privacy",
};

export const PRIVACY_SECTIONS: LegalSection[] = [
  {
    id: "overview",
    title: "Overview",
    body: [
      `This Privacy Policy describes how ${OPERATOR} ("we", "us") handles information when you use ${PRODUCT_DISPLAY_NAME} at r33l.si, the ${PRODUCT_DISPLAY_NAME} iOS app (which loads the same web experience), and our related APIs and services (together, the "Service").`,
      "By using the Service, you agree to this policy. If you do not agree, do not use the Service.",
    ],
  },
  {
    id: "information-we-collect",
    title: "Information we collect",
    body: [
      "We collect information you provide and information generated when you use the Service:",
      <ul key="collect-list">
        <li>
          <strong>Account and contact:</strong> Email address when you request a magic-link
          sign-in. We derive a stable account identifier from your email for database records.
        </li>
        <li>
          <strong>Projects and content:</strong> Briefs, captions, reel plans, uploaded images,
          video, audio, and text documents you add in Studio, plus exports you generate.
        </li>
        <li>
          <strong>Billing:</strong> Purchase and subscription status, credit and reel balances,
          and Stripe checkout or invoice identifiers stored in our database. Card and bank details
          are processed by Stripe; we do not store full payment card numbers.
        </li>
        <li>
          <strong>Usage and diagnostics:</strong> Token usage and model identifiers for AI
          requests, job and export metadata, daily usage counters for rate limits, and server
          logs needed to operate and secure the Service.
        </li>
        <li>
          <strong>Feedback:</strong> Messages you send through the in-site Feedback control,
          optional rating and category, page path, and email when you provide it.
        </li>
        <li>
          <strong>Optional integrations:</strong> If you connect Dropbox, we store an encrypted
          OAuth refresh token so we can list and import files you choose.
        </li>
        <li>
          <strong>API keys:</strong> If you create API keys, we store a hash and display prefix,
          not the full secret.
        </li>
        <li>
          <strong>Website analytics:</strong> Ahrefs Analytics on public pages (see Analytics
          below).
        </li>
      </ul>,
    ],
  },
  {
    id: "cookies",
    title: "Cookies and similar technologies",
    body: [
      `When you sign in, we set a first-party cookie named cntnt_session that keeps you signed in for up to 30 days. Magic-link tokens used to verify your email are short-lived (about 20 minutes) and are not long-term cookies.`,
      "You can clear cookies in your browser settings. Clearing the session cookie signs you out of the web experience.",
    ],
  },
  {
    id: "how-we-use",
    title: "How we use information",
    body: [
      "We use the information above to:",
      <ul key="use-list">
        <li>Authenticate you and maintain your account.</li>
        <li>Run Studio: ingest media, build previews, render exports, and show your saved work.</li>
        <li>Bill for reel packs and subscriptions and prevent abuse of free tiers and rate limits.</li>
        <li>Send sign-in emails through our email provider.</li>
        <li>Respond to feedback and improve the Service.</li>
        <li>Operate, secure, debug, and comply with law where applicable.</li>
      </ul>,
    ],
  },
  {
    id: "ai-and-processing",
    title: "AI, rendering, and automated processing",
    body: [
      "To build reels, the Service sends your brief and media-related data to third-party processors, including xAI (Grok models for language and vision tasks) and Modal-hosted render workers that run FFmpeg and related media tooling. Those providers process data on our behalf to deliver the features you request.",
      "We do not use your uploads to train third-party foundation models through these integrations unless a provider’s own terms say otherwise for your account type. Check each provider’s documentation if you need contractual detail beyond this policy.",
    ],
  },
  {
    id: "storage-retention",
    title: "Storage and retention",
    body: [
      "User accounts, billing ledgers, API key metadata, usage events, subscription records, and feedback are stored in Neon Postgres connected to our Vercel deployment.",
      "Uploaded media, previews, intermediate audio, finished exports, and JSON project history are stored in Vercel Blob (and associated URLs), scoped to your account where applicable.",
      "Automated blob cleanup (daily cron) deletes objects under these prefixes after configurable ages: studio and media uploads, house speech-to-text, and house audio files default to 30 days; media previews default to 7 days. Finished exports under media-outputs are not removed by that cleanup job.",
      "Server configuration controls those day counts (MARGIN_BLOB_UPLOAD_RETENTION_DAYS and MARGIN_BLOB_PREVIEW_RETENTION_DAYS). Other records (for example billing history, feedback, or exports not covered by the cron job) may be kept longer while your account exists or as needed for legal, security, or accounting purposes.",
    ],
  },
  {
    id: "sharing",
    title: "How we share information",
    body: [
      "We share information with service providers that help us run the Service, including:",
      <ul key="share-list">
        <li>Vercel (hosting, Blob storage, serverless APIs)</li>
        <li>Neon (Postgres database)</li>
        <li>Stripe (payments and subscriptions)</li>
        <li>Resend (magic-link email)</li>
        <li>xAI (AI inference)</li>
        <li>Modal (media render and probe workers)</li>
        <li>Dropbox (only if you connect your account)</li>
        <li>Ahrefs (website analytics script on public pages)</li>
        <li>Google Fonts (typography loaded from Google’s CDN in the web app)</li>
      </ul>,
      "We may also share information if required by law, to protect rights and safety, or in connection with a merger or sale of assets, subject to applicable law.",
      "We do not sell your personal information as that term is commonly defined in U.S. state privacy laws.",
    ],
  },
  {
    id: "analytics",
    title: "Analytics",
    body: [
      "The marketing site loads Ahrefs Analytics (analytics.ahrefs.com) with a site-specific key embedded in our HTML. Ahrefs may collect usage and device data according to its own privacy policy. Signed-in Studio pages use the same site shell, so the script may run there too unless you block it with browser controls.",
      "We do not load Google Analytics or Vercel Web Analytics in the codebase reviewed for this policy.",
    ],
  },
  {
    id: "choices",
    title: "Your choices and rights",
    body: [
      "You can sign out at any time, which clears the session cookie in your browser. You can delete individual saved projects from Your work when signed in.",
      "The Service does not currently offer a self-service “delete my account” button in the app. Database design ties many tables to your user record with ON DELETE CASCADE, so deleting your user row would remove linked wallets, keys, and usage rows, but blob objects and Stripe customer records may require separate steps.",
      "To request account deletion, data access, or correction, use the Feedback control on r33l.si and include the email address on your account. We will verify your request before acting on it.",
    ],
  },
  {
    id: "children",
    title: "Children",
    body: [
      "The Service is not directed at children under 13, and we do not knowingly collect personal information from them. If you believe a child provided us information, contact us through Feedback and we will take appropriate steps.",
    ],
  },
  {
    id: "international",
    title: "International users",
    body: [
      "We operate from the United States. If you use the Service from other regions, your information may be processed in the U.S. and other countries where our providers host infrastructure.",
    ],
  },
  {
    id: "changes",
    title: "Changes to this policy",
    body: [
      "We may update this Privacy Policy from time to time. We will post the revised version on this page and update the effective date above. Material changes may also be noted in the product when practical.",
    ],
  },
  {
    id: "contact",
    title: "Contact",
    body: [
      `${OPERATOR} operates ${PRODUCT_DISPLAY_NAME}. For privacy questions, data requests, or account deletion, use the Feedback control on r33l.si and include the email on your account.`,
    ],
  },
];

export const PRIVACY_UPDATED = `Effective ${EFFECTIVE}.`;