import {
  chunkDocument,
  embedChunks,
  generateInstagramCaption,
  ingest,
  type GenerateResult,
  type StylePack,
} from "@cntnt/pipeline";

/** Client-side scaffold run; server orchestration TODO in /api/generate */
export async function runClientPipeline(
  files: File[],
  briefText: string,
  stylePack: StylePack,
): Promise<GenerateResult> {
  const allEmbedded = [];

  for (const file of files) {
    const bytes = await file.arrayBuffer();
    const doc = await ingest({
      name: file.name,
      mime: file.type || "text/plain",
      bytes,
    });
    const chunks = chunkDocument(doc);
    const embedded = await embedChunks(chunks);
    allEmbedded.push(...embedded);
  }

  return generateInstagramCaption({
    projectId: `client_${Date.now()}`,
    stylePack,
    brief: { angle: briefText || undefined, notes: briefText || undefined },
    chunks: allEmbedded,
  });
}