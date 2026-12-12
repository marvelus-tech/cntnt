import type { HouseReelProject } from "@cntnt/edit-recipe";
import type { HouseVoiceAudioProcessReport } from "@cntnt/render-core";

/** Attach Modal stage 2–3 reports onto `houseProject.sources.voice` rows. */
export function applyHouseVoiceAudioReports(
  houseProject: HouseReelProject,
  reports: HouseVoiceAudioProcessReport[],
): HouseReelProject {
  if (reports.length === 0) return houseProject;
  const byId = new Map(reports.map((r) => [r.takeId, r]));
  return {
    ...houseProject,
    sources: {
      ...houseProject.sources,
      voice: houseProject.sources.voice.map((v) => {
        const row = byId.get(v.id);
        if (!row) return v;
        return {
          ...v,
          audioProcess: {
            stage1: row.stage1,
            stage2: row.stage2,
            stage3: row.stage3,
            outroBandErrorDb: row.outroBandErrorDb,
            notes: row.notes,
          },
        };
      }),
    },
  };
}