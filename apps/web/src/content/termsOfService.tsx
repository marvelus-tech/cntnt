import type { LegalSection } from "../components/LegalDocument";
import { PRODUCT_DISPLAY_NAME } from "../lib/brand";
import { LegalContactEmailLink } from "./legalContact";

const EFFECTIVE = "28 December 2026";
const OPERATOR = "MARVELUS INTEL LLC";

export const TERMS_META = {
  title: `${PRODUCT_DISPLAY_NAME} Terms of Service`,
  description:
    "Rules for using R33L: accounts, Studio, billing, and acceptable use.",
  canonicalPath: "/terms",
};

export const TERMS_SECTIONS: LegalSection[] = [
  {
    id: "agreement",
    title: "Agreement",
    body: [
      `These Terms are between you and ${OPERATOR} for ${PRODUCT_DISPLAY_NAME} (the website, mobile app shells, and Studio tools). By using the Service you agree to these Terms and our Privacy Policy.`,
    ],
  },
  {
    id: "service",
    title: "What R33L does",
    body: [
      `${PRODUCT_DISPLAY_NAME} helps you turn your media and brief into vertical social video with captions. You can preview in the browser and export MP4 files. Features and limits may change as we improve the product.`,
    ],
  },
  {
    id: "accounts",
    title: "Accounts",
    body: [
      "Sign in with a magic link sent to your email. You are responsible for activity on your account and for keeping your email secure.",
      "You can delete your account at any time in Settings. Deletion is permanent and removes your stored projects and media as described in the Privacy Policy.",
    ],
  },
  {
    id: "content",
    title: "Your content",
    body: [
      "You own what you upload. You give us permission to host, process, and transform your content so we can provide Studio, previews, and exports.",
      "You must have the rights to use your content and it must follow applicable law.",
    ],
  },
  {
    id: "use",
    title: "Acceptable use",
    body: [
      "Do not upload illegal or infringing material, abuse free tiers or rate limits, attempt to break or overload the Service, or misuse API keys.",
      "We may suspend access if we reasonably believe you violated these Terms or pose risk to others.",
    ],
  },
  {
    id: "billing",
    title: "Billing",
    body: [
      "Paid packs and subscriptions are processed by Stripe. Prices and reel limits are shown before you pay. Reels are used when you export clean MP4 files according to the rules on the billing page.",
      "Subscriptions renew until you cancel. Deleting your account cancels an active Creator Monthly subscription.",
      <>
        Refund requests are handled case by case. Email{" "}
        <LegalContactEmailLink /> or use Feedback unless the law requires
        otherwise.
      </>,
    ],
  },
  {
    id: "third-parties",
    title: "Third-party services",
    body: [
      "The Service uses third parties such as Stripe, cloud AI and rendering providers, and optional Dropbox import. Their terms may apply to those features.",
    ],
  },
  {
    id: "disclaimers",
    title: "Disclaimers",
    body: [
      'THE SERVICE IS PROVIDED "AS IS". AI-generated captions and edits can be wrong. Review exports before you publish.',
    ],
  },
  {
    id: "liability",
    title: "Limitation of liability",
    body: [
      `TO THE FULLEST EXTENT ALLOWED BY LAW, ${OPERATOR} IS NOT LIABLE FOR INDIRECT OR CONSEQUENTIAL DAMAGES, OR FOR LOST PROFITS OR DATA, ARISING FROM YOUR USE OF THE SERVICE.`,
      "Our total liability for any claim is limited to the amount you paid us for the Service in the twelve months before the claim, or fifty U.S. dollars if you paid nothing, unless the law says otherwise.",
    ],
  },
  {
    id: "law",
    title: "Governing law",
    body: [
      `${OPERATOR} is a Wyoming limited liability company. These Terms are governed by the laws of the State of Wyoming, USA, without regard to conflict-of-law rules.`,
      `You agree that any dispute arising from these Terms or your use of the Service will be brought only in the state or federal courts located in Wyoming, and you consent to personal jurisdiction there.`,
      <>
        Legal questions: email <LegalContactEmailLink /> or use Feedback on
        r33l.si.
      </>,
    ],
  },
  {
    id: "changes",
    title: "Changes",
    body: [
      "We may update these Terms. If you keep using the Service after the effective date changes, you accept the update.",
    ],
  },
  {
    id: "contact",
    title: "Contact",
    body: [
      <>
        Questions about these Terms: email <LegalContactEmailLink /> to reach{" "}
        {OPERATOR} (no sign-in required). You can also use Feedback on r33l.si.
      </>,
    ],
  },
];

export const TERMS_UPDATED = `Effective ${EFFECTIVE}.`;