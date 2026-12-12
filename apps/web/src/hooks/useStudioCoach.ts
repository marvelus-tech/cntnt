import { useCallback, useState } from "react";

export const STUDIO_COACH_STORAGE_KEY = "cntnt-studio-coach-dismissed";

export function useStudioCoach() {
  const [dismissed, setDismissed] = useState(() => {
    try {
      return localStorage.getItem(STUDIO_COACH_STORAGE_KEY) === "1";
    } catch {
      return false;
    }
  });

  const dismiss = useCallback(() => {
    try {
      localStorage.setItem(STUDIO_COACH_STORAGE_KEY, "1");
    } catch {
      /* ignore */
    }
    setDismissed(true);
  }, []);

  return { coachVisible: !dismissed, dismiss };
}