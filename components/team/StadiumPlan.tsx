"use client";

import { useId, useMemo } from "react";
import { getStadiumDefinition } from "@/components/club/stadiums/definitions";
import { createTeamModules } from "@/components/club/stadiums/layouts";
import { createStadiumPlan } from "@/components/club/stadiums/planGeometry";
import { footprintPoint, PITCH_LENGTH, PITCH_WIDTH } from "@/components/club/stadiums/siteGeometry";
import type { ViewerModule } from "@/components/club/stadiums/types";
import { getPitchSurfaceStyle } from "@/components/club/pitchSurfacePalette";
import type { BoundaryDimensions, CuratorPitch } from "@/lib/data/pitchCurator";

export default function StadiumPlan({ teamId, savedModules, pitches, showCreases = false, colour = "#778a80", selected, onSelect, boundaries }: {
  teamId: string;
  savedModules?: ViewerModule[];
  pitches: readonly CuratorPitch[];
  showCreases?: boolean;
  colour?: string;
  selected?: readonly number[];
  onSelect?: (id: number) => void;
  boundaries?: BoundaryDimensions;
}) {
  const pattern = useId();
  const grass = useId();
  const modules = useMemo(() => savedModules ?? createTeamModules(teamId), [savedModules, teamId]);
  const plan = useMemo(() => createStadiumPlan(getStadiumDefinition(teamId), modules), [teamId, modules]);
  const width = PITCH_WIDTH * plan.scale;
  const length = PITCH_LENGTH * plan.scale;
  const gap = showCreases ? width * 0.12 : 0;
  const squareWidth = pitches.length * width + Math.max(0, pitches.length - 1) * gap;
  const top = 200 - length / 2;
  const creaseInset = 1.22 * plan.scale;
  const definition = getStadiumDefinition(teamId);
  const straightEdge = teamId === "KKR" ? 74 * plan.scale : footprintPoint(definition, 40.2, 0)[2] * plan.scale;
  const squareEdge = teamId === "KKR" ? 68 * plan.scale : footprintPoint(definition, 40.2, Math.PI / 2)[0] * plan.scale;

  return (
    <svg viewBox="0 0 400 400" className="h-full w-full" role={onSelect ? undefined : "img"}
      aria-label={`Stadium plan with ${pitches.length} pitch strips. ${pitches.map(pitch => `${pitch.name} (${pitch.type})`).join(", ")}`}>
      <defs>
        <radialGradient id={grass}>
          <stop stopColor="#4b8f5c" />
          <stop offset="1" stopColor="#2d6345" />
        </radialGradient>
        <pattern id={pattern} width="26" height="26" patternUnits="userSpaceOnUse" patternTransform="rotate(32)">
          <rect width="13" height="26" fill="#c9edb9" opacity=".11" />
        </pattern>
      </defs>
      {modules.map((module, index) => (
        <g key={module.id}>
          <path d={plan.section(index)} role={onSelect ? "button" : undefined} tabIndex={onSelect ? 0 : undefined}
            aria-label={onSelect ? `${module.standName}, section ${index + 1}` : undefined}
            aria-pressed={onSelect ? Boolean(selected?.includes(module.id)) : undefined}
            fill={module.empty ? "#343c38" : selected?.includes(module.id) ? "#dba64d" : `color-mix(in srgb, ${colour} 46%, #82928a)`}
            stroke="#c6d8ca" strokeOpacity=".6" strokeWidth="1"
            className={onSelect ? "cursor-pointer hover:brightness-125" : undefined}
            onClick={onSelect ? () => onSelect(module.id) : undefined}
            onKeyDown={onSelect ? event => {
              if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                onSelect(module.id);
              }
            } : undefined} />
          {!module.empty && <path d={plan.detail(index, 142)} fill="none" stroke="#e9f4e9" strokeOpacity=".32" pointerEvents="none" />}
        </g>
      ))}
      <path d={plan.field} fill={`url(#${grass})`} stroke="#a7cba6" strokeWidth="1" />
      <path d={plan.field} fill={`url(#${pattern})`} />
      <path d={plan.boundary} fill="none" stroke="#e3efd8" strokeWidth="1.4" />
      <circle cx="200" cy="200" r="34" fill="none" stroke="#d5e9ce" strokeOpacity=".65" strokeWidth=".8" strokeDasharray="2 3" />
      {boundaries && <g pointerEvents="none" fill="none" stroke="#fff9dc" strokeWidth="1.3" strokeDasharray="4 3">
        <path d={`M 200 200 V ${200 - straightEdge} M 200 200 H ${200 + squareEdge}`} />
        <path d={`M 196 ${200 - straightEdge} h 8 M ${200 + squareEdge} 196 v 8`} strokeDasharray="none" />
        <g fill="#fff9dc" stroke="#18372a" strokeWidth="3" paintOrder="stroke" fontSize="10" fontWeight="700" fontFamily="sans-serif">
          <text x="205" y={200 - straightEdge / 2} strokeDasharray="none">{boundaries.straightMetres}m</text>
          <text x={200 + squareEdge / 2} y="194" textAnchor="middle" strokeDasharray="none">{boundaries.wideMetres}m</text>
        </g>
      </g>}
      {pitches.map((pitch, index) => {
        const x = 200 - squareWidth / 2 + index * (width + gap);
        const [, tint] = getPitchSurfaceStyle(pitch.type);
        return (
          <g key={pitch.id}>
            <rect x={x} y={top} width={width} height={length} fill={tint}
              stroke={showCreases ? "#e0cfac" : "#655434"} strokeWidth=".4" />
            {showCreases && <path d={`M ${x + width * 0.15} ${top + creaseInset} h ${width * 0.7} M ${x + width * 0.15} ${top + length - creaseInset} h ${width * 0.7}`}
              fill="none" stroke="#fff4db" strokeWidth=".45" />}
          </g>
        );
      })}
    </svg>
  );
}
