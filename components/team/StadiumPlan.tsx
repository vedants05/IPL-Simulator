"use client";

import { useId, useMemo } from "react";
import { getStadiumDefinition } from "@/components/club/stadiums/definitions";
import { createTeamModules } from "@/components/club/stadiums/layouts";
import { createStadiumPlan } from "@/components/club/stadiums/planGeometry";
import { footprintPoint, PITCH_LENGTH, PITCH_WIDTH } from "@/components/club/stadiums/siteGeometry";
import { STAND_DESIGNS } from "@/components/club/stadiumVisualDesigns";
import type { ViewerModule } from "@/components/club/stadiums/types";
import { getPitchSurfaceStyle } from "@/components/club/pitchSurfacePalette";
import type { BoundaryDimensions, CuratorPitch } from "@/lib/data/pitchCurator";

export default function StadiumPlan({ teamId, savedModules, pitches, showCreases = false, colour, selected, onSelect, boundaries }: {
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
  const definition = getStadiumDefinition(teamId);
  const accent = colour ?? definition.fascia ?? "#778a80";
  const modules = useMemo(() => savedModules ?? createTeamModules(teamId), [savedModules, teamId]);
  const plan = useMemo(() => createStadiumPlan(definition, modules), [definition, modules]);
  const width = PITCH_WIDTH * plan.scale;
  const length = PITCH_LENGTH * plan.scale;
  const gap = showCreases ? width * 0.12 : 0;
  const squareWidth = pitches.length * width + Math.max(0, pitches.length - 1) * gap;
  const top = 200 - length / 2;
  const creaseInset = 1.22 * plan.scale;
  const straightEdge = definition.teamId === "KKR" ? 74 * plan.scale : Math.abs(footprintPoint(definition, 40.2, 0)[2]) * plan.scale;
  const squareEdge = definition.teamId === "KKR" ? 68 * plan.scale : Math.abs(footprintPoint(definition, 40.2, Math.PI / 2)[0]) * plan.scale;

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
      {modules.map((module, index) => {
        const isSelected = Boolean(selected?.includes(module.id));
        const isGrassBank = Boolean(module.grassBank || /grass|embankment|berm/i.test(module.standName));
        const design = STAND_DESIGNS[module.visualTemplateId ?? module.templateId] ?? STAND_DESIGNS["standard-two"];
        const tiers = Math.max(1, design?.tiers ?? 2);
        const seatPrimary = definition.seats[0] ?? accent;
        const seatSecondary = definition.seats[1] ?? seatPrimary;
        const roofBase = definition.roofColor ?? "#e7e6de";
        const isVictorianOrHeritage = design?.style === "heritage";
        const isMediaPod = module.templateId === "media" || design?.style === "media";
        const isGardenChalet = module.templateId === "garden-pavilion";
        const roofStart = module.roof === "None" || isGrassBank ? 1 : module.roof === "Partial canopy" ? 0.46 : 0.17;
        const roofFill = isVictorianOrHeritage
          ? "#a35241"
          : isGardenChalet
            ? "#8d6846"
            : isMediaPod
              ? "#eef4f8"
              : `color-mix(in srgb, ${roofBase} 86%, ${accent})`;

        return (
          <g key={module.id}
            className={onSelect ? "cursor-pointer hover:brightness-115" : undefined}
            onClick={onSelect ? () => onSelect(module.id) : undefined}>
            <title>{`${module.standName}${module.empty ? " (Open end / gate)" : isGrassBank ? " (Grass embankment)" : ` · ${tiers} tier${tiers > 1 ? "s" : ""} · ${module.roof}`}`}</title>
            {module.empty ? (
              <path d={plan.band(index, 0, 0.34)} fill={isSelected ? "#dba64d" : "#223229"} stroke="#4c6657" strokeOpacity=".45" strokeWidth=".8" />
            ) : isGrassBank ? (
              <>
                <path d={plan.band(index, 0, 0.86)} fill={isSelected ? "#dba64d" : "#3b7d4a"} stroke="#6ca875" strokeOpacity=".45" strokeWidth=".7" />
                <path d={plan.band(index, 0.86, 1)} fill="#9b8d74" opacity=".85" />
                <path d={plan.arcAt(index, 0.28)} fill="none" stroke="#7bc482" strokeOpacity=".45" strokeWidth=".8" />
                <path d={plan.arcAt(index, 0.56)} fill="none" stroke="#7bc482" strokeOpacity=".4" strokeWidth=".8" />
              </>
            ) : (
              <>
                {/* Lower / exposed seating bowl */}
                <path d={plan.section(index)}
                  fill={isSelected ? "#dba64d" : `color-mix(in srgb, ${seatPrimary} 62%, #4a5953)`}
                  stroke="#18261f" strokeOpacity=".55" strokeWidth=".7" />
                {tiers >= 2 && roofStart > 0.38 && (
                  <path d={plan.band(index, 0.38, Math.min(roofStart, 0.74))}
                    fill={isSelected ? "#e4b765" : `color-mix(in srgb, ${seatSecondary} 58%, #3f4d48)`} />
                )}
                {tiers >= 3 && roofStart > 0.7 && (
                  <path d={plan.band(index, 0.7, roofStart)}
                    fill={isSelected ? "#edd08e" : `color-mix(in srgb, ${definition.seats[2] ?? seatPrimary} 55%, #35423d)`} />
                )}
                {/* Exposed seating row / tier step lines */}
                {[0.24, 0.48, 0.72].filter(f => f < roofStart - 0.04).map(f => (
                  <path key={f} d={plan.arcAt(index, f)} fill="none" stroke="#f0f6ef" strokeOpacity=".34" strokeWidth=".65" pointerEvents="none" />
                ))}
                {/* Heritage Pavilion members' balcony or Media Pod glass strip */}
                {isVictorianOrHeritage && roofStart < 0.35 && (
                  <path d={plan.band(index, 0.14, 0.34)} fill="#dfd3bc" stroke="#8c2633" strokeOpacity=".45" strokeWidth=".6" pointerEvents="none" />
                )}
                {isMediaPod && (
                  <path d={plan.band(index, 0.1, 0.3)} fill="#1d3549" pointerEvents="none" />
                )}
                {/* Roof canopy */}
                {roofStart < 1 && (
                  <>
                    <path d={plan.band(index, isVictorianOrHeritage ? 0.34 : isMediaPod ? 0.28 : roofStart, 1)}
                      fill={isSelected ? `color-mix(in srgb, #dba64d 55%, ${roofFill})` : roofFill}
                      stroke="#223029" strokeOpacity=".45" strokeWidth=".75" pointerEvents="none" />
                    {/* Roof drip-line shadow */}
                    <path d={plan.arcAt(index, isVictorianOrHeritage ? 0.34 : isMediaPod ? 0.28 : roofStart)}
                      fill="none" stroke="#0d1712" strokeOpacity=".45" strokeWidth="1.1" pointerEvents="none" />
                    {/* Structural truss ribs for Cantilever & Landmark roofs */}
                    {(module.roof === "Cantilever" || module.roof === "Landmark roof") && (
                      <>
                        <path d={plan.rib(index, 0.33, roofStart, 0.98)} fill="none" stroke="#5b6862" strokeOpacity=".38" strokeWidth=".65" pointerEvents="none" />
                        <path d={plan.rib(index, 0.67, roofStart, 0.98)} fill="none" stroke="#5b6862" strokeOpacity=".38" strokeWidth=".65" pointerEvents="none" />
                      </>
                    )}
                    {module.roof === "Landmark roof" && (
                      <path d={plan.arcAt(index, (roofStart + 1) * 0.52)} fill="none" stroke="#ffffff" strokeOpacity=".55" strokeWidth=".8" pointerEvents="none" />
                    )}
                    {/* Outer fascia accent band */}
                    <path d={plan.arcAt(index, 0.96)} fill="none" stroke={accent} strokeOpacity=".75" strokeWidth="1.2" pointerEvents="none" />
                  </>
                )}
                {module.roof === "None" && (
                  <path d={plan.arcAt(index, 0.95)} fill="none" stroke={definition.concrete ?? "#c3bfb3"} strokeOpacity=".7" strokeWidth="1.2" pointerEvents="none" />
                )}
              </>
            )}
            {/* Interactive accessibility hit target */}
            {onSelect && (
              <path d={plan.section(index)} role="button" tabIndex={0}
                aria-label={`${module.standName}, section ${index + 1}`}
                aria-pressed={isSelected}
                fill="transparent"
                onKeyDown={event => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    onSelect(module.id);
                  }
                }} />
            )}
          </g>
        );
      })}
      {/* Floodlight masts */}
      {plan.masts.map((mast, idx) => {
        const deg = (Math.atan2(200 - mast.y, 200 - mast.x) * 180) / Math.PI;
        return (
          <g key={`mast-${idx}`} transform={`translate(${mast.x.toFixed(2)} ${mast.y.toFixed(2)}) rotate(${deg.toFixed(1)})`} pointerEvents="none">
            <circle r="3.1" fill="#23312b" stroke="#aebcb3" strokeWidth=".7" />
            <rect x="0.8" y="-3.8" width="2.1" height="7.6" rx=".7" fill="#fff6d6" stroke="#35463e" strokeWidth=".5" />
          </g>
        );
      })}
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
