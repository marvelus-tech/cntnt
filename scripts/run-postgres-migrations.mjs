/**
 * Idempotent Postgres migrations for Vercel/Neon.
 * Skips when POSTGRES_URL* is unset (local builds without a database).
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { Pool, neonConfig } from "@neondatabase/serverless";
import ws from "ws";

neonConfig.webSocketConstructor = ws;

const __dirname = dirname(fileURLToPath(import.meta.url));

const MIGRATION_FILES = [
  "001_agent_api.sql",
  "002_credits_billing.sql",
  "003_reels_export_trial.sql",
  "004_margin_guardrails.sql",
  "005_stripe_subscriptions.sql",
  "006_user_feedback.sql",
  "007_account_deletion.sql",
  "008_media_job_owners.sql",
  "009_account_deletion_inventory.sql",
  "010_account_epoch.sql",
];

const TRACKED_TABLES = [
  "users",
  "api_keys",
  "usage_events",
  "credit_wallets",
  "credit_ledger",
  "stripe_customers",
  "margin_daily_counters",
  "margin_job_reexports",
  "margin_free_watermarked_emails",
  "margin_global_daily_counters",
  "stripe_subscriptions",
  "user_feedback",
  "media_job_owners",
];

/** @param {import("@neondatabase/serverless").Pool} pool */
async function listPublicTables(pool) {
  const { rows } = await pool.query(
    `SELECT table_name
     FROM information_schema.tables
     WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
     ORDER BY table_name`,
  );
  return rows.map((row) => row.table_name);
}

async function main() {
  const url = (
    process.env.POSTGRES_URL_NON_POOLING ?? process.env.POSTGRES_URL
  )?.trim();
  if (!url) {
    console.log("[db:migrate] POSTGRES_URL not set; skipping.");
    return;
  }

  const pool = new Pool({ connectionString: url });
  try {
    const before = await listPublicTables(pool);
    console.log(
      `[db:migrate] tables before (${before.length}): ${before.join(", ") || "(none)"}`,
    );

    for (const file of MIGRATION_FILES) {
      const sqlPath = join(__dirname, "postgres", file);
      const sqlText = readFileSync(sqlPath, "utf8");
      console.log(`[db:migrate] applying ${file}…`);
      await pool.query(sqlText);
      console.log(`[db:migrate] applied ${file}`);
    }

    const after = await listPublicTables(pool);
    console.log(
      `[db:migrate] tables after (${after.length}): ${after.join(", ") || "(none)"}`,
    );

    const missing = TRACKED_TABLES.filter((name) => !after.includes(name));
    if (missing.length > 0) {
      throw new Error(
        `[db:migrate] missing expected tables: ${missing.join(", ")}`,
      );
    }

    console.log("[db:migrate] ok");
  } finally {
    await pool.end();
  }
}

main().catch((err) => {
  console.error("[db:migrate] failed:", err);
  process.exit(1);
});