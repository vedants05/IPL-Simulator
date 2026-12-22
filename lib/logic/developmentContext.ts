import type { Player } from "../types";
import type { CareerSeasonPerformance } from "./careerLifecycle";
import type { InternationalCareerState } from "./international";
import type { MatchSimulationRecord } from "./matchSimulation";
import type { SmatSeason } from "./smat";
import type { Discipline } from "./abilityAging";
import { interpolateAnchors } from "./abilityAging";

type Competition = "international" | "domestic";
type CompetitionLine = CareerSeasonPerformance & { adjustments?: Record<Discipline, number> };

export type DevelopmentContext = Record<string, {
  batting?: number;
  bowling?: number;
  international?: CompetitionLine;
  domestic?: CompetitionLine;
}>;

const bounded = (value: number, bound: number) => Math.max(-bound, Math.min(bound, value));

// A fixed benchmark stops an inflated player pool from defining its own standard.
// Only the scoring climate moves. A short or incomplete archive has little weight.
export function scoringClimate(current: Record<string, CareerSeasonPerformance>, previous: Record<string, CareerSeasonPerformance>[]) {
  let sum = 0, weight = 0;
  [current, ...previous.slice(0, 2)].forEach((season, i) => {
    let runs = 0, balls = 0;
    for (const row of Object.values(season)) {
      runs += row.runs;
      balls += row.balls;
    }
    if (!balls) return;
    const share = [1, .5, .25][i] * Math.min(1, balls / 12000);
    sum += share * bounded(runs * 120 / balls - 174, 22);
    weight += share;
  });
  return sum / Math.max(1, weight);
}

export function performanceStandard(skill: Discipline, ca: number, climate = 0): number {
  // On the existing role/phase adjusted performance scales. Average scoring
  // and wicket-taking seasons sit at different points on these scales.
  const batting = skill === "batting";
  const target = batting
    ? interpolateAnchors(ca, [[55,.62],[70,.77],[75,.86],[80,.95],[85,1.03],[88,1.08],
      [90,1.135],[92,1.205],[95,1.34],[97,1.42],[99,1.51]])
    : interpolateAnchors(ca, [[55,.39],[70,.59],[75,.71],[80,.825],[85,.945],[88,1.035],
      [90,1.11],[92,1.205],[95,1.35],[97,1.44],[99,1.53]]);
  return target + (batting ? .0028 : -.0038) * bounded(climate, 22);
}

function clamp(value: number, minimum: number, maximum: number) {
  return Math.min(maximum, Math.max(minimum, value));
}

export function calculateBattingSeasonPerformance(stats: CareerSeasonPerformance, player: Pick<Player, "isOpener" | "isFinisher">): number {
  if (stats.matches <= 0 || stats.balls <= 0) return 0;
  const innings = Math.max(1, stats.battingInnings ?? stats.matches);
  const averagePosition = stats.battingPositionSum !== undefined
    ? stats.battingPositionSum / innings
    : player.isOpener ? 2 : player.isFinisher ? 7 : 4;
  const role = (top: number, middle: number, lower: number) =>
    interpolateAnchors(averagePosition, [[2.5, top], [4.5, middle], [6.5, lower]]);
  const runsWeight = role(.4,.3,.15), rateWeight = role(.2,.25,.4);
  const averageWeight = role(.25,.25,.15), impactWeight = role(.15,.2,.3);
  const runsTarget = role(30,23,15), rateTarget = role(140,145,155), averageTarget = role(30,25,19);
  const production = clamp(stats.runs / (innings * runsTarget), 0, 1.65);
  const strikeRate = clamp(stats.runs * 100 / (stats.balls * rateTarget), 0, 1.65);
  // Shrink small dismissal samples towards the role baseline, including unbeaten cameos.
  const average = stats.dismissals === undefined ? production
    : clamp((stats.runs / averageTarget + 3) / (stats.dismissals + 3), 0, 1.65);
  const impact = stats.battingContextRuns === undefined ? (production + strikeRate) / 2
    : clamp((stats.runs + 35) / (stats.battingContextRuns + 35), 0, 1.65);
  return production * runsWeight + strikeRate * rateWeight + average * averageWeight + impact * impactWeight;
}

/** Converts cricket notation (49.2 = 49 overs and 2 balls) to legal balls. */
export function cricketOversToBalls(overs: number): number {
  const completedOvers = Math.max(0, Math.floor(overs));
  const remainingBalls = clamp(Math.round((overs - completedOvers) * 10), 0, 5);
  return completedOvers * 6 + remainingBalls;
}

export function calculateBowlingSeasonPerformance(stats: CareerSeasonPerformance): number {
  const balls = cricketOversToBalls(stats.oversBowled);
  if (stats.matches <= 0 || balls <= 0) return 0;
  const phaseBalls = clamp(stats.bowlingPhaseBalls ?? 0, 0, balls);
  const expectedRuns = (stats.bowlingExpectedRuns ?? 0) + (balls - phaseBalls) * 8.3 / 6;
  const economy = clamp(1 + (expectedRuns - stats.runsConceded) * 6 / balls * 0.28, 0, 1.65);
  const volume = clamp(stats.wickets / (stats.matches * 1.05), 0, 1.55);
  const strikeRate = clamp(stats.wickets / (Math.max(24, balls) / 24 * 1.15), 0, 1.55);
  const dotSample = clamp(stats.developmentDotBallSample ?? 0, 0, balls);
  const dotScore = dotSample > 0
    ? clamp(((stats.developmentDotBalls ?? 0) + (balls - dotSample) * 0.4) / (balls * 0.4), 0, 1.6)
    : economy;
  const relativeWickets = stats.bowlingContextWickets === undefined ? strikeRate
    : clamp((stats.wickets + 3) / (stats.bowlingContextWickets + 3), 0, 1.65);
  const impact = (relativeWickets + economy) / 2;
  return volume * 0.3 + strikeRate * 0.2 + economy * 0.25 + dotScore * 0.15 + impact * 0.1;
}

// SMAT and international games simulate scorecards on different scales. Anchor
// each discipline independently and let a representative season adjust that
// anchor a little. Stars cannot set the standard they themselves have to meet.
const competitionOffsets = {
  domestic: { batting: .14, bowling: .32 },
  international: { batting: .1, bowling: 0 },
};

export function competitionStandard(level: Competition, skill: Discipline, ca: number, line: CompetitionLine) {
  return performanceStandard(skill, ca) + (line.adjustments ?? competitionOffsets[level])[skill];
}

function adjustCompetition(level: Competition, context: DevelopmentContext, players: Record<string, Player>) {
  const offsets = { ...competitionOffsets[level] };
  const rows = Object.entries(context);
  for (const skill of ["batting", "bowling"] as const) {
    let sum = 0, weight = 0;
    for (const [id, row] of rows) {
      const line = row[level];
      if (!line) continue;
      const player = players[id];
      const batting = skill === "batting";
      const ca = batting ? player.currentBatting : player.currentBowling;
      const balls = batting ? line.balls : cricketOversToBalls(line.oversBowled);
      const sample = clamp((balls - 20) / 100, 0, 1) * clamp(line.matches / 8, 0, 1)
        * clamp((ca - 65) / 8, 0, 1) * clamp((90 - ca) / 6, 0, 1);
      if (!sample) continue;
      const score = batting ? calculateBattingSeasonPerformance(line, player) : calculateBowlingSeasonPerformance(line);
      sum += sample * bounded(score - performanceStandard(skill, ca) - offsets[skill], .4);
      weight += sample;
    }
    offsets[skill] += bounded(sum / (weight + 24), .1);
  }
  for (const [, row] of rows) {
    const line = row[level];
    if (line) line.adjustments = offsets;
  }
}

type Fixtures = readonly { simulation?: MatchSimulationRecord | null }[];

// Compute from live scorecards before archive compaction. No delivery logs or
// other competitions' totals are copied into IPL records or award calculations.
export function buildDevelopmentContext(
  season: number, fixtures: Fixtures, players: Record<string, Player>,
  smat?: SmatSeason | null, international?: InternationalCareerState | null,
): DevelopmentContext {
  const result: DevelopmentContext = {};
  const weights = new Map<string, number>();
  function add(id: string, skill: Discipline, balls: number, adjustment: number) {
    if (!players[id] || !balls) return;
    const key = skill + id;
    const previous = weights.get(key) ?? 0;
    const row = result[id] ??= {};
    row[skill] = ((row[skill] ?? 0) * previous + adjustment * balls) / (previous + balls);
    weights.set(key, previous + balls);
  }
  for (const {simulation} of fixtures) {
    if (!simulation?.innings) continue;
    const score = simulation.conditions?.expectedScore;
    const pitch = score ? bounded(((score.min + score.max) / 2 - 180) * .0015, .03) : 0;
    for (const innings of simulation.innings) {
      const attack = innings.bowling.reduce((sum, p) => sum + (players[p.id]?.currentBowling ?? 81) * p.balls, 0)
        / Math.max(1, innings.legalBalls);
      const top = innings.batting.slice(0,7);
      const order = top.reduce((sum,p) => sum + (players[p.id]?.currentBatting ?? 81),0) / Math.max(1,top.length);
      for (const p of innings.batting) add(p.id,"batting",p.balls,bounded((attack-81)*.004,.025) - pitch);
      for (const p of innings.bowling) add(p.id,"bowling",p.balls,bounded((order-81)*.004,.025) + pitch);
    }
  }
  const overs = (balls: number) => Math.floor(balls / 6) + (balls % 6) / 10;
  const internationals = international?.season === season ? international.seasonStats
    : international?.history.find(s=>s.season === season)?.seasonStats;
  for (const [key, stats] of Object.entries(internationals ?? {})) {
    const id = international?.profiles[key]?.fullPlayerId;
    if (!id || !players[id] || !stats.matches) continue;
    (result[id] ??= {}).international = {
      matches:stats.matches, battingInnings:stats.innings, dismissals:stats.innings-stats.notOuts,
      runs:stats.runs, balls:stats.balls, wickets:stats.wickets, runsConceded:stats.runsConceded,
      oversBowled:overs(stats.bowlingBalls),
    };
  }
  if (smat?.season === season) for (const [key, stats] of Object.entries(smat.playerStats)) {
    const id = key.startsWith("full:") ? key.slice(5) : undefined;
    if (!id || !players[id] || !stats.matches) continue;
    (result[id] ??= {}).domestic = {
      matches:stats.matches, dismissals:stats.dismissals, runs:stats.runs, balls:stats.balls ?? 0,
      wickets:stats.wickets, runsConceded:stats.runsConceded ?? 0,
      oversBowled:stats.runsConceded == null ? 0 : overs(stats.bowlingBalls ?? 0),
    };
  }
  if (internationals) adjustCompetition("international", result, players);
  if (smat?.season === season) adjustCompetition("domestic", result, players);
  return result;
}
