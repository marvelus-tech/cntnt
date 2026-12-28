import type { LegalSection } from "../components/LegalDocument";
import { PRODUCT_DISPLAY_NAME } from "../lib/brand";

const EFFECTIVE = "28 December 2026";
const OPERATOR = "MARVELUS INTEL LLC";

export const TERMS_META = {
  title: `${PRODUCT_DISPLAY_NAME} Terms of Service`,
  description:
    "Terms for using R33L by MARVELUS INTEL LLC: accounts, Studio, exports, billing, acceptable use, and limitations of the Service.",
  canonicalPath: "/terms",
};

export const TERMS_SECTIONS: LegalSection[] = [
  {
    id: "agreement",
    title: "Agreement",
    body: [
      `These Terms of Service ("Terms") are a contract between you and ${OPERATOR} for use of ${PRODUCT_DISPLAY_NAME} at r33l.si, the ${PRODUCT_DISPLAY_NAME} iOS app shell, and related services (the "Service"). By accessing or using the Service, you agree to these Terms and our Privacy Policy at /privacy.`,
      "If you use the Service on behalf of an organization, you represent that you have authority to bind that organization.",
    ],
  },
  {
    id: "service",
    title: "The Service",
    body: [
      `${PRODUCT_DISPLAY_NAME} is a social video studio. You upload media and briefs, preview edited reels in the browser, and export vertical video for social platforms. Features, limits, and pricing are described on the site and in Settings billing.`,
      "We may change, suspend, or discontinue features with reasonable notice when practical. The iOS app loads the production website so that Studio updates ship without an app store release for each change.",
    ],
  },
  {
    id: "accounts",
    title: "Accounts",
    body: [
      "Some features require signing in with a magic link sent to your email. Keep your inbox secure; anyone with access to your email can sign in as you.",
      "You are responsible for activity under your account and for content you upload. Provide accurate information and notify us through Feedback if you suspect unauthorized access.",
    ],
  },
  {
    id: "your-content",
    title: "Your content",
    body: [
      "You retain ownership of media and text you upload. You grant us a limited license to host, process, transform, and display your content solely to provide the Service (including AI analysis, rendering, storage, and showing previews and exports back to you).",
      "You represent that you have the rights needed to upload and export your content and that it does not violate law or third-party rights.",
    ],
  },
  {
    id: "acceptable-use",
    title: "Acceptable use",
    body: [
      "You agree not to:",
      <ul key="aup-list">
        <li>Upload unlawful, infringing, harassing, or deceptive content.</li>
        <li>Probe or overload our systems, bypass rate limits, or abuse free export tiers.</li>
        <li>Reverse engineer the Service except where law expressly allows it.</li>
        <li>Use the Service to build a competing product by systematically scraping or harvesting outputs.</li>
        <li>Share API keys or account access with others except as we expressly allow.</li>
      </ul>,
      "We may remove content or suspend access if we reasonably believe you violated these Terms or risk harm to the Service or others.",
    ],
  },
  {
    id: "billing",
    title: "Billing and refunds",
    body: [
      "Paid reel packs and subscriptions are processed by Stripe. Prices and what each pack includes are shown before checkout. Reels are consumed when you export clean MP4 files according to the rules on the billing page and FAQ.",
      "Subscriptions renew until canceled in Stripe customer flows or as we document in the product. Refund practices are not automated in the codebase; contact us through Feedback for billing disputes and we will respond consistent with applicable law and Stripe’s rules.",
    ],
  },
  {
    id: "third-party",
    title: "Third-party services",
    body: [
      "The Service relies on third parties (for example Stripe, xAI, Modal, Vercel, Dropbox when you connect it, and Ahrefs on public pages). Your use of those features may be subject to their terms. We are not responsible for third-party services outside our control.",
    ],
  },
  {
    id: "disclaimers",
    title: "Disclaimers",
    body: [
      `THE SERVICE IS PROVIDED "AS IS" AND "AS AVAILABLE" WITHOUT WARRANTIES OF ANY KIND, WHETHER EXPRESS OR IMPLIED, INCLUDING MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE, AND NON-INFRINGEMENT. AI-generated edits and captions may be inaccurate; review exports before publishing.`,
    ],
  },
  {
    id: "liability",
    title: "Limitation of liability",
    body: [
      `TO THE MAXIMUM EXTENT PERMITTED BY LAW, ${OPERATOR} AND ITS SUPPLIERS WILL NOT BE LIABLE FOR INDIRECT, INCIDENTAL, SPECIAL, CONSEQUENTIAL, OR PUNITIVE DAMAGES, OR FOR LOST PROFITS, DATA, OR GOODWILL, ARISING FROM YOUR USE OF THE SERVICE.`,
      "Our total liability for any claim relating to the Service is limited to the greater of (a) amounts you paid us for the Service in the twelve months before the claim or (b) fifty U.S. dollars, except where law requires otherwise.",
    ],
  },
  {
    id: "termination",
    title: "Termination",
    body: [
      "You may stop using the Service at any time. We may suspend or terminate access if you breach these Terms or if required for security or legal reasons.",
      "Sections that by their nature should survive (including content licenses for materials already processed, disclaimers, liability limits, and governing law) survive termination.",
    ],
  },
  {
    id: "governing-law",
    title: "Governing law and disputes",
    body: [
      "We will publish governing law, venue, and dispute resolution details here when finalized. Until then, contact us through Feedback on r33l.si with legal questions about these Terms.",
    ],
  },
  {
    id: "changes-terms",
    title: "Changes",
    body: [
      "We may update these Terms. Continued use after the effective date of revised Terms constitutes acceptance. If you do not agree, stop using the Service.",
    ],
  },
  {
    id: "contact-terms",
    title: "Contact",
    body: [
      `Questions about these Terms: contact ${OPERATOR} through the Feedback control on r33l.si.`,
    ],
  },
];

export const TERMS_UPDATED = `Effective ${EFFECTIVE}.`;