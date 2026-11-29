import { getBowlingFamily, type MatchSimulationRecord } from "./matchSimulation";
import type { Player } from "@/lib/types";
import { hasRainReducedOvers } from "./matchWeather";

type BowlingPlayers = Readonly<Record<string, Pick<Player, "role" | "bowlingStyle">>>;
type Fixture = { id: string; date?: string; time?: string; matchNumber: number; played: boolean; simulation?: MatchSimulationRecord };

function emptyTotals() {
  return {
    matches: 0, firstRuns: 0, firstWins: 0, winningFirstRuns: 0, chaseWins: 0,
    pace: { runs: 0, wickets: 0 }, spin: { runs: 0, wickets: 0 },
  };
}

export function summarizePitchMatch({ played, simulation }: Fixture, players: BowlingPlayers) {
  const conditions = simulation?.conditions;
  if (!played || !simulation || !conditions?.pitchId || hasRainReducedOvers(conditions.weather)) return undefined;
  const [first, second] = simulation.innings;
  const totals = emptyTotals();
  totals.matches = 1;
  totals.firstRuns = first.runs;
  if (!simulation.superOver?.played && simulation.winnerId === first.battingTeamId) {
    totals.firstWins = 1;
    totals.winningFirstRuns = first.runs;
  }
  if (!simulation.superOver?.played && simulation.winnerId === second.battingTeamId) totals.chaseWins = 1;
  for (const innings of simulation.innings) {
    for (const bowler of innings.bowling) {
      const player = players[bowler.id];
      const family = bowler.family ?? (player && getBowlingFamily(player));
      if (!family) continue;
      totals[family].runs += bowler.runsConceded;
      totals[family].wickets += bowler.wickets;
    }
  }
  return { stadiumId: conditions.stadiumId, pitchId: conditions.pitchId, totals };
}

type ArchivedFixture = Fixture & { pitchStats?: ReturnType<typeof summarizePitchMatch> };

export function buildPitchMatchStats(
  fixtures: readonly Fixture[],
  stadiumId: string,
  players: BowlingPlayers,
  archives: readonly { season: number; timelineFixtures?: unknown[]; fixtures: unknown[] }[],
  currentSeason: number,
) {
  const matches = new Map<string, { season: number; match: Fixture; summary: NonNullable<ArchivedFixture["pitchStats"]> }>();
  const collect = (season: number, match: ArchivedFixture) => {
    const summary = match.pitchStats ?? (match.simulation?.conditions?.stadiumId === stadiumId ? summarizePitchMatch(match, players) : undefined);
    if (summary?.stadiumId === stadiumId) matches.set(`${season}:${match.id}`, { season, match, summary });
  };
  for (const archive of archives) {
    for (const match of (archive.timelineFixtures ?? archive.fixtures) as ArchivedFixture[]) collect(archive.season, match);
  }
  for (const match of fixtures) collect(currentSeason, match);

  const pitches = new Map<string, ReturnType<typeof emptyTotals>>();
  const newest = Array.from(matches.values()).sort((a, b) => b.season - a.season
    || (b.match.date ?? "").localeCompare(a.match.date ?? "")
    || (b.match.time ?? "").localeCompare(a.match.time ?? "")
    || b.match.matchNumber - a.match.matchNumber);
  for (const { summary: { pitchId, totals } } of newest) {
    const stats = pitches.get(pitchId) ?? emptyTotals();
    if (stats.matches >= 10) continue;
    stats.matches += totals.matches;
    stats.firstRuns += totals.firstRuns;
    stats.firstWins += totals.firstWins;
    stats.winningFirstRuns += totals.winningFirstRuns;
    stats.chaseWins += totals.chaseWins;
    for (const family of ["pace", "spin"] as const) {
      stats[family].runs += totals[family].runs;
      stats[family].wickets += totals[family].wickets;
    }
    pitches.set(pitchId, stats);
  }
  return pitches;
}
