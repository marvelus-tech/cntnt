import { sql } from "@vercel/postgres";

export function hasPostgres(env: NodeJS.ProcessEnv = process.env): boolean {
  return Boolean(env.POSTGRES_URL?.trim());
}

export { sql };