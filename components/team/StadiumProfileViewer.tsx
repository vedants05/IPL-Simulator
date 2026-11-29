"use client";

import { useMemo, useState } from "react";
import dynamic from "next/dynamic";
import StadiumPlan from "./StadiumPlan";
import { createTeamModules } from "@/components/club/stadiums/layouts";
import type { ViewerModule } from "@/components/club/stadiums/types";
import type { BoundaryDimensions, CuratorPitch } from "@/lib/data/pitchCurator";

const Viewer3D = dynamic(() => import("@/components/club/StadiumViewer3D"), {
  ssr: false,
  loading: () => <p role="status" className="p-4 text-white">Loading 3D stadium…</p>,
});

export default function StadiumProfileViewer({ teamId, currentDate, savedModules, boundaries, pitches }: {
  teamId: string; currentDate: string; savedModules?: ViewerModule[]; boundaries: BoundaryDimensions; pitches: readonly CuratorPitch[];
}) {
  const [view, setView] = useState<"plan" | "3d">("plan");
  const [selected, setSelected] = useState<number[]>([]);
  const modules = useMemo(() => savedModules ?? createTeamModules(teamId), [savedModules, teamId]);
  const toggle = (id: number) => setSelected(previous => previous.includes(id) ? [] : [id]);
  const stand = modules.find(module => selected.includes(module.id));
  return (
    <section className="flex h-full min-h-[440px] flex-col overflow-hidden border border-border bg-surface">
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-2">
        <div className="flex gap-2" aria-label="Stadium view">
          {(["plan", "3d"] as const).map(mode => (
            <button key={mode} type="button" aria-pressed={view === mode} onClick={() => setView(mode)}
              className={`rounded border border-border px-3 py-1 text-xs font-bold ${view === mode ? "bg-text-primary text-bg" : "text-text-primary"}`}>
              {mode === "plan" ? "Plan" : "3D"}
            </button>
          ))}
        </div>
        <p className="text-xs text-text-secondary">{boundaries.straightMetres} m straight · {boundaries.wideMetres} m square</p>
      </header>
      <div className="relative min-h-[360px] flex-1 bg-[#17241c]">
        {view === "3d" ? (
          <div className="absolute inset-0">
            <Viewer3D teamId={teamId} currentDate={currentDate} modules={modules} selected={selected} onToggleModule={toggle} />
          </div>
        ) : (
          <div className="absolute inset-0">
            <StadiumPlan teamId={teamId} savedModules={modules} pitches={pitches} selected={selected} onSelect={toggle} />
          </div>
        )}
      </div>
      <footer className="border-t border-border px-4 py-2 text-xs text-text-secondary">
        {stand ? <><strong className="text-text-primary">{stand.standName}</strong> · {stand.capacity.toLocaleString("en-GB")} seats · {stand.roof}</> : "Select a stand to inspect its seating and roof."}
      </footer>
    </section>
  );
}
