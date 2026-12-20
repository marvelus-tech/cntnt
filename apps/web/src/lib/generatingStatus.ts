export interface GeneratingStatusInput {
  busy: boolean;
  regenerating: boolean;
  preparingReel: boolean;
  exporting: boolean;
  reelUploadPercent: number | null;
  exportStatusLabel: string | null;
}

export interface GeneratingStatus {
  active: boolean;
  statusLine: string;
  uploadPercent: number | null;
}

export function resolveGeneratingStatus(
  input: GeneratingStatusInput,
): GeneratingStatus {
  const idle: GeneratingStatus = {
    active: false,
    statusLine: "",
    uploadPercent: null,
  };

  if (input.exporting) {
    return {
      active: true,
      statusLine: input.exportStatusLabel?.trim() || "Creating your video…",
      uploadPercent: null,
    };
  }

  if (input.preparingReel) {
    if (typeof input.reelUploadPercent === "number") {
      const pct = Math.round(input.reelUploadPercent);
      return {
        active: true,
        statusLine: `Uploading clips… ${pct}%`,
        uploadPercent: input.reelUploadPercent,
      };
    }
    return {
      active: true,
      statusLine: "Analyzing your clips…",
      uploadPercent: null,
    };
  }

  if (input.busy || input.regenerating) {
    return {
      active: true,
      statusLine: "Building your edit…",
      uploadPercent: null,
    };
  }

  return idle;
}