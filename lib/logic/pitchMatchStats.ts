import { getBowlingFamily, type MatchSimulationRecord } from "./matchSimulation";
import type { Player } from "@/lib/types";
import { hasRainReducedOvers } from "./matchWeather";

type BowlingPlayers = Readonly<Record<string, Pick<Player, "role" | "bowlingStyle">>>;
type ScorecardBowler = { id?: string; overs?: number; runsConceded?: number; wickets?: number };
type Fixture = {
  id: string;
  date?: string;
  time?: string;
  matchNumber: number;
  played: boolean;
  simulation?: MatchSimulationRecord;
  venueId?: string;
  stadiumId?: string;
  pitchId?: string;
  teamA?: string;
  teamB?: string;
  winner?: string;
  battingFirstTeamId?: string;
  archivedResultText?: string;
  scoreA?: { runs: number; wickets: number; overs: number };
  scoreB?: { runs: number; wickets: number; overs: number };
  scorecard?: {
    inningsA?: { bowling?: readonly ScorecardBowler[] };
    inningsB?: { bowling?: readonly ScorecardBowler[] };
  };
};

function emptyTotals() {
  return {
    matches: 0, firstRuns: 0, firstWins: 0, winningFirstRuns: 0, chaseWins: 0,
    pace: { runs: 0, wickets: 0 }, spin: { runs: 0, wickets: 0 },
  };
}

export function summarizePitchMatch(fixture: Fixture, players: BowlingPlayers) {
  const { played, simulation } = fixture;
  const conditions = simulation?.conditions;
  if (played && simulation && conditions?.pitchId) {
    if (hasRainReducedOvers(conditions.weather)) return undefined;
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

  if (!played || !fixture.pitchId || /rain affected/i.test(fixture.archivedResultText ?? "")) return undefined;
  const firstTeam = fixture.battingFirstTeamId ?? fixture.teamA;
  if (!firstTeam || !fixture.teamA || !fixture.teamB) return undefined;
  const secondTeam = firstTeam === fixture.teamA ? fixture.teamB : fixture.teamA;
  const firstScore = firstTeam === fixture.teamA ? fixture.scoreA : fixture.scoreB;
  if (!firstScore || (firstScore.overs < 20 && firstScore.wickets < 10)) return undefined;

  const totals = emptyTotals();
  totals.matches = 1;
  totals.firstRuns = firstScore.runs;
  const superOver = /super over/i.test(fixture.archivedResultText ?? "");
  if (!superOver && fixture.winner === firstTeam) {
    totals.firstWins = 1;
    totals.winningFirstRuns = firstScore.runs;
  }
  if (!superOver && fixture.winner === secondTeam) {
    totals.chaseWins = 1;
  }
  for (const innings of [fixture.scorecard?.inningsA, fixture.scorecard?.inningsB]) {
    for (const bowler of innings?.bowling ?? []) {
      const player = bowler.id ? players[bowler.id] : undefined;
      const family = player && getBowlingFamily(player);
      if (family !== "pace" && family !== "spin") continue;
      totals[family].runs += bowler.runsConceded ?? 0;
      totals[family].wickets += bowler.wickets ?? 0;
    }
  }
  return {
    stadiumId: fixture.venueId ?? fixture.stadiumId ?? "",
    pitchId: fixture.pitchId,
    totals,
  };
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

export function buildVenuePitchMatchStats(
  venueMatches: readonly { season: number; match: ArchivedFixture }[],
  stadiumId: string,
  players: BowlingPlayers,
) {
  const collected: Array<{ season: number; match: Fixture; summary: NonNullable<ArchivedFixture["pitchStats"]> }> = [];
  for (const { season, match } of venueMatches) {
    const summary = match.pitchStats ?? summarizePitchMatch({ ...match, venueId: match.venueId ?? stadiumId }, players);
    if (summary && (!summary.stadiumId || summary.stadiumId === stadiumId)) {
      collected.push({ season, match, summary });
    }
  }
  const pitches = new Map<string, ReturnType<typeof emptyTotals>>();
  const newest = collected.sort((a, b) => b.season - a.season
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
