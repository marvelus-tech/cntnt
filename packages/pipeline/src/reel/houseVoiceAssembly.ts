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
        stage6: report.stage6,
        whooshCount: report.whooshCount,
        masterIntegratedLufs: report.masterIntegratedLufs,
        masterTruePeakDb: report.masterTruePeakDb,
        ebur128PeakDb: report.ebur128PeakDb,
        ebur128Ok: report.ebur128Ok,
      },
    };
  });
  return {
    ...houseProject,
    sources: { ...houseProject.sources, voice },
    audioAssembly: {
      stage4: report.stage4,
      stage5: report.stage5,
      stage6: report.stage6,
      durationSec: report.durationSec,
      whooshEnabled: report.whooshEnabled,
      whooshCount: report.whooshCount,
      masterIntegratedLufs: report.masterIntegratedLufs,
      masterTruePeakDb: report.masterTruePeakDb,
      ebur128PeakDb: report.ebur128PeakDb,
      ebur128Ok: report.ebur128Ok,
      notes: report.notes,
    },
  };
}