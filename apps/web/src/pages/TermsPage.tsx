import { LegalDocument } from "../components/LegalDocument";
import {
  TERMS_META,
  TERMS_SECTIONS,
  TERMS_UPDATED,
} from "../content/termsOfService";
import { usePageMeta } from "../hooks/usePageMeta";

export function TermsPage() {
  usePageMeta(TERMS_META);

  return (
    <LegalDocument
      eyebrow="Legal"
      title="Terms of Service"
      updatedLabel={TERMS_UPDATED}
      sections={TERMS_SECTIONS}
      sibling={{ href: "/privacy", label: "Privacy Policy" }}
    />
  );
}