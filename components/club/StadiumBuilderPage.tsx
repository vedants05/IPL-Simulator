"use client";

import Link from "next/link";
import { stadiumProfileHref } from "@/lib/logic/stadiumLinks";
import { getHomeStadium } from "@/lib/data/pitchCurator";

import { useEffect, useMemo, useState } from "react";
import { Building2, CalendarClock, Hammer, Layers3, Save, Trash2 } from "lucide-react";
import dynamic from "next/dynamic";
import { edenExistingBoxes } from './stadiumVisualDesigns';
import { createTeamModules, TEAM_STADIUMS, TEMPLATES, template, type Quality, type Roof, type StadiumModule } from "./stadiums/layouts";
import { getStadiumDefinition } from './stadiums/definitions';
import { createStadiumPlan } from './stadiums/planGeometry';
import { edenSelectionContiguous } from './stadiums/edenPlan';
import { PITCH_LENGTH, PITCH_WIDTH } from './stadiums/siteGeometry';

const StadiumViewer3D = dynamic(() => import("./StadiumViewer3D"), {
  ssr: false,
  loading: () => <div className="flex h-full items-center justify-center bg-[#17241c] font-space-mono text-[8px] font-bold uppercase tracking-widest text-white/70">Loading stadium viewer…</div>,
});
const StadiumGallery = dynamic(() => import('./StadiumGallery'), { ssr:false });

type Action = "replace" | "add-tier" | "refurbish" | "demolish";
type ProjectPhase = "demolition" | "cleared" | "construction" | "completed" | "cancelled";

interface StadiumPlan {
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

interface StadiumProject extends StadiumPlan {
  startedOn: string;
  demolitionCompletesOn?: string;
  constructionStartsOn?: string;
  constructionCompletesOn: string;
  phase: ProjectPhase;
}

interface StoredBuilderState {
  modules: StadiumModule[];
  plans: StadiumPlan[];
  activeProject: StadiumProject | null;
  projectHistory: StadiumProject[];
}

interface StadiumBuilderPageProps {
  teamId: string;
  currentDate: string;
  saveId: string;
  legacySaveId?: string;
  pitchCount: number;
}

const QUALITY_MULTIPLIER: Record<Quality, number> = { Basic: 0.82, Standard: 1, Modern: 1.18, Premium: 1.43, Elite: 1.72 };
const ROOF_PRICE: Record<Roof, number> = { None: 0, "Partial canopy": 8, "Full roof": 17, Cantilever: 28, "Landmark roof": 48 };
const QUALITY_CAPACITY: Record<Quality, number> = { Basic: 0.96, Standard: 1, Modern: 1, Premium: 1.02, Elite: 1.04 };
// Stadium projects use their normal dated demolition and construction phases.
const STADIUM_PROJECT_TIMING_ENABLED = true;

const addDays = (dateKey: string, days: number) => {
  const date = new Date(`${dateKey}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
};
const money = (value: number) => `₹${value.toFixed(1)} Cr`;
const integer = (value: number) => new Intl.NumberFormat("en-GB").format(Math.round(value));

const capacityForTemplate = (baseCapacity: number, templateId: string, quality: Quality) =>
  Math.round(baseCapacity * template(templateId).capacityMultiplier * QUALITY_CAPACITY[quality]);

function applyCompletedProject(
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
    const source = localStorage.getItem(storageKey) ?? (legacyKey ? localStorage.getItem(legacyKey) : null);
    if (!source) return null;
    const stored = JSON.parse(source) as StoredBuilderState;
    const project = stored.activeProject;
    if (!Array.isArray(stored.modules) || !project || ["completed", "cancelled"].includes(project.phase)) {
      if (source && !localStorage.getItem(storageKey)) localStorage.setItem(storageKey, source);
      return Array.isArray(stored.modules) ? stored.modules.reduce((sum, entry) => sum + (entry.capacity ?? 0), 0) : null;
    }
    let phase: ProjectPhase = project.phase;
    if (project.demolitionCompletesOn && input.currentDate >= project.demolitionCompletesOn && (!project.constructionStartsOn || input.currentDate < project.constructionStartsOn)) phase = "cleared";
    if (project.constructionStartsOn && input.currentDate >= project.constructionStartsOn && input.currentDate < project.constructionCompletesOn) phase = "construction";
    if (input.currentDate >= project.constructionCompletesOn) phase = "completed";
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

const shortStandName = (name: string) => name
  .replace("B.C. Roy Club House", "B.C. ROY")
  .replace("High Court Pavilion", "HIGH COURT")
  .replace(" Stand", "")
  .toUpperCase();

function isContiguous(ids: number[], count: number) {
  if (ids.length <= 1) return true;
  const sorted = [...ids].sort((a, b) => a - b);
  const direct = sorted.every((value, index) => index === 0 || value === sorted[index - 1] + 1);
  const wrapped = sorted.includes(0) && sorted.includes(count - 1)
    && [...sorted.map((value) => value < count / 2 ? value + count : value)].sort((a, b) => a - b)
      .every((value, index, values) => index === 0 || value === values[index - 1] + 1);
  return direct || wrapped;
}

export default function StadiumBuilderPage(props: StadiumBuilderPageProps) {
  return <StadiumBuilderState key={`${props.saveId}:${props.teamId}`} {...props} />;
}

function StadiumBuilderState({ teamId: savedTeamId, currentDate, saveId, legacySaveId, pitchCount }: StadiumBuilderPageProps) {
  const teamId=getStadiumDefinition(savedTeamId).teamId;
  const homeStadium = getHomeStadium(teamId);
  const stadiumProfile = teamId.toUpperCase() === "KKR" ? { name: "Eden Gardens", ends: ["High Court End", "Pavilion End"] as [string, string], capacity: 67_551, association: "Cricket Association of Bengal", opened: 1864 } : (TEAM_STADIUMS[teamId.toUpperCase()] ?? TEAM_STADIUMS.CSK);
  // v2 deliberately replaces the original generic non-KKR placeholder plans.
  const storageKey = `ipl-stadium-builder:${saveId || "career"}:${savedTeamId}:v2`;
  const legacyStorageKey = legacySaveId ? `ipl-stadium-builder:${legacySaveId}:${savedTeamId}:v2` : null;
  const [modules, setModules] = useState<StadiumModule[]>(() => createTeamModules(teamId));
  const [plans, setPlans] = useState<StadiumPlan[]>([]);
  const [activeProject, setActiveProject] = useState<StadiumProject | null>(null);
  const [projectHistory, setProjectHistory] = useState<StadiumProject[]>([]);
  const [selected, setSelected] = useState<number[]>([]);
  const [action, setAction] = useState<Action>(teamId === 'KKR' ? 'refurbish' : 'replace');
  const [templateId, setTemplateId] = useState("standard-two");
  const [quality, setQuality] = useState<Quality>("Modern");
  const [roof, setRoof] = useState<Roof>("Full roof");
  const [planName, setPlanName] = useState("");
  const [message, setMessage] = useState("");
  const [showPlans, setShowPlans] = useState(false);
  const [showGallery, setShowGallery] = useState(false);
  const [viewMode, setViewMode] = useState<"plan" | "viewer">("plan");
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    try {
      const persisted = localStorage.getItem(storageKey) ?? (legacyStorageKey ? localStorage.getItem(legacyStorageKey) : null);
      const parsed = JSON.parse(persisted ?? "null") as StoredBuilderState | null;
      if (parsed?.modules?.length === createTeamModules(teamId).length) setModules(parsed.modules.map((entry) => {
        const baseCapacity = entry.baseCapacity ?? Math.round(entry.capacity / template(entry.templateId).capacityMultiplier);
        // Eden's original layout contains no four-tier modules, so any saved one
        // is a completed user build. Recalculate old saves after the capacity-model
        // correction without altering real-world four-tier baseline venues such as GT.
        const capacity = teamId.toUpperCase() === "KKR" && entry.templateId === "four-grandstand" && !entry.empty
          ? capacityForTemplate(baseCapacity, entry.templateId, entry.quality)
          : entry.capacity;
        return { ...entry, capacity, hospitalityBoxes: teamId.toUpperCase() === 'KKR' ? edenExistingBoxes(entry) : entry.hospitalityBoxes, baseCapacity };
      }));
      if (Array.isArray(parsed?.plans)) setPlans(parsed!.plans);
      if (parsed?.activeProject) setActiveProject(parsed.activeProject);
      if (Array.isArray(parsed?.projectHistory)) setProjectHistory(parsed!.projectHistory);
    } catch { /* A malformed prototype save falls back to Eden defaults. */ }
    setLoaded(true);
  }, [legacyStorageKey, storageKey]);

  useEffect(() => {
    if (!loaded) return;
    localStorage.setItem(storageKey, JSON.stringify({ modules, plans, activeProject, projectHistory } satisfies StoredBuilderState));
  }, [activeProject, loaded, modules, plans, projectHistory, storageKey]);

  useEffect(() => {
    if (!activeProject || activeProject.phase === "completed" || activeProject.phase === "cancelled") return;
    let phase: ProjectPhase = activeProject.phase;
    if (activeProject.demolitionCompletesOn && currentDate >= activeProject.demolitionCompletesOn && currentDate < activeProject.constructionStartsOn!) phase = "cleared";
    if (activeProject.constructionStartsOn && currentDate >= activeProject.constructionStartsOn && currentDate < activeProject.constructionCompletesOn) phase = "construction";
    if (currentDate >= activeProject.constructionCompletesOn) phase = "completed";
    if (phase === activeProject.phase) return;
    if (phase === "cleared") setModules((current) => current.map((entry) => activeProject.moduleIds.includes(entry.id) ? { ...entry, empty: true, capacity: 0 } : entry));
    if (phase === "completed") {
      setModules((current) => applyCompletedProject(current, activeProject, Number(currentDate.slice(0, 4))));
      setProjectHistory((current) => current.some((entry) => entry.id === activeProject.id) ? current : [{ ...activeProject, phase: "completed" }, ...current]);
    }
    setActiveProject((current) => current ? { ...current, phase } : current);
  }, [activeProject, currentDate]);

  const selectedModules = selected.map((id) => modules[id]).filter(Boolean);
  const chosenTemplate = template(templateId);
  const oldCapacity = selectedModules.reduce((sum, entry) => sum + entry.capacity, 0);
  const newCapacity = action === "demolish" ? 0 : action === "refurbish" ? oldCapacity : action === "add-tier"
    ? selectedModules.reduce((sum, entry) => sum + capacityForTemplate(entry.baseCapacity, chosenTemplate.id, quality), 0)
    : selectedModules.reduce((sum, entry) => sum + capacityForTemplate(entry.baseCapacity, chosenTemplate.id, quality), 0);
  const priceCrore = selected.length * (action === "demolish" ? 16 : action === "refurbish" ? 24 * QUALITY_MULTIPLIER[quality] : chosenTemplate.priceCrorePerModule * QUALITY_MULTIPLIER[quality] + ROOF_PRICE[roof]);
  const constructionDays = action === "demolish" ? 0 : action === "refurbish" ? 120 : action === "add-tier" ? 300 : chosenTemplate.constructionDays;
  const demolitionDays = action === "replace" || action === "demolish" ? 60 + selected.length * 15 : 0;
  const fanReaction = selected.length ? Math.round(selectedModules.reduce((sum, entry) => sum + (action === "refurbish" ? entry.fanOpinion * 0.08 : action === "demolish" ? -entry.fanOpinion * 0.13 : -entry.fanOpinion * 0.05), 0)) : 0;
  const totalCapacity = modules.reduce((sum, entry) => sum + entry.capacity, 0);
  const selectedCapacity = selectedModules.reduce((sum, entry) => sum + entry.capacity, 0);
  const projectedCapacity = totalCapacity - selectedCapacity + newCapacity;
  const changeReason = action === "replace" ? `Replacement with ${chosenTemplate.name} at ${quality} quality${roof === "None" ? "" : ` and ${roof.toLowerCase()}`}.` : action === "add-tier" ? `Adds one tier to each eligible selected section.` : action === "refurbish" ? `Capacity is unchanged; ${quality} refurbishment improves the existing stand.` : "Selected sections are demolished and become unavailable.";
  const metricPlan=useMemo(()=>createStadiumPlan(getStadiumDefinition(teamId),modules),[teamId,modules]);
  const annularSegment=(index:number,_count:number)=>metricPlan.section(index);
  const standArc=(index:number,_count:number,radius:number)=>metricPlan.detail(index,radius);
  const standConnector=(index:number,_count:number)=>metricPlan.connector(index);
  const standLabels = useMemo(() => Array.from(new Set(modules.map((entry) => entry.standName))).map((name) => {
    const indices=modules.flatMap((entry,index)=>entry.standName===name?[index]:[]);
    return {name,...metricPlan.label(indices)};
  }), [modules,metricPlan]);

  const toggleModule = (id: number) => {
    const next = selected.includes(id) ? selected.filter((entry) => entry !== id) : [...selected, id];
    if (next.length > 4) return setMessage("A project can cover no more than four modules.");
    if (!(teamId === 'KKR' ? edenSelectionContiguous(next) : isContiguous(next, modules.length))) return setMessage("Select adjacent modules to create one continuous project.");
    setMessage("");
    setSelected(next);
  };

  const createPlan = (): StadiumPlan | null => {
    if (selected.length === 0) { setMessage("Select at least one stadium module."); return null; }
    if (teamId === 'KKR' && action !== 'refurbish') { setMessage("The imported Eden model supports design-preserving refurbishment. Structural rebuilding needs compatible replacement meshes first."); return null; }
    if (teamId === 'KKR' && selectedModules.some(entry => entry.empty)) { setMessage("This saved section is demolished. Its original geometry remains visible as a reference; it cannot be refurbished until a compatible rebuild is available."); return null; }
    if (action === "add-tier" && selectedModules.some((entry) => template(entry.templateId).tiers >= entry.maxTiers || entry.empty)) { setMessage("One or more selected sections cannot support another tier."); return null; }
    if (action === "add-tier" && selectedModules.some((entry) => chosenTemplate.tiers !== template(entry.templateId).tiers + 1 || chosenTemplate.tiers > entry.maxTiers)) { setMessage("Choose a template exactly one tier above every selected section."); return null; }
    const plan: StadiumPlan = {
      id: `eden-plan-${Date.now()}`, name: planName.trim() || `${chosenTemplate.name} concept`, moduleIds: [...selected].sort((a, b) => a - b),
      action, templateId, quality, roof, priceCrore: Math.round(priceCrore * 10) / 10, capacityDelta: newCapacity - oldCapacity,
      preserveImportedDesign: teamId === 'KKR' || undefined,
      demolitionDays, constructionDays, fanReaction, createdOn: currentDate,
    };
    setPlans((current) => [plan, ...current]);
    setPlanName("");
    setMessage("Plan saved to the concept library.");
    return plan;
  };

  const putIntoConstruction = () => {
    if (activeProject && !["completed", "cancelled"].includes(activeProject.phase)) { setMessage("Only one stadium project can run at a time."); return; }
    const plan = createPlan();
    if (plan) startProject(plan);
  };

  const startProject = (plan: StadiumPlan) => {
    if (activeProject && activeProject.phase !== "completed" && activeProject.phase !== "cancelled") return setMessage("Only one stadium project can run at a time.");
    if (teamId === 'KKR') {
      if (plan.action !== 'refurbish') return setMessage("This saved structural plan is retained, but cannot be started on the imported model without compatible replacement meshes.");
      if (modules.some(entry => plan.moduleIds.includes(entry.id) && entry.empty)) return setMessage("A demolished saved section cannot be refurbished.");
      plan = { ...plan, preserveImportedDesign: true };
    }
    const demolitionCompletesOn = plan.demolitionDays ? addDays(currentDate, plan.demolitionDays) : undefined;
    const constructionStartsOn = plan.action === "demolish" ? undefined : addDays(demolitionCompletesOn ?? currentDate, plan.demolitionDays ? 7 : 0);
    const constructionCompletesOn = plan.action === "demolish" ? demolitionCompletesOn! : addDays(constructionStartsOn!, plan.constructionDays);
    const scheduledProject: StadiumProject = { ...plan, startedOn: currentDate, demolitionCompletesOn, constructionStartsOn, constructionCompletesOn, phase: plan.demolitionDays ? "demolition" : "construction" };
    if (!STADIUM_PROJECT_TIMING_ENABLED) {
      const completedProject: StadiumProject = { ...scheduledProject, demolitionCompletesOn: plan.demolitionDays ? currentDate : undefined, constructionStartsOn: plan.action === "demolish" ? undefined : currentDate, constructionCompletesOn: currentDate, phase: "completed" };
      setModules((current) => applyCompletedProject(current, completedProject, Number(currentDate.slice(0, 4))));
      setActiveProject(completedProject);
      setProjectHistory((current) => current.some((entry) => entry.id === completedProject.id) ? current : [completedProject, ...current]);
      setMessage("Project completed instantly. Its nominal cost is recorded but has not been charged.");
      return;
    }
    setActiveProject(scheduledProject);
    setMessage("Project started. Its nominal cost is recorded but has not been charged.");
  };

  const cancelProject = () => {
    if (!activeProject) return;
    if (!activeProject.preserveImportedDesign && ["cleared", "construction"].includes(activeProject.phase)) setModules((current) => current.map((entry) => activeProject.moduleIds.includes(entry.id) ? { ...entry, empty: true, capacity: 0 } : entry));
    setProjectHistory((current) => current.some((entry) => entry.id === activeProject.id) ? current : [{ ...activeProject, phase: "cancelled" }, ...current]);
    setActiveProject({ ...activeProject, phase: "cancelled" });
    setMessage(activeProject.preserveImportedDesign ? "Refurbishment cancelled. The original sections are unchanged." : "Project cancelled. Any section already demolished remains empty.");
  };

  return (
    <div className="flex h-[calc(100vh-200px)] min-h-[500px] flex-col overflow-hidden rounded-lg border-2 border-border bg-bg">
      <div className="flex shrink-0 items-center justify-between gap-3 border-b border-border bg-surface px-4 py-2">
        <div><p className="font-space-mono text-[7px] font-bold uppercase tracking-[.2em] text-accent">{teamId.toUpperCase()} · {homeStadium ? <Link className="underline underline-offset-2" href={stadiumProfileHref(homeStadium, "/game/overview?tab=club&subtab=stadiumbuilder")}>{stadiumProfile.name}</Link> : stadiumProfile.name}</p><h2 className="font-anton text-[22px] uppercase leading-none text-text-primary">Stadium Builder</h2><p className="mt-1 text-[8px] text-text-secondary">{stadiumProfile.association} · {integer(totalCapacity)} seats · opened {stadiumProfile.opened}</p></div>
        <div className="flex shrink-0 flex-wrap justify-end gap-2">
          <button type="button" onClick={() => setShowGallery(true)} className="rounded border border-accent bg-accent/10 px-3 py-2 font-space-mono text-[9px] font-bold uppercase text-accent hover:bg-accent/20">Browse all stadiums</button>
          <button type="button" onClick={() => setShowPlans(true)} className="rounded border border-accent/50 px-2.5 py-1.5 font-space-mono text-[7px] font-bold uppercase text-accent hover:bg-accent/10">Plans ({plans.length})</button>
        </div>
      </div>

      {showGallery && <StadiumGallery teamId={savedTeamId} saveId={saveId} currentDate={currentDate} modules={modules} project={activeProject} createModules={createTeamModules} onClose={()=>setShowGallery(false)}/>}
      <div className="grid min-h-0 flex-1 grid-cols-1 overflow-y-auto xl:grid-cols-[minmax(440px,1.2fr)_minmax(310px,.8fr)] xl:overflow-hidden">
        <section className="flex min-h-[520px] flex-col border-b border-border p-4 xl:min-h-0 xl:border-b-0 xl:border-r [&>div:nth-child(3)]:hidden">
          <div className="mb-2 flex items-center justify-between gap-2"><div><h3 className="font-anton text-base uppercase text-text-primary">{viewMode === "plan" ? `${stadiumProfile.name} plan` : `${stadiumProfile.name} viewer`}</h3><p className="text-[9px] text-text-secondary">Choose up to four adjacent sections.</p></div><div className="flex items-center gap-2"><button type="button" onClick={() => setViewMode((mode) => mode === "plan" ? "viewer" : "plan")} className="rounded border border-accent/60 px-2 py-1 font-space-mono text-[7px] font-bold uppercase text-accent">{viewMode === "plan" ? "Stadium viewer" : "Plan view"}</button><button type="button" onClick={() => setSelected([])} className="font-space-mono text-[7px] font-bold uppercase text-text-secondary hover:text-accent">Clear selection</button></div></div>
          <div className="stadium-map relative min-h-0 flex-1 overflow-hidden rounded-xl border border-white/10 bg-[#17241c]">
            <svg viewBox="0 0 400 400" className={`h-full w-full ${viewMode === "viewer" ? "hidden" : ""}`} role="img" aria-label={`Interactive top-down plan of ${stadiumProfile.name}`}>
              <defs><radialGradient id="eden-grass"><stop offset="0" stopColor="#4c9a5b"/><stop offset="1" stopColor="#24663d"/></radialGradient></defs>
              <path d={metricPlan.field} fill="url(#eden-grass)" stroke="#d9d394" strokeWidth="1"/>
              <path d={metricPlan.boundary} fill="none" stroke="rgba(255,255,255,.4)" strokeDasharray="4 4"/>
              {Array.from({ length: Math.max(1, Math.min(5, pitchCount)) }, (_, index) => {
                const width=PITCH_WIDTH*metricPlan.scale, length=PITCH_LENGTH*metricPlan.scale;
                const x = 200 + (index - (Math.min(5, pitchCount) - 1) / 2) * width;
                return <rect key={index} x={x-width/2} y={200-length/2} width={width} height={length} rx=".4" fill={index % 2 ? "#b9a36b" : "#c8b47b"} stroke="rgba(30,25,15,.35)"/>;
              })}
              {Array.from(new Set(modules.map((entry) => entry.standName))).flatMap((name) => { const ids = modules.filter((entry) => entry.standName === name).map((entry) => entry.id); const linked = modules.find((entry) => entry.standName === name && !entry.empty); return ids.slice(0, -1).map((id) => <g key={`link-${name}-${id}`} pointerEvents="none"><path d={standConnector(id, modules.length)} fill={linked ? template(linked.templateId).color : "#292929"} stroke="rgba(255,255,255,.45)" strokeWidth="1"/><path d={standArc(id, modules.length, 128)} fill="none" stroke="rgba(255,255,255,.5)" strokeWidth="1"/><path d={standArc(id, modules.length, 139)} fill="none" stroke="rgba(255,255,255,.5)" strokeWidth="1"/></g>); })}
              {modules.map((entry) => {
                const chosen = selected.includes(entry.id);
                const involved = activeProject?.moduleIds.includes(entry.id) && !["completed", "cancelled"].includes(activeProject.phase);
                return <path key={entry.id} d={annularSegment(entry.id, modules.length)} fill={entry.empty ? "#292929" : involved ? "#d59b2d" : template(entry.templateId).color} stroke={chosen ? "#f6c744" : "rgba(255,255,255,.34)"} strokeWidth={chosen ? 5 : 1.5} className="cursor-pointer transition-all hover:brightness-125" onClick={() => toggleModule(entry.id)}><title>{entry.standName} · Module {entry.id + 1} · {integer(entry.capacity)} seats</title></path>;
              })}
              {modules.map((entry) => { const tiers = entry.empty ? 0 : Math.max(1, template(entry.templateId).tiers); return <g key={`detail-${entry.id}`} pointerEvents="none">{Array.from({ length: tiers }, (_, tier) => <path key={tier} d={standArc(entry.id, modules.length, 126 + tier * 11)} fill="none" stroke="rgba(255,255,255,.45)" strokeWidth="1.2"/>)}{!entry.empty && entry.roof !== "None" && <path d={standArc(entry.id, modules.length, 176)} fill="none" stroke="rgba(236,214,138,.8)" strokeWidth={entry.roof === "Landmark roof" ? 4 : 2.5}/>}</g>; })}
              {standLabels.map((label) => <text key={label.name} x={label.x} y={label.y} textAnchor="middle" dominantBaseline="middle" fill="white" fontSize="5.5" fontWeight="700" pointerEvents="none">{shortStandName(label.name)}</text>)}
            </svg>
            {viewMode === "viewer" && !showGallery && <div className="absolute inset-0 z-20"><StadiumViewer3D teamId={teamId} currentDate={currentDate} project={activeProject} modules={modules} selected={selected} activeModuleIds={activeProject && !["completed", "cancelled"].includes(activeProject.phase) ? activeProject.moduleIds : undefined} onToggleModule={toggleModule}/></div>}
            {viewMode === "viewer" && <div className="absolute inset-0 bg-[#17241c]"><svg viewBox="0 0 400 400" className="h-full w-full" role="img" aria-label={`In-ground view of ${stadiumProfile.name}`}><defs><linearGradient id="viewer-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#243a5d"/><stop offset=".6" stopColor="#8aa8b8"/><stop offset=".61" stopColor="#315c3c"/><stop offset="1" stopColor="#172a1d"/></linearGradient></defs><rect width="400" height="400" fill="url(#viewer-sky)"/><ellipse cx="200" cy="325" rx="175" ry="34" fill="#23452d"/><path d="M25 280 Q200 225 375 280 L365 330 Q200 285 35 330 Z" fill="#4d7b51"/><path d="M35 235 Q200 165 365 235 L355 285 Q200 225 45 285 Z" fill="#4b2860" stroke="#d9b94e" strokeWidth="2"/><path d="M55 190 Q200 125 345 190 L335 235 Q200 180 65 235 Z" fill="#663678" stroke="#d9b94e" strokeWidth="2"/><path d="M85 146 Q200 92 315 146 L305 190 Q200 145 95 190 Z" fill="#82458f" stroke="#d9b94e" strokeWidth="2"/>{modules.slice(0, 12).map((entry, index) => { const chosen = selected.includes(entry.id); const x = 42 + index * 28; const h = 36 + template(entry.templateId).tiers * 7; return <g key={`viewer-${entry.id}`} onClick={() => toggleModule(entry.id)} className="cursor-pointer"><path d={`M ${x} ${250 - h} L ${x + 23} ${250 - h} L ${x + 27} 285 L ${x - 4} 285 Z`} fill={entry.empty ? "#292929" : template(entry.templateId).color} stroke={chosen ? "#f6c744" : "rgba(255,255,255,.45)"} strokeWidth={chosen ? 3 : 1}/><text x={x + 11} y={246 - h} textAnchor="middle" fill="white" fontSize="5" fontWeight="700" pointerEvents="none">{shortStandName(entry.standName)}</text><title>{entry.standName} · Module {entry.id + 1}</title></g>; })}<path d="M 110 305 Q200 290 290 305 L280 353 Q200 365 120 353 Z" fill="#4b914f" stroke="#d9d394" strokeWidth="2"/><text x="200" y="336" textAnchor="middle" fill="white" fontSize="8" fontWeight="700">PITCH</text></svg></div>}
            {viewMode === "plan" && <><p className="pointer-events-none absolute inset-x-0 top-1 text-center font-space-mono text-[8px] font-bold uppercase tracking-wider text-white/80">{stadiumProfile.ends[0]}</p><p className="pointer-events-none absolute inset-x-0 bottom-1 text-center font-space-mono text-[8px] font-bold uppercase tracking-wider text-white/80">{stadiumProfile.ends[1]}</p></>}
            {selectedModules.length > 0 && <div className="absolute bottom-2 left-2 max-h-40 w-[min(250px,calc(100%-1rem))] overflow-y-auto rounded-lg border border-accent/60 bg-[#101713]/95 p-2 shadow-xl backdrop-blur-sm"><div className="sticky top-0 z-10 flex items-center justify-between bg-[#101713]/95 pb-1"><div><p className="font-space-mono text-[6px] font-bold uppercase tracking-widest text-accent">Selected stand{selectedModules.length > 1 ? "s" : ""}</p><p className="text-[7px] text-text-secondary">Scroll for all selected sections</p></div><button type="button" onClick={() => setSelected([])} className="rounded border border-white/20 px-1.5 py-0.5 font-space-mono text-[6px] uppercase text-white/70 hover:text-accent">Close</button></div><div className="mt-1 space-y-1">{selectedModules.map((entry) => <div key={entry.id} className="rounded border border-white/15 bg-white/5 px-1.5 py-1"><div className="flex items-center justify-between gap-1"><p className="truncate text-[8px] font-bold text-white">{entry.standName} · M{entry.id + 1}</p><p className="font-anton text-xs text-accent">{integer(entry.capacity)}</p></div><p className="text-[6px] text-white/65">Fans {entry.fanOpinion}/100 · Condition {Math.round(entry.condition)}/100 · {template(entry.templateId).name}</p></div>)}</div></div>}
          </div>
          <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">{selectedModules.map((entry) => <article key={entry.id} className="rounded border border-accent/30 bg-surface p-2"><p className="truncate text-[9px] font-bold text-text-primary">{entry.standName}</p><p className="font-space-mono text-[6px] uppercase text-text-secondary">Module {entry.id + 1} · {template(entry.templateId).tiers} tiers</p><p className="mt-1 font-anton text-sm text-accent">{integer(entry.capacity)}</p></article>)}</div>
        </section>

        <section className="overflow-y-auto border-b border-border p-4 xl:border-b-0 xl:border-r [&>div:first-child]:hidden">
          <div className="mb-4 rounded border border-border bg-surface p-3"><div className="flex items-center justify-between"><h3 className="font-anton text-base uppercase text-text-primary">Stadium stats</h3><span className="font-space-mono text-[7px] uppercase text-text-secondary">{selected.length ? `${selected.length} selected` : "No selection"}</span></div><div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4"><div><p className="font-space-mono text-[6px] uppercase text-text-secondary">Stadium before</p><p className="font-anton text-sm text-text-primary">{integer(totalCapacity)}</p></div><div><p className="font-space-mono text-[6px] uppercase text-text-secondary">Sections before</p><p className="font-anton text-sm text-text-primary">{integer(selectedCapacity)}</p></div><div><p className="font-space-mono text-[6px] uppercase text-text-secondary">Sections after</p><p className={`font-anton text-sm ${newCapacity >= selectedCapacity ? "text-success" : "text-danger"}`}>{integer(newCapacity)}</p></div><div><p className="font-space-mono text-[6px] uppercase text-text-secondary">Stadium after</p><p className={`font-anton text-sm ${projectedCapacity >= totalCapacity ? "text-success" : "text-danger"}`}>{integer(projectedCapacity)}</p></div></div><p className="mt-2 text-[8px] leading-relaxed text-text-secondary">{selected.length ? changeReason : "Select adjacent sections to preview capacity changes and why they occur."}</p>{selected.length > 0 && <p className="mt-1 font-space-mono text-[7px] uppercase text-text-secondary">Selected change: <span className={newCapacity - selectedCapacity >= 0 ? "text-success" : "text-danger"}>{newCapacity - selectedCapacity >= 0 ? "+" : ""}{integer(newCapacity - selectedCapacity)} seats</span></p>}{selectedModules.length > 0 && <div className="mt-3 border-t border-border pt-2"><p className="mb-2 font-space-mono text-[7px] font-bold uppercase text-accent">Selected stand details</p><div className="space-y-2">{selectedModules.map((entry) => <div key={entry.id} className="rounded border border-accent/25 p-2"><div className="flex items-center justify-between gap-2"><p className="truncate text-[10px] font-bold text-text-primary">{entry.standName} · Module {entry.id + 1}</p><p className="font-anton text-sm text-accent">{integer(entry.capacity)} seats</p></div><div className="mt-1 grid grid-cols-2 gap-x-3 gap-y-1 text-[7px] text-text-secondary sm:grid-cols-4"><span>Fan favouritism <b className="text-text-primary">{entry.fanOpinion}/100</b></span><span>Condition <b className="text-text-primary">{Math.round(entry.condition)}/100</b></span><span>Type <b className="text-text-primary">{template(entry.templateId).name}</b></span><span>Built/refurbished <b className="text-text-primary">{entry.constructionYear}/{entry.lastRefurbishedYear}</b></span></div></div>)}</div></div>}</div>
          <div className="mb-3 flex items-center gap-2"><Hammer size={15} className="text-accent"/><h3 className="font-anton text-base uppercase text-text-primary">Design a project</h3></div>
          {teamId === 'KKR' && <p className="mb-2 text-[9px] text-text-secondary" role="note">Imported-model editing: click sections in 3D or Plan view. Refurbishment preserves the existing stands, roof and capacity. Replacement, extra tiers and demolition require compatible replacement meshes and are not available yet. Legacy High Court slots select the north sight-screen recess, not a separate pavilion.</p>}
          <label className="block"><span className="font-space-mono text-[7px] font-bold uppercase text-text-secondary">Concept name</span><input value={planName} onChange={(event) => setPlanName(event.target.value)} placeholder="e.g. New Pavilion End" className="mt-1 w-full rounded border border-border bg-surface px-2 py-2 text-xs text-text-primary outline-none focus:border-accent"/></label>
          <div className="mt-3 grid grid-cols-2 gap-2">{(["replace", "add-tier", "refurbish", "demolish"] as Action[]).map((value) => <button type="button" key={value} disabled={teamId === 'KKR' && value !== 'refurbish'} title={teamId === 'KKR' && value !== 'refurbish' ? 'Needs compatible replacement meshes for the imported model' : undefined} onClick={() => setAction(value)} className={`rounded border px-2 py-2 font-space-mono text-[7px] font-bold uppercase disabled:opacity-30 ${action === value ? "border-accent bg-accent/10 text-accent" : "border-border bg-surface text-text-secondary"}`}>{value.replace("-", " ")}</button>)}</div>
          {teamId === 'KKR' ? <label className="mt-3 block"><span className="font-space-mono text-[7px] font-bold uppercase text-text-secondary">Refurbishment quality · existing roof retained</span><select value={quality} onChange={event => setQuality(event.target.value as Quality)} className="mt-1 w-full rounded border border-border bg-surface px-2 py-2 text-xs text-text-primary">{Object.keys(QUALITY_MULTIPLIER).map(entry => <option key={entry}>{entry}</option>)}</select></label> : action !== "demolish" && <><label className="mt-3 block"><span className="font-space-mono text-[7px] font-bold uppercase text-text-secondary">Stand template</span><select value={templateId} onChange={(event) => setTemplateId(event.target.value)} className="mt-1 w-full rounded border border-border bg-surface px-2 py-2 text-xs text-text-primary">{TEMPLATES.map((entry) => <option key={entry.id} value={entry.id}>{entry.name} · {entry.tiers} tier{entry.tiers === 1 ? "" : "s"}</option>)}</select></label><div className="mt-3 grid grid-cols-2 gap-2"><label><span className="font-space-mono text-[7px] font-bold uppercase text-text-secondary">Quality</span><select value={quality} onChange={(event) => setQuality(event.target.value as Quality)} className="mt-1 w-full rounded border border-border bg-surface px-2 py-2 text-xs text-text-primary">{Object.keys(QUALITY_MULTIPLIER).map((entry) => <option key={entry}>{entry}</option>)}</select></label><label><span className="font-space-mono text-[7px] font-bold uppercase text-text-secondary">Roof</span><select value={roof} onChange={(event) => setRoof(event.target.value as Roof)} className="mt-1 w-full rounded border border-border bg-surface px-2 py-2 text-xs text-text-primary">{Object.keys(ROOF_PRICE).map((entry) => <option key={entry}>{entry}</option>)}</select></label></div></>}
          <div className="mt-4 grid grid-cols-2 gap-2">{[["Nominal price", money(priceCrore)], ["Capacity change", `${newCapacity - oldCapacity >= 0 ? "+" : ""}${integer(newCapacity - oldCapacity)}`], ["Demolition", STADIUM_PROJECT_TIMING_ENABLED ? `${demolitionDays} days` : "Instant"], ["Construction", STADIUM_PROJECT_TIMING_ENABLED ? `${constructionDays} days` : "Instant"], ["Fan preview", `${fanReaction > 0 ? "+" : ""}${fanReaction}`], ["Modules", String(selected.length)]].map(([label, value]) => <div key={label} className="rounded border border-border bg-surface p-2"><p className="font-space-mono text-[6px] uppercase text-text-secondary">{label}</p><p className="mt-1 font-anton text-sm text-text-primary">{value}</p></div>)}</div>
          {message && <p className="mt-3 rounded border border-accent/25 bg-accent/5 p-2 text-[9px] text-text-secondary">{message}</p>}
          <div className="mt-3 grid grid-cols-2 gap-2"><button type="button" onClick={createPlan} className="flex items-center justify-center gap-2 rounded border border-accent px-3 py-2.5 font-space-mono text-[8px] font-bold uppercase text-accent hover:bg-accent/10"><Save size={13}/>Save plan</button><button type="button" onClick={putIntoConstruction} className="flex items-center justify-center gap-2 rounded bg-accent px-3 py-2.5 font-space-mono text-[8px] font-bold uppercase text-black"><Building2 size={13}/>Build now</button></div>
          {activeProject && <div className="mt-4 rounded border border-accent/40 bg-accent/5 p-3"><p className="font-space-mono text-[7px] font-bold uppercase text-accent">Current project · {activeProject.phase}</p><p className="font-anton text-base uppercase text-text-primary">{activeProject.name}</p><p className="mt-1 text-[8px] text-text-secondary">Completes {activeProject.constructionCompletesOn}</p>{!["completed", "cancelled"].includes(activeProject.phase) && <button type="button" onClick={cancelProject} className="mt-2 w-full rounded border border-danger/40 py-1 font-space-mono text-[7px] font-bold uppercase text-danger">Cancel project</button>}</div>}
        </section>

        <section className="hidden">
          <div className="flex items-center gap-2"><Layers3 size={15} className="text-accent"/><h3 className="font-anton text-base uppercase text-text-primary">Plan library</h3></div>
          {activeProject && <article className="mt-3 rounded border-2 border-accent/40 bg-accent/5 p-3"><div className="flex justify-between gap-2"><div><p className="font-space-mono text-[6px] font-bold uppercase text-accent">Current project · {activeProject.phase}</p><h4 className="font-anton text-base uppercase text-text-primary">{activeProject.name}</h4></div><CalendarClock size={16} className="text-accent"/></div><div className="mt-2 grid grid-cols-2 gap-2 text-[8px] text-text-secondary"><span>Started {activeProject.startedOn}</span><span>Final date {activeProject.constructionCompletesOn}</span>{activeProject.demolitionCompletesOn && <span>Demolition done {activeProject.demolitionCompletesOn}</span>}{activeProject.constructionStartsOn && <span>Build starts {activeProject.constructionStartsOn}</span>}</div>{!["completed", "cancelled"].includes(activeProject.phase) && <button type="button" onClick={cancelProject} className="mt-3 w-full rounded border border-danger/40 py-1.5 font-space-mono text-[7px] font-bold uppercase text-danger">Cancel project</button>}</article>}
          <div className="mt-3 min-h-0 flex-1 space-y-2 overflow-y-auto pr-1">{plans.length === 0 ? <div className="flex h-32 items-center justify-center rounded border border-dashed border-border p-5 text-center text-[9px] text-text-secondary">Select stadium sections and save a concept to compare future options.</div> : plans.map((plan) => <article key={plan.id} className="rounded border border-border bg-surface p-3"><div className="flex items-start justify-between gap-2"><div className="min-w-0"><h4 className="truncate text-xs font-bold text-text-primary">{plan.name}</h4><p className="font-space-mono text-[6px] uppercase text-text-secondary">{plan.action.replace("-", " ")} · Modules {plan.moduleIds.map((id) => id + 1).join(", ")}</p></div><button type="button" onClick={() => setPlans((current) => current.filter((entry) => entry.id !== plan.id))} className="text-text-secondary hover:text-danger" aria-label={`Delete ${plan.name}`}><Trash2 size={13}/></button></div><div className="mt-2 flex items-end justify-between"><div><p className="font-anton text-sm text-accent">{money(plan.priceCrore)}</p><p className="text-[7px] text-text-secondary">{plan.capacityDelta >= 0 ? "+" : ""}{integer(plan.capacityDelta)} seats · {plan.demolitionDays + plan.constructionDays} days</p></div><button type="button" onClick={() => startProject(plan)} disabled={Boolean(activeProject && !["completed", "cancelled"].includes(activeProject.phase))} className="rounded bg-text-primary px-2 py-1.5 font-space-mono text-[6px] font-bold uppercase text-bg disabled:opacity-30"><Building2 size={10} className="mr-1 inline"/>Start</button></div></article>)}{projectHistory.length > 0 && <div className="pt-2"><p className="mb-2 font-space-mono text-[7px] font-bold uppercase text-text-secondary">Project history</p>{projectHistory.map((project) => <div key={project.id} className="mb-1 flex justify-between rounded border border-border/70 px-2 py-1.5 text-[8px]"><span className="truncate text-text-primary">{project.name}</span><span className={project.phase === "completed" ? "text-success" : "text-danger"}>{project.phase}</span></div>)}</div>}</div>
        </section>
      </div>
      {showPlans && <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4" role="dialog" aria-modal="true" aria-label="Saved stadium plans"><div className="w-full max-w-lg rounded-lg border-2 border-border bg-bg shadow-2xl"><div className="flex items-center justify-between border-b border-border bg-surface px-4 py-3"><div className="flex items-center gap-2"><Layers3 size={15} className="text-accent"/><h3 className="font-anton text-base uppercase text-text-primary">Saved plans</h3></div><button type="button" onClick={() => setShowPlans(false)} className="rounded border border-border px-2 py-1 font-space-mono text-[7px] font-bold uppercase text-text-secondary">Close</button></div><div className="max-h-[65vh] space-y-2 overflow-y-auto p-4">{plans.length === 0 ? <p className="rounded border border-dashed border-border p-6 text-center text-[9px] text-text-secondary">No proposed plans saved yet.</p> : plans.map((plan) => <div key={plan.id} className="flex items-center justify-between rounded border border-border bg-surface p-3"><div><p className="text-xs font-bold text-text-primary">{plan.name}</p><p className="font-space-mono text-[7px] uppercase text-text-secondary">{plan.action.replace("-", " ")} · Modules {plan.moduleIds.map((id) => id + 1).join(", ")}</p><p className="mt-1 font-anton text-sm text-accent">{money(plan.priceCrore)}</p></div><div className="flex items-center gap-2"><button type="button" onClick={() => { startProject(plan); setShowPlans(false); }} disabled={Boolean(activeProject && !["completed", "cancelled"].includes(activeProject.phase))} className="rounded bg-text-primary px-2 py-1.5 font-space-mono text-[6px] font-bold uppercase text-bg disabled:opacity-30">Start</button><button type="button" onClick={() => setPlans((current) => current.filter((entry) => entry.id !== plan.id))} className="text-text-secondary hover:text-danger" aria-label={`Delete ${plan.name}`}><Trash2 size={13}/></button></div></div>)}</div></div></div>}
    </div>
  );
}
