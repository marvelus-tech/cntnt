import { randomBytes } from "node:crypto";
import { hasPostgres, sql } from "./postgres.js";

export type UsageSource = "web" | "api";

export interface UsageEventInput {
  userId: string;
  runId: string;
  model: string;
  inputTokens: number;
  outputTokens: number;
  latencyMs?: number;
  stub: boolean;
  source: UsageSource;
  creditsCharged?: number;
}

export interface UsageEventRecord extends UsageEventInput {
  id: string;
  createdAt: string;
}

/** Shape persisted to Postgres (snake_case columns). */
export function usageEventToRow(event: UsageEventInput): {
  user_id: string;
  run_id: string;
  model: string;
  input_tokens: number;
  output_tokens: number;
  latency_ms: number | null;
  stub: boolean;
  source: UsageSource;
  credits_charged: number;
} {
  return {
    user_id: event.userId,
    run_id: event.runId,
    model: event.model,
    input_tokens: Math.max(0, Math.floor(event.inputTokens)),
    output_tokens: Math.max(0, Math.floor(event.outputTokens)),
    latency_ms:
      event.latencyMs == null ? null : Math.max(0, Math.floor(event.latencyMs)),
    stub: event.stub,
    source: event.source,
    credits_charged: Math.max(0, Math.floor(event.creditsCharged ?? 0)),
  };
}

export async function logUsageEvent(
  event: UsageEventInput,
  env: NodeJS.ProcessEnv = process.env,
): Promise<string | null> {
  if (!hasPostgres(env)) return null;
  const row = usageEventToRow(event);
  const id = `use_${randomBytes(8).toString("hex")}`;
  await sql`
    INSERT INTO usage_events (
      id, user_id, run_id, model, input_tokens, output_tokens,
      latency_ms, stub, source, credits_charged
    )
    VALUES (
      ${id}, ${row.user_id}, ${row.run_id}, ${row.model},
      ${row.input_tokens}, ${row.output_tokens}, ${row.latency_ms},
      ${row.stub}, ${row.source}, ${row.credits_charged}
    )
  `;
  return id;
}