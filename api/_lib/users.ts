import { assertEmailMayRegister } from "./accountRegistry.js";
import { ensureWallet } from "./credits.js";
import { hasPostgres, sql } from "./postgres.js";

export async function upsertUser(
  userId: string,
  email: string,
  env: NodeJS.ProcessEnv = process.env,
): Promise<void> {
  if (!hasPostgres(env)) return;
  await assertEmailMayRegister(email, env);
  const normalized = email.trim().toLowerCase();
  await sql`
    INSERT INTO users (id, email)
    VALUES (${userId}, ${normalized})
    ON CONFLICT (id) DO UPDATE SET email = EXCLUDED.email
  `;
  await ensureWallet(userId, env);
}