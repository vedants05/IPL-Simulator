import type { Player } from "@/lib/types";
import { paceSelectionBonus } from "./paceExperience";

import { MIN_BOWLING_OPTION_RATING } from "./lineupPlanner";
import { findSpecialOpenerPair, SPECIAL_OPENER_PAIRS } from "./openerPairs";
import { getBattingRoleFit } from "./playerBattingPositions";
import { worldRules } from "./worldRules";
import { effectiveWicketkeepingRating, selectPreferredKeeper } from "./wicketkeeping";

export type AiLineupMode = "battingFirst" | "bowlingFirst";

export interface AiLineupPlan {
  startingXI: string[];
  impactPlayerId: string | null;
  likelyOutgoingPlayerId: string | null;
  impactBattingPosition?: number | null;
  captainId: string | null;
  viceCaptainId: string | null;
  usesProvisionalCaptain: boolean;
  validationIssues?: string[];
}

export interface AiMatchLineups {
  battingFirst: AiLineupPlan;
  bowlingFirst: AiLineupPlan;
}

export interface AiLineupOptions {
  captainId?: string | null;
  viceCaptainId?: string | null;
  useProvisionalCaptain?: boolean;
}

export { SPECIAL_OPENER_PAIRS };

export const currentAbility = (player: Player) => (
  Math.max(player.currentBatting ?? 0, player.currentBowling ?? 0)
);

export const isAiBowlingOption = (player: Player) => (
  (player.currentBowling ?? 0) >= MIN_BOWLING_OPTION_RATING
  && (
    player.role === "All-Rounder"
    || player.role === "Pace Bowler"
    || player.role === "Spin Bowler"
  )
);

export const isSuperstarYoungster = (player: Player) => (
  player.age <= 25
  && currentAbility(player) >= 72
  && Math.max(player.potentialBatting ?? 0, player.potentialBowling ?? 0) >= 88
);

const isKeeper = (player: Player) => (
  player.role === "WK-Batsman"
  || Boolean(player.isWicketkeeper)
  || Boolean(player.isPartTimeWk)
);

const isOverseas = (player: Player) => player.nationality === "Overseas";

export const isImpactPlayerWithinOverseasLimit = (
  startingXI: readonly Player[],
  impactPlayer: Player,
) => (
  startingXI.filter(isOverseas).length + (isOverseas(impactPlayer) ? 1 : 0) <= worldRules().maxOverseasInXI
);

export const isBattingOption = (player: Player) => (
  player.role === "Batsman"
  || player.role === "WK-Batsman"
  || player.role === "All-Rounder"
);

/** A bowling all-rounder needs a usable batting skill to count towards depth. */
export const countsForBattingDepth = (player: Player) =>
  isGenuineBatter(player) || (player.role === "All-Rounder" && player.currentBatting >= 70);

export const battingDepthTarget = (mode: AiLineupMode) => mode === "battingFirst" ? 8 : 7;

export function selectBattingFirstImpactBowler(
  candidates: readonly Player[],
): Player | null {
  return [...candidates]
    .filter(isAiBowlingOption)
    .sort((left, right) => (
      (right.currentBowling ?? 0) - (left.currentBowling ?? 0)
      || currentAbility(right) - currentAbility(left)
      || (right.reputation ?? 0) - (left.reputation ?? 0)
    ))[0] ?? null;
}

export function selectBattingFirstOutgoingBatter(
  startingXI: readonly Player[],
  protectedIds: ReadonlySet<string> = new Set(),
): Player | null {
  const primaryKeeper = selectPreferredKeeper(startingXI);

  const rankedBowlers = startingXI
    .filter(isAiBowlingOption)
    .sort((left, right) => (
      (right.currentBowling ?? 0) - (left.currentBowling ?? 0)
      || currentAbility(right) - currentAbility(left)
    ));
  const requiredBowlerIds = new Set(rankedBowlers.slice(0, 4).map((player) => player.id));
  const fifthBowler = rankedBowlers[4];
  if (fifthBowler && (fifthBowler.currentBowling ?? 0) > 74) {
    requiredBowlerIds.add(fifthBowler.id);
  }

  const isRestricted = (player: Player) => (
    protectedIds.has(player.id)
    || player.id === primaryKeeper?.id
    || (player.reputation ?? 0) >= 10
    || requiredBowlerIds.has(player.id)
  );
  const specialistBatters = startingXI.filter((player) => (
    (player.role === "Batsman" || player.role === "WK-Batsman")
    && !isRestricted(player)
  ));
  const nonBowlingBatters = specialistBatters.filter((player) => !isAiBowlingOption(player) && !isKeeper(player));
  const battingSort = (left: Player, right: Player) => (
    (left.currentBatting ?? 0) - (right.currentBatting ?? 0)
    || currentAbility(left) - currentAbility(right)
  );

  if (nonBowlingBatters.length > 0) {
    return [...nonBowlingBatters].sort(battingSort)[0];
  }
  if (specialistBatters.length > 0) {
    return [...specialistBatters].sort(battingSort)[0];
  }

  return startingXI
    .filter((player) => player.role === "All-Rounder" && !isRestricted(player))
    .sort((left, right) => (
      (left.currentBowling ?? 0) - (right.currentBowling ?? 0)
      || (left.currentBatting ?? 0) - (right.currentBatting ?? 0)
    ))[0] ?? null;
}

const HIGH_BATTING_RATING = 82;
// Elite impact batters should only be preferred once we know they can enter
// in a role that suits them.  This keeps a high rating from being translated
// into an arbitrary batting slot that displaces stronger, well-positioned
// starters.
const PREMIUM_IMPACT_BATTING_RATING = 85;

/**
 * If a bowl-first plan's middle-order impact batter is weaker than every
 * batter in positions 3-7, use the strongest eligible finisher instead. A
 * finisher is intentionally introduced at eight so the top seven remain the
 * established middle order.
 */
function sanitizeImpactPlayerOverseasLimit(
  squad: readonly Player[],
  startingXI: readonly Player[],
  impactPlayer: Player | null,
  mode: AiLineupMode = "bowlingFirst",
): Player | null {
  if (!impactPlayer) return null;
  const startersOverseas = startingXI.filter(isOverseas).length;
  if (startersOverseas < worldRules().maxOverseasInXI || !isOverseas(impactPlayer)) return impactPlayer;

  const startingIds = new Set(startingXI.map((p) => p.id));
  const legalBench = squad
    .filter((p) => (
      !startingIds.has(p.id)
      && (mode === "battingFirst" ? isAiBowlingOption(p) : isBattingOption(p))
      && isImpactPlayerWithinOverseasLimit(startingXI, p)
    ))
    .sort((left, right) => (
      (mode === "bowlingFirst"
        ? (right.currentBatting ?? 0) - (left.currentBatting ?? 0)
        : (right.currentBowling ?? 0) - (left.currentBowling ?? 0))
      || currentAbility(right) - currentAbility(left)
      || (right.reputation ?? 0) - (left.reputation ?? 0)
    ));

  return legalBench[0] ?? null;
}

export function applyBowlingFirstImpactFinisherRule(
  squad: readonly Player[],
  startingXI: readonly Player[],
  impactPlayer: Player | null,
): { player: Player | null; forcePosition8: boolean; replacedOpener: boolean } {
  const safeImpactPlayer = sanitizeImpactPlayerOverseasLimit(squad, startingXI, impactPlayer, "bowlingFirst");
  if (
    !safeImpactPlayer
    || !isBattingOption(safeImpactPlayer)
    || isRecognisedOpener(safeImpactPlayer)
    || safeImpactPlayer.isFinisher
  ) {
    return { player: safeImpactPlayer, forcePosition8: false, replacedOpener: false };
  }

  const middleOrder = startingXI.slice(2, 7);
  const impactBattingRating = safeImpactPlayer.currentBatting ?? 0;
  if (
    middleOrder.length !== 5
    || !middleOrder.every((player) => impactBattingRating < (player.currentBatting ?? 0))
  ) {
    return { player: safeImpactPlayer, forcePosition8: false, replacedOpener: false };
  }

  const startingIds = new Set(startingXI.map((player) => player.id));
  const finisher = squad
    .filter((player) => (
      !startingIds.has(player.id)
      && isBattingOption(player)
      && Boolean(player.isFinisher)
      && isImpactPlayerWithinOverseasLimit(startingXI, player)
    ))
    .sort((left, right) => (
      (right.currentBatting ?? 0) - (left.currentBatting ?? 0)
      || currentAbility(right) - currentAbility(left)
      || (right.reputation ?? 0) - (left.reputation ?? 0)
    ))[0] ?? null;

  return finisher
    ? { player: finisher, forcePosition8: true, replacedOpener: false }
    : { player: safeImpactPlayer, forcePosition8: false, replacedOpener: false };
}

/**
 * Resolves the complete bowl-first batting impact rule chain. A weak opener
 * selected for #1/#2 is replaced by the strongest middle-order option, which
 * then flows through the middle-order/finisher rule above.
 */
export function resolveBowlingFirstImpactPlayer(
  squad: readonly Player[],
  startingXI: readonly Player[],
  impactPlayer: Player | null,
  impactPosition?: number | null,
): { player: Player | null; forcePosition8: boolean; replacedOpener: boolean } {
  const safeImpactPlayer = sanitizeImpactPlayerOverseasLimit(squad, startingXI, impactPlayer, "bowlingFirst");
  const bothStartingOpeners = Boolean(startingXI[0] && startingXI[1] && isRecognisedOpener(startingXI[0]) && isRecognisedOpener(startingXI[1]));
  const isWeakStartingOpener = Boolean(
    safeImpactPlayer
    && isRecognisedOpener(safeImpactPlayer)
    && (impactPosition === 1 || impactPosition === 2)
    && bothStartingOpeners
    && (safeImpactPlayer.currentBatting ?? 0) < (startingXI[0]?.currentBatting ?? 0)
    && (safeImpactPlayer.currentBatting ?? 0) < (startingXI[1]?.currentBatting ?? 0),
  );

  if (!isWeakStartingOpener) {
    return applyBowlingFirstImpactFinisherRule(squad, startingXI, safeImpactPlayer);
  }

  const startingIds = new Set(startingXI.map((player) => player.id));
  const middleOrderImpact = squad
    .filter((player) => (
      !startingIds.has(player.id)
      && isBattingOption(player)
      && !isRecognisedOpener(player)
      && !player.isFinisher
      && isImpactPlayerWithinOverseasLimit(startingXI, player)
    ))
    .sort((left, right) => (
      (right.currentBatting ?? 0) - (left.currentBatting ?? 0)
      || currentAbility(right) - currentAbility(left)
      || (right.reputation ?? 0) - (left.reputation ?? 0)
    ))[0] ?? null;

  if (!middleOrderImpact) {
    return { player: safeImpactPlayer, forcePosition8: false, replacedOpener: false };
  }

  const resolved = applyBowlingFirstImpactFinisherRule(squad, startingXI, middleOrderImpact);
  return { ...resolved, replacedOpener: true };
}

export const MIN_GENUINE_BATTERS = 5;
export const MAX_SPECIALIST_BOWLERS = 5;

export const isGenuineBatter = (player: Player) => (
  player.role === "Batsman" || player.role === "WK-Batsman"
);

export const isSpecialistBowler = (player: Player) => (
  player.role === "Pace Bowler" || player.role === "Spin Bowler"
);
const isRecognisedOpener = (player: Player) => Boolean(player.isOpener || player.onlyOpensOrBenched);
const isOpeningOnly = (player: Player) => Boolean(
  player.onlyOpensOrBenched || (player.isOpener && !player.hasBattedAt3 && !player.hasBattedAt4 && !player.hasBattedAt5 && !player.hasBattedAt6 && !player.hasBattedAt7),
);

export const maxSpecialistBowlersFor = (lineup: readonly Player[]) => {
  const allRounders = lineup.filter((player) => player.role === "All-Rounder");
  if (allRounders.length >= 4) return 3;
  const hasEliteAllRounder = allRounders.some((player) => (player.currentBowling ?? 0) >= 80);
  const hasTwoStrongAllRounders = allRounders.filter(
    (player) => (player.currentBowling ?? 0) >= 75,
  ).length >= 2;
  return hasEliteAllRounder || hasTwoStrongAllRounders ? 4 : MAX_SPECIALIST_BOWLERS;
};

function getOpeningPair(squad: readonly Player[], captainId?: string | null, viceCaptainId?: string | null): Player[] {
  // Prefer an established pair when it does not displace a stronger opener
  // or conflict with a protected opening-only leader.
  const specialPair = findSpecialOpenerPair(squad);
  const captainPlayer = captainId ? squad.find((player) => player.id === captainId) : undefined;
  const allen = squad.find(player => player.id === "finn-allen" && player.currentTeamId === "KKR");
  if (captainPlayer?.id === "ben-stokes" && captainPlayer.currentTeamId === "KKR" &&
      captainPlayer.isOpener && allen && isRecognisedOpener(allen)) return [allen, captainPlayer];
  const restrictedCaptain = captainPlayer && isOpeningOnly(captainPlayer) ? captainPlayer : undefined;
  const requiredOpeners = squad.filter(player => isOpeningOnly(player) && (player.id === captainId || player.id === viceCaptainId || (player.reputation ?? 0) >= 10));
  const strongerAlternative = specialPair && squad.some(player => isRecognisedOpener(player)
    && !specialPair.some(member => member.id === player.id)
    && (player.currentBatting ?? 0) > Math.min(...specialPair.map(member => member.currentBatting ?? 0)));
  if (specialPair && !strongerAlternative && requiredOpeners.every(required => specialPair.some(player => player.id === required.id))) {
    return specialPair;
  }

  const captainIsOpener = Boolean(captainPlayer && (captainPlayer.isOpener || captainPlayer.onlyOpensOrBenched));

  const flaggedOpeners = squad
    .filter((player) => player.isOpener || player.onlyOpensOrBenched)
    .sort((left, right) => {
      const leftCap = captainIsOpener && left.id === captainId ? 1 : 0;
      const rightCap = captainIsOpener && right.id === captainId ? 1 : 0;
      return (
        Number(right.id === restrictedCaptain?.id) - Number(left.id === restrictedCaptain?.id)
        || Number(isOpeningOnly(right) && right.id === viceCaptainId) - Number(isOpeningOnly(left) && left.id === viceCaptainId)
        || Number(isOpeningOnly(right) && (right.reputation ?? 0) >= 10) - Number(isOpeningOnly(left) && (left.reputation ?? 0) >= 10)
        || Number(right.id === "ben-stokes" && right.currentTeamId === "KKR" && rightCap === 1)
          - Number(left.id === "ben-stokes" && left.currentTeamId === "KKR" && leftCap === 1)
        || (right.currentBatting ?? 0) - (left.currentBatting ?? 0)
        || rightCap - leftCap
        || currentAbility(right) - currentAbility(left)
        || (right.reputation ?? 0) - (left.reputation ?? 0)
      );
    });

  if (flaggedOpeners.length >= 2) return flaggedOpeners.slice(0, 2);

  const forcedKeeperOpeners = squad
    .filter((player) => isKeeper(player) && (player.isOpener || player.onlyOpensOrBenched))
    .sort((left, right) => (
      (right.currentBatting ?? 0) - (left.currentBatting ?? 0)
      || currentAbility(right) - currentAbility(left)
    ));
  if (forcedKeeperOpeners.length > 0) {
    const otherOpener = squad
      .filter((player) => player.id !== forcedKeeperOpeners[0].id && (player.isOpener || player.onlyOpensOrBenched))
      .sort((left, right) => (
        (right.currentBatting ?? 0) - (left.currentBatting ?? 0)
        || currentAbility(right) - currentAbility(left)
      ))[0];
    const fallbackOpener = squad
      .filter((player) => player.id !== forcedKeeperOpeners[0].id && isBattingOption(player))
      .sort((left, right) => {
        const leftFinisher = Number(Boolean(left.isFinisher));
        const rightFinisher = Number(Boolean(right.isFinisher));
        if (leftFinisher !== rightFinisher) return leftFinisher - rightFinisher;
        return (right.currentBatting ?? 0) - (left.currentBatting ?? 0)
          || currentAbility(right) - currentAbility(left);
      })[0];
    return [forcedKeeperOpeners[0], otherOpener ?? fallbackOpener]
      .filter((player): player is Player => Boolean(player))
      .sort((a, b) => (b.currentBatting ?? 0) - (a.currentBatting ?? 0));
  }

  const fallbackBatters = squad
    .filter((player) => !flaggedOpeners.some((opener) => opener.id === player.id))
    .filter((player) => (
      player.role === "Batsman"
      || player.role === "WK-Batsman"
      || (player.role === "All-Rounder" && (player.currentBatting ?? 0) >= 74)
    ))
    .sort((left, right) => {
      const leftFinisher = Number(Boolean(left.isFinisher));
      const rightFinisher = Number(Boolean(right.isFinisher));
      if (leftFinisher !== rightFinisher) return leftFinisher - rightFinisher;
      return (right.currentBatting ?? 0) - (left.currentBatting ?? 0)
        || currentAbility(right) - currentAbility(left);
    });

  return [...flaggedOpeners, ...fallbackBatters].slice(0, 2);
}

function getCaptain(squad: readonly Player[], requestedCaptainId?: string | null) {
  const requestedCaptain = requestedCaptainId
    // An already appointed captain remains authoritative while available;
    // reluctance flags govern new appointments, not removal of incumbents.
    ? squad.find((player) => player.id === requestedCaptainId)
    : undefined;
  if (requestedCaptain) {
    return { player: requestedCaptain, provisional: false };
  }

  const provisionalCaptain = [...squad]
    .filter((player) => (
      !player.isIplCaptaincyUnavailable
      && player.iplCaptaincyUninterestedThroughSeason === undefined
    ))
    .sort((left, right) => (
      (right.captaincy ?? 0) - (left.captaincy ?? 0)
      || (right.reputation ?? 0) - (left.reputation ?? 0)
      || currentAbility(right) - currentAbility(left)
    ))[0] ?? [...squad].sort((left, right) => currentAbility(right) - currentAbility(left))[0];

  return { player: provisionalCaptain, provisional: true };
}

function preferredPosition(player: Player, position: number): boolean {
  if (position === 3) return Boolean(player.hasBattedAt3);
  if (position === 4) return Boolean(player.hasBattedAt4);
  if (position === 5) return Boolean(player.hasBattedAt5);
  if (position === 6) return Boolean(player.hasBattedAt6);
  if (position === 7) return Boolean(player.hasBattedAt7);
  return false;
}

function isLowerOrderAllRounder(player: Player): boolean {
  return player.role === "All-Rounder"
    && !isRecognisedOpener(player)
    && !player.isCoreBatter
    && !player.hasBattedAt3
    && !player.hasBattedAt4
    && !player.hasBattedAt5;
}

function battingPositionScore(
  player: Player,
  position: number,
  canonicalOpeningIds: readonly string[],
): number {
  const batting = player.currentBatting ?? 0;
  const exactOpeningIndex = canonicalOpeningIds.indexOf(player.id);
  if (position <= 2) {
    if (!isRecognisedOpener(player)) return batting * (8 - position) * 30 - 2_500;
    return batting * (8 - position) * 30
      + 3_000
      + (exactOpeningIndex === position - 1 ? 800 : 0)
      - (player.isFinisher ? 1_500 : 0);
  }
  if (isOpeningOnly(player)) return -100_000;
  if (position === 3 && isSpecialistBowler(player) && (player.currentBatting ?? 0) < 65) {
    return -50_000;
  }

  const exact = preferredPosition(player, position);
  const adjacent = (position > 3 && preferredPosition(player, position - 1))
    || (position < 7 && preferredPosition(player, position + 1));
  if (!countsForBattingDepth(player)) return batting - 35_000;
  const roleFit = exact ? 3_000
    : adjacent ? 1_250
      : player.isFinisher && position >= 6 ? 1_600
        : player.role === "All-Rounder" && position >= 6 ? 850 : 100;
  const coreBonus = player.isCoreBatter && position <= 5 ? 1_100 : 0;
  // In close calls, give No. 3 to the top-order specialist and leave the
  // more flexible batter available for a later position they also know.
  const topOrderSpecialistBonus = position === 3 && exact && player.isCoreBatter
    && !player.hasBattedAt6 && !player.hasBattedAt7 && !player.isFinisher ? 240 : 0;
  const finisherPenalty = player.isFinisher && !player.isCoreBatter ? position <= 4 ? 2_500 : position === 5 ? 900 : 0 : 0;
  const lowerOrderPenalty = isLowerOrderAllRounder(player) && !exact ? 900 : 0;
  return batting * (8 - position) * 30 + roleFit + coreBonus + topOrderSpecialistBonus - finisherPenalty - lowerOrderPenalty;
}

/** Final canonical batting-order pass shared by AI teams and Auto-build.
 * Batting role fit takes priority over the position and rating score.
 * `onlyOpensOrBenched` is a hard constraint. */
function optimiseBattingOrder(
  startingXI: readonly Player[],
  openingPair: readonly Player[],
  fullSquad?: readonly Player[],
  protectedPlayerIds: ReadonlySet<string> = new Set(),
): Player[] {
  let xi = [...startingXI];
  const restrictedOpeners = xi.filter(isOpeningOnly);
  if (restrictedOpeners.length > 2 && fullSquad) {
    const openingPairIds = new Set(openingPair.map((player) => player.id));
    const retained = [...restrictedOpeners]
      .sort((left, right) => (
        Number(protectedPlayerIds.has(right.id)) - Number(protectedPlayerIds.has(left.id))
        || Number(openingPairIds.has(right.id)) - Number(openingPairIds.has(left.id))
        || (right.currentBatting ?? 0) - (left.currentBatting ?? 0)
      ))
      .slice(0, 2);
    const retainedIds = new Set(retained.map((player) => player.id));
    restrictedOpeners.filter((player) => !retainedIds.has(player.id)).forEach((excess) => {
      const currentIds = new Set(xi.map((player) => player.id));
      const replacement = fullSquad
        .filter((candidate) => !currentIds.has(candidate.id) && !isOpeningOnly(candidate))
        .map((candidate) => ({
          candidate,
          trial: xi.map((player) => player.id === excess.id ? candidate : player),
        }))
        .filter(({ trial }) => hasBaseBalance(trial, "battingFirst"))
        .sort((left, right) => (
          Number(right.candidate.role === excess.role) - Number(left.candidate.role === excess.role)
          || currentAbility(right.candidate) - currentAbility(left.candidate)
        ))[0]?.candidate;
      if (replacement) xi = xi.map((player) => player.id === excess.id ? replacement : player);
    });
  }

  const canonicalOpeningIds = openingPair
    .filter((player) => xi.some((candidate) => candidate.id === player.id))
    .map((player) => player.id)
    .slice(0, 2);
  const recognisedOpeners = xi.filter(isRecognisedOpener);
  const requiredRestrictedMask = xi.reduce((mask, player, index) => (
    isOpeningOnly(player) ? mask | (1 << index) : mask
  ), 0);
  type Assignment = { roleFit: number; score: number; indices: number[] };
  const memo = new Map<string, Assignment | null>();

  const solve = (position: number, usedMask: number): Assignment | null => {
    if (position === 8) {
      return (usedMask & requiredRestrictedMask) === requiredRestrictedMask
        ? { roleFit: 0, score: 0, indices: [] }
        : null;
    }
    const key = `${position}:${usedMask}`;
    if (memo.has(key)) return memo.get(key) ?? null;
    let best: Assignment | null = null;
    xi.forEach((player, index) => {
      if (usedMask & (1 << index)) return;
      if (position >= 3 && isOpeningOnly(player)) return;
      if (position <= 2 && canonicalOpeningIds.length === 2 && !canonicalOpeningIds.includes(player.id)) return;
      if (position >= 3 && canonicalOpeningIds.length === 2 && canonicalOpeningIds.includes(player.id)) return;
      if (position <= 2 && recognisedOpeners.length >= 2 && !isRecognisedOpener(player)) return;
      if (position <= 7 && isSpecialistBowler(player) && (player.currentBatting ?? 0) < 65) {
        const alreadyUsedBowlerCount = xi.filter((p, i) => Boolean(usedMask & (1 << i)) && isSpecialistBowler(p) && (p.currentBatting ?? 0) < 65).length;
        if (alreadyUsedBowlerCount >= 1) return;
      }
      const remainder = solve(position + 1, usedMask | (1 << index));
      if (!remainder) return;
      const roleFit = remainder.roleFit + (countsForBattingDepth(player) ? getBattingRoleFit(player, position) : 0);
      const score = battingPositionScore(player, position, canonicalOpeningIds) + remainder.score;
      if (!best || roleFit > best.roleFit || (roleFit === best.roleFit && (
        score > best.score || (score === best.score && player.id.localeCompare(xi[best.indices[0]]?.id ?? "") < 0)
      ))) {
        best = { roleFit, score, indices: [index, ...remainder.indices] };
      }
    });
    memo.set(key, best);
    return best;
  };

  const assignment = solve(1, 0);
  if (!assignment) return xi;
  const topSeven = assignment.indices.map((index) => xi[index]);
  const topSevenIds = new Set(topSeven.map((player) => player.id));
  const lowerOrderScore = (player: Player) =>
    player.currentBatting + (player.role === "All-Rounder" ? 6 : 0);
  const lowerOrder = xi
    .filter((player) => !topSevenIds.has(player.id))
    .sort((left, right) => (
      Number(countsForBattingDepth(right)) - Number(countsForBattingDepth(left))
      || lowerOrderScore(right) - lowerOrderScore(left)
      || (right.currentBowling ?? 0) - (left.currentBowling ?? 0)
    ));
  return [...topSeven, ...lowerOrder];
}

export function orderStartingXI(
  selected: readonly Player[],
  openingPair: readonly Player[],
  mode?: AiLineupMode,
  fullSquad?: readonly Player[],
  protectedPlayerIds: ReadonlySet<string> = new Set(),
): Player[] {
  const openerIds = new Set(openingPair.map((player) => player.id));
  const ordered = openingPair.filter((player) => selected.some((candidate) => candidate.id === player.id));

  // If openingPair didn't provide 2 openers in selected, pull recognized openers from selected
  if (ordered.length < 2) {
    const recognizedOpeners = selected.filter((p) => (
      p.isOpener || Boolean(p.onlyOpensOrBenched)
    ));
    recognizedOpeners.sort((a, b) => (b.currentBatting ?? 0) - (a.currentBatting ?? 0));
    for (const opener of recognizedOpeners) {
      if (ordered.length >= 2) break;
      if (!ordered.some((p) => p.id === opener.id)) {
        ordered.push(opener);
      }
    }
  }

  // If still fewer than 2 openers in ordered, pick highest-rated top-order batters from selected
  if (ordered.length < 2) {
    const topBatters = selected
      .filter((p) => !ordered.some((already) => already.id === p.id) && (p.role === "Batsman" || p.role === "WK-Batsman" || p.role === "All-Rounder"))
      .sort((a, b) => {
        const aFinisher = Number(Boolean(a.isFinisher));
        const bFinisher = Number(Boolean(b.isFinisher));
        if (aFinisher !== bFinisher) return aFinisher - bFinisher;
        return (b.currentBatting ?? 0) - (a.currentBatting ?? 0);
      });

    for (const batter of topBatters) {
      if (ordered.length >= 2) break;
      ordered.push(batter);
    }
  }

  // console.log("DEBUG ORDERED AFTER OPENERS:", ordered.map(p => p.name));

  const orderedOpenerIds = new Set(ordered.map((player) => player.id));
  let remaining = selected.filter((player) => !orderedOpenerIds.has(player.id));

  const assignSequentially = (players: readonly Player[], positions: readonly number[]) => {
    const assignments: Player[] = [];
    let pool = [...players];

    positions.forEach((position, positionIndex) => {
      const laterPositions = positions.slice(positionIndex + 1);
      const preferred = pool
        .filter((player) => preferredPosition(player, position))
        .sort((left, right) => (
          (right.currentBatting ?? 0) - (left.currentBatting ?? 0)
          || currentAbility(right) - currentAbility(left)
        ));
      const chosen = preferred.find((candidate) => (
        (candidate.currentBatting ?? 0) > 80
        || !pool.some((other) => (
          other.id !== candidate.id
          && preferredPosition(other, position)
          && !laterPositions.some((laterPosition) => preferredPosition(other, laterPosition))
        ))
      )) ?? preferred[0] ?? [...pool].sort((left, right) => (
        (right.currentBatting ?? 0) - (left.currentBatting ?? 0)
        || currentAbility(right) - currentAbility(left)
      ))[0];

      if (chosen) {
        assignments.push(chosen);
        pool = pool.filter((player) => player.id !== chosen.id);
      }
    });

    return assignments;
  };

  // Core batters: top & middle order batters (positions 3-5).
  // Includes core batters and batters with explicit top/middle position flags (hasBattedAt3..5).
  const coreBatters = remaining.filter((player) => (
    (
      player.isCoreBatter
      || Boolean(player.hasBattedAt3 || player.hasBattedAt4 || player.hasBattedAt5)
    )
    && (
      player.role === "Batsman"
      || player.role === "WK-Batsman"
      || player.role === "All-Rounder"
    )
  ));
  const corePositions = Array.from(
    { length: Math.min(coreBatters.length, 5) },
    (_, index) => index + 3,
  );
  const orderedCore = assignSequentially(coreBatters, corePositions);
  ordered.push(...orderedCore);
  const orderedCoreIds = new Set(orderedCore.map((player) => player.id));
  remaining = remaining.filter((player) => !orderedCoreIds.has(player.id));

  const nextPosition = 3 + orderedCore.length;
  const finishers = remaining.filter((player) => (
    player.role === "Batsman"
    || player.role === "WK-Batsman"
    || player.role === "All-Rounder"
  ));
  const finisherPositions = Array.from(
    { length: Math.min(finishers.length, Math.max(0, 8 - nextPosition)) },
    (_, index) => nextPosition + index,
  );
  const orderedFinishers = assignSequentially(finishers, finisherPositions);
  ordered.push(...orderedFinishers);
  const orderedFinisherIds = new Set(orderedFinishers.map((player) => player.id));
  remaining = remaining.filter((player) => !orderedFinisherIds.has(player.id));

  ordered.push(...remaining.sort((left, right) => (
    Number(isAiBowlingOption(left) && (left.currentBatting ?? 0) < 55)
      - Number(isAiBowlingOption(right) && (right.currentBatting ?? 0) < 55)
    || (right.currentBatting ?? 0) - (left.currentBatting ?? 0)
    || (right.currentBowling ?? 0) - (left.currentBowling ?? 0)
  )));

  const result = ordered.slice(0, 11);

  if (result.length >= 8) {
    const isCoreBatter = (p: Player) => Boolean(
      p.isCoreBatter || p.hasBattedAt3 || p.hasBattedAt4 || p.hasBattedAt5,
    );
    const isBatterOrAllRounder = (p: Player) => (
      p.role === "Batsman" || p.role === "WK-Batsman" || p.role === "All-Rounder"
    );

    const p5 = result[4];
    const p6 = result[5];
    const p7 = result[6];
    const num8 = result[7];

    if (p5 && p6 && p7 && num8) {
      const allFourAreBattersOrARs = (
        isBatterOrAllRounder(p5)
        && isBatterOrAllRounder(p6)
        && isBatterOrAllRounder(p7)
        && isBatterOrAllRounder(num8)
      );

      const num8IsEligibleCoreBatter = (num8.currentBatting ?? 0) > 78
        && isCoreBatter(num8)
        && Boolean(num8.hasBattedAt5 || preferredPosition(num8, 5));

      if (allFourAreBattersOrARs && num8IsEligibleCoreBatter) {
        const num8Bat = num8.currentBatting ?? 0;
        const p5Bat = p5.currentBatting ?? 0;
        const p6Bat = p6.currentBatting ?? 0;
        const p7Bat = p7.currentBatting ?? 0;

        const isLowerThanAllThree = num8Bat < p5Bat && num8Bat < p6Bat && num8Bat < p7Bat;

        if (!isLowerThanAllThree) {
          result[4] = num8;
          result[5] = p5;
          result[6] = p6;
          result[7] = p7;
        }
      }
    }
  }

  // Post-check: Ensure genuine specialist openers aren't pushed to #3/#4 while non-openers sit at #1/#2
  const isSpecialistOpener = (p: Player | undefined) => Boolean(p && (p.isOpener || p.onlyOpensOrBenched || openerIds.has(p.id)));
  for (let topIdx = 0; topIdx <= 1; topIdx++) {
    if (!isSpecialistOpener(result[topIdx])) {
      for (let midIdx = 2; midIdx <= 3; midIdx++) {
        if (isSpecialistOpener(result[midIdx])) {
          [result[topIdx], result[midIdx]] = [result[midIdx], result[topIdx]];
          break;
        }
      }
    }
  }

  // Post-check 2: Ensure ANY starter with onlyOpensOrBenched: true is placed at position #1 or #2
  for (let idx = 2; idx < result.length; idx++) {
    const starter = result[idx];
    if (starter && starter.onlyOpensOrBenched) {
      const targetIdx = (result[0]?.currentBatting ?? 0) < (result[1]?.currentBatting ?? 0) ? 0 : 1;
      [result[idx], result[targetIdx]] = [result[targetIdx], result[idx]];
    }
  }

  // console.log("DEBUG FINAL ORDERED XI:", result.map(p => p.name));
  return optimiseBattingOrder(
    sanitizeStartingXIOverseas(result, fullSquad || selected),
    openingPair,
    fullSquad,
    protectedPlayerIds,
  );
}

export function sanitizeStartingXIOverseas(
  startingXI: readonly Player[],
  squad?: readonly Player[],
): Player[] {
  let xi = [...startingXI];
  const pool = squad || startingXI;
  let didReplace = false;

  while (xi.filter(isOverseas).length > worldRules().maxOverseasInXI) {
    const overseasInXi = xi.filter(isOverseas);
    const weakestOverseas = [...overseasInXi].sort(
      (a, b) => currentAbility(a) - currentAbility(b)
    )[0];
    if (!weakestOverseas) break;

    const xiIds = new Set(xi.map((p) => p.id));
    const availableIndians = pool
      .filter((p) => !xiIds.has(p.id) && !isOverseas(p))
      .sort((a, b) => currentAbility(b) - currentAbility(a));

    const replacement = availableIndians[0];
    if (!replacement) break;

    const targetIdx = xi.findIndex((p) => p.id === weakestOverseas.id);
    if (targetIdx !== -1) {
      xi[targetIdx] = replacement;
      didReplace = true;
    }
  }

  if (didReplace) {
    const openers = xi
      .filter((p) => p.isOpener || p.onlyOpensOrBenched)
      .sort((a, b) => (b.currentBatting ?? 0) - (a.currentBatting ?? 0));

    if (openers.length < 2) {
      const remainingBatters = xi
        .filter((p) => !openers.some((o) => o.id === p.id) && (p.role === "Batsman" || p.role === "WK-Batsman" || p.role === "All-Rounder"))
        .sort((a, b) => {
          const aFinisher = Number(Boolean(a.isFinisher));
          const bFinisher = Number(Boolean(b.isFinisher));
          if (aFinisher !== bFinisher) return aFinisher - bFinisher;
          return (b.currentBatting ?? 0) - (a.currentBatting ?? 0);
        });

      for (const b of remainingBatters) {
        if (openers.length >= 2) break;
        openers.push(b);
      }
    }

    const openerIds = new Set(openers.slice(0, 2).map((p) => p.id));
    const rest = xi.filter((p) => !openerIds.has(p.id));

    const core = rest
      .filter((p) => (p.role === "Batsman" || p.role === "WK-Batsman" || p.role === "All-Rounder") && !isAiBowlingOption(p) && !p.isFinisher)
      .sort((a, b) => (b.currentBatting ?? 0) - (a.currentBatting ?? 0));
    const coreIds = new Set(core.map((p) => p.id));

    const finishersAndArs = rest
      .filter((p) => !coreIds.has(p.id) && (p.role === "Batsman" || p.role === "WK-Batsman" || p.role === "All-Rounder"))
      .sort((a, b) => (b.currentBatting ?? 0) - (a.currentBatting ?? 0));
    const upperIds = new Set([...Array.from(openerIds), ...Array.from(coreIds), ...finishersAndArs.map((p) => p.id)]);

    const bowlers = rest
      .filter((p) => !upperIds.has(p.id))
      .sort((a, b) => (b.currentBowling ?? 0) - (a.currentBowling ?? 0));

    xi = [...openers.slice(0, 2), ...core, ...finishersAndArs, ...bowlers];
  }

  return xi;
}

function selectionScore(player: Player, mode: AiLineupMode): number {
  const rating = currentAbility(player);
  // Superstar youngsters rise above every player rated 79 or below, but the
  // protected score remains below the floor for an 80-rated senior player.
  const abilityScore = isSuperstarYoungster(player) && rating < 80
    ? 79_500
    : rating * 1_000;
  const planFit = mode === "battingFirst"
    ? (player.currentBatting ?? 0) * 15 + (player.currentBowling ?? 0) * 0.5
    : (player.currentBowling ?? 0) * 15 + (player.currentBatting ?? 0) * 0.5;

  // Indian All-Rounder premium: Indian dual-threat all-rounders save an overseas slot and balance XI
  const indianAllRounderBonus = !isOverseas(player)
    && player.role === "All-Rounder"
    && (player.currentBatting ?? 0) >= 74
    && (player.currentBowling ?? 0) >= 74
    ? 3_500
    : 0;

  // Prefer a capable primary keeper over a similarly rated emergency option.
  const keeperBonus = player.role === "WK-Batsman" || player.isWicketkeeper
    ? 400 + effectiveWicketkeepingRating(player) * 8
    : 0;
  // Give a close selection call to a player who can bat deep and bowl.
  const lowerOrderBonus = isLowerOrderAllRounder(player) && countsForBattingDepth(player) && isAiBowlingOption(player) ? 1_500 : 0;
  return abilityScore + planFit + indianAllRounderBonus + keeperBonus + lowerOrderBonus + 1000 * paceSelectionBonus(player);
}

function lineupScore(selected: readonly Player[], mode: AiLineupMode): number {
  const battingOptions = selected.filter(countsForBattingDepth).length;
  const bowlingOptions = selected.filter(isAiBowlingOption).length;
  const hasPace = selected.some((player) => (
    isAiBowlingOption(player)
    && (player.role === "Pace Bowler" || player.bowlingStyle === "Pacer")
  ));
  const hasSpin = selected.some((player) => (
    isAiBowlingOption(player)
    && (player.role === "Spin Bowler" || player.bowlingStyle === "Spinner")
  ));

  // Bowling quality score: bonus for 4 bowling options above 75 and 5th above 70
  const bowlers75Plus = selected.filter((p) => isAiBowlingOption(p) && (p.currentBowling ?? 0) >= 75).length;
  const bowlers70Plus = selected.filter((p) => isAiBowlingOption(p) && (p.currentBowling ?? 0) >= 70).length;
  const bowlingQualityBonus = Math.min(4, bowlers75Plus) * 30 + Math.min(5, bowlers70Plus) * 15;

  const modeScoreBonus = mode === "battingFirst"
    ? (battingOptions >= 7 ? 600 : battingOptions * 80)
    : (bowlingOptions >= 5 ? 600 : bowlingOptions * 80);

  return selected.reduce((total, player) => total + selectionScore(player, mode), 0)
    + modeScoreBonus
    + (hasPace ? 80 : 0)
    + (hasSpin ? 80 : 0)
    + bowlingQualityBonus;
}

export function hasBaseBalance(selected: readonly Player[], mode: AiLineupMode) {
  if (new Set(selected.map(player => player.id)).size !== selected.length) return false;
  const genuineCount = selected.filter(isGenuineBatter).length;
  if (genuineCount < 3) return false;
  if (genuineCount < 5) {
    const qualifyingArs = selected.filter((player) => player.role === "All-Rounder" && (player.currentBatting ?? 0) > 75);
    const neededExceptions = 5 - genuineCount;
    if (qualifyingArs.length < neededExceptions) return false;
  }

  return selected.length === 11
    && selected.filter(isOverseas).length <= worldRules().maxOverseasInXI
    && selected.some(isKeeper)
    && selected.filter(isOpeningOnly).length <= 2
    && selected.filter(isAiBowlingOption).length >= (mode === "battingFirst" && worldRules().impactPlayerEnabled ? 4 : 5)
    && selected.filter(isSpecialistBowler).length <= maxSpecialistBowlersFor(selected)
    && selected.some((player) => isAiBowlingOption(player) && (player.role === "Pace Bowler" || player.bowlingStyle === "Pacer"))
    && selected.some((player) => isAiBowlingOption(player) && (player.role === "Spin Bowler" || player.bowlingStyle === "Spinner"));
}

interface SelectionSearchState {
  players: Player[];
  additiveScore: number;
  counts: number[];
}

// The auction checks hundreds of possible signings with this same search.
// Each dimension is a capped count. Compute the flags once per player and
// update the counts incrementally instead of rescanning every partial XI.
const selectionDimensions: [number, (player: Player) => boolean][] = [
  [11, isOverseas],
  [1, isKeeper],
  [9, countsForBattingDepth],
  [6, isAiBowlingOption],
  [MIN_GENUINE_BATTERS, isGenuineBatter],
  [MAX_SPECIALIST_BOWLERS + 1, isSpecialistBowler],
  [4, p => p.role === "All-Rounder"],
  [2, isOpeningOnly],
  [2, p => p.role === "All-Rounder" && p.currentBatting > 75],
  [4, p => isAiBowlingOption(p) && p.currentBowling >= 75],
  [5, p => isAiBowlingOption(p) && p.currentBowling >= 70],
  [1, p => p.role === "All-Rounder" && p.currentBowling >= 80],
  [2, p => p.role === "All-Rounder" && p.currentBowling >= 75],
  [1, p => isAiBowlingOption(p) && (p.role === "Pace Bowler" || p.bowlingStyle === "Pacer")],
  [1, p => isAiBowlingOption(p) && (p.role === "Spin Bowler" || p.bowlingStyle === "Spinner")],
];

const selectionLimits = selectionDimensions.map(([limit]) => limit);
function selectionFlags(player: Player) {
  return selectionDimensions.map(([, test]) => Number(test(player)));
}

// Mixed-radix encoding of the same count tuple, including the XI size.
// 12 sizes * product(limit + 1) fits exactly in a JS safe integer.
function selectionStateKey(size: number, counts: number[]): number {
  let key = size;
  for (let i = 0; i < counts.length; i++) key = key * (selectionLimits[i] + 1) + counts[i];
  return key;
}

function addSelectionFlags(counts: number[], flags: number[]) {
  const next = counts.slice();
  for (let i = 0; i < counts.length; i++) {
    if (flags[i] && counts[i] < selectionLimits[i]) next[i]++;
  }
  return next;
}

function additiveSelectionScore(player: Player, mode: AiLineupMode): number {
  const planOptionBonus = mode === "battingFirst"
    ? (isBattingOption(player) ? 140 : 0)
    : (isAiBowlingOption(player) ? 140 : 0);
  return selectionScore(player, mode) + planOptionBonus;
}

function selectStartingPlayers(
  squad: readonly Player[],
  mode: AiLineupMode,
  openingPair: readonly Player[],
  captain: Player | undefined,
  viceCaptain: Player | undefined,
): Player[] {
  const openingIds = new Set(openingPair.map((player) => player.id));
  const mandatoryIds = new Set<string>(openingIds);
  squad.filter((player) => player.reputation === 10).forEach((player) => mandatoryIds.add(player.id));
  if (captain) mandatoryIds.add(captain.id);
  if (viceCaptain) mandatoryIds.add(viceCaptain.id);

  const leadershipIds = new Set(
    [captain?.id, viceCaptain?.id].filter((id): id is string => Boolean(id)),
  );
  const eligible = squad.filter((player) => (
    !isOpeningOnly(player) || openingIds.has(player.id) || leadershipIds.has(player.id)
  ));
  const mandatory = eligible.filter((player) => mandatoryIds.has(player.id));
  if (mandatory.length > 11) {
    const mandatoryKeeper = mandatory.find(isKeeper)
      ?? eligible.filter(isKeeper).sort((left, right) => currentAbility(right) - currentAbility(left))[0];
    const selected = [...mandatory]
      .filter((player) => leadershipIds.has(player.id))
      .concat(mandatoryKeeper && !leadershipIds.has(mandatoryKeeper.id) ? [mandatoryKeeper] : [])
      .concat([...mandatory]
        .filter((player) => !leadershipIds.has(player.id) && player.id !== mandatoryKeeper?.id)
      .sort((left, right) => selectionScore(right, mode) - selectionScore(left, mode))
      .slice(0, Math.max(0, 11 - (leadershipIds.size + Number(Boolean(mandatoryKeeper && !leadershipIds.has(mandatoryKeeper.id)))))));
    return orderStartingXI(
      selected,
      openingPair,
      mode,
      squad,
      leadershipIds,
    );
  }

  const optional = eligible.filter((player) => !mandatoryIds.has(player.id));
  let bestPlayers: Player[] | undefined;
  let bestScore = -Infinity;
  const bowlers = squad.filter(isAiBowlingOption).sort((a, b) => b.currentBowling - a.currentBowling);

  const target = battingDepthTarget(mode);
  const hasRequiredBowlingImpact = (selected: readonly Player[]) => {
    if (mode !== "battingFirst" || selected.filter(isAiBowlingOption).length >= 5) return true;
    const outgoing = selectBattingFirstOutgoingBatter(selected, leadershipIds);
    const selectedIds = new Set(selected.map(player => player.id));
    return Boolean(outgoing && !isAiBowlingOption(outgoing) && squad.some(player => !selectedIds.has(player.id) && isAiBowlingOption(player) && isImpactPlayerWithinOverseasLimit(selected, player)));
  };
  const consider = (selected: readonly Player[]) => {
    if (!hasBaseBalance(selected, mode)) return;
    if (!hasRequiredBowlingImpact(selected)) return;
    const battingOptions = selected.filter(countsForBattingDepth).length;
    // Rank playable depth before individual ability. Once the target is met,
    // a ninth batter is valuable, but should not cost a frontline bowler.
    const depthTier = Math.min(battingOptions, target);
    const attack = selected.filter(isAiBowlingOption);
    if (mode === "battingFirst" && worldRules().impactPlayerEnabled) {
      const cover = bowlers.find(p => !selected.includes(p) && isImpactPlayerWithinOverseasLimit(selected, p));
      if (cover && selectBattingFirstOutgoingBatter(selected, leadershipIds)) attack.push(cover);
    }
    const bowlingQuality = attack.sort((a, b) => b.currentBowling - a.currentBowling)
      .slice(0, 5).reduce((sum, p) => sum + p.currentBowling, 0);
    // Compare the batting core as well as the five bowlers. A bowling
    // all-rounder's peak skill alone doesn't measure their value at six.
    const batting = selected.map(p => p.currentBatting).sort((a,b) => b-a);
    const battingQuality = batting.slice(0, mode === "battingFirst" ? 7 : 6)
      .reduce((sum, rating) => sum + rating, 0);
    // Prefer a reliable sixth batter over a marginal improvement to an
    // already strong attack. Reward closing the gap to the top five.
    const depthGain = mode === "battingFirst" ? Math.min(batting[5],batting[3]-3) * 1800 : 0;
    const score = depthTier * 1_000_000 + lineupScore(selected, mode)
      + (battingQuality + bowlingQuality) * 800 + depthGain + (battingOptions > target ? 1_500 : 0);
    if (score > bestScore) {
      bestScore = score;
      bestPlayers = [...selected];
    }
  };

  let states = new Map<number, SelectionSearchState>();
  const mandatoryState: SelectionSearchState = {
    players: [...mandatory],
    additiveScore: mandatory.reduce((total, player) => total + additiveSelectionScore(player, mode), 0),
    counts: mandatory.reduce((counts, player) => addSelectionFlags(counts, selectionFlags(player)), selectionLimits.map(() => 0)),
  };
  states.set(selectionStateKey(mandatory.length, mandatoryState.counts), mandatoryState);

  const maxOverseas = worldRules().maxOverseasInXI;
  optional.forEach((player) => {
    const nextStates = new Map(states);
    const flags = selectionFlags(player);
    const score = additiveSelectionScore(player, mode);
    states.forEach((state) => {
      if (state.players.length >= 11) return;
      if (isOverseas(player) && state.counts[0] >= maxOverseas) return;
      if (player.onlyOpensOrBenched && state.players.filter((p) => p.onlyOpensOrBenched).length >= 2) return;

      const counts = addSelectionFlags(state.counts, flags);
      const key = selectionStateKey(state.players.length + 1, counts);
      const existing = nextStates.get(key);
      const additiveScore = state.additiveScore + score;
      if (!existing || additiveScore > existing.additiveScore) {
        nextStates.set(key, { players: [...state.players, player], additiveScore, counts });
      }
    });
    states = nextStates;
  });

  states.forEach((state) => {
    if (state.players.length === 11) {
      consider(state.players);
    }
  });

  const selected = bestPlayers as Player[] | undefined;
  if (selected) {
    const ordered = orderStartingXI(selected, openingPair, mode, squad, leadershipIds);
    if (hasBaseBalance(ordered, mode) && hasRequiredBowlingImpact(ordered) && Array.from(leadershipIds).every(id => ordered.some(p => p.id === id))) return ordered;
    // Ordering may replace players; retain the already-valid XI if its
    // post-processing cannot preserve balance.
    const safeOrder = optimiseBattingOrder(selected, openingPair);
    return hasBaseBalance(safeOrder, mode) ? safeOrder : selected;
  }

  const fallback = [...mandatory];
  [...optional]
    .sort((left, right) => selectionScore(right, mode) - selectionScore(left, mode))
    .forEach((player) => {
      if (fallback.length >= 11) return;
      if (isOverseas(player) && fallback.filter(isOverseas).length >= worldRules().maxOverseasInXI) return;
      fallback.push(player);
    });
  return orderStartingXI(fallback, openingPair, mode, squad, leadershipIds);
}

function selectImpactPlayer(
  squad: readonly Player[],
  startingXI: readonly Player[],
  mode: AiLineupMode,
  protectedIds: ReadonlySet<string>,
  battingFirstOutgoingProtectedIds: ReadonlySet<string> = protectedIds,
) {
  const startingIds = new Set(startingXI.map((player) => player.id));
  const legalBench = squad.filter(player =>
    !startingIds.has(player.id)
    && isImpactPlayerWithinOverseasLimit(startingXI, player)
    && (mode === "battingFirst" ? isAiBowlingOption(player) : isBattingOption(player))
  );
  if (!legalBench.length) return { impactPlayer: null, outgoingPlayer: null };

  const openingPair = getOpeningPair(squad);

  const evaluateCandidate = (candidate: Player) => {
    const bowlingPlaceholderPriority = (player: Player) => {
      const position = startingXI.indexOf(player) + 1;
      return Number(
        mode === "bowlingFirst"
        && isAiBowlingOption(player)
        && (player.currentBatting ?? 0) < 65
        && position >= 3
        && position <= 7
      );
    };
    if (
      mode === "bowlingFirst"
      && candidate.role === "All-Rounder"
      && (candidate.currentBatting ?? 0) > 75
    ) {
      const pureBatters = startingXI.filter((player, index) => {
        if (index < 2) return false;
        if (player.role !== "Batsman") return false;
        if (protectedIds.has(player.id)) return false;
        if (isKeeper(player)) return false;
        return true;
      });

      if (pureBatters.length > 0) {
        const chosenOutgoing = [...pureBatters].sort((left, right) => {
          const leftPos = startingXI.indexOf(left) + 1;
          const rightPos = startingXI.indexOf(right) + 1;
          const leftOutOfPos = !preferredPosition(left, leftPos);
          const rightOutOfPos = !preferredPosition(right, rightPos);

          return Number(rightOutOfPos) - Number(leftOutOfPos)
            || currentAbility(left) - currentAbility(right)
            || right.age - left.age
            || (left.reputation ?? 0) - (right.reputation ?? 0)
            || rightPos - leftPos;
        })[0];

        if ((candidate.currentBatting ?? 0) > (chosenOutgoing.currentBatting ?? 0)) {
          const postSubStarters = startingXI
            .filter((player) => player.id !== chosenOutgoing.id)
            .concat(candidate);
          const orderedPostSub = orderStartingXI(postSubStarters, openingPair);
          const posIndex = orderedPostSub.findIndex((player) => player.id === candidate.id);
          const position = posIndex !== -1 ? posIndex + 1 : 11;
          const inPreferredPos = preferredPosition(candidate, position);
          return { outgoing: chosenOutgoing, position, inPreferredPos };
        }
      }
    }

    const outgoingCandidates = startingXI
      .filter((player, index) => {
        const allowOpenerReplacement = mode === "bowlingFirst"
          && isBattingOption(candidate)
          && candidate.isOpener;
        const isOpeningPairPlayer = startingXI.indexOf(player) < 2;
        if (protectedIds.has(player.id) && !(allowOpenerReplacement && isOpeningPairPlayer)) return false;
        if (mode === "battingFirst" && index < 2) return false;
        // Bat first: the impact bowler replaces the lowest-priority eligible
        // batter after that batter has completed their innings.
        if (mode === "battingFirst") {
          if (!isBattingOption(player)) return false;
        }
        if (isKeeper(player) && startingXI.filter(isKeeper).length <= 1) return false;
        return true;
      })
      .sort((left, right) => {
        if (mode === "battingFirst") {
          return (left.currentBatting ?? 0) - (right.currentBatting ?? 0)
            || currentAbility(left) - currentAbility(right);
        }
        if (isBattingOption(candidate)) {
          return bowlingPlaceholderPriority(right) - bowlingPlaceholderPriority(left)
            || (left.currentBatting ?? 0) - (right.currentBatting ?? 0)
            || currentAbility(left) - currentAbility(right);
        }
        return (left.currentBatting ?? 0) - (right.currentBatting ?? 0)
          || currentAbility(left) - currentAbility(right);
      });

    const outgoing = (mode === "battingFirst"
      ? selectBattingFirstOutgoingBatter(startingXI, battingFirstOutgoingProtectedIds)
      : mode === "bowlingFirst"
      && isBattingOption(candidate)
      && (candidate.currentBatting ?? 0) >= PREMIUM_IMPACT_BATTING_RATING
      ? [...outgoingCandidates].sort((left, right) => {
        const leftPosition = findOptimalImpactBattingPosition(startingXI, candidate, left, true);
        const rightPosition = findOptimalImpactBattingPosition(startingXI, candidate, right, true);
        const leftComfortable = Number(leftPosition != null && canPlayerBatAtPosition(candidate, leftPosition));
        const rightComfortable = Number(rightPosition != null && canPlayerBatAtPosition(candidate, rightPosition));
        return bowlingPlaceholderPriority(right) - bowlingPlaceholderPriority(left)
          || rightComfortable - leftComfortable
          || Number(rightPosition != null && rightPosition <= 8) - Number(leftPosition != null && leftPosition <= 8)
          || (left.currentBatting ?? 0) - (right.currentBatting ?? 0)
          || currentAbility(left) - currentAbility(right);
      })[0]
      : outgoingCandidates[0]) ?? null;
    if (!outgoing) {
      return { outgoing: null, position: 11, inPreferredPos: false };
    }

    const position = isBattingOption(candidate)
      ? findOptimalImpactBattingPosition(startingXI, candidate, outgoing, mode === "bowlingFirst")
      : 11;
    const inPreferredPos = position != null && canPlayerBatAtPosition(candidate, position);

    return { outgoing, position, inPreferredPos };
  };

  const sortedLegalBench = [...legalBench].sort((left, right) => {
    if (mode === "bowlingFirst") {
      const leftEval = evaluateCandidate(left);
      const rightEval = evaluateCandidate(right);

      const leftPremium = (left.currentBatting ?? 0) >= PREMIUM_IMPACT_BATTING_RATING;
      const rightPremium = (right.currentBatting ?? 0) >= PREMIUM_IMPACT_BATTING_RATING;
      const leftComfortable = Number(leftEval.inPreferredPos && leftEval.position != null && leftEval.position <= 8);
      const rightComfortable = Number(rightEval.inPreferredPos && rightEval.position != null && rightEval.position <= 8);

      // For an 85+ incoming batter, comfort of the entry slot is the first
      // constraint; batting quality is the tie-breaker among comfortable
      // options.  This prevents a lower-rated but convenient bench player
      // from winning solely because they happen to fit an earlier slot.
      if (leftPremium || rightPremium) {
        if (leftComfortable !== rightComfortable) return rightComfortable - leftComfortable;
        if (leftPremium !== rightPremium) return Number(rightPremium) - Number(leftPremium);
        if (leftPremium && rightPremium) {
          return (right.currentBatting ?? 0) - (left.currentBatting ?? 0)
            || currentAbility(right) - currentAbility(left)
            || (right.reputation ?? 0) - (left.reputation ?? 0);
        }
      }

      const leftPrefFit = Number(leftEval.position != null && leftEval.position <= 7 && leftEval.inPreferredPos);
      const rightPrefFit = Number(rightEval.position != null && rightEval.position <= 7 && rightEval.inPreferredPos);
      if (leftPrefFit !== rightPrefFit) return rightPrefFit - leftPrefFit;

      const leftTop7 = Number(leftEval.position != null && leftEval.position <= 7);
      const rightTop7 = Number(rightEval.position != null && rightEval.position <= 7);
      if (leftTop7 !== rightTop7) return rightTop7 - leftTop7;
    }

    const leftRelevant = mode === "battingFirst" ? (left.currentBowling ?? 0) : (left.currentBatting ?? 0);
    const rightRelevant = mode === "battingFirst" ? (right.currentBowling ?? 0) : (right.currentBatting ?? 0);
    return rightRelevant - leftRelevant
      || currentAbility(right) - currentAbility(left)
      || (right.reputation ?? 0) - (left.reputation ?? 0);
  });

  const initialImpactPlayer = sortedLegalBench[0] ?? null;
  const initialEval = initialImpactPlayer ? evaluateCandidate(initialImpactPlayer) : null;
  const impactRule = mode === "bowlingFirst"
    ? resolveBowlingFirstImpactPlayer(squad, startingXI, initialImpactPlayer, initialEval?.position)
    : { player: initialImpactPlayer, forcePosition8: false, replacedOpener: false };
  const impactPlayer = impactRule.player;
  if (!impactPlayer) return { impactPlayer: null, outgoingPlayer: null };

  const finalEval = evaluateCandidate(impactPlayer);
  if (!finalEval.outgoing || (mode === "bowlingFirst" && finalEval.position == null)) {
    return { impactPlayer: null, outgoingPlayer: null, impactBattingPosition: null };
  }
  return {
    impactPlayer,
    outgoingPlayer: finalEval.outgoing,
    impactBattingPosition: impactRule.forcePosition8 ? 8 : null,
  };
}

export function validateLineupPlan(plan: AiLineupPlan, squad: readonly Player[], mode?: AiLineupMode): boolean {
  if (plan.startingXI.length !== 11 || new Set(plan.startingXI).size !== 11) return false;
  const starters = plan.startingXI.map((id) => squad.find((p) => p.id === id)).filter((p): p is Player => Boolean(p));
  if (starters.length !== 11) return false;
  if (starters.some((player, index) => isOpeningOnly(player) && index > 1)) return false;

  const overseasCount = starters.filter(isOverseas).length;
  const impactPlayer = plan.impactPlayerId ? squad.find((p) => p.id === plan.impactPlayerId) : null;
  if (plan.impactPlayerId && (!worldRules().impactPlayerEnabled || !impactPlayer || plan.startingXI.includes(plan.impactPlayerId))) return false;
  if (plan.likelyOutgoingPlayerId && !plan.startingXI.includes(plan.likelyOutgoingPlayerId)) return false;
  if (Boolean(plan.impactPlayerId) !== Boolean(plan.likelyOutgoingPlayerId)) return false;
  const totalOverseas = overseasCount + (impactPlayer && isOverseas(impactPlayer) ? 1 : 0);
  if (totalOverseas > worldRules().maxOverseasInXI) return false;

  if (!starters.some(isKeeper)) return false;
  const bowlingOptions = starters.filter(isAiBowlingOption).length;
  if (bowlingOptions < (mode === "battingFirst" && worldRules().impactPlayerEnabled ? 4 : 5)) return false;
  if (bowlingOptions < 5 && (!impactPlayer || !isAiBowlingOption(impactPlayer) || !plan.likelyOutgoingPlayerId
    || starters.find(player => player.id === plan.likelyOutgoingPlayerId && isAiBowlingOption(player)))) return false;

  const hasPace = starters.some((p) => isAiBowlingOption(p) && (p.role === "Pace Bowler" || p.bowlingStyle === "Pacer"));
  const hasSpin = starters.some((p) => isAiBowlingOption(p) && (p.role === "Spin Bowler" || p.bowlingStyle === "Spinner"));
  if (!hasPace || !hasSpin) return false;

  if (plan.captainId && !plan.startingXI.includes(plan.captainId)) return false;
  if (plan.viceCaptainId && !plan.startingXI.includes(plan.viceCaptainId)) return false;

  if (plan.likelyOutgoingPlayerId) {
    if (plan.captainId && plan.likelyOutgoingPlayerId === plan.captainId) return false;
    if (plan.viceCaptainId && plan.likelyOutgoingPlayerId === plan.viceCaptainId) return false;
    const outgoing = squad.find((p) => p.id === plan.likelyOutgoingPlayerId);
    if (outgoing && outgoing.reputation === 10) return false;
    if (outgoing && isKeeper(outgoing) && starters.filter(isKeeper).length <= 1) return false;
    if (impactPlayer && mode === "bowlingFirst" && (plan.impactBattingPosition == null || !canPlayerBatAtPosition(impactPlayer, plan.impactBattingPosition))) return false;
  }

  return true;
}

/** Never silently present an invalid substitute pairing as a playable plan. */
export function bowlingFirstPlaceholder(
  xi: readonly Player[],
  protectedIds: ReadonlySet<string>,
  position?: number | null,
) {
  const eligible = (p: Player) => !protectedIds.has(p.id) && !isKeeper(p) && isAiBowlingOption(p);
  const slot = position && xi[position - 1];
  if (slot && eligible(slot) && isSpecialistBowler(slot)) return slot;
  return xi.find((p, index) => index < 8 && eligible(p) && !countsForBattingDepth(p)
    && (index < 7 || xi.slice(index + 1).some(countsForBattingDepth)));
}

export function finalizeAiLineupPlan(plan: AiLineupPlan, squad: readonly Player[], mode: AiLineupMode): AiLineupPlan {
  if (mode === "bowlingFirst" && plan.impactPlayerId) {
    const xi = plan.startingXI.flatMap(id => squad.find(p => p.id === id) ?? []);
    const protectedIds = new Set([plan.captainId, plan.viceCaptainId].filter((id): id is string => Boolean(id)));
    const slot = bowlingFirstPlaceholder(xi, protectedIds, plan.impactBattingPosition);
    if (slot) plan = { ...plan, likelyOutgoingPlayerId: slot.id, impactBattingPosition: xi.indexOf(slot) + 1 };
  }
  if (validateLineupPlan(plan, squad, mode)) return { ...plan, validationIssues: [] };
  const withoutImpact: AiLineupPlan = { ...plan, impactPlayerId: null, likelyOutgoingPlayerId: null, impactBattingPosition: null };
  if (validateLineupPlan(withoutImpact, squad, mode)) {
    return { ...withoutImpact, validationIssues: ["No valid Impact Player pairing is available for this XI."] };
  }
  return { ...withoutImpact, validationIssues: ["This squad cannot currently produce a fully valid XI. Check availability, keeper, bowling balance and overseas limits."] };
}

export function canPlayerBatAtPosition(player: Player, position: number): boolean {
  if (!Number.isInteger(position) || position < 1 || position > 11) return false;
  if (position === 1 || position === 2) return Boolean(player.isOpener || player.onlyOpensOrBenched);
  if (isOpeningOnly(player)) return false;
  if (position === 3) return Boolean(player.hasBattedAt3 || player.isCoreBatter);
  if (position === 4) return Boolean(player.hasBattedAt4 || player.isCoreBatter);
  if (position === 5) return Boolean(player.hasBattedAt5 || player.hasBattedAt6 || player.isCoreBatter || player.isFinisher);
  if (position === 6) return Boolean(player.hasBattedAt6 || player.role === "All-Rounder" || player.isFinisher || player.isCoreBatter);
  if (position === 7) return Boolean(player.hasBattedAt7 || player.role === "All-Rounder" || player.isFinisher || player.isCoreBatter);
  return true;
}

export function findOptimalImpactBattingPosition(
  startingXI: readonly Player[],
  impactPlayer: Player,
  outgoingPlayer: Player,
  protectHighRatedOrder = false,
): number | null {
  const baseBatters = startingXI.filter((p) => p.id !== outgoingPlayer.id);

  let preferredPosOrder = [7, 6, 5, 4, 3, 2, 1];
  if (impactPlayer.isOpener || impactPlayer.onlyOpensOrBenched) {
    preferredPosOrder = [2, 1, 3];
  } else if (impactPlayer.hasBattedAt3) {
    preferredPosOrder = [3, 4, 5, 2, 1];
  } else if (impactPlayer.hasBattedAt4) {
    preferredPosOrder = [4, 5, 6, 7, 3];
  } else if (impactPlayer.hasBattedAt5 || (impactPlayer.isCoreBatter && !impactPlayer.hasBattedAt6 && !impactPlayer.hasBattedAt7)) {
    preferredPosOrder = [5, 6, 7, 4];
  } else if (impactPlayer.isFinisher || (impactPlayer.role === "All-Rounder" && !impactPlayer.isCoreBatter)) {
    preferredPosOrder = [6, 7, 5];
  }
  for (const position of [8, 9, 10, 11]) if (!preferredPosOrder.includes(position)) preferredPosOrder.push(position);

  const originalPositions = new Map(startingXI.map((player, index) => [player.id, index + 1]));
  const highRatedPlayersToProtect = protectHighRatedOrder
    ? startingXI.filter((player) => (
      player.id !== outgoingPlayer.id
      && isBattingOption(player)
      && (player.currentBatting ?? 0) >= HIGH_BATTING_RATING
      && (player.currentBatting ?? 0) > (impactPlayer.currentBatting ?? 0)
    ))
    : [];

  for (const candidatePos of preferredPosOrder) {
    if (!canPlayerBatAtPosition(impactPlayer, candidatePos)) continue;

    const insertedLineup: Player[] = [];
    let inserted = false;

    for (let i = 0; i < baseBatters.length; i++) {
      const currentPos = insertedLineup.length + 1;
      if (currentPos === candidatePos && !inserted) {
        insertedLineup.push(impactPlayer);
        inserted = true;
      }
      insertedLineup.push(baseBatters[i]);
    }
    if (!inserted) {
      insertedLineup.push(impactPlayer);
    }

    // Test both orientations of a two-opener combination. When the incoming
    // player completes a designated partnership, also test its canonical
    // order (for example Head #1, Abhishek #2) before the generic variants.
    const testLineups: Player[][] = [insertedLineup];
    if (insertedLineup[0]?.isOpener && insertedLineup[1]?.isOpener) {
      testLineups.push([
        insertedLineup[1],
        insertedLineup[0],
        ...insertedLineup.slice(2),
      ]);
    }
    const specialPair = findSpecialOpenerPair(insertedLineup);
    const chosenPair = getOpeningPair(insertedLineup);
    if (specialPair && specialPair.every(player => chosenPair.some(chosen => chosen.id === player.id))) {
      const specialIds = new Set(specialPair.map((player) => player.id));
      testLineups.unshift([
        ...specialPair,
        ...insertedLineup.filter((player) => !specialIds.has(player.id)),
      ]);
    }

    const uniqueLineups = Array.from(new Map(
      testLineups.map((lineup) => [lineup.map((player) => player.id).join("|"), lineup]),
    ).values());

    for (const testLineup of uniqueLineups) {
      const actualImpactPosition = testLineup.findIndex((player) => player.id === impactPlayer.id) + 1;
      if (!canPlayerBatAtPosition(impactPlayer, actualImpactPosition)) continue;

      const preservesHighRatedOrder = highRatedPlayersToProtect.every((player) => {
        const originalPosition = originalPositions.get(player.id);
        const nextPosition = testLineup.findIndex((candidate) => candidate.id === player.id) + 1;
        // Positions one and two are equally natural for recognised openers, so
        // swapping them is not treated as displacing a high-rated batter.
        if (player.isOpener && (originalPosition === 1 || originalPosition === 2) && nextPosition <= 2) {
          return true;
        }
        return nextPosition === originalPosition;
      });
      if (!preservesHighRatedOrder) continue;

      const allMovedPlayersFit = testLineup.slice(0, 7).every((player, index) => {
        if (!isBattingOption(player)) return true;
        const position = index + 1;
        const originalPosition = originalPositions.get(player.id);
        if (player.id !== impactPlayer.id && originalPosition === position) return true;
        return canPlayerBatAtPosition(player, position);
      });

      if (allMovedPlayersFit) {
        return actualImpactPosition;
      }
    }
  }

  // A missing valid position must not masquerade as a suitable number seven.
  return null;
}

export interface BowlingFirstImpactPlan {
  impactPlayerId: string | null;
  outgoingPlayerId: string | null;
  battingPosition: number | null;
}

interface PreferredBowlingFirstImpactPlan {
  impactPlayerId?: string | null;
  outgoingPlayerId?: string | null;
  battingPosition?: number | null;
}

/**
 * Rebuild the batting-impact decision against the final bowling-first XI.
 * Pitch tuning may replace starters after the original recommendation was
 * made, so incoming player, outgoing bowler and entry position must be scored
 * as one combination rather than inherited independently from the old plan.
 */
export function reconcileBowlingFirstImpactPlan(
  squad: readonly Player[],
  startingXIIds: readonly string[],
  impactSubIds: readonly string[],
  protectedIds: ReadonlySet<string> = new Set(),
  preferredPlan: PreferredBowlingFirstImpactPlan = {},
): BowlingFirstImpactPlan {
  const playerById = new Map(squad.map((player) => [player.id, player]));
  const startingXI = startingXIIds
    .map((playerId) => playerById.get(playerId))
    .filter((player): player is Player => Boolean(player));
  if (startingXI.length !== 11) {
    return { impactPlayerId: null, outgoingPlayerId: null, battingPosition: null };
  }

  const keepers = startingXI.filter(isKeeper);
  const incomingCandidates = impactSubIds
    .map((playerId) => playerById.get(playerId))
    .filter((player): player is Player => Boolean(
      player
      && !startingXIIds.includes(player.id)
      && isBattingOption(player)
      && isImpactPlayerWithinOverseasLimit(startingXI, player),
    ));

  const startingDepth = startingXI.filter(countsForBattingDepth).length;
  const placeholder = bowlingFirstPlaceholder(startingXI, protectedIds, preferredPlan.battingPosition);
  const combinations = incomingCandidates.flatMap((incoming) => startingXI
    .filter((outgoing) => (
      (!placeholder || outgoing === placeholder) && !protectedIds.has(outgoing.id)
      && !(isKeeper(outgoing) && keepers.length <= 1)
      && isAiBowlingOption(outgoing)
    ))
    .map((outgoing) => {
      const battingPosition = placeholder ? startingXI.indexOf(placeholder) + 1 : findOptimalImpactBattingPosition(
        startingXI,
        incoming,
        outgoing,
        true,
      );
      const roleFit = battingPosition != null && canPlayerBatAtPosition(incoming, battingPosition) ? 1 : 0;
      const topEight = battingPosition != null && battingPosition <= 8 ? 1 : 0;
      const outgoingPosition = startingXI.indexOf(outgoing) + 1;
      const topSevenBowlingPlaceholder = Number(
        outgoingPosition >= 1
        && outgoingPosition <= 7
        && isAiBowlingOption(outgoing)
        && (outgoing.currentBatting ?? 0) < 65
      );
      const preservesPlannedPair = Number(
        incoming.id === preferredPlan.impactPlayerId
        && outgoing.id === preferredPlan.outgoingPlayerId
      );
      const preservesPlannedPosition = Number(
        preservesPlannedPair
        && preferredPlan.battingPosition === battingPosition
      );
      return {
        incoming,
        outgoing,
        battingPosition,
        roleFit,
        topEight,
        chaseDepth: Math.min(8, startingDepth + Number(countsForBattingDepth(incoming)) - Number(countsForBattingDepth(outgoing))),
        topSevenBowlingPlaceholder,
        preservesPlannedPair,
        preservesPlannedPosition,
      };
    }).filter((option) => option.battingPosition != null));

  const best = combinations.sort((left, right) => (
    right.chaseDepth - left.chaseDepth
    || right.roleFit - left.roleFit
    || right.topSevenBowlingPlaceholder - left.topSevenBowlingPlaceholder
    || right.topEight - left.topEight
    || (right.incoming.currentBatting ?? 0) - (left.incoming.currentBatting ?? 0)
    || right.preservesPlannedPair - left.preservesPlannedPair
    || right.preservesPlannedPosition - left.preservesPlannedPosition
    || (left.outgoing.currentBatting ?? 0) - (right.outgoing.currentBatting ?? 0)
    || (right.outgoing.currentBowling ?? 0) - (left.outgoing.currentBowling ?? 0)
  ))[0];

  return best
    ? {
        impactPlayerId: best.incoming.id,
        outgoingPlayerId: best.outgoing.id,
        battingPosition: best.battingPosition,
      }
    : { impactPlayerId: null, outgoingPlayerId: null, battingPosition: null };
}

interface BowlFirstImpactStructure {
  startingXI: Player[];
  impactPlayer: Player;
  outgoingPlayer: Player;
  forcedImpactBattingPosition: number | null;
}

const hasLegalBowlingFirstStartingXI = (startingXI: readonly Player[]) => (
  startingXI.length === 11
  && startingXI.filter(isOverseas).length <= worldRules().maxOverseasInXI
  && startingXI.some(isKeeper)
  && startingXI.filter(isAiBowlingOption).length >= 5
  && startingXI.some((player) => (
    isAiBowlingOption(player)
    && (player.role === "Pace Bowler" || player.bowlingStyle === "Pacer")
  ))
  && startingXI.some((player) => (
    isAiBowlingOption(player)
    && (player.role === "Spin Bowler" || player.bowlingStyle === "Spinner")
  ))
);

/**
 * A keeper-opener can be more valuable as the chase impact player when the
 * initial XI already contains another keeper and opener, while a strong
 * bowling all-rounder is otherwise left on the bench. Assess that as a full
 * two-innings structure:
 *
 * 1. Start the all-rounder for the bowling innings.
 * 2. Keep another wicketkeeper and recognised opener in the XI.
 * 3. Bring the removed keeper-opener into a natural #1/#2 slot.
 * 4. Remove the legal player with the lowest batting value from the chase.
 *
 * The post-impact XI must satisfy the normal balance rules. The first-innings
 * XI may contain a fifth specialist bowler because that bowler can be the
 * planned outgoing player before the chase.
 */
function optimiseKeeperOpenerBowlFirstImpact(
  squad: readonly Player[],
  startingXI: readonly Player[],
  impactPlayer: Player | null,
  outgoingPlayer: Player | null,
  hardProtectedIds: ReadonlySet<string>,
): BowlFirstImpactStructure | null {
  if (
    !impactPlayer
    || impactPlayer.role !== "All-Rounder"
    || (impactPlayer.currentBatting ?? 0) < 80
    || (impactPlayer.currentBowling ?? 0) < 75
  ) {
    return null;
  }

  const specialPair = findSpecialOpenerPair(squad);
  const preferredOpeners = getOpeningPair(squad);
  const specialPairIds = new Set(specialPair && specialPair.every(player => preferredOpeners.some(chosen => chosen.id === player.id))
    ? specialPair.map(player => player.id) : []);
  const recognisedOpeners = startingXI.filter((player) => Boolean(player.isOpener));
  const keeperOpenerCandidates = startingXI
    .filter((player) => (
      isKeeper(player)
      && Boolean(player.isOpener)
      && !hardProtectedIds.has(player.id)
      && !specialPairIds.has(player.id)
      && recognisedOpeners.some((opener) => opener.id !== player.id)
      && startingXI.some((keeper) => keeper.id !== player.id && isKeeper(keeper))
    ))
    .sort((left, right) => (
      (left.currentBatting ?? 0) - (right.currentBatting ?? 0)
      || currentAbility(left) - currentAbility(right)
    ));

  if (keeperOpenerCandidates.length === 0) return null;

  const originalStartingBowling = startingXI.reduce(
    (total, player) => total + (player.currentBowling ?? 0),
    0,
  );
  const originalSecondInningsBatting = startingXI.reduce(
    (total, player) => total + (player.currentBatting ?? 0),
    0,
  ) - (outgoingPlayer?.currentBatting ?? 0) + (impactPlayer.currentBatting ?? 0);

  let best: (BowlFirstImpactStructure & {
    secondInningsBatting: number;
    startingBowling: number;
    retainedOpenerStrength: number;
  }) | null = null;

  keeperOpenerCandidates.forEach((keeperOpener) => {
    const trialXI = startingXI
      .filter((player) => player.id !== keeperOpener.id)
      .concat(impactPlayer);
    if (!hasLegalBowlingFirstStartingXI(trialXI)) return;
    if (!isImpactPlayerWithinOverseasLimit(trialXI, keeperOpener)) return;

    const trialOpeningPair = getOpeningPair(trialXI);
    const orderedTrialXI = orderStartingXI(
      trialXI,
      trialOpeningPair,
      "bowlingFirst",
      squad,
      hardProtectedIds,
    );
    if (
      orderedTrialXI.length !== 11
      || orderedTrialXI.some((player) => player.id === keeperOpener.id)
      || !orderedTrialXI.some((player) => player.id === impactPlayer.id)
    ) {
      return;
    }

    const keepers = orderedTrialXI.filter(isKeeper);
    const outgoingOptions = orderedTrialXI
      .filter((player) => (
        !hardProtectedIds.has(player.id)
        && !(isKeeper(player) && keepers.length <= 1)
      ))
      .map((candidate) => {
        const position = findOptimalImpactBattingPosition(
          orderedTrialXI,
          keeperOpener,
          candidate,
        );
        const postImpactXI = orderedTrialXI
          .filter((player) => player.id !== candidate.id)
          .concat(keeperOpener);
        return { candidate, position, postImpactXI };
      })
      .filter(({ position, postImpactXI }) => (
        (position === 1 || position === 2)
        && canPlayerBatAtPosition(keeperOpener, position)
        && hasBaseBalance(postImpactXI, "bowlingFirst")
      ))
      .sort((left, right) => (
        (left.candidate.currentBatting ?? 0) - (right.candidate.currentBatting ?? 0)
        || currentAbility(left.candidate) - currentAbility(right.candidate)
        || (left.candidate.currentBowling ?? 0) - (right.candidate.currentBowling ?? 0)
      ));
    const selectedOutgoing = outgoingOptions[0];
    if (!selectedOutgoing) return;

    const resolvedImpact = resolveBowlingFirstImpactPlayer(
      squad,
      orderedTrialXI,
      keeperOpener,
      selectedOutgoing.position,
    );
    if (resolvedImpact.player?.id !== keeperOpener.id) return;

    const secondInningsBatting = selectedOutgoing.postImpactXI.reduce(
      (total, player) => total + (player.currentBatting ?? 0),
      0,
    );
    const startingBowling = orderedTrialXI.reduce(
      (total, player) => total + (player.currentBowling ?? 0),
      0,
    );
    if (
      secondInningsBatting < originalSecondInningsBatting
      || startingBowling < originalStartingBowling
      || (
        secondInningsBatting === originalSecondInningsBatting
        && startingBowling === originalStartingBowling
      )
    ) {
      return;
    }

    const retainedOpenerStrength = orderedTrialXI
      .filter((player) => Boolean(player.isOpener))
      .reduce(
        (highest, player) => Math.max(highest, player.currentBatting ?? 0),
        0,
      );
    if (
      !best
      || secondInningsBatting > best.secondInningsBatting
      || (
        secondInningsBatting === best.secondInningsBatting
        && startingBowling > best.startingBowling
      )
      || (
        secondInningsBatting === best.secondInningsBatting
        && startingBowling === best.startingBowling
        && retainedOpenerStrength > best.retainedOpenerStrength
      )
    ) {
      best = {
        startingXI: orderedTrialXI,
        impactPlayer: keeperOpener,
        outgoingPlayer: selectedOutgoing.candidate,
        forcedImpactBattingPosition: resolvedImpact.forcePosition8
          ? 8
          : selectedOutgoing.position,
        secondInningsBatting,
        startingBowling,
        retainedOpenerStrength,
      };
    }
  });

  const selectedBest = best as (BowlFirstImpactStructure & {
    secondInningsBatting: number;
    startingBowling: number;
    retainedOpenerStrength: number;
  }) | null;
  if (!selectedBest) return null;
  return {
    startingXI: selectedBest.startingXI,
    impactPlayer: selectedBest.impactPlayer,
    outgoingPlayer: selectedBest.outgoingPlayer,
    forcedImpactBattingPosition: selectedBest.forcedImpactBattingPosition,
  };
}

function optimiseStrongAllRounderBowlFirstImpact(
  squad: readonly Player[],
  startingXI: readonly Player[],
  impactPlayer: Player | null,
  outgoingPlayer: Player | null,
  openingPair: readonly Player[],
  protectedIds: ReadonlySet<string>,
): BowlFirstImpactStructure | null {
  if (
    !impactPlayer
    || impactPlayer.role !== "All-Rounder"
    || (impactPlayer.currentBatting ?? 0) < 80
    || (impactPlayer.currentBowling ?? 0) < 75
  ) {
    return null;
  }

  const originalSecondInningsBatting = startingXI.reduce(
    (total, player) => total + (player.currentBatting ?? 0),
    0,
  ) - (outgoingPlayer?.currentBatting ?? 0) + (impactPlayer.currentBatting ?? 0);

  const removableSpecialists = startingXI
    .filter((player) => isSpecialistBowler(player) && !protectedIds.has(player.id))
    .sort((left, right) => (
      (left.currentBowling ?? 0) - (right.currentBowling ?? 0)
      || currentAbility(left) - currentAbility(right)
    ));

  let best: {
    startingXI: Player[];
    impactPlayer: Player;
    outgoingPlayer: Player;
    forcedImpactBattingPosition: number | null;
    secondInningsBatting: number;
    startingBowling: number;
  } | null = null;

  removableSpecialists.forEach((removedSpecialist) => {
    const trialXI = startingXI
      .filter((player) => player.id !== removedSpecialist.id)
      .concat(impactPlayer);
    if (!hasBaseBalance(trialXI, "bowlingFirst")) return;

    const orderedTrialXI = orderStartingXI(
      trialXI,
      openingPair,
      "bowlingFirst",
      squad,
      protectedIds,
    );
    const trialIds = new Set(orderedTrialXI.map((player) => player.id));
    const pureBatter = squad
      .filter((player) => (
        !trialIds.has(player.id)
        && (player.role === "Batsman" || player.role === "WK-Batsman")
        && !isAiBowlingOption(player)
        && isImpactPlayerWithinOverseasLimit(orderedTrialXI, player)
      ))
      .sort((left, right) => (
        (right.currentBatting ?? 0) - (left.currentBatting ?? 0)
        || currentAbility(right) - currentAbility(left)
        || (right.reputation ?? 0) - (left.reputation ?? 0)
      ))[0];
    if (!pureBatter) return;

    const resolvedImpact = resolveBowlingFirstImpactPlayer(
      squad,
      orderedTrialXI,
      pureBatter,
      pureBatter.isOpener ? 1 : null,
    );
    const finalImpact = resolvedImpact.player;
    if (!finalImpact || isAiBowlingOption(finalImpact)) return;

    const keepers = orderedTrialXI.filter(isKeeper);
    const trialOutgoing = [...orderedTrialXI]
      .filter((player) => (
        !protectedIds.has(player.id)
        && !(isKeeper(player) && keepers.length <= 1)
      ))
      .sort((left, right) => (
        (left.currentBatting ?? 0) - (right.currentBatting ?? 0)
        || currentAbility(left) - currentAbility(right)
      ))[0];
    if (!trialOutgoing) return;

    const secondInningsBatting = orderedTrialXI.reduce(
      (total, player) => total + (player.currentBatting ?? 0),
      0,
    ) - (trialOutgoing.currentBatting ?? 0) + (finalImpact.currentBatting ?? 0);
    if (secondInningsBatting <= originalSecondInningsBatting) return;

    const startingBowling = orderedTrialXI.reduce(
      (total, player) => total + (player.currentBowling ?? 0),
      0,
    );
    if (
      !best
      || secondInningsBatting > best.secondInningsBatting
      || (
        secondInningsBatting === best.secondInningsBatting
        && startingBowling > best.startingBowling
      )
    ) {
      best = {
        startingXI: orderedTrialXI,
        impactPlayer: finalImpact,
        outgoingPlayer: trialOutgoing,
        forcedImpactBattingPosition: resolvedImpact.forcePosition8 ? 8 : null,
        secondInningsBatting,
        startingBowling,
      };
    }
  });

  const selectedBest = best as {
    startingXI: Player[];
    impactPlayer: Player;
    outgoingPlayer: Player;
    forcedImpactBattingPosition: number | null;
  } | null;
  if (!selectedBest) return null;
  return {
    startingXI: selectedBest.startingXI,
    impactPlayer: selectedBest.impactPlayer,
    outgoingPlayer: selectedBest.outgoingPlayer,
    forcedImpactBattingPosition: selectedBest.forcedImpactBattingPosition,
  };
}

function buildPlan(
  squad: readonly Player[],
  mode: AiLineupMode,
  options: AiLineupOptions,
): AiLineupPlan {
  if (squad.length === 0) {
    return {
      startingXI: [],
      impactPlayerId: null,
      likelyOutgoingPlayerId: null,
      captainId: null,
      viceCaptainId: null,
      usesProvisionalCaptain: true,
    };
  }

  const shouldUseProvisionalCaptain = options.useProvisionalCaptain ?? true;
  const captainSelection = options.captainId || shouldUseProvisionalCaptain
    ? getCaptain(squad, options.captainId)
    : { player: undefined, provisional: false };
  const viceCaptain = options.viceCaptainId
    ? squad.find((player) => player.id === options.viceCaptainId)
    : undefined;
  let openingPair = getOpeningPair(squad, captainSelection.player?.id, viceCaptain?.id);

  let startingPlayers = selectStartingPlayers(
    squad,
    mode,
    openingPair,
    captainSelection.player,
    viceCaptain,
  );
  // A flexible opener can bat in the middle order. Compare the complete XI
  // when a strong opening-only player would otherwise be excluded, instead
  // of committing to the two highest-rated openers before selecting the XI.
  const chosenIds = new Set(openingPair.map((player) => player.id));
  const excludedSpecialists = squad
    .filter((player) => isOpeningOnly(player) && !chosenIds.has(player.id))
    .sort((a, b) => (b.currentBatting ?? 0) - (a.currentBatting ?? 0))
    .slice(0, 2);
  const compareOpeningXI = (xi: Player[]) => lineupScore(xi, mode)
    + Math.min(battingDepthTarget(mode), xi.filter(countsForBattingDepth).length) * 1_000_000;
  let bestScore = hasBaseBalance(startingPlayers, mode) ? compareOpeningXI(startingPlayers) : -Infinity;
  const specialPair = findSpecialOpenerPair(squad);
  const hasPlayableProtectedPair = bestScore > -Infinity && specialPair?.every(
    player => openingPair.some(opener => opener.id === player.id),
  );
  const kkrOpeningPair = captainSelection.player?.id === "ben-stokes" &&
    captainSelection.player.currentTeamId === "KKR" &&
    openingPair.some(player => player.id === "finn-allen");
  // A better overall XI score cannot break a playable protected partnership.
  for (const specialist of (hasPlayableProtectedPair || (kkrOpeningPair && bestScore > -Infinity)) ? [] : excludedSpecialists) {
    if (openingPair.some((player) => player.id === specialist.id)) continue;
    for (const flexible of [...openingPair].sort((a, b) => (a.currentBatting ?? 0) - (b.currentBatting ?? 0))) {
      if (isOpeningOnly(flexible) || flexible.id === captainSelection.player?.id || flexible.id === viceCaptain?.id || (flexible.reputation ?? 0) >= 10) continue;
      const trialPair = openingPair.map((player) => player.id === flexible.id ? specialist : player);
      const trial = selectStartingPlayers(squad, mode, trialPair, captainSelection.player, viceCaptain);
      if (!hasBaseBalance(trial, mode) || !trial.some((player) => player.id === flexible.id)) continue;
      const score = compareOpeningXI(trial);
      if (score > bestScore) {
        openingPair = trialPair;
        startingPlayers = trial;
        bestScore = score;
      }
    }
  }
  const protectedIds = new Set<string>([
    ...openingPair.map((player) => player.id),
    ...squad.filter((player) => player.reputation === 10).map((player) => player.id),
    ...(captainSelection.player ? [captainSelection.player.id] : []),
    ...(viceCaptain ? [viceCaptain.id] : []),
  ]);
  const leadershipProtectedIds = new Set<string>([
    ...(captainSelection.player ? [captainSelection.player.id] : []),
    ...(viceCaptain ? [viceCaptain.id] : []),
  ]);
  const hardProtectedIds = new Set<string>([
    ...Array.from(leadershipProtectedIds),
    ...(kkrOpeningPair ? openingPair.map(player => player.id) : []),
    ...squad
      .filter((player) => (player.reputation ?? 0) >= 10)
      .map((player) => player.id),
  ]);
  let { impactPlayer, outgoingPlayer, impactBattingPosition: forcedImpactBattingPosition } = selectImpactPlayer(
    squad,
    startingPlayers,
    mode,
    protectedIds,
    leadershipProtectedIds,
  );

  if (mode === "bowlingFirst") {
    const keeperOpenerImpactStructure = optimiseKeeperOpenerBowlFirstImpact(
      squad,
      startingPlayers,
      impactPlayer,
      outgoingPlayer,
      hardProtectedIds,
    );
    const optimisedImpactStructure = keeperOpenerImpactStructure
      ?? optimiseStrongAllRounderBowlFirstImpact(
        squad,
        startingPlayers,
        impactPlayer,
        outgoingPlayer,
        openingPair,
        protectedIds,
      );
    if (optimisedImpactStructure) {
      startingPlayers = optimisedImpactStructure.startingXI;
      impactPlayer = optimisedImpactStructure.impactPlayer;
      outgoingPlayer = optimisedImpactStructure.outgoingPlayer;
      forcedImpactBattingPosition = optimisedImpactStructure.forcedImpactBattingPosition;
    }
  }

  let impactBattingPosition: number | null = forcedImpactBattingPosition ?? null;
  if (impactPlayer && outgoingPlayer && isBattingOption(impactPlayer)) {
    impactBattingPosition ??= findOptimalImpactBattingPosition(
      startingPlayers,
      impactPlayer,
      outgoingPlayer,
      mode === "bowlingFirst",
    );
  }

  return {
    startingXI: startingPlayers.map((player) => player.id),
    impactPlayerId: impactPlayer?.id ?? null,
    likelyOutgoingPlayerId: outgoingPlayer?.id ?? null,
    impactBattingPosition,
    captainId: captainSelection.player?.id ?? null,
    viceCaptainId: viceCaptain?.id ?? null,
    usesProvisionalCaptain: captainSelection.provisional,
  };
}

function reciprocalMatchPlans(squad: readonly Player[], starters: Player[], batFirstPlan: AiLineupPlan) {
  const protectedIds = new Set([batFirstPlan.captainId, batFirstPlan.viceCaptainId]);
  const keeper = selectPreferredKeeper(starters);
  const protectedOpeners = findSpecialOpenerPair(starters.slice(0, 2));
  const incomingBowlers = squad.filter(p => !starters.includes(p) && isAiBowlingOption(p)
    && isImpactPlayerWithinOverseasLimit(starters, p));
  let bestPair: AiMatchLineups | undefined;
  let bestPairScore = -Infinity;
  let bestOutgoingPriority = -1;
  for (const bowler of incomingBowlers) {
    for (let index = 0; index < starters.length; index++) {
      const batter = starters[index];
      if (!countsForBattingDepth(batter) || protectedIds.has(batter.id)
        || batter.id === keeper?.id || (batter.reputation ?? 0) >= 10) continue;
      if (isAiBowlingOption(batter) && batter.currentBowling >= bowler.currentBowling) continue;
      const fieldingXI = starters.map(p => p === batter ? bowler : p);
      const bowling = fieldingXI.filter(isAiBowlingOption).map(p => p.currentBowling + paceSelectionBonus(p)).sort((a, b) => b - a);
      if (bowling.length < 5) continue;
      const bowlingStrength = bowling.slice(0, 5).reduce((sum, rating) => sum + rating, 0);
      const depth = fieldingXI.filter(countsForBattingDepth).length;
      const score = Math.min(depth, battingDepthTarget("bowlingFirst")) * 1_000_000
        + bowlingStrength * 100 + (bowling[5] ?? 0) * 0.25
        + bowler.currentBowling - (batter.fieldingRating ?? 50) * 0.1 - batter.currentBatting * 0.01
        - (protectedOpeners?.includes(batter) ? 100_000 : 0);
      const battingFirst = { ...batFirstPlan, impactPlayerId: bowler.id, likelyOutgoingPlayerId: batter.id, impactBattingPosition: null };
      const bowlingFirst = { ...batFirstPlan, startingXI: fieldingXI.map(p => p.id), impactPlayerId: batter.id,
        likelyOutgoingPlayerId: bowler.id, impactBattingPosition: index + 1 };
      if (validateLineupPlan(battingFirst, squad, "battingFirst") && validateLineupPlan(bowlingFirst, squad, "bowlingFirst")) {
        const priority = !isAiBowlingOption(batter) && !isKeeper(batter) ? 2 : !isAiBowlingOption(batter) ? 1 : 0;
        if (priority < bestOutgoingPriority || (priority === bestOutgoingPriority && score <= bestPairScore)) continue;
        bestPair = { battingFirst, bowlingFirst };
        bestPairScore = score;
        bestOutgoingPriority = priority;
      }
    }
  }
  return bestPair;
}

/**
 * Produces fresh plans from the current squad and current-ability values.
 * Matchday XII selector derives batFirst and bowlFirst formations with 10 shared core players.
 */
export function buildAiMatchLineups(
  squad: readonly Player[],
  options: AiLineupOptions = {},
): AiMatchLineups {
  const batFirstPlan = buildPlan(squad, "battingFirst", options);
  if (!worldRules().impactPlayerEnabled) {
    const bowlFirst = buildPlan(squad, "bowlingFirst", options);
    const clearImpact = (plan: AiLineupPlan): AiLineupPlan => ({ ...plan, impactPlayerId: null, likelyOutgoingPlayerId: null, impactBattingPosition: null });
    return { battingFirst: finalizeAiLineupPlan(clearImpact(batFirstPlan), squad, "battingFirst"), bowlingFirst: finalizeAiLineupPlan(clearImpact(bowlFirst), squad, "bowlingFirst") };
  }

  const byId = new Map(squad.map(p => [p.id, p]));
  const starters = batFirstPlan.startingXI.map(id => byId.get(id)!);
  const paired = reciprocalMatchPlans(squad, starters, batFirstPlan);
  const startingDepth = starters.filter(countsForBattingDepth).length;
  const battingTarget = battingDepthTarget("battingFirst");
  if (paired && startingDepth >= battingTarget) return paired;

  // Check whether one personnel change can supply the missing batting depth
  // or free a legal Impact pair before keeping a shallower plan.
  if (starters.length === 11) {
    const alternatives: { xi: Player[]; score: number }[] = [];
    const protectedOpeners = paired ? findSpecialOpenerPair(starters.slice(0, 2)) : null;
    const minimumDepth = paired ? startingDepth + 1 : Math.min(startingDepth, battingTarget - 1);
    for (const incoming of squad.filter(p => !starters.includes(p))) {
      for (const outgoing of starters) {
        if (outgoing.id === batFirstPlan.captainId || outgoing.id === batFirstPlan.viceCaptainId || outgoing.reputation === 10) continue;
        if (batFirstPlan.captainId === "ben-stokes" && outgoing.id === "finn-allen" && outgoing.currentTeamId === "KKR") continue;
        if (protectedOpeners?.includes(outgoing)) continue;
        const xi = starters.map(p => p === outgoing ? incoming : p);
        if (!hasBaseBalance(xi, "battingFirst")) continue;
        const depth = xi.filter(countsForBattingDepth).length;
        if (depth < minimumDepth || !squad.some(p => !xi.includes(p) && isAiBowlingOption(p) && isImpactPlayerWithinOverseasLimit(xi, p))) continue;
        alternatives.push({ xi, score: Math.min(depth, 8) * 1_000_000 + lineupScore(xi, "battingFirst") });
      }
    }
    for (const { xi } of alternatives.sort((a, b) => b.score - a.score)) {
      const ordered = orderStartingXI(xi, getOpeningPair(xi, batFirstPlan.captainId, batFirstPlan.viceCaptainId));
      if (protectedOpeners?.some(player => !ordered.slice(0, 2).includes(player))) continue;
      const pair = reciprocalMatchPlans(squad, ordered, { ...batFirstPlan, startingXI: ordered.map(p => p.id) });
      if (pair) return pair;
    }
  }
  if (paired) return paired;
  const bowlFirstPlan = buildPlan(squad, "bowlingFirst", options);
  if (!bowlFirstPlan.impactPlayerId || !validateLineupPlan(bowlFirstPlan, squad, "bowlingFirst")) {
    const protectedIds = new Set(squad.filter(p => p.id === bowlFirstPlan.captainId || p.id === bowlFirstPlan.viceCaptainId || p.reputation === 10).map(p => p.id));
    const retry = reconcileBowlingFirstImpactPlan(squad, bowlFirstPlan.startingXI, squad.map(p => p.id), protectedIds);
    if (retry.impactPlayerId) {
      bowlFirstPlan.impactPlayerId = retry.impactPlayerId;
      bowlFirstPlan.likelyOutgoingPlayerId = retry.outgoingPlayerId;
      bowlFirstPlan.impactBattingPosition = retry.battingPosition;
    }
  }
  return {
    battingFirst: finalizeAiLineupPlan(batFirstPlan, squad, "battingFirst"),
    bowlingFirst: finalizeAiLineupPlan(bowlFirstPlan, squad, "bowlingFirst"),
  };
}
