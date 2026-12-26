import type { StudioUploadProgress } from "./api/studioBlobUpload";
import {
  studioFileKey,
  type StudioUploadUiUpdate,
} from "./api/studioUploadAggregate";

/** Upload bytes fill this fraction of the bar; server prepare creeps the rest. */
export const STUDIO_UPLOAD_BYTE_WEIGHT = 0.9;

const PROCESSING_TICK_MS = 900;
const PROCESSING_CAP_PERCENT = 99;

export function formatUploadingFileStatus(
  fileName: string,
  fileIndexOneBased: number,
  totalFiles: number,
): string {
  if (totalFiles <= 1) {
    return `Uploading ${fileName}…`;
  }
  return `Uploading ${fileName} (${fileIndexOneBased} of ${totalFiles})…`;
}

export class StudioUploadProgressTracker {
  private readonly loadedByKey = new Map<string, number>();
  private maxDisplayPercent = 0;
  private processingPercent = STUDIO_UPLOAD_BYTE_WEIGHT * 100;
  private processingTimer: ReturnType<typeof setInterval> | null = null;
  constructor(
    private readonly blobFiles: File[],
    private readonly extraBytesByKey: Map<string, number>,
    private readonly onUi?: (info: StudioUploadUiUpdate) => void,
    private readonly onLegacy?: StudioUploadProgress,
  ) {}

  stop(): void {
    if (this.processingTimer) {
      clearInterval(this.processingTimer);
      this.processingTimer = null;
    }
  }

  reportFileBytes(file: File, loaded: number): void {
    const key = studioFileKey(file);
    const extra = this.extraBytesByKey.get(key) ?? 0;
    const cap = file.size + extra;
    const clamped = Math.min(Math.max(0, loaded), cap);
    this.loadedByKey.set(key, clamped);
    this.emitUpload();
  }

  markFileBytesComplete(file: File): void {
    const key = studioFileKey(file);
    const extra = this.extraBytesByKey.get(key) ?? 0;
    this.loadedByKey.set(key, file.size + extra);
    this.emitUpload();
  }

  startServerProcessing(): void {
    this.stop();
    const floor = Math.max(
      this.maxDisplayPercent,
      STUDIO_UPLOAD_BYTE_WEIGHT * 100,
    );
    this.processingPercent = floor;
    this.maxDisplayPercent = floor;
    this.emitProcessing();
    this.processingTimer = setInterval(() => {
      if (this.processingPercent >= PROCESSING_CAP_PERCENT) return;
      this.processingPercent = Math.min(
        PROCESSING_CAP_PERCENT,
        this.processingPercent + 0.35,
      );
      this.maxDisplayPercent = Math.max(
        this.maxDisplayPercent,
        this.processingPercent,
      );
      this.emitProcessing();
    }, PROCESSING_TICK_MS);
  }

  private totalBytes(): number {
    let sum = 0;
    for (const file of this.blobFiles) {
      sum += file.size + (this.extraBytesByKey.get(studioFileKey(file)) ?? 0);
    }
    return sum;
  }

  private emitUpload(): void {
    const total = this.totalBytes();
    let loaded = 0;
    let completedFiles = 0;
    for (const file of this.blobFiles) {
      const key = studioFileKey(file);
      const cap = file.size + (this.extraBytesByKey.get(key) ?? 0);
      const part = this.loadedByKey.get(key) ?? 0;
      loaded += part;
      if (part >= cap) completedFiles += 1;
    }
    const ratio = total > 0 ? loaded / total : 0;
    const percent = ratio * STUDIO_UPLOAD_BYTE_WEIGHT * 100;
    this.maxDisplayPercent = Math.max(this.maxDisplayPercent, percent);

    const { file: active, indexOneBased } = this.activeUploadSlot();
    const allComplete =
      this.blobFiles.length > 0 && completedFiles >= this.blobFiles.length;
    const statusLine = allComplete
      ? `Finishing uploads (${this.blobFiles.length} of ${this.blobFiles.length})…`
      : formatUploadingFileStatus(
          active.name,
          indexOneBased,
          this.blobFiles.length,
        );

    this.publish({
      phase: "upload",
      percent: this.maxDisplayPercent,
      statusLine,
      loaded,
      total,
    });
  }

  private emitProcessing(): void {
    this.publish({
      phase: "processing",
      percent: this.maxDisplayPercent,
      statusLine: "Processing your clips on our servers…",
      loaded: this.totalBytes(),
      total: this.totalBytes(),
    });
  }

  /** First incomplete file in upload order (stable under concurrent uploads). */
  private activeUploadSlot(): { file: File; indexOneBased: number } {
    for (let i = 0; i < this.blobFiles.length; i += 1) {
      const file = this.blobFiles[i]!;
      const key = studioFileKey(file);
      const cap = file.size + (this.extraBytesByKey.get(key) ?? 0);
      const part = this.loadedByKey.get(key) ?? 0;
      if (part < cap) {
        return { file, indexOneBased: i + 1 };
      }
    }
    const last = this.blobFiles[this.blobFiles.length - 1]!;
    return { file: last, indexOneBased: this.blobFiles.length };
  }

  private publish(info: StudioUploadUiUpdate): void {
    this.onUi?.(info);
    this.onLegacy?.({
      fileName: info.statusLine,
      loaded: info.loaded,
      total: info.total,
      percentage: info.percent,
    });
  }
}