import type { ReelStepState, StudioStep } from "./StudioProgress";

export type StepChipStatus = "locked" | "active" | "done";

export const STUDIO_STEP_LABELS: Record<StudioStep, string> = {
  1: "Media",
  2: "Brief",
  3: "Preview",
  4: "Export",
};

export function getStepChipStatus(
  n: StudioStep,
  activeStep: StudioStep,
  reelState: ReelStepState,
): StepChipStatus {
  if (n === 4) {
    if (reelState === "done") return "done";
    if (reelState === "available" && activeStep === 4) return "active";
    if (reelState === "available") return "done";
    return "locked";
  }
  if (n < activeStep) return "done";
  if (n === activeStep) return "active";
  return "locked";
}