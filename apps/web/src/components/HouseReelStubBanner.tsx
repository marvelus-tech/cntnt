import { buildStubPipelineNotice, type HouseTranscribeStubRow } from "@cntnt/pipeline";
import styles from "./HouseReelStubBanner.module.css";

interface HouseReelStubBannerProps {
  stubPipeline?: boolean;
  transcribe?: HouseTranscribeStubRow[];
  className?: string;
}

export function HouseReelStubBanner({
  stubPipeline,
  transcribe,
  className,
}: HouseReelStubBannerProps) {
  const message = buildStubPipelineNotice({ stubPipeline, transcribe });
  if (!message) return null;

  return (
    <div
      className={[styles.banner, className].filter(Boolean).join(" ")}
      role="status"
      aria-live="polite"
    >
      <p className={styles.title}>Placeholder captions (not your voiceover)</p>
      <p className={styles.body}>{message}</p>
    </div>
  );
}