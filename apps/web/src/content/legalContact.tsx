/** Published operator contact on marvelus.cc */
export const LEGAL_CONTACT_EMAIL = "info@marvelus.cc";

export function LegalContactEmailLink() {
  return (
    <a href={`mailto:${LEGAL_CONTACT_EMAIL}`}>{LEGAL_CONTACT_EMAIL}</a>
  );
}