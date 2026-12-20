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
  private lastActiveKey: string | null = null;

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

  reportFileBytes(file: File, loaded: number, total: number): void {
    const key = studioFileKey(file);
    const extra = this.extraBytesByKey.get(key) ?? 0;
    const cap = file.size + extra;
    const clamped = Math.min(Math.max(0, loaded), cap);
    this.loadedByKey.set(key, clamped);
    this.lastActiveKey = key;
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

    const active = this.pickActiveFile(completedFiles);
    const fileIndex = Math.min(completedFiles + 1, this.blobFiles.length);
    const statusLine = formatUploadingFileStatus(
      active.name,
      fileIndex,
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

  private pickActiveFile(completedFiles: number): File {
    if (this.lastActiveKey) {
      const match = this.blobFiles.find(
        (f) => studioFileKey(f) === this.lastActiveKey,
      );
      if (match) return match;
    }
    return this.blobFiles[completedFiles] ?? this.blobFiles[0]!;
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