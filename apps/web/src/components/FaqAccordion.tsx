import { useCallback, useId, useState, type KeyboardEvent } from "react";
import { Link } from "react-router-dom";
import type { FaqItem } from "../content/faqItems";
import styles from "./FaqAccordion.module.css";

interface FaqAccordionProps {
  items: FaqItem[];
}

export function FaqAccordion({ items }: FaqAccordionProps) {
  const baseId = useId();
  const [openId, setOpenId] = useState<string | null>(null);

  const toggle = useCallback((id: string) => {
    setOpenId((prev) => (prev === id ? null : id));
  }, []);

  const onHeaderKeyDown = (event: KeyboardEvent<HTMLButtonElement>, id: string) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      toggle(id);
    }
  };

  return (
    <div className={styles.wrap}>
      <div className={styles.list}>
        {items.map((item) => {
          const expanded = openId === item.id;
          const panelId = `${baseId}-panel-${item.id}`;
          const headerId = `${baseId}-header-${item.id}`;

          return (
            <div
              key={item.id}
              className={styles.item}
              data-expanded={expanded ? "true" : "false"}
            >
              <h2 className={styles.heading}>
                <button
                  type="button"
                  id={headerId}
                  className={styles.trigger}
                  aria-expanded={expanded}
                  aria-controls={panelId}
                  onClick={() => toggle(item.id)}
                  onKeyDown={(event) => onHeaderKeyDown(event, item.id)}
                >
                  <span className={styles.title}>{item.title}</span>
                  <span className={styles.toggle} aria-hidden="true">
                    <span className={styles.toggleIcon} />
                  </span>
                </button>
              </h2>
              <div
                id={panelId}
                role="region"
                aria-labelledby={headerId}
                aria-hidden={!expanded}
                className={styles.panel}
                data-open={expanded ? "true" : "false"}
              >
                <div className={styles.panelInner}>
                  <div className={styles.copy}>
                    {item.body.map((paragraph, index) => (
                      <p key={`${item.id}-${index}`}>{paragraph}</p>
                    ))}
                  </div>
                  <figure className={styles.figure}>
                    <img
                      className={styles.image}
                      src={item.imageSrc}
                      alt={item.imageAlt}
                      width={1200}
                      height={750}
                      loading="lazy"
                      decoding="async"
                    />
                  </figure>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <div className={styles.ctaRow}>
        <Link className={styles.cta} to="/generate">
          <span className={styles.ctaLabel}>Open workspace</span>
          <span className={styles.ctaIcon} aria-hidden="true">
            ↗
          </span>
        </Link>
      </div>
    </div>
  );
}