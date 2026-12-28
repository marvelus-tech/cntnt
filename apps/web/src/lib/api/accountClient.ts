import { fetchJson } from "../fetchJson";
import { ACCOUNT_DELETE_CONFIRMATION } from "./accountDeleteCopy";

export { ACCOUNT_DELETE_CONFIRMATION };

export interface DeleteAccountInput {
  confirmEmail: string;
  confirmPhrase: string;
}

export async function deleteAccount(
  input: DeleteAccountInput,
): Promise<{ subscriptionCancelled: boolean }> {
  const { response, data } = await fetchJson<{
    ok?: boolean;
    subscriptionCancelled?: boolean;
    error?: string;
  }>("/api/auth/account/delete", {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });

  if (!response.ok) {
    const retryable =
      typeof (data as { retryable?: boolean }).retryable === "boolean"
        ? (data as { retryable?: boolean }).retryable
        : false;
    const phase =
      typeof (data as { phase?: string }).phase === "string"
        ? (data as { phase?: string }).phase
        : undefined;
    const message = data.error ?? "Could not delete account";
    const err = new Error(message) as Error & {
      retryable?: boolean;
      phase?: string;
    };
    err.retryable = retryable;
    err.phase = phase;
    throw err;
  }

  return {
    subscriptionCancelled: Boolean(data.subscriptionCancelled),
  };
}