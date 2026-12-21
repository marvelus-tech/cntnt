import { put } from "@vercel/blob";
import { blobAccess } from "./blobAccess.js";

export async function uploadMp4FromBase64(
  pathname: string,
  base64: string,
  env: NodeJS.ProcessEnv = process.env,
): Promise<string> {
  const token = env.BLOB_READ_WRITE_TOKEN?.trim();
  if (!token) {
    throw new Error("BLOB_READ_WRITE_TOKEN is not configured");
  }
  const bytes = Buffer.from(base64, "base64");
  const blob = await put(pathname, bytes, {
    access: blobAccess(env),
    contentType: "video/mp4",
    token,
  });
  return blob.url;
}