/** Resolved xAI model IDs (override via env on server). */

export const DEFAULT_XAI_CHAT_MODEL = "grok-4-1-fast-non-reasoning";
export const DEFAULT_XAI_VISION_MODEL = "grok-4";

export function resolveXaiChatModel(
  env: NodeJS.ProcessEnv = process.env,
): string {
  const override = env.XAI_CHAT_MODEL?.trim();
  return override || DEFAULT_XAI_CHAT_MODEL;
}

export function resolveXaiVisionModel(
  env: NodeJS.ProcessEnv = process.env,
): string {
  const override = env.XAI_VISION_MODEL?.trim();
  return override || DEFAULT_XAI_VISION_MODEL;
}