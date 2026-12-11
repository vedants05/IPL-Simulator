"use client";

import WorldMap from "@svg-maps/world";

const TEAM_GEOGRAPHY: Record<string, { locations?: string[]; marker?: [number, number] }> = {
  IND: { locations: ["in"] },
  AUS: { locations: ["au"] },
  ENG: { marker: [470, 290] },
  SA: { locations: ["za"] },
  NZ: { locations: ["nz"] },
  WI: { locations: ["ag", "bb", "dm", "gd", "gy", "jm", "kn", "lc", "tt", "vc"], marker: [305, 423] },
  SL: { locations: ["lk"], marker: [701, 440] },
  PAK: { locations: ["pk"] },
  BAN: { locations: ["bd"], marker: [728, 389] },
  AFG: { locations: ["af"] },
  ZIM: { locations: ["zw"] },
  IRE: { locations: ["ie"], marker: [450, 282] },
  SCO: { marker: [464, 268] },
  NED: { locations: ["nl"], marker: [491, 282] },
  NEP: { locations: ["np"], marker: [711, 377] },
  USA: { locations: ["us"] },
  CAN: { locations: ["ca"] },
  NAM: { locations: ["na"] },
  UAE: { locations: ["ae"], marker: [626, 383] },
  OMA: { locations: ["om"], marker: [638, 398] },
  PNG: { locations: ["pg"] },
  UGA: { locations: ["ug"], marker: [573, 460] },
  KEN: { locations: ["ke"] },
  HKG: { locations: ["hk"], marker: [795, 398] },
  MAS: { locations: ["my"] },
  ITA: { locations: ["it"] },
  JER: { locations: ["je"], marker: [469, 305] },
};

const locations: { id: string; path: string }[] = WorldMap.locations;
const worldLocations = new Map(locations.map(location => [location.id, location]));

export default function InternationalTeamMap({ teams, selectedId, select }: {
  teams: readonly { id: string; name: string }[];
  selectedId: string | null;
  select: (id: string) => void;
}) {
  const selectableLocations = new Set(teams.flatMap(({ id }) => TEAM_GEOGRAPHY[id]?.locations ?? []));

  return (
    <svg viewBox={WorldMap.viewBox} preserveAspectRatio="xMidYMid meet" role="group" aria-label="Select a national team on the world map"
      className="h-full min-h-0 w-full">
      <g fill="var(--text-secondary)" fillOpacity={0.2} stroke="var(--surface)" strokeWidth={0.6} aria-hidden="true">
        {locations.filter(location => !selectableLocations.has(location.id)).map(location => (
          <path key={location.id} d={location.path} vectorEffect="non-scaling-stroke" />
        ))}
      </g>
      {teams.map(({ id, name }) => {
        const geography = TEAM_GEOGRAPHY[id];
        if (!geography) return null;
        const selected = id === selectedId;
        const marker = geography.marker;
        return (
          <g key={id} role="button" tabIndex={0} aria-label={name} aria-pressed={selected}
            className={`group cursor-pointer outline-none ${selected ? "text-accent" : "text-text-primary hover:text-accent focus-visible:text-accent"}`}
            onClick={() => select(id)}
            onKeyDown={event => {
              if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                select(id);
              }
            }}>
            <title>{name}</title>
            {geography.locations?.map(locationId => (
              <path key={locationId} d={worldLocations.get(locationId)?.path} fill="currentColor" stroke={selected ? "var(--ink)" : "var(--surface)"}
                strokeWidth={selected ? 1.15 : 0.65} vectorEffect="non-scaling-stroke" className="group-focus-visible:stroke-[var(--ink)]" />
            ))}
            {marker && (
              <>
                <circle cx={marker[0]} cy={marker[1]} r={8} fill="transparent" />
                <circle cx={marker[0]} cy={marker[1]} r={4.5} fill="currentColor" stroke="var(--surface)" strokeWidth={1.15} vectorEffect="non-scaling-stroke" />
              </>
            )}
          </g>
        );
      })}
    </svg>
  );
}
