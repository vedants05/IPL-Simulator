import type { Player } from "@/lib/types";
import type { MatchPitchProfile } from "@/lib/data/matchVenues";
import { attributeSignal, consistencyMultiplier } from "./compactMatchAttributes";
import { getBowlingFamily, getRelativePhaseSignal } from "./matchSimulation";
import type { SmatInningsScorecard, SmatSquadPlayer } from "./smat";

export function smatMatchRandom(seed: number): () => number {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let n = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    n ^= n + Math.imul(n ^ (n >>> 7), 61 | n);
    return ((n ^ (n >>> 14)) >>> 0) / 4294967296;
  };
}

const clamp = (n: number, low: number, high: number) => Math.max(low, Math.min(high, n));
const phases = ["powerplay", "middle", "death"] as const;

interface InningsOptions {
  phaseLeaders?: string[][];
  players?: Record<string, Player>;
  target?: number;
  superOver?: boolean;
  final?: boolean;
  profile?: MatchPitchProfile;
  boundaryBoost?: number;
  wicketAdjustment?: number;
  matchupScale?: number;
  domestic?: boolean;
}

// Powerplay, middle overs and death adjustments calibrated against recent SMAT innings.
const domesticFours = [0.018, -0.026, -0.020];
const domesticSixes = [-0.014, 0.014, 0.033];
const domesticWickets = [-0.008, -0.002, 0.029];

type InningsPlayer = Pick<SmatSquadPlayer, "id" | "name" | "fullPlayerId" | "role" | "batting" | "bowling">
  & { aggression?: number; consistency?: number };

export function simulateSmatInnings(
  batters: InningsPlayer[],
  bowlers: InningsPlayer[],
  roll: () => number,
  pitch: number,
  { players, target, superOver = false, final = false, profile, boundaryBoost = 0, wicketAdjustment = 0, matchupScale = 1, domestic = false, phaseLeaders }: InningsOptions = {},
): { runs: number; wickets: number; card: SmatInningsScorecard } {
  const batting: SmatInningsScorecard["batting"] = batters.map(({ id, name }) => ({
    playerId: id, name, runs: 0, balls: 0, dismissed: false,
  }));
  const bowling: SmatInningsScorecard["bowling"] = bowlers.map(({ id, name }) => ({
    playerId: id, name, balls: 0, runs: 0, wickets: 0,
  }));
  const batterTraits = batters.map(({ fullPlayerId, aggression, consistency: baselineConsistency }) => {
    const player = fullPlayerId && players?.[fullPlayerId];
    if (!player) return aggression === undefined ? undefined : {
      aggression: attributeSignal(aggression) * 0.035,
      form: (roll() - 0.5) * 10 * consistencyMultiplier(baselineConsistency),
      pressure: 0, occasion: 0, pace: 0, spin: 0, phase: [0, 0, 0],
    };
    const consistency = player.battingConsistency ?? player.consistency;
    return {
      aggression: attributeSignal(player.battingAggression ?? player.aggression) * 0.035,
      form: consistency === undefined ? 0 : (roll() - 0.5) * 10 * consistencyMultiplier(consistency),
      pressure: attributeSignal(player.pressureRating) * 5,
      occasion: final ? attributeSignal(player.bigMatchRating) * 5 : 0,
      pace: attributeSignal(player.paceRating) * 4,
      spin: attributeSignal(player.spinRating) * 4,
      phase: phases.map(phase => getRelativePhaseSignal(player, "batting", phase) * 8),
    };
  });
  const bowlerTraits = bowlers.map(({ fullPlayerId }) => {
    const player = fullPlayerId && players?.[fullPlayerId];
    if (!player) return undefined;
    const consistency = player.bowlingConsistency ?? player.consistency;
    return {
      economy: attributeSignal(player.bowlingEconomyControl),
      form: consistency === undefined ? 0 : (roll() - 0.5) * 10 * consistencyMultiplier(consistency),
      pressure: attributeSignal(player.pressureRating) * 4,
      occasion: final ? attributeSignal(player.bigMatchRating) * 5 : 0,
      phase: phases.map(phase => getRelativePhaseSignal(player, "bowling", phase) * 8),
    };
  });
  const bowlingFamilies = bowlers.map(({ role, fullPlayerId }) =>
    getBowlingFamily((fullPlayerId && players?.[fullPlayerId]) || { role, bowlingStyle: null }));
  const basePitchWicketEffect = -pitch * 0.18;
  const limit = superOver ? 6 : 120;
  const wicketLimit = superOver ? 2 : 10;
  let runs = 0;
  let wickets = 0;
  let balls = 0;
  let extras = 0;
  let striker = 0;
  let nonStriker = 1;
  let lastBowler = -1;
  let activeBowler = 0;
  let pitchWicketEffect = basePitchWicketEffect;
  let overStartRuns = 0;
  let nextOver = true;
  let battersUsed = 2;
  let fourAdjustment = 0;
  let sixAdjustment = 0;
  let phaseWicketAdjustment = 0;
  while (balls < limit && wickets < wicketLimit && (target === undefined || runs < target)) {
    const powerplay = !superOver && balls < 36;
    const death = superOver || balls >= 90;
    const phase = powerplay ? 0 : death ? 2 : 1;
    if (nextOver) {
      nextOver = false;
      if (domestic) {
        fourAdjustment = domesticFours[phase];
        sixAdjustment = domesticSixes[phase];
        phaseWicketAdjustment = domesticWickets[phase];
      }
      const oversLeft = (limit - balls) / 6;
      const alternatingSlots = Math.floor(oversLeft / 2);
      // Reserve enough overs to finish without using a bowler twice in succession.
      let remainingCapacity = oversLeft;
      if (oversLeft <= 7) {
        remainingCapacity = 0;
        for (const bowler of bowling) remainingCapacity += Math.min(4 - bowler.balls / 6, alternatingSlots);
      }
      let best = -Infinity;
      for (let index = 0; index < bowlers.length; index++) {
        if (index === lastBowler || bowling[index].balls >= 24) continue;
        if (remainingCapacity < oversLeft &&
            (remainingCapacity < oversLeft - 1 || oversLeft % 2 === 0 || 4 - bowling[index].balls / 6 <= alternatingSlots)) continue;
        const style = bowlers[index].role;
        const phaseFit = style === "Spin Bowler" ? (powerplay || death ? -7 : 5)
          : style === "Pace Bowler" && (powerplay || death) ? 4 : 0;
        const traits = bowlerTraits[index];
        const id = bowlers[index].id;
        const priority = phaseLeaders?.[phase].includes(id) ? 20 : 0;
        const reserve = !death && phaseLeaders?.[2].includes(id)
          && bowling[index].balls >= (phaseLeaders[2][0] === id ? 6 : 12);
        const value = bowlers[index].bowling + phaseFit + priority - (reserve ? 80 : 0)
          + (traits ? traits.phase[phase] + traits.form + traits.occasion : 0) + roll() * 10;
        if (value > best) {
          best = value;
          activeBowler = index;
        }
      }
      lastBowler = activeBowler;
      overStartRuns = bowling[activeBowler].runs;
      const family = bowlingFamilies[activeBowler];
      const phaseWeight = family === "pace" ? (powerplay ? 1 : 0.5) : phase === 1 ? 1 : 0.45;
      pitchWicketEffect = basePitchWicketEffect + (family ? profile?.[family] ?? 0 : 0) * phaseWeight * 0.02;
    }
    const batter = batting[striker];
    const bowler = bowling[activeBowler];
    const battingTraits = batterTraits[striker];
    const bowlingTraits = bowlerTraits[activeBowler];
    const economy = bowlingTraits?.economy ?? 0;
    battersUsed = Math.max(battersUsed, striker + 1, nonStriker + 1);
    // A wide adds a run without using a legal ball or changing the strike.
    if (roll() < clamp(0.026 - (bowlers[activeBowler].bowling - 65) * 0.00045 - economy * 0.009, 0.009, 0.045)) {
      extras++;
      runs++;
      bowler.runs++;
      continue;
    }
    const settled = Math.min(batter.balls, 20) * 0.0009;
    const chasePressure = target === undefined ? 0 : clamp(((target - runs) * 6 / (limit - balls) - 8.3) * 0.009, -0.025, 0.065);
    const pressure = superOver ? 1 : Math.max(0, chasePressure) / 0.065;
    const style = bowlers[activeBowler].role;
    const battingBonus = battingTraits
      ? battingTraits.phase[phase] + battingTraits.form + battingTraits.occasion + battingTraits.pressure * pressure
        + (style === "Pace Bowler" ? battingTraits.pace : style === "Spin Bowler" ? battingTraits.spin : 0)
      : 0;
    const bowlingBonus = bowlingTraits
      ? bowlingTraits.phase[phase] + bowlingTraits.form + bowlingTraits.occasion + bowlingTraits.pressure * pressure
      : 0;
    const matchup = (batters[striker].batting - bowlers[activeBowler].bowling) * matchupScale + battingBonus - bowlingBonus;
    const attack = (death ? 0.047 : powerplay ? 0.019 : -0.012) + chasePressure + (battingTraits?.aggression ?? 0);
    const wicketChance = clamp(0.054 + wicketAdjustment + phaseWicketAdjustment - matchup * 0.00135 - settled + attack * 0.28 + pitchWicketEffect, 0.016, 0.17);
    const sixChance = clamp(0.038 + boundaryBoost * 0.4 + sixAdjustment + matchup * 0.0007 + attack * 0.43 + settled * 0.65 + pitch * 0.28 - economy * 0.008, 0.008, 0.14);
    const fourChance = clamp(0.115 + boundaryBoost * 0.6 + fourAdjustment + matchup * 0.0014 + attack * 0.50 + settled + pitch * 0.55 - economy * 0.017, 0.035, 0.24);
    const outcome = roll();
    balls++;
    batter.balls++;
    bowler.balls++;
    if (outcome < wicketChance) {
      batter.dismissed = true;
      wickets++;
      if (roll() >= 0.045) bowler.wickets++; // A run-out is a team wicket.
      if (wickets < wicketLimit) striker = wickets + 1;
    } else {
      const scoring = outcome - wicketChance;
      const scored = scoring < sixChance ? 6 : scoring < sixChance + fourChance ? 4
        : scoring < sixChance + fourChance + 0.009 ? 3
        : scoring < sixChance + fourChance + 0.094 ? 2
        : scoring < sixChance + fourChance + 0.429 ? 1 : 0;
      batter.runs += scored;
      bowler.runs += scored;
      runs += scored;
      if (scored === 4) batter.fours = (batter.fours ?? 0) + 1;
      if (scored === 6) batter.sixes = (batter.sixes ?? 0) + 1;
      if (scored % 2) [striker, nonStriker] = [nonStriker, striker];
    }
    if (balls % 6 === 0) {
      nextOver = true;
      if (bowler.runs === overStartRuns) bowler.maidens = (bowler.maidens ?? 0) + 1;
      [striker, nonStriker] = [nonStriker, striker];
    }
  }
  return {
    runs, wickets,
    card: { batting, bowling: bowling.filter((row) => row.balls || row.runs), balls, extras, battersUsed },
  };
}
