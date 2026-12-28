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
    throw new Error(data.error ?? "Could not delete account");
  }

  return {
    subscriptionCancelled: Boolean(data.subscriptionCancelled),
  };
}