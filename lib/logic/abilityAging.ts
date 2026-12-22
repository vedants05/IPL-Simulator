import type { Player } from "../types";
import { worldRules } from "./worldRules";

export type Discipline = "batting" | "bowling";

export function interpolateAnchors(value: number, anchors: ReadonlyArray<readonly [number, number]>): number {
  if (value <= anchors[0][0]) return anchors[0][1];
  for (let index = 1; index < anchors.length; index += 1) {
    const [upperValue, upperResult] = anchors[index];
    const [lowerValue, lowerResult] = anchors[index - 1];
    if (value <= upperValue) {
      const progress = (value - lowerValue) / (upperValue - lowerValue);
      return lowerResult + (upperResult - lowerResult) * progress;
    }
  }
  return anchors[anchors.length - 1][1];
}

export function naturalGrowthBase(age: number): number {
  return interpolateAnchors(age, [
    [17, 2.3],
    [18, 2.25],
    [19, 2.2],
    [20, 2.1],
    [21, 2],
    [22, 1.9],
    [23, 1.75],
    [24, 1.6],
    [25, 1.45],
    [26, 1.23],
    [27, 1],
    [28, 0.75],
    [29, 0.6],
    [30, 0.45],
    [31, 0.3],
    [32, 0.15],
    [33, 0],
  ]);
}

// The same physical profile is used for annual reviews and contract forecasts.
// A one-year shift moves the curve, without giving a player an age exemption.
export function physicalAge(player: Player, skill: Discipline, age = player.age, longevity = player.careerState?.longevity ?? 50) {
  const individual = (Math.min(100, Math.max(0, longevity)) - 50) / 20;
  const role = skill === "bowling"
    ? player.role === "Spin Bowler" || player.bowlingStyle === "Spinner" ? -1.25
      : player.paceSpeedBand === "express" ? 1.15 : player.paceSpeedBand === "medium" ? 0
        : player.paceSpeedBand === "fast_medium" ? .2 : .45
    : player.role === "WK-Batsman" ? 0.35 : player.isOpener ? 0 : player.isFinisher ? 0.15 : -0.45;
  return age + role - individual;
}

export function roleDeclineBase(player: Player, skill: Discipline): number {
  if (skill === "bowling") {
    if (player.role === "Spin Bowler" || player.bowlingStyle === "Spinner") return 0.82;
    if (player.role === "Pace Bowler" || player.bowlingStyle === "Pacer") return 1.1;
    return 0.9;
  }
  return player.role === "WK-Batsman" ? 1.05 : 0.95;
}

export function agingDecline(age: number): number {
  return interpolateAnchors(age, [
    [28, 0], [29, .05], [30, .15], [31, .3], [32, .5], [33, .8], [34, 1.15],
    [35, 1.55], [36, 2], [37, 2.55], [38, 3.2], [39, 4], [40, 5], [44, 10],
  ]);
}

export function declineProtectionLimit(age: number): number {
  return interpolateAnchors(age, [
    [30, .9], [32, .75], [34, .6], [36, .4], [38, .2], [40, .1], [44, 0],
  ]);
}

// Age-driven improvement becomes negligible at the very top. A genuine
// breakout can still earn points separately, even at 98.
export function highAbilityGrowthFactor(current: number): number {
  return interpolateAnchors(current, [
    [70, 1], [75, .95], [80, .8], [83, .65], [85, .5], [87, .35], [89, .23],
    [90, .17], [92, .09], [94, .04], [96, .01], [98, .002], [99, 0],
  ]);
}

export function headroomFactor(current: number, potential: number) {
  return .65 + .35 * (1 - Math.exp(-Math.max(0, potential - current) / 4));
}

export function learningFactor(player: Player, skill: Discipline, coachRating = 65) {
  const consistency = (skill === "batting" ? player.battingConsistency : player.bowlingConsistency) ?? 50;
  return 1 + .08 * Math.tanh((coachRating - 65) / 25) + .05 * Math.tanh((consistency - 50) / 25);
}

/** Expected development over a contract, assuming regular opportunities.
 * A scout's view of PA limits the forecast. It does not dictate the speed
 * of development. The upside scenario assumes strong seasons throughout. */
export function projectSkill(player: Player, skill: Discipline, seasons: number,
  ceiling = skill === "batting" ? player.potentialBatting : player.potentialBowling,
  upside = false) {
  const rules = worldRules();
  let ability = skill === "batting" ? player.currentBatting : player.currentBowling;
  const limit = Math.max(ability, Math.min(99, ceiling ?? ability));
  const last = player.careerState?.developmentEvidence?.at(-1)?.[skill];
  const evidence = last ? Math.tanh((last.score - 1) * 3) * last.confidence : 0;
  const learning = learningFactor(player, skill);
  const base = roleDeclineBase(player, skill);
  for (let i = 0; i < Math.min(seasons, 10); i++) {
    const age = player.age + i;
    const physical = physicalAge(player, skill, age);
    const form = upside ? .85 : evidence / (1 + i);
    const difficulty = highAbilityGrowthFactor(ability);
    const growth = naturalGrowthBase(age) * difficulty * (.84 + .25 * form)
      + Math.max(0, form) * (.35 + .65 * difficulty) * Math.min(1, Math.max(0, (36 - physical) / 5));
    const decline = agingDecline(physical) * base * (1 - declineProtectionLimit(physical) * (.3 + .3 * form))
      + Math.max(0, -form) * .75;
    ability = Math.min(limit, Math.max(0, ability
      + growth * headroomFactor(ability, limit) * learning * rules.playerGrowthPercent / 100
      - decline * rules.playerDeclinePercent / 100));
  }
  return ability;
}

export function projectedPrimaryAbility(p: Player, years: number, ceiling?: number, upside = false) {
  return projectSkill(p, p.currentBowling > p.currentBatting ? "bowling" : "batting", years, ceiling, upside);
}
