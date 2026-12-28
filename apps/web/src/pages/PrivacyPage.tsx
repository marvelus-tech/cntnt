import { LegalDocument } from "../components/LegalDocument";
import {
  PRIVACY_META,
  PRIVACY_SECTIONS,
  PRIVACY_UPDATED,
} from "../content/privacyPolicy";
import { usePageMeta } from "../hooks/usePageMeta";

export function PrivacyPage() {
  usePageMeta(PRIVACY_META);

  return (
    <LegalDocument
      eyebrow="Legal"
      title="Privacy Policy"
      updatedLabel={PRIVACY_UPDATED}
      sections={PRIVACY_SECTIONS}
      sibling={{ href: "/terms", label: "Terms of Service" }}
    />
  );
}