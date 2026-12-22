import {
  ACCENT_SWATCHES,
  COLOR_GRADE_CSS,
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
import {
  LOOK_STYLE_PACK_HERO_SRC,
  previewTokensForPack,
  StylePackStripCaption,
} from "./StylePackStripCaption";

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
          const selected = look.stylePack === id;
          const preview = previewTokensForPack(
            pack,
            selected,
            look.colorGrade,
            look.accentColor,
          );
          return (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={selected}
              className={selected ? styles.cardOn : styles.card}
              onClick={() => onStylePack(id)}
            >
              <div className={styles.strip} aria-hidden>
                <img
                  className={styles.stripPhoto}
                  src={LOOK_STYLE_PACK_HERO_SRC}
                  alt=""
                  width={540}
                  height={320}
                  decoding="async"
                  style={{ filter: COLOR_GRADE_CSS[preview.grade] }}
                />
                <div className={styles.stripScrim} />
                <div
                  className={
                    pack.bodyAlign === "center"
                      ? styles.stripCaptionCenter
                      : styles.stripCaptionLeft
                  }
                >
                  <StylePackStripCaption
                    pack={pack}
                    accentId={preview.accent}
                  />
                </div>
              </div>
              <div className={styles.cardFoot}>
                <span className={styles.cardLabel}>{pack.label}</span>
                {selected ? (
                  <span className={styles.cardActive} aria-hidden>
                    Selected
                  </span>
                ) : null}
              </div>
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
