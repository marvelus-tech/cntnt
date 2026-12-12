import { useCallback, useEffect, useState } from "react";
import { ApiResponseError, fetchJson } from "../lib/fetchJson";

export interface AppSessionState {
  email?: string;
  loading: boolean;
  authenticated: boolean;
}

async function loadSession(): Promise<Pick<AppSessionState, "email" | "authenticated">> {
  const { response, data } = await fetchJson<{
    authenticated?: boolean;
    email?: string;
  }>("/api/auth/session", { credentials: "include" });

  if (!response.ok) {
    return { authenticated: false };
  }

  const authenticated = Boolean(data.authenticated);
  const email =
    authenticated && data.email ? data.email : undefined;
  return { authenticated, email };
}

export function useAppSession() {
  const [session, setSession] = useState<AppSessionState>({
    loading: true,
    authenticated: false,
  });

  const reload = useCallback(async () => {
    setSession((prev) => ({ ...prev, loading: true }));
    try {
      const { authenticated, email } = await loadSession();
      setSession({ loading: false, authenticated, email });
    } catch {
      setSession({ loading: false, authenticated: false });
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  const signOut = useCallback(async () => {
    try {
      await fetch("/api/auth/session", {
        method: "DELETE",
        credentials: "include",
      });
    } finally {
      setSession({ loading: false, authenticated: false, email: undefined });
      window.location.assign("/");
    }
  }, []);

  return { session, signOut, reload };
}

export function sessionErrorMessage(error: unknown): string {
  if (error instanceof ApiResponseError) return error.message;
  if (error instanceof Error) return error.message;
  return "Request failed";
}