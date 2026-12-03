import { template, type Quality, type Roof, type StadiumModule } from "./layouts";

export type Action = "replace" | "add-tier" | "refurbish" | "demolish";
export type ProjectPhase = "demolition" | "cleared" | "construction" | "completed" | "cancelled";

export interface StadiumPlan {
  preserveImportedDesign?: boolean;
  id: string;
  name: string;
  moduleIds: number[];
  action: Action;
  templateId: string;
  quality: Quality;
  roof: Roof;
  priceCrore: number;
  capacityDelta: number;
  demolitionDays: number;
  constructionDays: number;
  fanReaction: number;
  createdOn: string;
}

export interface StadiumProject extends StadiumPlan {
  startedOn: string;
  demolitionCompletesOn?: string;
  constructionStartsOn?: string;
  constructionCompletesOn: string;
  phase: ProjectPhase;
}

export interface StoredBuilderState {
  modules: StadiumModule[];
  plans: StadiumPlan[];
  activeProject: StadiumProject | null;
  projectHistory: StadiumProject[];
}

const QUALITY_CAPACITY: Record<Quality, number> = { Basic: 0.96, Standard: 1, Modern: 1, Premium: 1.02, Elite: 1.04 };

export const capacityForTemplate = (baseCapacity: number, templateId: string, quality: Quality) =>
  Math.round(baseCapacity * template(templateId).capacityMultiplier * QUALITY_CAPACITY[quality]);

export function applyCompletedProject(
  current: StadiumModule[],
  project: StadiumProject,
  completionYear: number,
): StadiumModule[] {
  return current.map((entry) => {
    if (!project.moduleIds.includes(entry.id)) return entry;
    if (project.action === "demolish") return { ...entry, empty: true, capacity: 0 };
    const chosen = template(project.templateId);
    if (project.action === "refurbish") return { ...entry, quality: project.quality, roof: project.preserveImportedDesign ? entry.roof : project.roof, condition: 100, lastRefurbishedYear: completionYear };
    if (project.action === "add-tier") return { ...entry, templateId: project.templateId, visualTemplateId: project.templateId, quality: project.quality, roof: project.roof, capacity: capacityForTemplate(entry.baseCapacity, chosen.id, project.quality), condition: 100, lastRefurbishedYear: completionYear, empty: false };
    return { ...entry, standName: project.name, templateId: chosen.id, visualTemplateId: chosen.id, quality: project.quality, roof: project.roof, capacity: capacityForTemplate(entry.baseCapacity, chosen.id, project.quality), constructionYear: completionYear, lastRefurbishedYear: completionYear, condition: 100, maxTiers: Math.max(chosen.tiers, chosen.tiers + Number(chosen.supportsTierExpansion)), hospitalityBoxes: undefined, empty: false };
  });
}

/** Advances a persisted stadium project from the career clock even when the builder UI is closed. */
export function reconcileStoredStadiumProject(input: {
  teamId: string;
  currentDate: string;
  saveId: string;
  legacySaveId?: string;
}): number | null {
  if (typeof window === "undefined") return null;
  const storageKey = `ipl-stadium-builder:${input.saveId || "career"}:${input.teamId}:v2`;
  const legacyKey = input.legacySaveId ? `ipl-stadium-builder:${input.legacySaveId}:${input.teamId}:v2` : null;
  try {
    const current = localStorage.getItem(storageKey);
    const source = current ?? (legacyKey ? localStorage.getItem(legacyKey) : null);
    if (!source) return null;
    const stored = JSON.parse(source) as StoredBuilderState;
    const project = stored.activeProject;
    if (!Array.isArray(stored.modules) || !project || ["completed", "cancelled"].includes(project.phase)) {
      if (!current) localStorage.setItem(storageKey, source);
      return Array.isArray(stored.modules) ? stored.modules.reduce((sum, entry) => sum + (entry.capacity ?? 0), 0) : null;
    }
    let phase: ProjectPhase = project.phase;
    if (project.demolitionCompletesOn && input.currentDate >= project.demolitionCompletesOn && (!project.constructionStartsOn || input.currentDate < project.constructionStartsOn)) phase = "cleared";
    if (project.constructionStartsOn && input.currentDate >= project.constructionStartsOn && input.currentDate < project.constructionCompletesOn) phase = "construction";
    if (input.currentDate >= project.constructionCompletesOn) phase = "completed";
    if (phase === project.phase) {
      if (!current) localStorage.setItem(storageKey, source);
      return stored.modules.reduce((sum, entry) => sum + (entry.capacity ?? 0), 0);
    }
    let modules = stored.modules;
    if (phase === "cleared" && project.phase !== "cleared") modules = modules.map((entry) => project.moduleIds.includes(entry.id) ? { ...entry, empty: true, capacity: 0 } : entry);
    if (phase === "completed") modules = applyCompletedProject(modules, project, Number(input.currentDate.slice(0, 4)));
    const completedProject = { ...project, phase };
    const projectHistory = phase === "completed" && !stored.projectHistory.some((entry) => entry.id === project.id)
      ? [completedProject, ...stored.projectHistory]
      : stored.projectHistory;
    localStorage.setItem(storageKey, JSON.stringify({ ...stored, modules, activeProject: completedProject, projectHistory } satisfies StoredBuilderState));
    return modules.reduce((sum, entry) => sum + (entry.capacity ?? 0), 0);
  } catch {
    return null;
  }
}
