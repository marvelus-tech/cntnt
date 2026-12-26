import type { GenerateResult, StylePack } from "@cntnt/pipeline";

const DRAFT_KEY = "cntnt-studio-draft-v1";
const IDB_NAME = "cntnt-studio-files";
const IDB_STORE = "draftFiles";
/** Small stills and documents only; video/audio stay in memory until analyze. */
const MAX_FILE_BYTES = 400_000;
const MAX_TOTAL_BYTES = 900_000;

export interface StudioDraftMeta {
  brief: string;
  stylePackId: string;
  fileNames: string[];
  /** Files that were attached but not saved in the browser (usually large media). */
  notPersistedFileNames: string[];
  savedAt: string;
  result: GenerateResult | null;
  previewBlobUrlsByFileName?: Record<string, string>;
  jobId?: string;
  studioPhase?: "drafting" | "results";
}

interface StoredDraft extends StudioDraftMeta {
  version: 1;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function shouldPersistInDraft(file: File): boolean {
  const mime = file.type.toLowerCase();
  if (mime.startsWith("video/") || mime.startsWith("audio/")) {
    return false;
  }
  if (/\.(mov|mp4|m4v|webm|m4a|wav|mp3|aac)$/i.test(file.name)) {
    return false;
  }
  return file.size <= MAX_FILE_BYTES;
}

async function readFiles(): Promise<File[]> {
  try {
    const db = await openDb();
    const tx = db.transaction(IDB_STORE, "readonly");
    const store = tx.objectStore(IDB_STORE);
    const all = await new Promise<Array<{ name: string; blob: Blob }>>(
      (resolve, reject) => {
        const req = store.get("current");
        req.onsuccess = () => {
          resolve(
            (req.result as Array<{ name: string; blob: Blob }> | undefined) ??
              [],
          );
        };
        req.onerror = () => reject(req.error);
      },
    );
    return all.map((f) => new File([f.blob], f.name, { type: f.blob.type }));
  } catch {
    return [];
  }
}

async function writeFiles(files: File[]): Promise<void> {
  let total = 0;
  const kept: Array<{ name: string; blob: Blob }> = [];
  for (const file of files) {
    if (!shouldPersistInDraft(file)) continue;
    if (total + file.size > MAX_TOTAL_BYTES) break;
    kept.push({ name: file.name, blob: file });
    total += file.size;
  }
  const db = await openDb();
  const tx = db.transaction(IDB_STORE, "readwrite");
  tx.objectStore(IDB_STORE).put(kept, "current");
  await new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function saveStudioDraft(input: {
  brief: string;
  files: File[];
  stylePack: StylePack | null;
  result: GenerateResult | null;
  previewBlobUrlsByFileName?: Record<string, string>;
  jobId?: string | null;
  studioPhase?: "drafting" | "results";
}): Promise<void> {
  const notPersistedFileNames = input.files
    .filter((f) => !shouldPersistInDraft(f))
    .map((f) => f.name);
  const meta: StoredDraft = {
    version: 1,
    brief: input.brief.slice(0, 4000),
    stylePackId: input.stylePack?.id ?? "",
    fileNames: input.files.map((f) => f.name),
    notPersistedFileNames,
    savedAt: new Date().toISOString(),
    result: input.result,
    previewBlobUrlsByFileName: input.previewBlobUrlsByFileName ?? {},
    jobId: input.jobId?.trim() || undefined,
    studioPhase: input.studioPhase,
  };
  sessionStorage.setItem(DRAFT_KEY, JSON.stringify(meta));
  if (input.files.length) {
    await writeFiles(input.files);
  }
}

export async function loadStudioDraft(): Promise<{
  meta: StudioDraftMeta;
  files: File[];
} | null> {
  const raw = sessionStorage.getItem(DRAFT_KEY);
  if (!raw) return null;
  try {
    const meta = JSON.parse(raw) as StoredDraft;
    if (meta.version !== 1) return null;
    const files = await readFiles();
    return {
      meta: {
        brief: meta.brief,
        stylePackId: meta.stylePackId,
        fileNames: meta.fileNames,
        notPersistedFileNames: meta.notPersistedFileNames ?? [],
        savedAt: meta.savedAt,
        result: meta.result,
        previewBlobUrlsByFileName: meta.previewBlobUrlsByFileName ?? {},
        jobId: meta.jobId,
        studioPhase: meta.studioPhase,
      },
      files,
    };
  } catch {
    return null;
  }
}

export function clearStudioDraft(): void {
  sessionStorage.removeItem(DRAFT_KEY);
  void openDb()
    .then((db) => {
      const tx = db.transaction(IDB_STORE, "readwrite");
      tx.objectStore(IDB_STORE).delete("current");
    })
    .catch(() => undefined);
}