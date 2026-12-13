import { neon, type NeonQueryFunction } from "@neondatabase/serverless";

export function hasPostgres(env: NodeJS.ProcessEnv = process.env): boolean {
  return Boolean(env.POSTGRES_URL?.trim());
}

let sqlClient: NeonQueryFunction<false, true> | null = null;

function getSqlClient(): NeonQueryFunction<false, true> {
  const url = process.env.POSTGRES_URL?.trim();
  if (!url) {
    throw new Error("POSTGRES_URL is not configured");
  }
  if (!sqlClient) {
    sqlClient = neon(url, { fullResults: true });
  }
  return sqlClient;
}

/** Tagged-template queries; `{ rows, rowCount }` matches legacy @vercel/postgres callers. */
export function sql<T extends Record<string, unknown> = Record<string, unknown>>(
  strings: TemplateStringsArray,
  ...values: unknown[]
): Promise<{ rows: T[]; rowCount: number }> {
  return getSqlClient()(strings, ...values) as Promise<{ rows: T[]; rowCount: number }>;
}