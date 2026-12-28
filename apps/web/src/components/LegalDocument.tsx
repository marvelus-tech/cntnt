import { Fragment, type ReactNode } from "react";
import { Link } from "react-router-dom";
import styles from "../pages/LegalPage.module.css";

export interface LegalSection {
  id: string;
  title: string;
  body: ReactNode[];
}

interface LegalDocumentProps {
  eyebrow: string;
  title: string;
  updatedLabel: string;
  sections: LegalSection[];
  sibling?: { href: string; label: string };
}

export function LegalDocument({
  eyebrow,
  title,
  updatedLabel,
  sections,
  sibling,
}: LegalDocumentProps) {
  return (
    <article className={styles.page}>
      <p className={styles.eyebrow}>{eyebrow}</p>
      <h1 className={styles.title}>{title}</h1>
      <p className={styles.updated}>{updatedLabel}</p>
      {sections.map((section) => (
        <section
          key={section.id}
          id={section.id}
          className={styles.section}
          aria-labelledby={`${section.id}-heading`}
        >
          <h2 id={`${section.id}-heading`}>{section.title}</h2>
          {section.body.map((block, index) => (
            <Fragment key={`${section.id}-${index}`}>
              {typeof block === "string" ? <p>{block}</p> : block}
            </Fragment>
          ))}
        </section>
      ))}
      {sibling ? (
        <p className={styles.navLinks}>
          See also <Link to={sibling.href}>{sibling.label}</Link>.
        </p>
      ) : null}
    </article>
  );
}