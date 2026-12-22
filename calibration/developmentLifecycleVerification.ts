import assert from "node:assert/strict";
import type { Player } from "../lib/types";
import {
  calculateAbilityChange, calculateLowUsagePressure, createScoutingGeneratedPlayer,
  developPlayerAfterSeason, initializeCareerPlayers, processPostSeasonCareer, withDevelopmentProfile,
  type CareerSeasonPerformance,
} from "../lib/logic/careerLifecycle";
import { agingDecline, highAbilityGrowthFactor, physicalAge, projectSkill } from "../lib/logic/abilityAging";
import { buildDevelopmentContext, competitionStandard, performanceStandard, scoringClimate } from "../lib/logic/developmentContext";
import { forecastContribution } from "../lib/logic/auctionBenchmarks";
import { careerAbilityComment, getPlayerCareerStage } from "../lib/logic/playerCareerStage";
import { setActiveWorldRules } from "../lib/logic/worldRules";
import type { CareerStaffState } from "../lib/logic/staffContracts";
import type { MatchSimulationRecord } from "../lib/logic/matchSimulation";
import type { InternationalCareerState } from "../lib/logic/international";
import type { SmatSeason } from "../lib/logic/smat";

const base: Player = {
  ...createScoutingGeneratedPlayer({
    season: 2030, index: 0, seed: "growth", players: {}, preferredRole: "PACE",
    nationality: "Indian", country: "India",
  }),
  id: "subject", age: 26, role: "All-Rounder", bowlingStyle: "Pacer",
  paceSpeedBand: "fast", isOpener: true, isFinisher: false, currentTeamId: "club",
  currentBatting: 80, currentBowling: 80, potentialBatting: 94, potentialBowling: 94,
  battingConsistency: 50, bowlingConsistency: 50, careerState: undefined,
};
const empty = { matches: 0, balls: 0, runs: 0, wickets: 0, oversBowled: 0, runsConceded: 0 };
const season = { matches: 14, balls: 300, runs: 468, wickets: 17, oversBowled: 54, runsConceded: 440,
  battingInnings: 14, battingPositionSum: 28, dismissals: 13, teamId: "club" };
const great = { ...season, balls: 380, runs: 830, wickets: 32, runsConceded: 295 };
const poor = { ...season, runs: 180, wickets: 4, runsConceded: 580 };
const play = (p: Player, line: CareerSeasonPerformance, year = 2030) =>
  developPlayerAfterSeason(p, line, year, "verification");
const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x));
const latest = (p: Player) => p.careerState!.latestDevelopment!;
const effective = (p: Player) => p.currentBatting + p.careerState!.battingDevelopmentBank;
const near = (actual: number, expected: number) => assert.ok(Math.abs(actual - expected) < 1e-7, [actual,expected].join(" vs "));
const veteran = withDevelopmentProfile({ ...base, age: 36 }, 2029);
function durable(p: Player, longevity: number): Player {
  return { ...p, careerState: { ...withDevelopmentProfile(p, 2029).careerState!, longevity } };
}

// Same scorecard, increasingly demanding standards. Check both disciplines
// and all integer ratings where a first-team player would be competing.
const ratings = [75, 80, 85, 90, 95, 99].map(rating =>
  play({ ...base, currentBatting: rating, currentBowling: rating, potentialBatting: 99, potentialBowling: 99 }, season));
for (const skill of ["batting", "bowling"] as const) {
  for (let i = 56; i <= 99; i++) {
    assert.ok(performanceStandard(skill, i) > performanceStandard(skill, i - 1));
    assert.ok(performanceStandard(skill, i) - performanceStandard(skill, i - 1) < .06);
    assert.ok(highAbilityGrowthFactor(i) <= highAbilityGrowthFactor(i - 1));
  }
  const changes = ratings.map(p => latest(p)[skill].abilityChange);
  assert.ok(changes[0] > 0 && changes.at(-1)! <= -3);
  assert.ok(changes.every((delta, i) => !i || delta <= changes[i - 1]));
  const top = latest(ratings.at(-1)!)[skill];
  assert.equal(top.sampleConfidence, 1);
  assert.ok(top.expectation! > top.performance!);
}
const split = play(base, { ...great, wickets: 1, runsConceded: 605 });
assert.ok(split.currentBatting > base.currentBatting && split.currentBowling < base.currentBowling);
assert.match(careerAbilityComment(split), /Batting improved.*Bowling declined/);
assert.equal(play(split, great), split);
assert.equal(play(split, poor, 2029), split);
const second = play(split, poor, 2031);
const third = play(second, season, 2032);
assert.deepEqual(third.careerState!.developmentEvidence!.map(row => row.season), [2031,2032]);
assert.deepEqual(clone(play(clone(second), season, 2032)), clone(third));
assert.equal(play(split, great, 2032).careerState!.consecutiveExcellentBattingSeasons, 1);
const negative = play({ ...split, currentBatting: 88 }, poor, 2031);
const withoutMemory = play({ ...split, currentBatting: 88,
  careerState: { ...split.careerState!, developmentEvidence: [] } }, poor, 2031);
assert.ok(latest(negative).batting.formAndInactivityLoss > latest(withoutMemory).batting.formAndInactivityLoss);
assert.equal(latest(negative).batting.performanceGrowth, 0);
near(latest(play(second, great, 2032)).batting.formAndInactivityLoss, 0);

// Whole points may become visible sooner in a decisive review, but adding
// the carried fraction must give the same result as the unrounded movement.
let alternating = durable({ ...base, currentBatting: 91, potentialBatting: 99 }, 50);
let rounded = 0;
for (let i = 0; i < 8; i++) {
  const before = alternating;
  alternating = play({ ...before, age: 24 + i }, i % 2 ? great : { ...season, runs: 345 }, 2030 + i);
  const summary = latest(alternating).batting;
  const movement = summary.opportunityGrowth + summary.performanceGrowth
    + summary.formAndInactivityLoss + summary.agingLoss;
  near(effective(alternating) - effective(before), movement);
  const carry = alternating.careerState!.battingDevelopmentBank;
  assert.ok(Math.abs(carry) < 1);
  if (summary.abilityChange * carry < 0) rounded++;
  if (i % 2) assert.ok(summary.performanceGrowth > 0);
  else assert.ok(summary.formAndInactivityLoss < 0);
}
assert.ok(rounded > 0);
const lostForm = { ...season, runs: 365, balls: 290, dismissals: 13 };
const reversal = play({ ...split, age: 26, currentBatting: 91 }, lostForm, 2031);
assert.ok(latest(reversal).batting.formAndInactivityLoss < 0, "a strong previous year cannot erase a full weak season");

// A player can defend 99 on exceptional production. A return to merely
// good output must matter immediately, even with two stellar years in hand.
const top = durable({ ...base, age: 23, currentBatting: 99, potentialBatting: 99,
  currentBowling: 99, potentialBowling: 99 }, 50);
const record = { ...great, runs: 895, balls: 418, dismissals: 11, wickets: 35, runsConceded: 298 };
const regular = { ...season, runs: 540, balls: 362, wickets: 19, runsConceded: 436 };
const defended = play({ ...play(top, record), age: 24 }, record, 2031);
assert.deepEqual([defended.currentBatting, defended.currentBowling], [99,99]);
const slipped = play({ ...defended, age: 25 }, regular, 2032);
assert.ok(slipped.currentBatting < 99 && slipped.currentBowling < 99);
const rebounded = play({ ...slipped, age: 26 }, record, 2033);
assert.ok(effective(rebounded) > effective(slipped));
assert.ok(rebounded.currentBowling + rebounded.careerState!.bowlingDevelopmentBank
  > slipped.currentBowling + slipped.careerState!.bowlingDevelopmentBank);
const onlyOne = play({ ...defended, age: 25 }, { ...record, matches: 1, battingInnings: 1, battingPositionSum: 1,
  runs: 120, balls: 64, dismissals: 0, wickets: 5, oversBowled: 4, runsConceded: 12 }, 2032);
for (const skill of ["batting","bowling"] as const) {
  assert.equal(latest(onlyOne)[skill].sampleConfidence, 0);
  assert.equal(latest(onlyOne)[skill].performanceGrowth, 0);
}

const legacy = clone(split);
delete legacy.careerState!.longevity;
delete legacy.careerState!.developmentEvidence;
const migrated = withDevelopmentProfile(legacy, 2030);
assert.equal(migrated.careerState!.longevity, split.careerState!.longevity);
assert.equal(withDevelopmentProfile(migrated, 2031), migrated);
assert.equal(migrated.currentBatting, legacy.currentBatting);
assert.deepEqual(migrated.careerState!.ratingHistory, legacy.careerState!.ratingHistory);
assert.equal(migrated.careerState!.battingDevelopmentBank, legacy.careerState!.battingDevelopmentBank);
const malformed = { ...base, potentialBatting: 61, potentialBowling: 75 };
const repaired = initializeCareerPlayers({ subject: malformed }, 2029).subject;
assert.deepEqual([repaired.currentBatting, repaired.potentialBatting, repaired.currentBowling, repaired.potentialBowling], [80,80,80,80]);
assert.equal(latest(play(malformed, empty)).batting.potentialChange, 0);
const profiles = Array.from({ length: 200 }, (_, i) =>
  withDevelopmentProfile({ ...base, id: "profile-" + i }, 2029).careerState!.longevity!);
assert.ok(profiles.every(n => n > 0 && n < 100) && new Set(profiles).size > 35);
assert.ok(profiles.filter(n => n > 85).length < 15);

// Check continuous age and ability effects, overlapping losses and settings.
const normal = durable(veteran, 50);
const spinner = { ...normal, bowlingStyle: "Spinner" as const };
assert.ok(physicalAge(normal, "bowling") > physicalAge(normal, "batting"));
assert.ok(physicalAge(spinner, "bowling") < physicalAge(spinner, "batting"));
assert.ok(physicalAge(durable(normal, 80), "bowling") < physicalAge(normal, "bowling"));
assert.ok(agingDecline(32) > 0 && agingDecline(35) < agingDecline(38));
assert.ok(latest(play(normal, great)).batting.agingLoss > latest(play(normal, poor)).batting.agingLoss);
assert.ok(latest(play(normal, season)).bowling.agingLoss < latest(play(spinner, season)).bowling.agingLoss);
assert.ok(latest(play(durable(normal, 85), season)).bowling.agingLoss > latest(play(normal, season)).bowling.agingLoss);
const fading = play(normal, season);
assert.equal(getPlayerCareerStage(fading, []), "Slowing Down");
assert.equal(getPlayerCareerStage({ ...base, age: 20 }, []), "Young Prospect");
assert.equal(calculateLowUsagePressure(1, 0, 1), 1);
const benched = play({ ...base, age: 31 }, empty);
near(latest(benched).batting.formAndInactivityLoss, 0);
assert.ok(latest(play(benched, empty, 2031)).batting.formAndInactivityLoss < 0);
near(latest(developPlayerAfterSeason(benched, empty, 2031, "verification", true)).batting.formAndInactivityLoss, 0);
const cameo = play(base, { ...season, runs: 40, balls: 8, wickets: 5, oversBowled: 1.2, runsConceded: 4 });
assert.equal(latest(cameo).batting.performanceGrowth, 0);
assert.equal(latest(cameo).bowling.performanceGrowth, 0);
const coach = (rating: number) => processPostSeasonCareer({
  players: { subject: base }, teams: {}, performance: { subject: great }, completedSeason: 2030, seed: "coach",
  careerStaff: { contracts: { coach: { teamId: "club", status: "contracted", roles: ["batting_coach"],
    roleRatings: { batting_coach: rating } } } } as unknown as CareerStaffState,
}).players.subject;
assert.ok(effective(coach(95)) > effective(coach(45)));
assert.deepEqual(latest(coach(95)).bowling, latest(coach(45)).bowling);

let combinations = 0;
for (const skill of ["batting", "bowling"] as const) for (let age = 17; age <= 45; age++) {
  for (const current of [70, 80, 85, 90, 94, 97, 99]) for (const longevity of [10, 50, 90]) {
    let previous = -Infinity;
    for (const performance of [.4,.8,1,1.2,1.5]) {
      const outcome = calculateAbilityChange({ skill, player: { ...base, age }, stats: season, performance,
        current, potential: 99, longevity, random: () => .5, meaningfulSample: true,
        consecutivePoorSeasons: 2, lowUsageSeasons: 0, injuryProtectedAbsence: false });
      const sum = outcome.naturalAndOpportunityGrowth + outcome.performanceGrowth
        + outcome.poorFormLoss - outcome.agingDecline;
      near(outcome.finalDelta, sum);
      assert.ok(outcome.finalDelta >= previous - 1e-8, JSON.stringify({ age, current, longevity, performance, skill }));
      if (age >= 40) assert.ok(outcome.finalDelta < 0);
      previous = outcome.finalDelta;
      combinations++;
    }
  }
}

// Real match references are used only transiently. International and domestic
// stats must be from the correct year and must not turn into IPL appearances.
const climate = (runs: number, balls = 12000) => ({ subject: { ...season, runs, balls } });
near(scoringClimate(climate(17400), []), 0);
near(scoringClimate(climate(26000), []), 22);
near(scoringClimate(climate(17400), [climate(18800),climate(16000),climate(0)]), 2);
assert.ok(scoringClimate(climate(40, 8), []) < .02);
assert.ok(performanceStandard("batting", 90, 16) > performanceStandard("batting", 90));
assert.ok(performanceStandard("bowling", 90, 16) < performanceStandard("bowling", 90));
const international = {
  season: 2031, profiles: { national: { fullPlayerId: base.id } },
  history: [{ season: 2030, seasonStats: { national: { ...great, innings: 14, notOuts: 2, bowlingBalls: 299 } } }],
} as unknown as InternationalCareerState;
const domestic = {
  season: 2030, playerStats: { "full:subject": { ...great, bowlingBalls: 194 }, other: great },
} as unknown as SmatSeason;
const opposition = { ...base, id: "opponent", currentBowling: 92 };
const fixture = (pitch: number) => ({ simulation: { conditions: { expectedScore: { min: pitch - 5, max: pitch + 5 } },
  innings: [{ legalBalls: 24, batting: [{ id: base.id, balls: 24 }], bowling: [{ id: opposition.id, balls: 24 }] }],
} as unknown as MatchSimulationRecord });
const players = { subject: base, opponent: opposition };
const context = buildDevelopmentContext(2030, [fixture(160)], players, domestic, international);
const easy = buildDevelopmentContext(2030, [fixture(200)], players);
assert.ok(context.subject.batting! > easy.subject.batting! && context.opponent.bowling! < easy.opponent.bowling!);
assert.equal(context.subject.international!.dismissals, 12);
assert.equal(context.subject.international!.oversBowled, 49.5);
assert.equal(context.subject.domestic!.oversBowled, 32.2);
assert.ok(!context.other);
assert.deepEqual(buildDevelopmentContext(2029, [], players, domestic, international), {});
assert.ok(competitionStandard("domestic", "bowling", 80, context.subject.domestic!)
  > competitionStandard("international", "bowling", 80, context.subject.international!));
const fromOutside = processPostSeasonCareer({ players, teams: {}, performance: {}, completedSeason: 2030,
  seed: "verification", developmentContext: context }).players.subject;
assert.equal(fromOutside.careerState!.lastSeasonMatches, 0);
assert.equal(fromOutside.careerState!.lastSeasonRuns, 0);
assert.equal(fromOutside.careerState!.lastSeasonWickets, 0);
assert.equal(fromOutside.careerState!.consecutiveExcellentBattingSeasons, 0);
assert.ok(latest(fromOutside).batting.performanceGrowth > 0);
assert.ok(latest(fromOutside).batting.sampleConfidence! <= .65);

// Forecasts use the actual per-skill room and respect custom world settings.
const prospect = { ...base, age: 19, currentBatting: 72, potentialBatting: 97 };
assert.ok(projectSkill(prospect, "batting", 3) > 72 && projectSkill(prospect, "batting", 3) < 82);
assert.ok(projectSkill(prospect, "batting", 3, undefined, true) > projectSkill(prospect, "batting", 3));
assert.ok(projectSkill(prospect, "batting", 3, 73, true) <= 73);
assert.ok(projectSkill(normal, "bowling", 3) < projectSkill(spinner, "bowling", 3));
const dual = { ...base, currentBatting: 85, potentialBatting: 85, currentBowling: 70, potentialBowling: 97 };
const prediction = forecastContribution(dual, 97, 3, .95);
near(prediction.seasons[2].ability - prediction.seasons[0].ability,
  .2 * (projectSkill(dual, "bowling", 2) - dual.currentBowling));
try {
  setActiveWorldRules({ playerGrowthPercent: 0, playerDeclinePercent: 0 });
  for (const bank of [-.92, .92]) {
    const stored = { ...normal, currentBatting: 91, careerState: { ...normal.careerState!, battingDevelopmentBank: bank } };
    const held = play(stored, empty);
    assert.equal(held.currentBatting, 91);
    near(held.careerState!.battingDevelopmentBank, bank);
  }
  for (const line of [poor, great]) for (const p of [prospect, normal]) {
    const result = play(p, line);
    assert.deepEqual([result.currentBatting, result.potentialBatting, result.currentBowling, result.potentialBowling],
      [p.currentBatting, p.potentialBatting, p.currentBowling, p.potentialBowling]);
    assert.equal(projectSkill(p, "bowling", 3, undefined, true), p.currentBowling);
  }
} finally {
  setActiveWorldRules(undefined);
}
console.log("Development lifecycle passed", combinations, "age, skill, rating, longevity and form combinations, history, saves, coaching, competitions, and forecasts.");
