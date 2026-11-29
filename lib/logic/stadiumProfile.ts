import type { UnifiedMatchRecord } from "@/components/match/MatchScorecardModal";
import { stadiumForFixture } from "./stadiumLinks";
import { summarizePitchMatch } from "./pitchMatchStats";
import { isRainAffectedMatch } from "./matchWeather";
import { getBowlingFamily } from "./matchSimulation";

type PitchSummary = NonNullable<ReturnType<typeof summarizePitchMatch>>;
export type StadiumFixture = UnifiedMatchRecord & {
  stadiumId?: string;
  battingFirstTeamId?: string;
  pitchStats?: PitchSummary;
};

type SeasonArchive = {
  season: number;
  timelineFixtures?: unknown[];
  fixtures: unknown[];
  playerMatchLogs?: Record<string, unknown[]>;
};

type VenueMatch = { season: number; match: StadiumFixture };

export function collectStadiumFixtures(
  stadiumId: string, fixtures: readonly StadiumFixture[], archives: readonly SeasonArchive[], season: number,
) {
  const matches = new Map<string, VenueMatch>();
  function add(match: StadiumFixture, year: number) {
    if (stadiumForFixture(match)?.id === stadiumId) matches.set(`${year}:${match.id}`, { season: year, match });
  }
  for (const archive of archives) {
    const archived = (archive.timelineFixtures ?? archive.fixtures) as StadiumFixture[];
    for (const match of archived) if (match.played) add(match, archive.season);
  }
  for (const match of fixtures) add(match, Number(match.date?.slice(0, 4)) || season);
  return Array.from(matches.values()).sort((a, b) => a.season - b.season
    || (a.match.date ?? "").localeCompare(b.match.date ?? "") || a.match.matchNumber - b.match.matchNumber);
}

export function stadiumConditionsStats(matches: readonly VenueMatch[], players: Parameters<typeof summarizePitchMatch>[1]) {
  let fullMatches = 0;
  let firstRuns = 0;
  let firstWins = 0;
  let chaseWins = 0;
  const bowling = { pace: { runs: 0, wickets: 0 }, spin: { runs: 0, wickets: 0 } };
  for (const { match } of matches) {
    const totals = (match.pitchStats ?? summarizePitchMatch(match, players))?.totals;
    if (!totals) continue;
    fullMatches += totals.matches;
    firstRuns += totals.firstRuns;
    firstWins += totals.firstWins;
    chaseWins += totals.chaseWins;
    for (const family of ["pace", "spin"] as const) {
      bowling[family].runs += totals[family].runs;
      bowling[family].wickets += totals[family].wickets;
    }
  }
  return { fullMatches, firstRuns, firstWins, chaseWins, bowling };
}

export function stadiumWinTotals(matches: readonly VenueMatch[]) {
  let firstWins = 0;
  let chaseWins = 0;
  for (const { match } of matches) {
    if (!match.played || !match.winner) continue;
    const result = match.simulation?.resultText ?? match.archivedResultText ?? "";
    if (match.simulation?.superOver?.played || /super over/i.test(result)) continue;
    const first = match.simulation?.battingFirstTeamId ?? match.battingFirstTeamId;
    if (first && (first === match.teamA || first === match.teamB)) {
      if (match.winner === first) firstWins++;
      else if (match.winner === match.teamA || match.winner === match.teamB) chaseWins++;
    } else if (/\b(?:runs?|run)\b/i.test(result)) firstWins++;
    else if (/\bwickets?\b/i.test(result)) chaseWins++;
    else if (match.pitchStats?.totals.firstWins) firstWins++;
    else if (match.pitchStats?.totals.chaseWins) chaseWins++;
  }
  return { firstWins, chaseWins };
}

export function stadiumRecentFirstInnings(matches: readonly VenueMatch[], players: Parameters<typeof summarizePitchMatch>[1]) {
  const scores: number[] = [];
  const defended: number[] = [];
  const rateDifferences: number[] = [];
  const wickets: number[] = [], powerplay: number[] = [], death: number[] = [];
  const chases: number[] = [], defenceMargins: number[] = [], chaseMargins: number[] = [];
  const bowling = { pace: { runs: 0, balls: 0 }, spin: { runs: 0, balls: 0 } };
  const ballsFromOvers = (overs: number) => Math.floor(overs) * 6 + Math.round((overs % 1) * 10);
  for (let i = matches.length - 1; i >= 0 && scores.length < 10; i--) {
    const { match } = matches[i];
    if (!match.played || isRainAffectedMatch(match) || /rain affected/i.test(match.archivedResultText ?? match.simulation?.resultText ?? "")) continue;
    const innings = match.simulation?.innings?.[0];
    let runs = innings && (innings.legalBalls >= 120 || innings.overs >= 20 || innings.wickets >= 10) ? innings.runs : undefined;
    let first = match.simulation?.battingFirstTeamId ?? match.battingFirstTeamId;
    const result = match.simulation?.resultText ?? match.archivedResultText ?? "";
    if (!first && match.winner && !/super over/i.test(result)) {
      if (/\bruns?\b/i.test(result)) first = match.winner;
      else if (/\bwickets?\b/i.test(result)) first = match.winner === match.teamA ? match.teamB : match.teamA;
    }
    if (runs == null) {
      const score = first === match.teamA ? match.scoreA : first === match.teamB ? match.scoreB : undefined;
      runs = score && (score.overs >= 20 || score.wickets >= 10) ? score.runs : undefined;
      if (runs == null && match.pitchStats?.totals.matches === 1) runs = match.pitchStats.totals.firstRuns;
    }
    if (runs == null || !Number.isFinite(runs)) continue;
    scores.push(runs);
    if (match.simulation?.innings) {
      for (const innings of match.simulation.innings) for (const bowler of innings.bowling ?? []) {
        const family = bowler.family ?? (players[bowler.id] && getBowlingFamily(players[bowler.id]));
        if (family === "pace" || family === "spin") {
          bowling[family].runs += bowler.runsConceded;
          bowling[family].balls += bowler.balls ?? ballsFromOvers(bowler.overs);
        }
      }
    } else {
      for (const innings of [match.scorecard?.inningsA, match.scorecard?.inningsB]) for (const bowler of innings?.bowling ?? []) {
        const player = bowler.id ? players[bowler.id] : undefined;
        const family = player && getBowlingFamily(player);
        if ((family === "pace" || family === "spin") && bowler.overs != null && bowler.runsConceded != null) {
          bowling[family].runs += bowler.runsConceded;
          bowling[family].balls += ballsFromOvers(bowler.overs);
        }
      }
    }
    if (first && match.winner === first && !match.simulation?.superOver?.played && !/super over/i.test(result)) defended.push(runs);
    const second = match.simulation?.innings?.[1];
    const firstScore = first === match.teamA ? match.scoreA : first === match.teamB ? match.scoreB : undefined;
    const secondScore = first === match.teamA ? match.scoreB : first === match.teamB ? match.scoreA : undefined;
    const firstBalls = innings?.legalBalls ?? (firstScore ? ballsFromOvers(firstScore.overs) : 0);
    const secondBalls = second?.legalBalls ?? (secondScore ? ballsFromOvers(secondScore.overs) : 0);
    const secondRuns = second?.runs ?? secondScore?.runs;
    const firstWickets = innings?.wickets ?? firstScore?.wickets;
    if (firstWickets != null) wickets.push(firstWickets);
    if (innings?.phaseRuns) {
      powerplay.push(innings.phaseRuns.powerplay);
      death.push(innings.phaseRuns.death);
    } else if (innings?.oversDetail?.length) {
      powerplay.push(innings.oversDetail.filter(over => over.number <= 6).reduce((total, over) => total + over.runs, 0));
      death.push(innings.oversDetail.filter(over => over.number >= 16 && over.number <= 20).reduce((total, over) => total + over.runs, 0));
    }
    if (first && match.winner && !match.simulation?.superOver?.played && !/super over/i.test(result)) {
      if (match.winner === first && secondRuns != null) defenceMargins.push(runs - secondRuns);
      else if (match.winner !== first && secondRuns != null) {
        chases.push(secondRuns);
        const secondWickets = second?.wickets ?? secondScore?.wickets;
        if (secondWickets != null) chaseMargins.push(10 - secondWickets);
      }
    }
    if (firstBalls > 0 && secondBalls > 0 && secondRuns != null) rateDifferences.push(runs * 6 / firstBalls - secondRuns * 6 / secondBalls);
  }
  const average = (values: number[]) => values.length ? values.reduce((total, value) => total + value, 0) / values.length : undefined;
  return { count: scores.length, average: average(scores), winningAverage: average(defended), defendedCount: defended.length,
    rateDifference: average(rateDifferences), rateCount: rateDifferences.length,
    highest: scores.length ? Math.max(...scores) : undefined, lowest: scores.length ? Math.min(...scores) : undefined,
    averageWickets: average(wickets), totals200: scores.filter(score => score >= 200).length,
    powerplayAverage: average(powerplay), powerplayCount: powerplay.length, deathAverage: average(death), deathCount: death.length,
    highestChase: chases.length ? Math.max(...chases) : undefined, lowestDefended: defended.length ? Math.min(...defended) : undefined,
    defenceMargin: average(defenceMargins), chaseMargin: average(chaseMargins),
    paceEconomy: bowling.pace.balls ? bowling.pace.runs * 6 / bowling.pace.balls : undefined,
    spinEconomy: bowling.spin.balls ? bowling.spin.runs * 6 / bowling.spin.balls : undefined };
}

export function stadiumRecords(matches: readonly VenueMatch[], archives: readonly SeasonArchive[]) {
  let highestTotal: { teamId: string; runs: number; wickets: number } | undefined;
  let highestChase: typeof highestTotal;
  let highScore: { id: string; runs: number; name?: string } | undefined;
  let bestBowling: { id: string; wickets: number; runs: number; name?: string } | undefined;
  const totals = new Map<string, { id: string; name?: string; runs: number; wickets: number }>();
  const milestones: { date?: string; title: string }[] = [];
  const archivedIds = new Map<number, Set<string>>();
  let individualMatches = 0;
  const bat = (id: string, runs: number, name?: string) => {
    const row = totals.get(id) ?? { id, name, runs: 0, wickets: 0 };
    row.name ??= name;
    row.runs += runs;
    totals.set(id, row);
    if (runs > (highScore?.runs ?? 0)) highScore = { id, runs, name };
  };
  const bowl = (id: string, wickets: number, runs: number, name?: string) => {
    if (!wickets) return;
    const row = totals.get(id) ?? { id, name, runs: 0, wickets: 0 };
    row.name ??= name;
    row.wickets += wickets;
    totals.set(id, row);
    if (!bestBowling || wickets > bestBowling.wickets || (wickets === bestBowling.wickets && runs < bestBowling.runs)) {
      bestBowling = { id, wickets, runs, name };
    }
  };
  for (const { season, match } of matches) {
    if (!match.played) continue;
    const first = match.simulation?.battingFirstTeamId ?? match.battingFirstTeamId;
    const chaseWinner = match.winner && (first ? match.winner !== first : Boolean(match.pitchStats?.totals.chaseWins));
    const regulationChase = chaseWinner && !match.simulation?.superOver?.played
      && !/super over/i.test(match.archivedResultText ?? match.simulation?.resultText ?? "");
    for (const [teamId, score] of [[match.teamA, match.scoreA], [match.teamB, match.scoreB]] as const) {
      if (!score) continue;
      if (!highestTotal || score.runs > highestTotal.runs) {
        highestTotal = { ...score, teamId };
        milestones.push({ date: match.date, title: `${teamId} set a new ground total of ${score.runs}/${score.wickets}` });
      }
      if (regulationChase && match.winner === teamId && (!highestChase || score.runs > highestChase.runs)) {
        highestChase = { ...score, teamId };
      }
    }
    const innings = match.simulation?.innings ?? [match.scorecard?.inningsA, match.scorecard?.inningsB].filter(Boolean);
    if (innings.length) {
      individualMatches++;
      for (const entry of innings) {
        for (const batter of entry?.batting ?? []) bat(batter.id ?? batter.name, batter.runs ?? 0, batter.name);
        for (const bowler of entry?.bowling ?? []) bowl(bowler.id ?? bowler.name, bowler.wickets ?? 0, bowler.runsConceded ?? 0, bowler.name);
      }
    } else {
      let ids = archivedIds.get(season);
      if (!ids) archivedIds.set(season, ids = new Set());
      ids.add(match.id);
    }
  }
  for (const archive of archives) {
    const ids = archivedIds.get(archive.season);
    if (!ids?.size) continue;
    const covered = new Set<string>();
    for (const [playerId, logs] of Object.entries(archive.playerMatchLogs ?? {})) {
      for (const log of logs as { id: string; batting?: string; bowling?: string }[]) {
        if (!ids.has(log.id)) continue;
        const batting = /^(\d+)\s*\(/.exec(log.batting ?? "");
        const bowling = /^(\d+)\/(\d+)\s*\(/.exec(log.bowling ?? "");
        if (batting) bat(playerId, Number(batting[1]));
        if (bowling) bowl(playerId, Number(bowling[1]), Number(bowling[2]));
        if (batting || bowling) covered.add(log.id);
      }
    }
    individualMatches += covered.size;
  }
  const rows = Array.from(totals.values());
  return {
    highestTotal, highestChase, highScore, bestBowling, individualMatches, milestones,
    runLeaders: rows.filter(row => row.runs > 0).sort((a, b) => b.runs - a.runs).slice(0, 5),
    wicketLeaders: rows.filter(row => row.wickets > 0).sort((a, b) => b.wickets - a.wickets).slice(0, 5),
  };
}
