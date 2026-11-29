import type { Player } from "@/lib/types";
import { getBowlingFamily, getPlayerPhaseRating, getRelativePhaseSignal, type InningsPhase } from "./matchSimulation";
import type { OverAssignment } from "./tacticalMatchPlan";
import type { BowlingMiddlePlan } from "./teamTactics";

export function suggestBowlingOvers(
  bowlers: Player[],
  existing: (OverAssignment | null)[],
  middle: BowlingMiddlePlan,
  preserveAll = false,
): (OverAssignment | null)[] {
  const fixed = existing.map(slot => slot && (preserveAll || (slot.mode === "fixed" && !slot.suggested)) ? slot : null);
  const phaseAt = (index: number) => index < 6 ? "powerplay" : index < 15 ? "middle" : "death";
  const families = bowlers.map(getBowlingFamily);
  const mainBowlers = new Set(bowlers.map((player, index) => ({ index, rating: player.currentBowling }))
    .sort((a, b) => b.rating - a.rating).slice(0, 5).map(entry => entry.index));
  const frontlineThreshold = [...bowlers].sort((a, b) => b.currentBowling - a.currentBowling)[Math.min(4, bowlers.length - 1)]?.currentBowling ?? 0;
  const qualityByPhase = {
    powerplay: bowlers.map(player => bowlingQuality(player, "powerplay")),
    middle: bowlers.map(player => bowlingQuality(player, "middle")),
    death: bowlers.map(player => bowlingQuality(player, "death")),
  };
  // Reserve a specialist's useful phase before versatile bowlers consume it.
  // Bound this opportunity cost so a much weaker specialist cannot leapfrog
  // the main attack solely because they have no useful alternative phase.
  const phases = ["powerplay", "middle", "death"] as const;
  const phaseOpportunity = Object.fromEntries(phases.map(phase => {
    const bestAbility = Math.max(0, ...bowlers.filter(player =>
      (getPlayerPhaseRating(player, "bowling", phase) ?? 50) > 45).map(player => player.currentBowling));
    return [phase, bowlers.map((player, index) => {
      const rating = getPlayerPhaseRating(player, "bowling", phase);
      if (rating == null || rating <= 50) return 0;
      const alternative = Math.max(...phases.filter(other => other !== phase).map(other => qualityByPhase[other][index]));
      const scarcity = Math.max(0, Math.min(12, (qualityByPhase[phase][index] - alternative) * 0.25));
      const competitive = Math.max(0, Math.min(1, (player.currentBowling - bestAbility + 12) / 6));
      return scarcity * competitive;
    })];
  })) as Record<InningsPhase, number[]>;
  for (const phase of phases) {
    qualityByPhase[phase] = qualityByPhase[phase].map((quality, index) => quality + phaseOpportunity[phase][index]);
  }
  const openingRank = bowlers.map((player, index) => ({
    index,
    pace: families[index] === "pace",
    quality: qualityByPhase.powerplay[index],
    ability: player.currentBowling,
  })).sort((a, b) => Number(b.pace) - Number(a.pace) || b.quality - a.quality || b.ability - a.ability);
  const openingPriority = bowlers.map((_, index) => openingRank.findIndex(entry => entry.index === index));
  const spinTarget = middle === "pace" ? 2 : middle === "spin-choke" ? 7 : 6;
  const fixedIndices = fixed.map(slot => slot ? bowlers.findIndex(p => p.id === slot.playerId) : -1);
  const reserved = bowlers.map((_, i) => fixedIndices.filter(index => index === i).length);
  const openingPacers = new Set(openingRank
    .filter(entry => entry.pace)
    .slice(0, 2)
    .map(({ index }) => index));
  const openNewBallSlots = fixed.slice(0, 4).filter(slot => !slot).length;
  const openingReserve = bowlers.map((_, i) => {
    if (!openingPacers.has(i)) return 0;
    const assignedOpeningOvers = fixedIndices.slice(0, 4).filter(index => index === i).length;
    return Math.min(openNewBallSlots, Math.max(0, 2 - assignedOpeningOvers));
  });
  const options = [...bowlers.map((_, i) => i), -1];
  const initial = { picks: [...fixedIndices], used: reserved, spinOvers: 0, score: 0 };
  let states = [initial];

  for (let over = 19; over >= 0; over--) {
    const phase = phaseAt(over);
    const quality = qualityByPhase[phase];
    const next: typeof states = [];
    for (const state of states) {
      const candidates = fixed[over] ? [fixedIndices[over]] : options;
      for (const i of candidates) {
        if (!fixed[over] && i >= 0 && (state.used[i] >= 4 || state.picks[over + 1] === i || fixedIndices[over - 1] === i)) continue;
        const picks = [...state.picks];
        const used = [...state.used];
        picks[over] = i;
        let score = state.score;
        let spinOvers = state.spinOvers;
        if (i >= 0) {
          if (!fixed[over]) {
            used[i]++;
            // Keep two overs available for a new-ball spell while planning backward.
            if (over >= 4 && used[i] > 4 - openingReserve[i]) score -= 35;
          }
          score += 1000 + quality[i];
          if (over < 4 && families[i] === "pace") score += over < 3 ? 24 : 14;
          if (phase === "death" && families[i] === "pace") score += 6;
          if ((over === 4 || over === 5) && families[i] === "spin") score += 6;
          // Score over 3 too, so the reverse search retains strong opening
          // candidates before it reaches over 1.
          if (over === 2) score += Math.max(0, 20 - openingPriority[i] * 10);
          // Reward the first three overs from stronger bowlers, with a smaller
          // incentive to use their fourth when the phase matchup calls for it.
          const laterOvers = picks.slice(over + 1).filter(pick => pick === i).length;
          // A useful sixth option can cover one suitable middle over, but does
          // not receive a quota or displace a substantially stronger bowler.
          const phaseRating = getPlayerPhaseRating(bowlers[i], "bowling", phase);
          if (!mainBowlers.has(i) && phase === "middle" && (phaseRating ?? 50) > 50) {
            const gap = Math.max(0, frontlineThreshold - bowlers[i].currentBowling);
            score += laterOvers === 0 ? Math.max(0, 8 - gap) : -8 * laterOvers;
            score -= gap * Math.min(2, laterOvers) * 2;
          }
          if (laterOvers < 3) score += Math.max(0, bowlers[i].currentBowling - 65) * 0.65;
          const phaseOvers = picks.slice(over + 1).filter((pick, j) => pick === i && phaseAt(over + 1 + j) === phase).length;
          if (phase !== "middle") score += phaseOvers === 1 ? 8 : phaseOvers >= 2 ? -25 : 0;
          // Prioritise a paired opening spell over small gains in phase fit.
          if (families[i] === "pace") {
            if (over === 0 && picks[2] === i) score += 30 + Math.max(0, 30 - openingPriority[i] * 15);
            if (over === 1 && picks[3] === i) score += 30;
          }
          // A new bowler often starts the middle overs and returns for over 9.
          if (over === 6 && picks[8] === i) score += 12;
          if (over < 6 && picks[6] === i && !picks.slice(over + 1, 6).includes(i)) score -= 10;
          // Bring an opener back at the death when their phase fit supports it.
          if (over < 4 && picks.slice(15).includes(i) && !picks.slice(over + 1, 4).includes(i)) score += 14;
          // Give the finishers a chance to alternate late, with a light
          // preference so the best matchup can still change from over to over.
          if ((over === 16 || over === 17) && picks[over + 2] === i) score += 7;
          if (over === 5 && picks[7] === i) score += 10;
          if (state.picks[over + 2] === i && state.picks[over + 4] === i) {
            score -= state.picks[over + 6] === i ? 180 : 20;
          }
          if (phase === "middle" && families[i] === "spin") {
            score += spinOvers < spinTarget ? (middle === "pace" ? 3 : 14) : -12;
            spinOvers++;
          } else if (phase === "middle" && middle === "pace") {
            score += 9;
          }
        }
        next.push({ picks, used, spinOvers, score });
      }
    }
    states = next.sort((a, b) => b.score - a.score).slice(0, 240);
  }

  const picks = states[0].picks;
  improveEarlyPhaseFit(picks, fixed, qualityByPhase, families, middle, spinTarget);
  return picks.map((pick, over) => {
    if (fixed[over]) return fixed[over];
    if (pick < 0) return null;
    const phase = phaseAt(over);
    const phaseCount = picks.filter((other, index) => other === pick && phaseAt(index) === phase).length;
    const fixedOpeningSpell = over < 4 && families[pick] === "pace" && picks[openingPartner(over)] === pick;
    const mode = fixedOpeningSpell || (phase === "death" && phaseCount >= 2) ? "fixed" : "preferred";
    return { playerId: bowlers[pick].id, mode, suggested: true };
  });
}

function openingPartner(over: number): number {
  return over < 2 ? over + 2 : over - 2;
}

function improveEarlyPhaseFit(
  picks: number[],
  fixed: (OverAssignment | null)[],
  quality: Record<InningsPhase, number[]>,
  families: ReturnType<typeof getBowlingFamily>[],
  middle: BowlingMiddlePlan,
  spinTarget: number,
) {
  let middleSpin = picks.slice(6, 15).filter(pick => families[pick] === "spin").length;
  const mixWeight = middle === "balanced" ? 3 : 8;

  // The backward search can prune a useful trade between phases. Compare the
  // two assignments together while keeping each bowler's workload and death overs.
  for (let pass = 0; pass < 6; pass++) {
    let best: { early: number; later: number; gain: number; spinChange: number } | undefined;
    const mixGap = Math.abs(middleSpin - spinTarget);
    for (let early = 0; early < 6; early++) {
      const opener = picks[early];
      if (fixed[early] || opener < 0) continue;
      // Keep the opening pairs at overs 1 and 3 or 2 and 4 together.
      if (early < 4 && picks[openingPartner(early)] === opener) continue;
      for (let later = 6; later < 15; later++) {
        const middleBowler = picks[later];
        if (fixed[later] || middleBowler < 0 || middleBowler === opener) continue;
        if (early < 4 && families[opener] === "pace" && families[middleBowler] !== "pace") continue;
        const spinChange = Number(families[opener] === "spin") - Number(families[middleBowler] === "spin");
        const mixCost = Math.max(0, Math.abs(middleSpin + spinChange - spinTarget) - mixGap) * mixWeight;
        const gain = quality.powerplay[middleBowler] + quality.middle[opener]
          - quality.powerplay[opener] - quality.middle[middleBowler] - mixCost;
        if (gain <= (best?.gain ?? 0.01)) continue;
        if (!canSwapInto(picks, early, later) || !canSwapInto(picks, later, early)) continue;
        best = { early, later, gain, spinChange };
      }
    }
    if (!best) break;
    const { early, later, spinChange } = best;
    [picks[early], picks[later]] = [picks[later], picks[early]];
    middleSpin += spinChange;
  }
}

function canSwapInto(picks: number[], destination: number, source: number): boolean {
  const bowler = picks[source];
  const staysHere = (over: number) => over !== source && picks[over] === bowler;
  if (staysHere(destination - 1) || staysHere(destination + 1)) return false;
  // Avoid introducing a four-over spell on alternate overs.
  for (let start = destination - 6; start <= destination; start += 2) {
    if ([start, start + 2, start + 4, start + 6].every(over => over === destination || staysHere(over))) return false;
  }
  return true;
}

function bowlingQuality(player: Player, phase: InningsPhase): number {
  // Phase ratings describe a player's strengths relative to their own profile.
  const phaseFit = getRelativePhaseSignal(player, "bowling", phase) * 24;
  const rating = getPlayerPhaseRating(player, "bowling", phase);
  // Use the same thresholds as the planner's red/yellow phase cells. Missing
  // ratings are neutral; weak phases remain usable when the attack needs them.
  const weakness = rating != null && rating <= 40 ? 85 : rating != null && rating <= 45 ? 45 : 0;
  return player.currentBowling * 0.8 + Math.max(-8, Math.min(8, phaseFit))
    + (player.bowlingEconomyControl ?? 60) * (phase === "death" ? 0.28 : 0.16) - weakness;
}
