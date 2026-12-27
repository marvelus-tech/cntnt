import type { ReactNode } from "react";
import styles from "./StoreBadges.module.css";

/** Set to store URL when iOS app is live. */
export const APP_STORE_URL: string | null = null;

/** Set to store URL when Android app is live. */
export const GOOGLE_PLAY_URL: string | null = null;

type StoreBadgesProps = {
  /** Smaller badges for the shared site footer. */
  size?: "md" | "sm";
  /** Eyebrow + intro above badges (landing block). */
  showIntro?: boolean;
  className?: string;
};

function classNames(...parts: Array<string | false | undefined>) {
  return parts.filter(Boolean).join(" ");
}

function AppStoreBadgeSvg() {
  return (
    <svg
      className={styles.badgeSvg}
      viewBox="0 0 120 40"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden
    >
      <rect width="120" height="40" rx="7" className={styles.badgeFill} />
      <path
        className={styles.badgeGlyph}
        d="M24.2 20.1c0-2.4 1.3-4.5 3.4-5.7-.9-1.3-2.3-2.1-3.9-2.1-1.6 0-2.9.7-3.7.7-.8 0-2-.7-3.4-.7-2.6 0-5.2 2.2-5.2 6.3 0 1.3.2 2.6.7 4 .9 2.1 2.6 4.8 4.6 4.8.9 0 1.8-.6 3-.6 1.1 0 1.9.6 3.1.6 1.8 0 3.3-2 4.1-3.9-3.3-1.6-2.8-5.7-2.3-6.5zm-2.2-7.5c1.4-1.2 1.2-3.4.9-4-.8.1-2 .6-2.7 1.3-.8.8-1.2 2-.9 3.2 1 .1 2-.5 2.7-1.5z"
      />
      <text
        className={styles.badgeLineTop}
        x="38"
        y="14.5"
        textLength="72"
        lengthAdjust="spacingAndGlyphs"
      >
        Download on the
      </text>
      <text className={styles.badgeLineBottom} x="38" y="28.5">
        App Store
      </text>
    </svg>
  );
}

function GooglePlayBadgeSvg() {
  return (
    <svg
      className={styles.badgeSvg}
      viewBox="0 0 135 40"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden
    >
      <rect width="135" height="40" rx="7" className={styles.badgeFill} />
      <path className={styles.playMarkA} d="M11.5 8.2v23.6l14.2-11.8z" />
      <path className={styles.playMarkB} d="M25.7 20 11.5 31.8l10.5-5.8z" />
      <path className={styles.playMarkC} d="M25.7 20 11.5 8.2l10.5 5.9z" />
      <path className={styles.playMarkD} d="M22 20 11.5 31.8V8.2z" />
      <text
        className={styles.badgeLineTop}
        x="36"
        y="14.5"
        textLength="88"
        lengthAdjust="spacingAndGlyphs"
      >
        GET IT ON
      </text>
      <text className={styles.badgeLineBottom} x="36" y="28.5">
        Google Play
      </text>
    </svg>
  );
}

type BadgeSlotProps = {
  href: string | null;
  label: string;
  children: ReactNode;
  size: "md" | "sm";
};

function BadgeSlot({ href, label, children, size }: BadgeSlotProps) {
  const badgeClass = classNames(
    styles.badge,
    size === "sm" && styles.badgeSm,
    !href && styles.badgeDisabled,
  );

  if (href) {
    return (
      <a
        className={badgeClass}
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={label}
      >
        {children}
      </a>
    );
  }

  return (
    <span className={badgeClass} aria-label={`${label}, coming soon`}>
      {children}
      <span className={styles.soonPill}>Coming soon</span>
    </span>
  );
}

function BadgeRow({ size }: { size: "md" | "sm" }) {
  return (
    <div className={styles.row} role="list" aria-label="App store availability">
      <BadgeSlot href={APP_STORE_URL} label="Download on the App Store" size={size}>
        <AppStoreBadgeSvg />
      </BadgeSlot>
      <BadgeSlot href={GOOGLE_PLAY_URL} label="Get it on Google Play" size={size}>
        <GooglePlayBadgeSvg />
      </BadgeSlot>
    </div>
  );
}

export function StoreBadges({
  size = "md",
  showIntro = false,
  className,
}: StoreBadgesProps) {
  return (
    <div
      className={classNames(styles.root, size === "sm" && styles.rootSm, className)}
    >
      {showIntro ? (
        <div className={styles.intro}>
          <p className={styles.eyebrow}>Mobile apps</p>
          <p className={styles.introLine}>
            Native iOS and Android apps are on the way. Same reel workflow, tuned
            for your camera roll.
          </p>
        </div>
      ) : null}
      <BadgeRow size={size} />
    </div>
  );
}