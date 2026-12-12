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
            ...v.audioProcess,
            stage1: row.stage1 ?? v.audioProcess?.stage1,
            stage2: row.stage2 ?? v.audioProcess?.stage2,
            stage3: row.stage3 ?? v.audioProcess?.stage3,
            stage4: row.stage4 ?? v.audioProcess?.stage4,
            stage5: row.stage5 ?? v.audioProcess?.stage5,
            stage6: row.stage6 ?? v.audioProcess?.stage6,
            outroBandErrorDb: row.outroBandErrorDb ?? v.audioProcess?.outroBandErrorDb,
            whooshCount: row.whooshCount ?? v.audioProcess?.whooshCount,
            masterIntegratedLufs:
              row.masterIntegratedLufs ?? v.audioProcess?.masterIntegratedLufs,
            masterTruePeakDb:
              row.masterTruePeakDb ?? v.audioProcess?.masterTruePeakDb,
            ebur128PeakDb: row.ebur128PeakDb ?? v.audioProcess?.ebur128PeakDb,
            ebur128Ok: row.ebur128Ok ?? v.audioProcess?.ebur128Ok,
            notes: row.notes ?? v.audioProcess?.notes,
          },
        };
      }),
    },
  };
}