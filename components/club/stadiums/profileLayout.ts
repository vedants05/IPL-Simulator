import type { ViewerModule } from "./types";

export interface StadiumProfileLayout {
  modules: ViewerModule[];
  projectHistory: { id: string; name: string; phase: string; constructionCompletesOn?: string; capacityDelta?: number }[];
}

export function readStadiumProfileLayout(saveId: string, teamId: string): StadiumProfileLayout | null {
  try {
    const key = `ipl-stadium-builder:${saveId || "career"}:${teamId}:v2`;
    const legacy = teamId === "PBKS" ? localStorage.getItem(`ipl-stadium-builder:${saveId || "career"}:PBK:v2`) : null;
    const data = JSON.parse(localStorage.getItem(key) ?? legacy ?? "null");
    if (!Array.isArray(data?.modules) || !data.modules.length || !data.modules.every((module: ViewerModule) => (
      Number.isInteger(module?.id) && typeof module.standName === "string" && typeof module.templateId === "string"
      && typeof module.roof === "string" && Number.isFinite(module.capacity) && Number.isFinite(module.condition)
    ))) return null;
    return {
      modules: data.modules,
      projectHistory: Array.isArray(data.projectHistory) ? data.projectHistory.filter((project: StadiumProfileLayout["projectHistory"][number]) =>
        project?.phase === "completed" && typeof project.name === "string") : [],
    };
  } catch {
    return null;
  }
}
