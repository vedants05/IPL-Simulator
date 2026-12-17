"use client";

import IndiaMap from "@svg-maps/india";
import { ChevronLeft, ChevronRight, MapPin, Shield, TrainFront } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { formatDisplayDate } from "@/lib/logic/displayDate";
import { SMAT_TEAMS, type SmatFixture, type SmatSeason, type SmatSquadPlayer } from "@/lib/logic/smat";
import type { InternationalCareerState } from "@/lib/logic/international";
import { createSmatInternationalPlan } from "@/lib/logic/smatInternationalAvailability";

import { smatRegionalTeams as regionalTeams } from "@/lib/data/smatRegions";

const markerPositions = [
  { region: "ch", x: 180, y: 161, label: "CHD" },
  { region: "dl", x: 188, y: 205, label: "DEL" },
  { region: "ga", x: 115, y: 504, label: "GOA" },
  { region: "py", x: 244, y: 610, label: "PON" },
];

// Positions near the area centroid of each main shape, with room for the label.
const stateLabels = [
  ["ADP", 231, 508], ["ARP", 558, 216], ["ASM", 521, 262],
  ["BIH", 364, 281], ["CTG", 283, 378], ["GUJ", 71, 348],
  ["HAR", 170, 192], ["HIM", 189, 131], ["JAK", 170, 62],
  ["JHA", 353, 328], ["KAR", 162, 523], ["MDP", 211, 330],
  ["MAH", 165, 422], ["ODI", 340, 397], ["PUN", 151, 156],
  ["RAJ", 119, 259], ["TNP", 214, 605], ["TEL", 227, 459],
  ["UTP", 258, 251], ["UTK", 231, 173], ["WBE", 408, 334],
] as const;

const teamShortcuts = [
  { id: "RAILWAYS", icon: TrainFront, badge: "bg-sky-800" },
  { id: "SERVICES", icon: Shield, badge: "bg-green-800" },
];

const regionalTeamButtons = [
  { id: "BARODA", region: "gj", x: -77, y: 345 },
  { id: "SAURASHTRA", region: "gj", x: -77, y: 375 },
  { id: "MUMBAI", region: "mh", x: 15, y: 422 },
  { id: "VIDARBHA", region: "mh", x: 15, y: 452 },
];

const teamById = new Map(SMAT_TEAMS.map(team => [team.id, team]));
const regionByTeam = new Map(Object.entries(regionalTeams).flatMap(([region, ids]) =>
  ids.map(id => [id, region] as const),
));
const rosterRowHeight = 28;

function teamStanding(season: SmatSeason, teamId: string) {
  for (const group of ["Plate", "A", "B", "C", "D"]) {
    const table = season.tables[group] ?? [];
    const rank = table.findIndex(row => row.teamId === teamId);
    if (rank >= 0) {
      return { group, label: group === "Plate" ? "Plate Division" : `Elite Group ${group}`, rank: rank + 1, row: table[rank] };
    }
  }
  return null;
}

function SquadRegionMap({ activeRegion, selectedTeam, previewRegion, onPreview, onSelect }: {
  activeRegion?: string;
  selectedTeam: string;
  previewRegion: string | null;
  onPreview: (region: string | null) => void;
  onSelect: (team: string) => void;
}) {
  const map = IndiaMap as { locations: { id: string; name: string; path: string }[] };
  const locations = map.locations.filter(location => location.id !== "an");
  const outlines = [previewRegion !== activeRegion ? previewRegion : null, activeRegion].map(
    id => locations.find(location => location.id === id),
  );
  function regionControls(region: string, label: string, team = regionalTeams[region][0]) {
    return {
      role: "button",
      tabIndex: 0,
      "aria-label": label,
      "aria-pressed": selectedTeam === team,
      onPointerEnter: () => onPreview(region),
      onPointerLeave: () => onPreview(null),
      onFocus: () => onPreview(region),
      onBlur: () => onPreview(null),
      onClick: () => onSelect(team),
      onKeyDown: (event: React.KeyboardEvent<SVGElement>) => {
        if (event.key !== "Enter" && event.key !== " ") return;
        event.preventDefault();
        onSelect(team);
      },
    };
  }

  return (
    <svg viewBox="-85 0 697 696" role="group" aria-label="Select an Indian state or territory" className="h-full min-h-0 w-full overflow-visible">
      {locations.map(location => {
        const ids = regionalTeams[location.id];
        const selected = activeRegion === location.id;
        const hasMarker = markerPositions.some(marker => marker.region === location.id);
        return (
          <path
            key={location.id}
            d={location.path}
            {...(ids && !hasMarker ? regionControls(location.id, location.name) : { "aria-hidden": true })}
            fill={selected ? "color-mix(in srgb, var(--ink) 60%, var(--accent))" : "var(--ink)"}
            stroke="var(--surface)"
            strokeWidth={1.1}
            vectorEffect="non-scaling-stroke"
            className={ids && !hasMarker ? "cursor-pointer focus:outline-none" : "pointer-events-none"}
          />
        );
      })}
      {/* Paint complete outlines after the map so shared edges stay visible. */}
      {outlines.map(location => location && (
        <path
          key={location.id}
          d={location.path}
          aria-hidden="true"
          pointerEvents="none"
          fill="none"
          stroke="var(--accent)"
          strokeWidth={2.6}
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
        />
      ))}
      <g aria-hidden="true" className="pointer-events-none fill-[var(--surface)] font-space-mono text-[14px] font-bold">
        {stateLabels.map(([label, x, y]) => (
          <text key={label} x={x} y={y} textAnchor="middle" dominantBaseline="central">{label}</text>
        ))}
      </g>
      {markerPositions.map(({ region, x, y, label }) => (
        <g key={region} {...regionControls(region, teamById.get(regionalTeams[region][0])!.name)} className="group cursor-pointer focus:outline-none">
          <circle cx={x} cy={y} r={18} fill="transparent" />
          <circle cx={x} cy={y} r={7} fill={activeRegion === region ? "color-mix(in srgb, var(--accent) 75%, var(--surface))" : "var(--ink)"} stroke={activeRegion === region ? "var(--accent)" : "var(--surface)"} strokeWidth={activeRegion === region ? 3 : 2} className="group-hover:stroke-[var(--accent)] group-focus-visible:stroke-[var(--accent)] group-focus-visible:[stroke-width:4]" />
          <text x={x + 11} y={y + 4} className="pointer-events-none fill-[var(--ink)] stroke-[var(--base-bg)] [paint-order:stroke] [stroke-width:3px] font-space-mono text-[13px] font-bold">{label}</text>
        </g>
      ))}
      {regionalTeamButtons.map(({ id, region, x, y }) => {
        const name = teamById.get(id)!.name;
        const selected = selectedTeam === id;
        return (
          <g key={id} {...regionControls(region, name, id)} transform={`translate(${x} ${y})`} className="group cursor-pointer focus:outline-none">
            <rect width={79} height={24} rx={4} fill={selected ? "var(--accent)" : "var(--surface)"} stroke={selected ? "var(--accent)" : "var(--ink)"} vectorEffect="non-scaling-stroke" className="group-hover:stroke-[var(--accent)] group-focus-visible:stroke-[var(--accent)] group-focus-visible:[stroke-width:2]" />
            <text x={39.5} y={12} textAnchor="middle" dominantBaseline="central" fill={selected ? "var(--on-accent)" : "var(--ink)"} className="pointer-events-none font-space-mono text-[11px] font-bold">{name}</text>
          </g>
        );
      })}
    </svg>
  );
}

function SquadMatches({ fixtures, teamId, onOpenMatch }: {
  fixtures: SmatFixture[];
  teamId: string;
  onOpenMatch: (match: SmatFixture) => void;
}) {
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(7);
  const rows = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!rows.current) return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry.contentRect.height > 0) setPageSize(Math.max(1, Math.floor(entry.contentRect.height / 32)));
    });
    observer.observe(rows.current);
    return () => observer.disconnect();
  }, []);

  const matches = fixtures.filter(match => match.teamA === teamId || match.teamB === teamId).sort((a, b) => (
    Number(a.played) - Number(b.played) || (a.played ? b.date.localeCompare(a.date) : a.date.localeCompare(b.date))
  ));
  const pages = Math.max(1, Math.ceil(matches.length / pageSize));
  const visiblePage = Math.min(page, pages - 1);

  return (
    <section className="flex min-h-0 min-w-0 shrink basis-[253px] flex-col" aria-label="Squad fixtures and results">
      <div className="flex h-7 shrink-0 items-center justify-between gap-1 border-b border-border px-1">
        <h5 className="font-anton text-[12px] uppercase">Fixtures &amp; Results</h5>
        {pages > 1 && (
          <div className="flex items-center gap-1">
            <button type="button" aria-label="Previous match page" disabled={visiblePage === 0} onClick={() => setPage(visiblePage - 1)} className="rounded border border-border p-0.5 disabled:opacity-40"><ChevronLeft size={10} /></button>
            <span className="font-space-mono text-[9px]">{visiblePage + 1}/{pages}</span>
            <button type="button" aria-label="Next match page" disabled={visiblePage + 1 >= pages} onClick={() => setPage(visiblePage + 1)} className="rounded border border-border p-0.5 disabled:opacity-40"><ChevronRight size={10} /></button>
          </div>
        )}
      </div>
      <div ref={rows} className="min-h-0 flex-1 overflow-hidden">
        {matches.slice(visiblePage * pageSize, (visiblePage + 1) * pageSize).map(match => {
          const isTeamA = match.teamA === teamId;
          const opponent = teamById.get(isTeamA ? match.teamB : match.teamA)?.name ?? (isTeamA ? match.teamB : match.teamA);
          const teamScore = isTeamA ? match.scoreA : match.scoreB;
          const opponentScore = isTeamA ? match.scoreB : match.scoreA;
          const stage = match.stage === "final" ? "Elite Final" : match.stage === "plate-final" ? "Plate Final" : match.stage === "super-league" ? `Super League ${match.group.slice(1)}` : match.group === "Plate" ? "Plate League" : `Elite Group ${match.group}`;
          const outcome = !match.played ? "Scheduled" : !match.winner ? "No result" : match.winner === teamId ? "Won" : "Lost";
          return (
            <button key={match.id} type="button" disabled={!match.played} onClick={() => onOpenMatch(match)} className="grid h-8 w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-1 border-b border-border px-1 text-left enabled:hover:bg-accent/10" title={match.played ? "Open scorecard" : undefined}>
              <span className="min-w-0">
                <span className="block truncate text-[11px] font-semibold leading-tight">vs {opponent}</span>
                <span className="block truncate text-[9px] leading-tight text-text-secondary">{formatDisplayDate(match.date)} · {stage}</span>
              </span>
              <span className="text-right font-space-mono text-[9px] leading-tight">
                <span className={`block font-bold ${outcome === "Won" ? "text-success" : outcome === "Lost" ? "text-danger" : "text-text-secondary"}`}>{outcome}</span>
                {teamScore && opponentScore && <span className="block">{teamScore.runs}/{teamScore.wickets} · {opponentScore.runs}/{opponentScore.wickets}</span>}
              </span>
            </button>
          );
        })}
        {!matches.length && <p className="px-1 py-2 text-xs text-text-secondary">No fixtures scheduled.</p>}
      </div>
    </section>
  );
}

function squadQualification(season: SmatSeason, teamId: string, standing: ReturnType<typeof teamStanding>) {
  if (!standing) return "Group draw pending.";

  const isPlate = standing.group === "Plate";
  const groupStage = isPlate ? "plate-group" : "elite-group";
  const groupFinished = !season.fixtures.some(match =>
    match.stage === groupStage && match.group === standing.group && !match.played,
  );
  const teamFixtures = season.fixtures.filter(match => match.teamA === teamId || match.teamB === teamId);
  const final = teamFixtures.find(match => match.stage === (isPlate ? "plate-final" : "final"));
  if (final?.winner) {
    const result = final.winner === teamId ? "Champions" : "Runners-up";
    return isPlate ? `Plate ${result.toLowerCase()} · Promoted to Elite` : `Elite ${result.toLowerCase()}`;
  }
  if (final) return isPlate ? "Qualified for the Plate final · Earned promotion" : "Qualified for the Elite final";

  const superLeague = teamFixtures.filter(match => match.stage === "super-league");
  if (superLeague.length) {
    const table = season.tables[superLeague[0].group] ?? [];
    const rank = table.findIndex(row => row.teamId === teamId) + 1;
    const finished = !season.fixtures.some(match => match.stage === "super-league" && match.group === superLeague[0].group && !match.played);
    return finished && rank > 1
      ? `Finished #${rank} in Super League ${superLeague[0].group.slice(1)} · Group winner advances`
      : "Qualified for the Super League · Group winner advances";
  }

  const cutoff = isPlate ? "Top two reach the Plate final" : "Top two advance";
  const position = groupFinished ? `Finished #${standing.rank} in ${standing.label}` : `${standing.label} · Currently #${standing.rank}`;
  return `${position} · ${cutoff}`;
}

function SquadTournamentSnapshot({ season, teamId, squad, standing, onOpenPlayer }: {
  season: SmatSeason;
  teamId: string;
  squad: SmatSquadPlayer[];
  standing: ReturnType<typeof teamStanding>;
  onOpenPlayer: (player: SmatSquadPlayer) => void;
}) {
  return (
    <section className="flex min-w-0 grow shrink-0 flex-col border-t border-border px-1 pt-2" aria-label="Squad tournament snapshot">
      <h5 className="font-anton text-[12px] uppercase">Tournament Snapshot</h5>
      <div className="mt-1.5 border-b border-border pb-1.5">
        <h6 className="font-space-mono text-[9px] font-bold uppercase text-accent">Qualification</h6>
        <p className="text-[11px] font-semibold leading-tight">{squadQualification(season, teamId, standing)}</p>
      </div>
      <div className="mt-1.5 grid grow grid-cols-2 gap-3" aria-label="Team leaders">
        {([{ label: "Most runs", stat: "runs" }, { label: "Most wickets", stat: "wickets" }] as const).map(({ label, stat }) => {
          const leaders = squad.map(player => ({ player, total: season.playerStats[player.id]?.[stat] ?? 0 }))
            .filter(entry => entry.total > 0)
            .sort((a, b) => b.total - a.total || a.player.name.localeCompare(b.player.name))
            .slice(0, 2);
          return (
            <div key={stat} className="flex min-w-0 flex-col">
              <h6 className="font-space-mono text-[9px] font-bold uppercase text-accent">{label}</h6>
              {leaders.map(({ player, total }) => (
                <button key={player.id} type="button" onClick={() => onOpenPlayer(player)} className="flex w-full flex-1 items-center justify-between gap-1 border-b border-border py-1 text-left text-[11px] leading-tight hover:bg-accent/10 focus-visible:bg-accent/10">
                  <span className="truncate" title={player.name}>{player.name}</span>
                  <strong className="shrink-0 font-space-mono">{total}</strong>
                </button>
              ))}
              {!leaders.length && <p className="flex flex-1 items-center border-b border-border py-1 text-[10px] text-text-secondary">No {stat} recorded yet.</p>}
            </div>
          );
        })}
      </div>
    </section>
  );
}

export default function SmatSquads({ season, international, currentDate, onOpenPlayer, onOpenMatch }: {
  season: SmatSeason;
  international?: InternationalCareerState | null;
  currentDate: string;
  onOpenPlayer: (player: SmatSquadPlayer) => void;
  onOpenMatch: (match: SmatFixture) => void;
}) {
  const [selectedId, setSelectedId] = useState("ANDHRA");
  const [previewRegion, setPreviewRegion] = useState<string | null>(null);
  const [mobileView, setMobileView] = useState<"map" | "squad" | "matches">("map");
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(4);
  const rosterBody = useRef<HTMLDivElement>(null);
  const availabilityDialog = useRef<HTMLDialogElement>(null);
  const [availabilityPlayer, setAvailabilityPlayer] = useState<SmatSquadPlayer | null>(null);
  const plan = useMemo(() => createSmatInternationalPlan(international, season), [international, season]);
  useEffect(() => {
    if (availabilityPlayer && !availabilityDialog.current?.open) availabilityDialog.current?.showModal();
  }, [availabilityPlayer]);

  useEffect(() => {
    const body = rosterBody.current;
    if (!body) return;
    const observer = new ResizeObserver(([entry]) => {
      const { height } = entry.contentRect;
      if (height > 0) setPageSize(Math.max(1, Math.floor(height / rosterRowHeight)));
    });
    observer.observe(body);
    return () => observer.disconnect();
  }, []);

  const team = teamById.get(selectedId)!;
  const region = regionByTeam.get(selectedId);
  const squad = season.squads[selectedId] ?? [];
  const teamFixtures = useMemo(() => season.fixtures.filter(match => match.teamA === selectedId || match.teamB === selectedId)
    .sort((a, b) => a.date.localeCompare(b.date)), [season.fixtures, selectedId]);
  const availabilityId = availabilityPlayer?.fullPlayerId;
  const releasedFixtures = availabilityId ? teamFixtures.filter(match => plan.releaseDays.get(availabilityId)?.has(match.date)) : [];
  const internationalCommitments = availabilityId ? plan.dutyForPlayer(availabilityId) : [];
  const previewIds = previewRegion ? regionalTeams[previewRegion] ?? [] : [];
  const standing = teamStanding(season, selectedId);
  const roleMix = [
    { label: "Batters", count: squad.filter(p => p.role === "Batsman").length, color: "bg-accent" },
    { label: "Keepers", count: squad.filter(p => p.role === "WK-Batsman").length, color: "bg-sky-600" },
    { label: "All-rounders", count: squad.filter(p => p.role === "All-Rounder").length, color: "bg-emerald-600" },
    { label: "Pace", count: squad.filter(p => p.role === "Pace Bowler").length, color: "bg-orange-600" },
    { label: "Spin", count: squad.filter(p => p.role === "Spin Bowler").length, color: "bg-violet-600" },
  ];
  const pages = Math.max(1, Math.ceil(squad.length / pageSize));
  const visiblePage = Math.min(page, pages - 1);

  function selectTeam(id: string) {
    setSelectedId(id);
    setPage(0);
    setPreviewRegion(null);
    setMobileView("squad");
  }

  return (
    <section className="mx-auto flex h-full min-h-0 max-w-[1500px] flex-col gap-2 overflow-hidden" aria-label="SMAT squads">
      <div className="flex shrink-0 gap-1 md:hidden" aria-label="Squads view">
        {(["map", "squad", "matches"] as const).map(view => (
          <button key={view} type="button" aria-pressed={mobileView === view} onClick={() => setMobileView(view)} className="rounded border border-border px-3 py-1 text-xs capitalize aria-pressed:border-accent aria-pressed:bg-accent/10">{view}</button>
        ))}
      </div>
      <div className="grid min-h-0 flex-1 gap-3 md:grid-cols-[minmax(0,0.85fr)_minmax(0,1fr)]">
        <section className={`${mobileView === "map" ? "flex" : "hidden"} min-h-0 min-w-0 flex-col gap-1 px-1 md:flex`}>
          <div className="relative min-h-0 flex-1">
            <SquadRegionMap activeRegion={region} selectedTeam={selectedId} previewRegion={previewRegion} onPreview={setPreviewRegion} onSelect={selectTeam} />
            <div className="absolute right-1 top-1 flex gap-1.5 sm:gap-2">
              {teamShortcuts.map(({ id, icon: Icon, badge }) => (
                <button key={id} type="button" onClick={() => selectTeam(id)} aria-pressed={id === selectedId} className="flex items-center gap-1.5 rounded-md border border-border bg-surface p-1 pr-2 text-left font-space-mono text-[9px] font-bold uppercase tracking-wide hover:border-accent focus-visible:outline-accent aria-pressed:border-accent aria-pressed:bg-accent/10">
                  <span className={`grid size-5 shrink-0 place-items-center rounded-sm text-white ${badge}`}><Icon size={13} aria-hidden="true" /></span>
                  <span>{teamById.get(id)?.name}</span>
                </button>
              ))}
            </div>
          </div>
          <div aria-live="polite" className="grid h-9 shrink-0 grid-cols-3 items-center gap-x-2 overflow-hidden px-1 text-[10px] leading-tight">
            {previewIds.length ? previewIds.map(id => {
              const info = teamStanding(season, id);
              return (
                <div key={id} className={previewIds.length === 1 ? "col-span-3 min-w-0" : "min-w-0"}>
                  <strong className="block truncate text-text-primary">{teamById.get(id)?.name}</strong>
                  <span className="block truncate text-text-secondary" title={info ? `${info.label} · #${info.rank} · ${info.row.points} pts · ${season.squads[id]?.length ?? 0} players` : undefined}>{info ? `${info.label} · #${info.rank} · ${info.row.points} pts` : "Group draw pending"} · {season.squads[id]?.length ?? 0} players</span>
                </div>
              );
            }) : <p className="col-span-3 flex items-center gap-1.5 text-text-secondary"><MapPin size={13} aria-hidden="true" />Select a region to view its squad.</p>}
          </div>
        </section>
        <section className={`${mobileView !== "map" ? "flex" : "hidden"} min-h-0 min-w-0 flex-col overflow-hidden px-2 md:flex`} aria-label={`${team.name} squad`}>
          <div className="shrink-0 border-b border-border pb-2">
            <div className="flex flex-wrap items-end justify-between gap-x-3 gap-y-1">
              <div>
                <h4 className="font-anton text-[24px] uppercase leading-tight">{team.name}</h4>
                <div className="flex items-center gap-2">
                  <p className="text-[11px] text-text-secondary">{standing ? `${standing.label} · #${standing.rank}` : "Group draw pending"} · {squad.length} players</p>
                  {pages > 1 && (
                    <div className={`${mobileView === "matches" ? "hidden" : "inline-flex"} shrink-0 items-center gap-1 md:inline-flex`} aria-label="Squad navigation">
                      <button type="button" aria-label="Previous squad page" disabled={visiblePage === 0} onClick={() => setPage(visiblePage - 1)} className="rounded border border-border p-0.5 disabled:opacity-40"><ChevronLeft size={10} /></button>
                      <button type="button" aria-label="Next squad page" disabled={visiblePage + 1 >= pages} onClick={() => setPage(visiblePage + 1)} className="rounded border border-border p-0.5 disabled:opacity-40"><ChevronRight size={10} /></button>
                    </div>
                  )}
                </div>
              </div>
              {standing && (
                <dl className="flex gap-3 text-right font-space-mono">
                  {[
                    ["Played", standing.row.played],
                    ["W–L", `${standing.row.won}–${standing.row.lost}`],
                    ["Points", standing.row.points],
                    ["NRR", `${standing.row.nrr > 0 ? "+" : ""}${standing.row.nrr.toFixed(3)}`],
                  ].map(([label, value]) => (
                    <div key={label}>
                      <dt className="text-[8px] uppercase text-text-secondary">{label}</dt>
                      <dd className="font-anton text-base leading-tight">{value}</dd>
                    </div>
                  ))}
                </dl>
              )}
            </div>
            {squad.length > 0 && (
              <div className="mt-2">
                <div className="flex h-1.5 overflow-hidden rounded-full" aria-hidden="true">
                  {roleMix.map(role => <span key={role.label} className={role.color} style={{ flexGrow: role.count }} />)}
                </div>
                <ul className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-[9px] text-text-secondary" aria-label="Squad composition">
                  {roleMix.map(role => (
                    <li key={role.label} className="flex items-center gap-1"><span className={`size-1.5 rounded-full ${role.color}`} aria-hidden="true" />{role.count} {role.label}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
          <div className="grid min-h-0 flex-1 grid-rows-[minmax(0,1fr)] gap-x-2 md:grid-cols-2">
            <div ref={rosterBody} className={`${mobileView === "matches" ? "hidden" : "block"} w-full min-h-0 max-w-sm overflow-hidden md:block`}>
              <div className="grid h-full auto-rows-fr grid-cols-1">
                {squad.slice(visiblePage * pageSize, (visiblePage + 1) * pageSize).map(player => {
                  const stats = season.playerStats[player.id];
                  const showBatting = player.batting > 50 || player.role === "Batsman" || player.role === "WK-Batsman" || player.role === "All-Rounder";
                  const showBowling = player.bowling > 50 || player.role === "Pace Bowler" || player.role === "Spin Bowler" || player.role === "All-Rounder";
                  const id = player.fullPlayerId;
                  const release = id ? plan.releaseDays.get(id) : undefined;
                  const onDuty = id ? plan.onDuty(id, currentDate) : false;
                  const hasDuty = id ? teamFixtures.some(match => plan.onDuty(id, match.date)) : false;
                  const remainingRelease = release && Array.from(release).some(date => date >= currentDate);
                  const status = onDuty ? "On India duty" : remainingRelease ? "SMAT release" : release?.size ? "Release ended" : release ? "Not released" : hasDuty ? "India duty dates" : undefined;
                  return (
                    <div key={player.id} className="grid min-h-0 min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-1 border-b border-border px-1 text-left">
                      <div className="min-w-0">
                        <div className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5">
                          <button type="button" onClick={() => onOpenPlayer(player)} className="truncate text-left text-[11px] font-semibold leading-none hover:underline">{player.name}</button>
                          {status && <button type="button" onClick={() => setAvailabilityPlayer(player)} className="rounded-sm bg-accent/10 px-1 py-0.5 text-[8px] font-semibold leading-none text-accent hover:underline" aria-label={`${player.name} · ${status} · View fixture availability`}>{status}</button>}
                        </div>
                        <span className="mt-0.5 block truncate text-[9px] leading-none text-text-secondary">{player.role} · Age {player.age}</span>
                      </div>
                      <span className="text-right font-space-mono text-[9px] leading-tight">
                        <span className="block">
                          {showBatting && `BAT ${player.batting}`}
                          {showBatting && showBowling && " · "}
                          {showBowling && `BOWL ${player.bowling}`}
                        </span>
                        <span className="block text-text-secondary">{stats?.runs ?? 0} R · {stats?.wickets ?? 0} W</span>
                      </span>
                    </div>
                  );
                })}
                {!squad.length && <p className="p-2 text-xs text-text-secondary">Squad pending.</p>}
              </div>
            </div>
            <div className={`${mobileView === "matches" ? "flex" : "hidden"} min-h-0 min-w-0 flex-col gap-2 md:flex`}>
              <SquadMatches key={selectedId} fixtures={season.fixtures} teamId={selectedId} onOpenMatch={onOpenMatch} />
              <SquadTournamentSnapshot season={season} teamId={selectedId} squad={squad} standing={standing} onOpenPlayer={onOpenPlayer} />
            </div>
          </div>
        </section>
      </div>
      <dialog ref={availabilityDialog} onClose={() => setAvailabilityPlayer(null)}
        aria-labelledby="smat-availability-title"
        className="m-auto max-h-[85vh] w-[min(28rem,calc(100%-2rem))] overflow-y-auto rounded-xl border border-border bg-surface p-4 text-text-primary backdrop:bg-black/60">
        <div className="flex items-center justify-between gap-3">
          <h3 id="smat-availability-title" className="font-anton text-xl uppercase">{availabilityPlayer?.name} availability</h3>
          <form method="dialog"><button type="submit" className="rounded border border-border px-2 py-1 text-xs">Close</button></form>
        </div>
        {availabilityId && <>
          {internationalCommitments.length > 0 && <>
            <h4 className="mt-3 text-xs font-bold uppercase">India series</h4>
            <ul className="divide-y divide-border">
              {internationalCommitments.map(({ title, start, returnsOn, confirmed }) => (
                <li key={`${title}:${start}`} className="py-2 text-xs">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-2">
                    <strong>{title}</strong>
                    {!confirmed && <span className="text-text-secondary">Expected call-up</span>}
                  </div>
                  <div className="mt-1 flex flex-wrap gap-x-4 text-text-secondary">
                    <span>Leaves <time dateTime={start}>{formatDisplayDate(start)}</time></span>
                    <span>Available again <time dateTime={returnsOn}>{formatDisplayDate(returnsOn)}</time></span>
                  </div>
                </li>
              ))}
            </ul>
          </>}
          <h4 className="mt-3 text-xs font-bold uppercase">Released for SMAT</h4>
          {releasedFixtures.length ? <ul className="divide-y divide-border">
            {releasedFixtures.map(match => <li key={match.id} className="flex justify-between gap-2 py-2 text-xs">
              <span>{teamById.get(match.teamA === selectedId ? match.teamB : match.teamA)?.name}</span>
              <time dateTime={match.date}>{formatDisplayDate(match.date)}</time>
            </li>)}
          </ul> : <p className="mt-1 text-xs text-text-secondary">{plan.releaseDays.has(availabilityId) ? "No SMAT release this tournament." : "Available outside India duty, subject to fitness and selection."}</p>}
          {teamFixtures.some(match => plan.onDuty(availabilityId, match.date)) && <>
            <h4 className="mt-3 text-xs font-bold uppercase">Unavailable on India duty</h4>
            <ul className="divide-y divide-border">
              {teamFixtures.filter(match => plan.onDuty(availabilityId, match.date)).map(match => <li key={match.id} className="flex justify-between gap-2 py-2 text-xs">
                <span>{teamById.get(match.teamA === selectedId ? match.teamB : match.teamA)?.name}</span>
                <time dateTime={match.date}>{formatDisplayDate(match.date)}</time>
              </li>)}
            </ul>
          </>}
        </>}
      </dialog>
    </section>
  );
}
