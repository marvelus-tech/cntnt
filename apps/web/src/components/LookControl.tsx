import {
  ACCENT_SWATCHES,
  COLOR_GRADE_IDS,
  COLOR_GRADE_LABELS,
  STYLE_PACK_IDS,
  STYLE_PACK_META,
  type AccentColorId,
  type ColorGradeId,
  type StylePackId,
  type VisualLook,
} from "@cntnt/edit-recipe";
import styles from "./LookControl.module.css";

interface LookControlProps {
  look: VisualLook;
  onStylePack: (id: StylePackId) => void;
  onColorGrade: (id: ColorGradeId) => void;
  onAccent: (id: AccentColorId) => void;
}

export function LookControl({
  look,
  onStylePack,
  onColorGrade,
  onAccent,
}: LookControlProps) {
  return (
    <section className={styles.look} aria-label="Look">
      <div className={styles.head}>
        <h2 className={styles.title}>Look</h2>
        <p className={styles.hint}>Pack sets the grade and accent. Change either after.</p>
      </div>

      <div className={styles.packGrid} role="radiogroup" aria-label="Style pack">
        {STYLE_PACK_IDS.map((id) => {
          const pack = STYLE_PACK_META[id];
          const swatch = ACCENT_SWATCHES[pack.accentColor];
          const selected = look.stylePack === id;
          return (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={selected}
              className={selected ? styles.cardOn : styles.card}
              onClick={() => onStylePack(id)}
            >
              <span
                className={styles.specimen}
                style={{
                  fontFamily: pack.primaryFamily,
                  fontWeight: pack.primaryWeight,
                  fontStyle: pack.contrastStyle === "italic" && !pack.specimenAccent
                    ? "italic"
                    : "normal",
                }}
              >
                {pack.specimen}
                {pack.specimenAccent ? (
                  <span
                    style={{
                      fontFamily: pack.contrastFamily,
                      fontWeight: pack.contrastWeight,
                      fontStyle: pack.contrastStyle,
                      color: swatch.hex,
                    }}
                  >
                    {" "}
                    {pack.specimenAccent}
                  </span>
                ) : null}
              </span>
              <span className={styles.cardLabel}>{pack.label}</span>
            </button>
          );
        })}
      </div>

      <div className={styles.row}>
        <span className={styles.rowLabel} id="look-grade-label">
          Grade
        </span>
        <div
          className={styles.chips}
          role="radiogroup"
          aria-labelledby="look-grade-label"
        >
          {COLOR_GRADE_IDS.map((id) => {
            const selected = look.colorGrade === id;
            return (
              <button
                key={id}
                type="button"
                role="radio"
                aria-checked={selected}
                className={selected ? styles.chipOn : styles.chip}
                onClick={() => onColorGrade(id)}
              >
                {COLOR_GRADE_LABELS[id]}
              </button>
            );
          })}
        </div>
      </div>

      <div className={styles.row}>
        <span className={styles.rowLabel} id="look-accent-label">
          Accent
        </span>
        <div
          className={styles.swatches}
          role="radiogroup"
          aria-labelledby="look-accent-label"
        >
          {(Object.keys(ACCENT_SWATCHES) as AccentColorId[]).map((id) => {
            const swatch = ACCENT_SWATCHES[id];
            const selected = look.accentColor === id;
            return (
              <button
                key={id}
                type="button"
                role="radio"
                aria-checked={selected}
                aria-label={swatch.label}
                className={selected ? styles.swatchOn : styles.swatch}
                style={{ background: swatch.hex }}
                onClick={() => onAccent(id)}
              />
            );
          })}
        </div>
      </div>
    </section>
  );
}
