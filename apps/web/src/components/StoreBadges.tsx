import styles from "./StoreBadges.module.css";

/** Set to store URL when iOS app is live. */
export const APP_STORE_URL: string | null = null;

/** Set to store URL when Android app is live. */
export const GOOGLE_PLAY_URL: string | null = null;

const APP_STORE_BADGE_SRC = "/badges/app-store-black.svg";
const GOOGLE_PLAY_BADGE_SRC = "/badges/google-play-black.svg";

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

function comingSoonActive() {
  return APP_STORE_URL === null && GOOGLE_PLAY_URL === null;
}

type BadgeImageProps = {
  src: string;
  alt: string;
  size: "md" | "sm";
};

function BadgeImage({ src, alt, size }: BadgeImageProps) {
  return (
    <img
      className={classNames(styles.badgeImg, size === "sm" && styles.badgeImgSm)}
      src={src}
      alt={alt}
      decoding="async"
    />
  );
}

type BadgeSlotProps = {
  href: string | null;
  label: string;
  src: string;
  size: "md" | "sm";
  dimmed: boolean;
};

function BadgeSlot({ href, label, src, size, dimmed }: BadgeSlotProps) {
  const badgeClass = classNames(
    styles.badge,
    size === "sm" && styles.badgeSm,
    dimmed && styles.badgeDisabled,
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
        <BadgeImage src={src} alt="" size={size} />
      </a>
    );
  }

  return (
    <span className={badgeClass} aria-label={`${label}, coming soon`}>
      <BadgeImage src={src} alt="" size={size} />
    </span>
  );
}

function BadgeRow({
  size,
  showComingSoonCaption,
}: {
  size: "md" | "sm";
  showComingSoonCaption: boolean;
}) {
  const dimmed = comingSoonActive();

  return (
    <div className={styles.badgeBlock}>
      <div className={styles.row} role="list" aria-label="App store availability">
        <BadgeSlot
          href={APP_STORE_URL}
          label="Download on the App Store"
          src={APP_STORE_BADGE_SRC}
          size={size}
          dimmed={dimmed}
        />
        <BadgeSlot
          href={GOOGLE_PLAY_URL}
          label="Get it on Google Play"
          src={GOOGLE_PLAY_BADGE_SRC}
          size={size}
          dimmed={dimmed}
        />
      </div>
      {showComingSoonCaption ? (
        <p className={styles.comingSoonCaption}>Coming soon</p>
      ) : null}
    </div>
  );
}

export function StoreBadges({
  size = "md",
  showIntro = false,
  className,
}: StoreBadgesProps) {
  const soon = comingSoonActive();

  return (
    <div
      className={classNames(styles.root, size === "sm" && styles.rootSm, className)}
    >
      {showIntro ? (
        <div className={styles.intro}>
          <p className={styles.eyebrow}>
            {soon ? "Mobile apps · Coming soon" : "Mobile apps"}
          </p>
          <p className={styles.introLine}>
            Native iOS and Android apps are on the way. Same reel workflow, tuned
            for your camera roll.
          </p>
        </div>
      ) : null}
      <BadgeRow size={size} showComingSoonCaption={soon && size === "sm"} />
    </div>
  );
}