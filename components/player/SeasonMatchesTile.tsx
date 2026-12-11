"use client";

import { useEffect, useMemo, useState } from "react";
import ExpandableProfileTile from "./ExpandableProfileTile";
import { useGameStore } from "@/lib/store/gameStore";
import { getIplAvailability, iplAvailabilityWindow, type AvailabilityPeriod } from "@/lib/logic/matchAvailability";
import type { Player, Team } from "@/lib/types";
import type { ProfileMatchInnings, ProfileModalMatch } from "@/components/player/PlayerProfileModal";
import { countBowlingDotBalls, loadMatchSimulations } from "@/lib/logic/matchSimulationStorage";
import { oversToBalls } from "@/lib/logic/seasonAwards";

interface SeasonMatchesTileProps {
  player: Player;
  teamId: string | null;
  season: number;
  fixtures?: ProfileModalMatch[];
  availabilityPeriods?: readonly AvailabilityPeriod[];
  teams: Record<string, Team>;
}

export function SeasonMatchesTile({ player, teamId, season, fixtures, teams, availabilityPeriods }: SeasonMatchesTileProps) {
  const [highlightPerformances, setHighlightPerformances] = useState(false);
  const careerPeriods = useGameStore(state => state.availabilityPeriods);
  const periods = availabilityPeriods ?? careerPeriods;
  const injuryHistory = useGameStore((state) => state.injuryHistory);
  const activeInjury = useGameStore((state) => state.activeInjuries[player.id]);
  const matches = useMemo(() => (fixtures ?? [])
    .filter((fixture) => fixture.teamA && fixture.teamB && teamId && (fixture.teamA === teamId || fixture.teamB === teamId)
      && (!fixture.date || Number(fixture.date.slice(0, 4)) === season))
    .sort((a, b) => (a.date ?? "").localeCompare(b.date ?? "") || (a.matchNumber ?? 0) - (b.matchNumber ?? 0)), [fixtures, season, teamId]);
  const injuries = useMemo(() => activeInjury ? [...injuryHistory, activeInjury] : injuryHistory,
    [activeInjury, injuryHistory]);
  const hasPlayed = matches.some((match) => {
    const lineup = match.simulation?.lineups?.[teamId ?? ""];
    return lineup?.startingXI?.includes(player.id) || lineup?.finalXI?.includes(player.id);
  });
  const hasBowled = matches.some((match) => (match.simulation?.innings
    ?? (match.scorecard ? [match.scorecard.inningsA, match.scorecard.inningsB] : []))
    .some((innings) => innings.bowling.some((entry) => entry.id === player.id && (entry.overs ?? 0) > 0)));
  const showBowling = player.role === "Pace Bowler" || player.role === "Spin Bowler" || player.role === "All-Rounder" || hasBowled;

  const seasonAvailability = getIplAvailability(player.id, season, undefined, periods);
  const wholeSeasonAbsence = seasonAvailability?.status === "confirmed" && !seasonAvailability.startsOn && !seasonAvailability.endsOn;
  const rows = useMemo(() => matches.map((match) => {
    const home = match.teamA === teamId;
    const opposition = teams[(home ? match.teamB : match.teamA) ?? ""];
    const lineup = match.simulation?.lineups?.[teamId ?? ""];
    const started = Boolean(lineup?.startingXI?.includes(player.id));
    const impactUsed = match.simulation?.impactDecisions?.some((decision) => decision.teamId === teamId && decision.used && decision.incomingPlayerId === player.id);
    const impactUnused = !started && !impactUsed && Boolean(lineup?.impactSubs?.includes(player.id));
    const innings = match.simulation?.innings ?? (match.scorecard ? [match.scorecard.inningsA, match.scorecard.inningsB] : []);
    const batting = innings.flatMap((entry) => entry.batting).find((entry) => entry.id === player.id);
    const bowlingInnings = innings.find((entry) => entry.bowling.some((bowler) =>
      bowler.id === player.id && ((bowler.overs ?? 0) > 0 || (bowler.balls ?? 0) > 0 || (bowler.runsConceded ?? 0) > 0 || (bowler.wickets ?? 0) > 0)));
    const bowling = bowlingInnings?.bowling.find((entry) => entry.id === player.id);
    const played = started || impactUsed || Boolean(lineup?.finalXI?.includes(player.id) || batting || bowling);
    const availability = !played && (match.date
      ? getIplAvailability(player.id, season, match.date, periods)
      : wholeSeasonAbsence ? seasonAvailability : undefined);
    const absence = availability && availability.status === "confirmed" ? availability : undefined;
    const injured = Boolean(match.date && injuries.some((injury) => injury.playerId === player.id
      && injury.startedOn <= match.date! && match.date! < (injury.endedOn ?? injury.actualReturnDate)));
    const status = played ? impactUsed ? "Impact Sub Used" : "In Lineup"
      : absence ? "Unavailable" : !match.played ? "Upcoming" : injured ? "Injured" : impactUnused ? "Impact Sub Unused" : "Not Selected";
    const battingText = batting && ((batting.balls ?? 0) > 0 || (batting.runs ?? 0) > 0)
      ? `${batting.runs ?? 0}${batting.notOut || batting.dismissal === "not out" ? "*" : ""}(${batting.balls ?? 0})` : "DNB";
    const bowlingText = bowling ? `${bowling.wickets ?? 0}/${bowling.runsConceded ?? 0} (${bowling.overs ?? 0})` : "DNB";
    const result = match.played
      ? match.winner === teamId ? "W" : match.winner === (home ? match.teamB : match.teamA) ? "L" : "NR"
      : "";
    const opponent = opposition?.shortName ?? (home ? match.teamB : match.teamA) ?? "?";
    const playerOfMatch = match.played && match.simulation?.playerOfTheMatchId === player.id;
    const content = <div key={match.id} className={`flex min-h-0 items-center gap-1 border-b font-space-mono text-[8px] leading-none last:border-b-0 ${status === "Injured" ? "border-red-500/20 bg-red-500/10" : "border-border/50"}`}>
      <span className="w-[26px] shrink-0 font-bold text-text-secondary">{match.matchNumber != null ? `M${match.matchNumber}` : "—"}</span>
      <span className="w-3 shrink-0 text-center font-bold text-text-secondary">{home ? "H" : "A"}</span>
      <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: opposition?.primaryColor ?? "var(--accent)" }} />
      <span className="w-[60px] shrink-0 whitespace-nowrap font-bold text-text-primary">vs {opponent}</span>
      <span className={`w-[17px] shrink-0 text-center font-bold ${result === "W" ? "text-emerald-500" : result === "L" ? "text-red-500" : "text-text-secondary"}`} aria-label={result === "W" ? "Win" : result === "L" ? "Loss" : result === "NR" ? "No result" : undefined}>{result}</span>
      <span className={`flex min-w-0 flex-1 items-center gap-1 truncate ${status === "Injured" ? "font-bold text-red-500" : "text-text-secondary"}`} title={status}>
        <span className={absence ? "sr-only" : "truncate"}>{status}</span>
        {status === "Injured" && <span className="flex h-3 w-3 shrink-0 items-center justify-center rounded-sm bg-red-600 text-[10px] font-bold leading-none text-white" aria-label="Medical injury">+</span>}
      </span>
      {playerOfMatch && <span className="shrink-0 font-bold text-accent" title="Player of the Match" aria-label="Player of the Match">POTM</span>}
      {hasPlayed && !absence && <span className="flex w-[164px] shrink-0 items-center justify-between gap-4 border-l border-border pl-1 font-bold text-text-primary">
        <span className="w-[54px] whitespace-nowrap text-right">{played ? battingText : ""}</span>
        {showBowling && <span className="w-[84px] whitespace-nowrap text-right text-sky-500">{played ? bowlingText : ""}</span>}
      </span>}
    </div>;
    return { id: match.id, number: match.matchNumber, home, opponent, result, played, playerOfMatch, batting, bowling, overs: bowlingInnings?.oversDetail, absence, content };
  }), [matches, teamId, teams, player.id, season, periods, injuries, wholeSeasonAbsence, seasonAvailability, hasPlayed, showBowling]);
  const groups: (typeof rows)[] = [];
  rows.forEach((row) => {
    const last = groups[groups.length - 1];
    if (last && last[0].absence?.id === row.absence?.id) last.push(row);
    else groups.push([row]);
  });

  return <ExpandableProfileTile label="season matches" expandedWidthMultiplier={1.48} fitExpandedHeight expansionScale={1.4}>
    {(expanded) => <section data-expanded-height className="flex h-full min-h-0 w-full flex-col overflow-hidden rounded border border-border bg-bg p-2" aria-label="Season matches">
    <div className="flex shrink-0 items-center justify-between gap-2 border-b border-border pb-1">
      <h4 className="font-space-mono text-[10px] font-bold uppercase text-text-primary">Season Matches</h4>
      {seasonAvailability && seasonAvailability.status !== "confirmed" && seasonAvailability.status !== "cleared" && (
        <span className={`${expanded && rows.length ? "ml-auto" : "mr-5"} truncate font-space-mono text-[8px] text-warning`}
          title={`${seasonAvailability.reason} · ${iplAvailabilityWindow(seasonAvailability)}`}>
          {seasonAvailability.status === "provisional" ? "Provisional" : "Restricted"} · {seasonAvailability.reason}
        </span>
      )}
      {expanded && rows.length > 0 && (
        <button
          type="button"
          aria-pressed={highlightPerformances}
          title="Green marks a standout performance. Red marks a clearly poor performance."
          onClick={() => setHighlightPerformances((enabled) => !enabled)}
          className="mr-5 shrink-0 rounded border border-border px-1.5 py-0.5 font-space-mono text-[8px] font-bold leading-tight text-text-primary hover:bg-accent/15 focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent aria-pressed:bg-accent aria-pressed:text-[#16130f]"
        >
          Highlight performances
        </button>
      )}
    </div>
    {seasonAvailability?.detail && !wholeSeasonAbsence && (
      <p className="shrink-0 border-b border-border/50 py-1 text-[10px] leading-tight text-text-primary">
        {seasonAvailability.detail}
      </p>
    )}
    {expanded && rows.length ? <DetailedMatchStats key={`${player.id}:${season}`} rows={rows} playerId={player.id} season={season} role={player.role} highlightPerformances={highlightPerformances} /> : groups.length ? <div className="mt-1 grid min-h-0 flex-1" style={{ gridTemplateRows: groups.map(group => `minmax(0, ${group.length}fr)`).join(" ") }}>
      {groups.map((group) => {
        const { id, absence } = group[0];
        return <div
          key={id}
          className="relative grid min-h-0"
          style={{ gridTemplateRows: `repeat(${group.length}, minmax(0, 1fr))` }}
        >
          {group.map(row => row.content)}
          {absence && (
            <div
              className="absolute inset-0 flex min-w-0 flex-col items-center justify-center bg-black/20 px-1 text-center font-space-mono text-[9px] leading-tight backdrop-blur-[1px] dark:bg-black/35"
              title={[iplAvailabilityWindow(absence), absence.detail].filter(Boolean).join(" · ")}
            >
              {group.length >= 4 ? (
                <div className="max-w-full rounded border border-border bg-bg px-3 py-1 shadow-md">
                  <p className="font-barlow-condensed text-[17px] font-bold leading-none text-text-primary">Unavailable · {absence.reason}</p>
                  <p className="mt-0.5 text-[10px] font-medium leading-tight text-text-primary">{iplAvailabilityWindow(absence)}</p>
                  {wholeSeasonAbsence && absence.detail && <p className="mt-1 text-[10px] leading-tight text-text-primary">{absence.detail}</p>}
                </div>
              ) : (
                <p className="max-w-full truncate bg-bg px-1.5 text-[10px] font-bold text-text-primary">Unavailable · {absence.reason}</p>
              )}
            </div>
          )}
        </div>;
      })}
    </div> : wholeSeasonAbsence ? (
      <div className="mt-1 flex flex-1 flex-col items-center justify-center gap-1 bg-black/15 text-center font-space-mono dark:bg-black/35">
        <p className="text-[9px] font-bold text-text-primary">Unavailable · {seasonAvailability.reason}</p>
        <p className="text-[8px] text-text-secondary">{iplAvailabilityWindow(seasonAvailability)}</p>
        {seasonAvailability.detail && <p className="px-2 text-[10px] leading-tight text-text-primary">{seasonAvailability.detail}</p>}
      </div>
    ) : <p className="flex flex-1 items-center justify-center text-center font-space-mono text-[9px] text-text-secondary">No matches scheduled for this team this season</p>}
  </section>}
  </ExpandableProfileTile>;
}

type MatchStatsRow = {
  id: string;
  number?: number;
  home: boolean;
  opponent: string;
  result: string;
  played: boolean;
  playerOfMatch: boolean;
  batting?: ProfileMatchInnings["batting"][number];
  bowling?: ProfileMatchInnings["bowling"][number];
  overs?: ProfileMatchInnings["oversDetail"];
};

const battingColumns = ["Runs", "Balls", "4s", "6s", "SR"];
const bowlingColumns = ["Overs", "Runs", "Dots", "Mdns", "Wkts", "Econ"];
const bowlingLabels = ["Overs", "Runs conceded", "Dot balls", "Maidens", "Wickets", "Economy"];
const statGroupDivider = "border-l border-border";
const statColumnDivider = "border-l border-[color:color-mix(in_srgb,var(--border)_40%,transparent)]";

function battingHighlight(runs: number | undefined, balls: number | undefined, notOut: boolean, role: Player["role"]) {
  if (runs == null || !balls) return null;
  const strikeRate = runs * 100 / balls;
  if ((runs >= 75 && strikeRate >= 125) || (runs >= 45 && strikeRate >= 155) || (runs >= 35 && strikeRate >= 220)) return "good";
  const battingRole = role === "Batsman" || role === "WK-Batsman" || role === "All-Rounder";
  if (balls >= 20 && strikeRate < 100) return "poor";
  if (battingRole && !notOut && runs <= 5 && (role !== "All-Rounder" || balls >= 5)) return "poor";
  return null;
}

function bowlingHighlight(wickets: number | undefined, runs: number | undefined, balls: number) {
  if (wickets == null || runs == null || balls === 0) return null;
  const economy = runs * 6 / balls;
  if (wickets >= 4 || (wickets >= 3 && economy <= 10.5) || (wickets >= 2 && balls >= 12 && economy <= 7.5)
    || (balls >= 18 && economy <= 5.5)) return "good";
  if (balls >= 12 && ((wickets === 0 && economy >= 12) || (wickets === 1 && economy >= 14))) return "poor";
  return null;
}

function DetailedMatchStats({ rows, playerId, season, role, highlightPerformances }: {
  rows: MatchStatsRow[];
  playerId: string;
  season: number;
  role: Player["role"];
  highlightPerformances: boolean;
}) {
  const userTeamId = useGameStore((state) => state.userTeamId);
  const fixtureSeed = useGameStore((state) => state.fixtureSeed);
  const archiveKey = `${userTeamId}:${season}:${fixtureSeed}`;
  const [archivedDots, setArchivedDots] = useState<Map<string, number>>();
  const knownDots = useMemo(() => new Map(rows.flatMap(({ id, bowling, overs }) => {
    if (!bowling) return [];
    const dots = bowling.dotBalls ?? (overs?.length ? countBowlingDotBalls(overs).get(playerId) : undefined);
    return dots == null ? [] : [[id, dots] as const];
  })), [playerId, rows]);

  useEffect(() => {
    const missing = rows.filter((row) => row.bowling && !knownDots.has(row.id)).map((row) => row.id);
    if (!missing.length) return;
    let cancelled = false;
    void loadMatchSimulations(archiveKey, missing).then((simulations) => {
      if (cancelled) return;
      const dots = new Map<string, number>();
      for (const [id, simulation] of Object.entries(simulations)) {
        for (const innings of simulation.innings) {
          const count = countBowlingDotBalls(innings.oversDetail ?? []).get(playerId);
          if (count != null) dots.set(id, count);
        }
      }
      setArchivedDots(dots);
    }).catch(() => { /* Keep unavailable archived statistics blank. */ });
    return () => { cancelled = true; };
  }, [archiveKey, knownDots, playerId, rows]);

  return <div className="mt-1 min-h-0 flex-1">
    <table aria-label="Season match statistics" className="h-full w-full table-fixed border-collapse text-center font-space-mono text-[8px] tabular-nums">
      <colgroup>
        <col className="w-[5%]" />
        <col className="w-[10%]" />
        <col className="w-[7%]" />
        <col className="w-[6%]" />
        <col span={4} />
        <col className="w-[9%]" />
        <col className="w-[9%]" />
        <col span={5} />
      </colgroup>
      <thead className="border-b border-border text-text-secondary">
        <tr>
          <th rowSpan={2} scope="col" className="pl-1 text-left">Match</th>
          <th rowSpan={2} scope="col" className="pl-3 text-left">Opponent</th>
          <th rowSpan={2} scope="col" className="text-center">Result</th>
          <th rowSpan={2} scope="col"><span className="sr-only">Player of the Match</span></th>
          <th colSpan={battingColumns.length} className={`${statGroupDivider} uppercase text-accent`}>Batting</th>
          <th colSpan={bowlingColumns.length} className={`${statGroupDivider} uppercase text-sky-500`}>Bowling</th>
        </tr>
        <tr>
          {battingColumns.map((name, index) => <th key={name} scope="col" title={name === "SR" ? "Strike rate" : undefined} className={`px-0.5 ${index === 0 ? statGroupDivider : statColumnDivider}`}>{name}</th>)}
          {bowlingColumns.map((name, index) => <th key={name} scope="col" title={bowlingLabels[index]} className={`px-0.5 ${index === 0 ? statGroupDivider : statColumnDivider}`}>{name}</th>)}
        </tr>
      </thead>
      <tbody>
        {rows.map(({ id, number, home, opponent, result, played, playerOfMatch, batting, bowling }) => {
          const batted = batting && (batting.didNotBat === false || (batting.balls ?? 0) > 0 || (batting.runs ?? 0) > 0);
          const notOut = Boolean(batting?.notOut || batting?.dismissal === "not out");
          const bowlingBalls = bowling?.balls ?? (bowling?.overs != null ? oversToBalls(bowling.overs) : 0);
          const battingValues = batted
            ? [batting.runs == null ? undefined : `${batting.runs}${notOut ? "*" : ""}`, batting.balls, batting.fours, batting.sixes, batting.balls && batting.runs != null ? (batting.runs * 100 / batting.balls).toFixed(1) : undefined]
            : undefined;
          const bowlingValues = bowling
            ? [bowling.overs, bowling.runsConceded, knownDots.get(id) ?? archivedDots?.get(id), bowling.maidens, bowling.wickets, bowlingBalls && bowling.runsConceded != null ? (bowling.runsConceded * 6 / bowlingBalls).toFixed(2) : undefined]
            : undefined;
          const battingPerformance = highlightPerformances && batted ? battingHighlight(batting.runs, batting.balls, notOut, role) : null;
          const bowlingPerformance = highlightPerformances && bowling ? bowlingHighlight(bowling.wickets, bowling.runsConceded, bowlingBalls) : null;
          const performance = battingPerformance && bowlingPerformance && battingPerformance !== bowlingPerformance
            ? null : battingPerformance ?? bowlingPerformance;
          const performanceLabel = performance === "good" ? "Standout performance" : performance === "poor" ? "Poor performance" : undefined;
          const rowTone = performance === "good" ? "bg-emerald-500/20" : performance === "poor" ? "bg-red-500/20" : "";
          return <tr key={id} className={`border-b border-border/50 last:border-b-0 ${rowTone}`} title={performanceLabel}>
            <th scope="row" className="whitespace-nowrap pl-1 text-left text-text-secondary">
              {number != null ? `M${number}` : "—"}
              {performanceLabel && <span className="sr-only"> · {performanceLabel}</span>}
            </th>
            <td className="whitespace-nowrap pl-3 text-left"><span className="text-text-secondary">{home ? "H" : "A"}</span> {opponent}</td>
            <td className={`text-center font-bold ${result === "W" ? "text-emerald-500" : result === "L" ? "text-red-500" : "text-text-secondary"}`}>{result || "—"}</td>
            <td className="font-bold text-accent">{playerOfMatch && <abbr className="no-underline" title="Player of the Match">POTM</abbr>}</td>
            {battingValues ? battingValues.map((value, index) => <td key={battingColumns[index]} className={`px-1 ${index === 0 ? statGroupDivider : statColumnDivider}`}>{value ?? "—"}</td>)
              : <td colSpan={battingColumns.length} className={`${statGroupDivider} text-text-secondary`}>{played ? "DNB" : "—"}</td>}
            {bowlingValues ? bowlingValues.map((value, index) => <td key={bowlingColumns[index]} className={`px-1 text-sky-500 ${index === 0 ? statGroupDivider : statColumnDivider}`}>{value ?? "—"}</td>)
              : <td colSpan={bowlingColumns.length} className={`${statGroupDivider} text-text-secondary`}>{played ? "Did not bowl" : "—"}</td>}
          </tr>;
        })}
      </tbody>
    </table>
  </div>;
}
