import type { PutCommandOptions } from "@vercel/blob";

/** Must match the connected Vercel Blob store (`public` or `private`). */
export type BlobAccessMode = NonNullable<PutCommandOptions["access"]>;

export function blobAccess(env: NodeJS.ProcessEnv = process.env): BlobAccessMode {
  const mode = env.BLOB_ACCESS?.trim().toLowerCase();
  if (mode === "public" || mode === "private") return mode;
  // Existing cntnt blob stores are public; SDK rejects private ops on them.
  return "public";
}