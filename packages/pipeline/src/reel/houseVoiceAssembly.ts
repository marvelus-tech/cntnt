import type { HouseReelProject } from "@cntnt/edit-recipe";
import type { HouseVoiceAssemblyReport } from "@cntnt/render-core";

export function applyHouseVoiceAssemblyReport(
  houseProject: HouseReelProject,
  report: HouseVoiceAssemblyReport | undefined,
): HouseReelProject {
  if (!report) return houseProject;
  const voice = houseProject.sources.voice.map((v) => {
    if (v.id !== "main") return v;
    return {
      ...v,
      audioProcess: {
        ...v.audioProcess,
        stage4: report.stage4,
        stage5: report.stage5,
        whooshCount: report.whooshCount,
      },
    };
  });
  return {
    ...houseProject,
    sources: { ...houseProject.sources, voice },
    audioAssembly: {
      stage4: report.stage4,
      stage5: report.stage5,
      durationSec: report.durationSec,
      whooshEnabled: report.whooshEnabled,
      whooshCount: report.whooshCount,
      notes: report.notes,
    },
  };
}