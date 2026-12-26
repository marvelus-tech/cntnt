import { fetchJson } from "../fetchJson";

export interface FeedbackPayload {
  message: string;
  pagePath: string;
  category?: string;
  rating?: number;
  email?: string;
}

export async function submitFeedback(payload: FeedbackPayload): Promise<void> {
  const { response, data } = await fetchJson<{ ok?: boolean; error?: string }>(
    "/api/feedback",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify(payload),
    },
  );
  if (!response.ok || !data.ok) {
    throw new Error(data.error ?? "Could not send feedback");
  }
}