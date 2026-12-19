import { z } from "zod";

export const qaGatesSchema = z.object({
  pass: z.boolean(),
  failures: z.array(z.string()).max(64),
  checks: z.record(z.string(), z.boolean()).optional(),
});

export const pipelineRunManifestSchema = z.object({
  schemaVersion: z.literal("1.0.0"),
  updatedAt: z.string().optional(),
  /** Per-asset probe summary from prepare ingest. */
  probe: z
    .array(
      z.object({
        path: z.string(),
        role: z.enum(["voice", "clip", "still"]).optional(),
        probeSource: z.string().optional(),
        codec: z.string().optional(),
        rotation: z.number().optional(),
        fps: z.number().optional(),
        durationSec: z.number().optional(),
      }),
    )
    .optional(),
  /** Primary voice row status or map of takeId → status. */
  extractStatus: z
    .union([
      z.enum(["planned", "ready", "queued", "stub"]),
      z.record(z.string(), z.enum(["planned", "ready", "queued", "stub"])),
    ])
    .optional(),
  sttModel: z.string().optional(),
  cutSource: z
    .enum(["energy", "word-timing", "mixed", "unknown"])
    .optional(),
  audioReport: z.unknown().optional(),
  renderStatus: z
    .enum(["pending", "rendering", "succeeded", "failed"])
    .optional(),
  qaGates: qaGatesSchema.optional(),
  toolVersions: z.record(z.string(), z.string()).optional(),
});

export type PipelineRunManifest = z.infer<typeof pipelineRunManifestSchema>;
export type QaGates = z.infer<typeof qaGatesSchema>;

export function parsePipelineRunManifest(input: unknown): PipelineRunManifest {
  return pipelineRunManifestSchema.parse(input);
}