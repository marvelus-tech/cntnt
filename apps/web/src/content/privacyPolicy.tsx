import type { LegalSection } from "../components/LegalDocument";
import { PRODUCT_DISPLAY_NAME } from "../lib/brand";
import { LegalContactEmailLink } from "./legalContact";

const EFFECTIVE = "28 December 2026";
const OPERATOR = "MARVELUS INTEL LLC";

export const PRIVACY_META = {
  title: `${PRODUCT_DISPLAY_NAME} Privacy Policy`,
  description:
    "How R33L collects, uses, and stores your information when you use our website, mobile apps, and Studio tools.",
  canonicalPath: "/privacy",
};

export const PRIVACY_SECTIONS: LegalSection[] = [
  {
    id: "who",
    title: "Who we are",
    body: [
      `${OPERATOR} ("we", "us") runs ${PRODUCT_DISPLAY_NAME} at r33l.si. The iOS and Android apps load the same experience from that website.`,
      "This policy explains what we collect, why we use it, and the choices you have.",
    ],
  },
  {
    id: "collect",
    title: "Information we collect",
    body: [
      "We collect information you give us and data created when you use the Service:",
      <ul key="collect">
        <li>
          <strong>Email address</strong> when you sign in with a magic link.
        </li>
        <li>
          <strong>Media and briefs</strong> you upload in Studio (video, audio,
          images, and text files) plus captions, reel plans, and exports you
          generate.
        </li>
        <li>
          <strong>Billing details</strong> such as packs purchased, reel
          balance, and subscription status. Payments are handled by Stripe; we do
          not store your full card number.
        </li>
        <li>
          <strong>Usage data</strong> needed to run the product, including AI
          usage, export history, and security logs.
        </li>
        <li>
          <strong>Feedback</strong> you send from the site, including optional
          ratings and your message.
        </li>
        <li>
          <strong>Dropbox access</strong> only if you connect Dropbox, so we can
          import files you select.
        </li>
        <li>
          <strong>Website analytics</strong> on public pages through Ahrefs
          Analytics (see Analytics below).
        </li>
      </ul>,
    ],
  },
  {
    id: "cookies",
    title: "Cookies",
    body: [
      "We use a sign-in cookie so you stay logged in for up to 30 days. Magic-link sign-in emails expire in about 20 minutes. You can clear cookies in your browser to sign out.",
    ],
  },
  {
    id: "use",
    title: "How we use your information",
    body: [
      "We use your information to operate Studio, save your projects, process exports, bill for reels and subscriptions, send sign-in emails, respond to feedback, and keep the Service secure.",
      "We use AI and cloud rendering partners to analyze your brief and media and to build previews and exports. They process data only to provide the features you request.",
    ],
  },
  {
    id: "sharing",
    title: "Service providers",
    body: [
      "We work with trusted providers that host and process data for us, including:",
      <ul key="vendors">
        <li>Vercel (hosting and file storage)</li>
        <li>Neon (account database)</li>
        <li>Stripe (payments)</li>
        <li>Resend (sign-in email)</li>
        <li>xAI (AI features)</li>
        <li>Modal (video rendering)</li>
        <li>Dropbox (optional import)</li>
        <li>Ahrefs (website analytics)</li>
        <li>Google Fonts (typography on the website)</li>
      </ul>,
      "We may disclose information when the law requires it or to protect users and the Service. We do not sell your personal information.",
    ],
  },
  {
    id: "retention",
    title: "How long we keep information",
    body: [
      "While your account is active, we keep your projects, uploads, and exports so you can return to them.",
      "Routine cleanup removes older working files automatically: uploads and intermediate audio files are typically deleted after about 30 days, and low-resolution previews after about 7 days. Finished MP4 exports are not removed by that routine cleanup.",
      "When you delete your account in Settings, we remove your profile, saved projects, uploads, exports, integrations, and sign-in access. Active Creator Monthly subscriptions are canceled as part of that process. You can create a new account later with the same email; it is a new profile and does not inherit deleted data.",
      "Some information may remain where we must keep records for security, fraud prevention, or law. Payment processors such as Stripe also retain records according to their own policies.",
      <>
        Very old exports without server ownership metadata may not appear in the
        deletion list; email <LegalContactEmailLink /> or use Feedback if you
        believe something was left behind.
      </>,
    ],
  },
  {
    id: "analytics",
    title: "Analytics",
    body: [
      "Public pages load Ahrefs Analytics to understand how people find and use the marketing site. Ahrefs may record page views, referrers, and device or browser signals under its own policy. Signed-in Studio uses the same site template, so the script may run there too unless you block it in your browser.",
    ],
  },
  {
    id: "choices",
    title: "Your choices",
    body: [
      "You can sign out at any time and delete individual projects from Your work. If you connected Dropbox, we remove that link when you delete your account.",
      "To delete your entire account, open Settings and follow the Delete account steps. You must confirm your email and type DELETE MY ACCOUNT. This works on the website and in the mobile apps because they use the same Settings page.",
      <>
        For other privacy requests, email <LegalContactEmailLink /> from any
        address (no sign-in required) and include the email on your account if
        you have one. You can also send Feedback from r33l.si.
      </>,
    ],
  },
  {
    id: "children",
    title: "Children",
    body: [
      <>
        The Service is not meant for children under 13. We do not knowingly
        collect their information. Email <LegalContactEmailLink /> if you
        believe a child shared data with us.
      </>,
    ],
  },
  {
    id: "changes",
    title: "Updates",
    body: [
      "We may update this policy. The effective date at the top changes when we do. Continued use after an update means you accept the revised policy.",
    ],
  },
  {
    id: "contact",
    title: "Contact",
    body: [
      <>
        {OPERATOR} operates {PRODUCT_DISPLAY_NAME}. Privacy questions: email{" "}
        <LegalContactEmailLink /> (no sign-in required). You can also use
        Feedback on r33l.si.
      </>,
    ],
  },
];

export const PRIVACY_UPDATED = `Effective ${EFFECTIVE}.`;