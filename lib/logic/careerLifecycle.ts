import {
  calculateBattingSeasonPerformance, calculateBowlingSeasonPerformance, cricketOversToBalls,
  competitionStandard, scoringClimate, performanceStandard, type DevelopmentContext,
} from "./developmentContext";
export { calculateBattingSeasonPerformance, calculateBowlingSeasonPerformance, cricketOversToBalls } from "./developmentContext";
import { agingDecline, declineProtectionLimit, headroomFactor, highAbilityGrowthFactor, interpolateAnchors, learningFactor, naturalGrowthBase, physicalAge, roleDeclineBase, type Discipline } from "./abilityAging";
import { calculateCaptaincyDevelopment, captaincyAptitude, captaincyExperienceFloor, recordedCaptaincyExperience, reconcileCaptaincyDevelopment } from "./captaincyDevelopment";
export { calculateCaptaincyDevelopment, type CaptaincyDevelopmentInput } from "./captaincyDevelopment";
import type {
  AuctionType,
  Player,
  PlayerCareerState,
  PlayerDevelopmentResult,
  Potential,
  Team,
} from "../types";
import { getAuctionTypeForSeason } from "./auctionCycle";
import {
  applyAuctionMarketRatings,
  createAuctionMarketProfile,
  getAuctionRoleGroup,
  getRawAuctionPotential,
  getRawAuctionRating,
  isPlayerAuctionEligible,
  roleForGeneratedPlayer,
  type AuctionMarketProfile,
  type AuctionRoleGroup,
} from "./auctionMarket";
import { generateRegenName } from "../data/regenNames";
import { overseasOrigin } from "../data/overseasOrigins";
import { DEFAULT_FACE, defaultFacePools, randomFace } from "./regenFace";
import {
  generateIndianStateRegenName,
  INDIAN_REGEN_STATE_DISTRIBUTION,
  selectIndianRegenState,
} from "../data/indianStateRegenNames";
import { calculateBasePrice } from "./playerBasePrice";
import { enforceBattingPositionEligibility } from "./playerBattingPositions";
import { classifyBowlingUsage } from "./playerBowlingUsage";
import { getEmergingPlayerEligibility, rankMvpCandidates } from "./seasonAwards";
import { worldRules } from "./worldRules";
import type { CareerStaffState } from "./staffContracts";

/** Annual skill learning: workload is exposure, not a reward for lucky figures.
 * Workload is converted from cricket overs notation into legal balls.
 */
export function calculateEconomyControlDevelopment(input: {
  age: number; currentRating: number; oversBowled: number; coachRating?: number;
}): number {
  const exposure = clamp(cricketOversToBalls(input.oversBowled) / 240, 0, 1);
  const coaching = input.coachRating === undefined ? 1 : .75 + clamp(input.coachRating, 1, 99) / 198;
  const learning = input.age < 22 ? 1.8 : input.age < 26 ? 1.2 : input.age < 30 ? .5 : input.age < 34 ? .2 : 0;
  const headroom = clamp((99 - input.currentRating) / 25, 0, 1);
  const decline = input.age >= 35 ? Math.min(1.5, .2 + (input.age - 35) * .15) : 0;
  return learning * exposure * coaching * headroom - decline;
}

function specialistCoachRating(player: Player, skill: Discipline, staff?: CareerStaffState): number | undefined {
  if (!staff || !player.currentTeamId) return undefined;
  const role = skill === "batting" ? "batting_coach" : player.bowlingStyle === "Spinner" || player.role === "Spin Bowler"
    ? "spin_bowling_coach" : "pace_bowling_coach";
  const ratings = Object.values(staff.contracts)
    .filter(c => c.status === "contracted" && c.teamId === player.currentTeamId && c.roles.includes(role))
    .map(c => c.roleRatings[role] ?? c.currentAbility).filter(Number.isFinite);
  return ratings.length ? Math.max(...ratings) : undefined;
}

export const CAREER_POLICY = {
  auctionEligibilityRating: 67,
  minimumGeneratedCurrentRating: 67,
  highPotentialProjectMaxAge: 19,
  highPotentialProjectMinimumPotential: 88,
  youngDevelopmentPoolMaxAge: 27,
  minimumPlayerPool: 310,
  maximumPlayerPool: 400,
  minimumAnnualGeneratedPlayers: 5,
  maximumAnnualGeneratedPlayers: 30,
  minimumEmergingEligiblePlayers: 10,
  minimumEmergingCandidateAuctionRating: 74,
  maximumEmergingCandidateCurrentRating: 79,
  minimumAuctionHighPotential: 81,
  targetIndianPlayerShare: 0.65,
  exceptionalTeenProdigyChance: 0.0005,
  ultraPotentialChance: 0.0002,
  maximumPotentialRating: 99,
  establishedEntryChance: 0.03,
  indianSquadPlayerChance: 0.16,
  maximumStandardEliteCurrentPerIntake: 1,
  maximumStandardElitePotentialPerIntake: 1,
  standardHighPotentialSharePerIntake: 0.1,
  defensiveBattingProfileChance: 0.02,
  wicketkeeperOpenerShare: 0.2,
  wicketkeeperMiddleOrderShare: 0.5,
  paceBowlingAllRounderChance: 0.18,
  protectedRetirementRating: 81,
  lowRatedUnsoldRetirementRating: 69,
  lowRatedUnsoldRetirementYears: 3,
  midRatedUnsoldRetirementRating: 74,
  midRatedUnsoldRetirementYears: 4,
  establishedUnsoldRetirementRating: 80,
  establishedUnsoldRetirementYears: 3,
  establishedUnsoldRetirementMinimumAge: 34,
  youngProspectRetirementProtectionAge: 23,
  youngProspectRetirementProtectionPotential: 78,
  belowAuctionStandardRetirementSeasons: 2,
  maximumMiniAuctionDiscretionaryRetirements: 22,
  maximumMegaAuctionDiscretionaryRetirements: 28,
  veteranProtectionMinimumRating: 80,
  veteranProtectionAge: 40,
  continuationRetirementScore: 25,
  maximumYoungUnrealizedPotentialLoss: 12,
} as const;

/** Long-run role balance for the 310-player minimum career pool. */
export const REGEN_ROLE_TARGETS = {
  BAT: 80 / 310,
  WK: 30 / 310,
  AR: 67 / 310,
  PACE: 88 / 310,
  SPIN: 45 / 310,
} as const satisfies Record<AuctionRoleGroup, number>;

export interface CareerSeasonPerformance {
  id?: string;
  name?: string;
  teamId?: string;
  matches: number;
  runs: number;
  balls: number;
  wickets: number;
  runsConceded: number;
  oversBowled: number;
  battingInnings?: number;
  battingPositionSum?: number;
  battingContextRuns?: number;
  bowlingContextWickets?: number;
  bowlingExpectedRuns?: number;
  bowlingPhaseBalls?: number;
  developmentDotBalls?: number;
  developmentDotBallSample?: number;
  dismissals?: number;
  dotBalls?: number;
  catches?: number;
  stumpings?: number;
  runOuts?: number;
  fours?: number;
  sixes?: number;
  maidens?: number;
  battingPerformanceBonus?: number;
  bowlingPerformanceBonus?: number;
  emergingPoints?: number;
  emergingBattingImpact?: number;
  emergingBowlingImpact?: number;
  matchesCaptained?: number;
  matchesViceCaptained?: number;
  teamMatches?: number;
  mvpRank?: number;
  mvpCandidateCount?: number;
  playerOfMatchAwards?: number;
  playoffPlayerOfMatchAwards?: number;
  wonOrangeCap?: boolean;
  wonPurpleCap?: boolean;
  wonSeasonMvp?: boolean;
  wonEmergingPlayer?: boolean;
  championshipCaptain?: boolean;
  playedInChampionshipFinal?: boolean;
}

export interface CareerReputationAchievements {
  seasonMvpPlayerId?: string | null;
  emergingPlayerId?: string | null;
  orangeCapPlayerId?: string | null;
  purpleCapPlayerId?: string | null;
  championCaptainId?: string | null;
  championFinalPlayerIds?: string[];
  championTeamId?: string | null;
  teamOfSeasonPlayerIds?: string[];
  playerOfMatchCounts?: Record<string, number>;
  playoffPlayerOfMatchCounts?: Record<string, number>;
}

export type RetirementReason =
  | "natural"
  | "three-unsold-auctions"
  | "persistent-unsold"
  | "auction-continuation"
  | "below-auction-standard"
  | "player-pool-cap";

export interface CareerRetirementRecord {
  announcedOn?: string;
  playerId: string;
  name: string;
  season: number;
  age: number;
  rating: number;
  role: Player["role"];
  nationality: Player["nationality"];
  reason: RetirementReason;
}

export interface HistoricalPlayerSnapshot {
  faceRecipe?: PlayerCareerState["faceRecipe"];
  id: string;
  name: string;
  role: Player["role"];
  nationality: Player["nationality"];
  country?: string;
  state?: string;
  dateOfBirth?: string;
  battingStyle?: Player["battingStyle"];
  bowlingStyle?: Player["bowlingStyle"];
  bowlingHand?: Player["bowlingHand"];
  bowlingUsage?: Player["bowlingUsage"];
  paceSpeedBand?: Player["paceSpeedBand"];
  spinStyle?: Player["spinStyle"];
  isCapped?: boolean;
  internationalDebutSeason?: number;
  internationalDebutCountry?: string;
  internationalDebutDate?: string;
  iplTitleSeasons?: number[];
  iplRunnerUpSeasons?: number[];
  iplOrangeCapSeasons?: number[];
  iplPurpleCapSeasons?: number[];
  iplMvpSeasons?: number[];
  iplEmergingPlayerSeasons?: number[];
  currentBatting?: number;
  potentialBatting?: number;
  currentBowling?: number;
  potentialBowling?: number;
  isOpener?: boolean;
  hasBattedAt3?: boolean;
  hasBattedAt4?: boolean;
  hasBattedAt5?: boolean;
  hasBattedAt6?: boolean;
  hasBattedAt7?: boolean;
  isFinisher?: boolean;
  isWicketkeeper?: boolean;
  reputation?: number;
  captaincy?: number;
  battingAggression?: number;
  aggression?: number;
  retirementAge: number;
  retirementSeason: number;
  finalRating: number;
  careerStats: Player["careerStats"];
  iplStats: Player["iplStats"];
  t20iStats?: Player["t20iStats"];
  iplHistory: Player["iplHistory"];
}

export type InternationalCappingReason =
  | "elite-ability"
  | "season-runs"
  | "season-wickets"
  | "india-selection"
  | "overseas-selection";

export interface InternationalCappingRecord {
  playerId: string;
  name: string;
  country: string;
  season: number;
  role: AuctionRoleGroup;
  reason: InternationalCappingReason;
  selectionScore?: number;
}

export interface CareerLifecycleResult {
  players: Record<string, Player>;
  teams: Record<string, Team>;
  retirements: CareerRetirementRecord[];
  retiredPlayers: Player[];
  newlyCappedPlayers?: InternationalCappingRecord[];
}

function clamp(value: number, minimum: number, maximum: number): number {
  return Math.max(minimum, Math.min(maximum, value));
}

function smoothstep01(value: number): number {
  const progress = clamp(value, 0, 1);
  return progress * progress * (3 - 2 * progress);
}

function hashSeed(value: string): number {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function seededRandom(seed: string): () => number {
  let state = hashSeed(seed) || 1;
  return () => {
    state += 0x6d2b79f5;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

function normalRandom(random: () => number, centre: number, standardDeviation: number): number {
  const first = Math.max(1e-9, random());
  const second = random();
  const normal = Math.sqrt(-2 * Math.log(first)) * Math.cos(2 * Math.PI * second);
  return centre + normal * standardDeviation;
}

function reflectIntoRange(value: number, minimum: number, maximum: number): number {
  const width = maximum - minimum;
  if (width <= 0) return minimum;
  const period = width * 2;
  const offset = ((value - minimum) % period + period) % period;
  return offset <= width ? minimum + offset : maximum - (offset - width);
}

/**
 * Draw one bounded normal residual without creating hard-clamp piles. Shared
 * factors are supplied separately so correlated ratings retain their common
 * player-level influence when an extreme residual needs to be redrawn.
 */
function boundedCompositeRating(
  random: () => number,
  conditionalMean: number,
  residualStandardDeviation: number,
  minimum: number,
  maximum: number,
): number {
  let sampled = conditionalMean;
  for (let attempt = 0; attempt < 4; attempt += 1) {
    sampled = normalRandom(random, conditionalMean, residualStandardDeviation);
    if (sampled >= minimum && sampled <= maximum) return Math.round(sampled);
  }
  return Math.round(reflectIntoRange(sampled, minimum, maximum));
}

function boundedNormalValue(
  random: () => number,
  centre: number,
  standardDeviation: number,
  minimum: number,
  maximum: number,
): number {
  let sampled = centre;
  for (let attempt = 0; attempt < 4; attempt += 1) {
    sampled = normalRandom(random, centre, standardDeviation);
    if (sampled >= minimum && sampled <= maximum) return sampled;
  }
  return reflectIntoRange(sampled, minimum, maximum);
}

function potentialLabel(player: Pick<Player, "age" | "currentBatting" | "currentBowling" | "potentialBatting" | "potentialBowling">): Potential {
  const current = Math.max(player.currentBatting, player.currentBowling);
  const potential = Math.max(player.potentialBatting, player.potentialBowling);
  const gap = potential - current;
  if (current >= 88) return "World Class";
  if (gap >= 15 && player.age <= 22) return "Wonderkid";
  if (gap >= 8) return "Promising";
  return "Established";
}

export function initializePlayerCareerState(player: Player, baselineSeason: number): PlayerCareerState {
  const existing = player.careerState;
  // Independent stream also assigns a reproducible profile to legacy saves.
  const profile = seededRandom("longevity:" + player.id);
  const longevity = existing?.longevity ?? Math.round(clamp(normalRandom(profile, 50, 17), 1, 99));
  if (existing) {
    return {
      ...existing,
      longevity,
      unsoldAuctionStreak: existing.unsoldAuctionStreak ?? 0,
      belowAuctionStandardSeasons: existing.belowAuctionStandardSeasons ?? 0,
      lastRetirementEvaluationSeason: existing.lastRetirementEvaluationSeason,
      consecutiveLowUsageSeasons: existing.consecutiveLowUsageSeasons ?? 0,
      lowUsagePressure: existing.lowUsagePressure ?? existing.consecutiveLowUsageSeasons ?? 0,
      initialPotentialBatting: existing.initialPotentialBatting ?? player.potentialBatting,
      initialPotentialBowling: existing.initialPotentialBowling ?? player.potentialBowling,
      battingDevelopmentBank: existing.battingDevelopmentBank ?? 0,
      bowlingDevelopmentBank: existing.bowlingDevelopmentBank ?? 0,
      potentialBattingBank: existing.potentialBattingBank ?? 0,
      potentialBowlingBank: existing.potentialBowlingBank ?? 0,
      captaincyDevelopmentBank: existing.captaincyDevelopmentBank ?? 0,
      reputationDevelopmentBank: existing.reputationDevelopmentBank ?? 0,
      wicketkeepingDevelopmentBank: existing.wicketkeepingDevelopmentBank ?? 0,
      fieldingDevelopmentBank: existing.fieldingDevelopmentBank ?? 0,
      battingConsistencyDevelopmentBank: existing.battingConsistencyDevelopmentBank ?? 0,
      bowlingConsistencyDevelopmentBank: existing.bowlingConsistencyDevelopmentBank ?? 0,
      injuryPronenessDevelopmentBank: existing.injuryPronenessDevelopmentBank ?? 0,
      pressureDevelopmentBank: existing.pressureDevelopmentBank ?? 0,
      bigMatchDevelopmentBank: existing.bigMatchDevelopmentBank ?? 0,
      unrealizedPotentialBattingLoss: existing.unrealizedPotentialBattingLoss ?? 0,
      unrealizedPotentialBowlingLoss: existing.unrealizedPotentialBowlingLoss ?? 0,
      consecutivePoorBattingSeasons: existing.consecutivePoorBattingSeasons ?? 0,
      consecutivePoorBowlingSeasons: existing.consecutivePoorBowlingSeasons ?? 0,
      consecutivePoorReputationSeasons: existing.consecutivePoorReputationSeasons ?? 0,
      eliteReputationSeasons: existing.eliteReputationSeasons ?? 0,
      majorReputationAchievements: existing.majorReputationAchievements ?? 0,
      lastSeasonMatches: existing.lastSeasonMatches ?? 0,
      lastSeasonRuns: existing.lastSeasonRuns ?? 0,
      lastSeasonWickets: existing.lastSeasonWickets ?? 0,
      lastSeasonMatchesCaptained: existing.lastSeasonMatchesCaptained ?? 0,
      lastSeasonMatchesViceCaptained: existing.lastSeasonMatchesViceCaptained ?? 0,
      lastSeasonReputationPoints: existing.lastSeasonReputationPoints ?? 0,
      ratingHistory: existing.ratingHistory?.length > 0 ? existing.ratingHistory : [{
        season: baselineSeason,
        batting: player.currentBatting,
        bowling: player.currentBowling,
        potentialBatting: player.potentialBatting,
        potentialBowling: player.potentialBowling,
        captaincy: player.captaincy ?? 50,
        reputation: player.reputation ?? 5,
      }],
    };
  }
  return {
    origin: "database",
    longevity,
    unsoldAuctionStreak: 0,
    belowAuctionStandardSeasons: 0,
    lastRetirementEvaluationSeason: undefined,
    consecutiveLowUsageSeasons: 0,
    lowUsagePressure: 0,
    initialPotentialBatting: player.potentialBatting,
    initialPotentialBowling: player.potentialBowling,
    battingDevelopmentBank: 0,
    bowlingDevelopmentBank: 0,
    potentialBattingBank: 0,
    potentialBowlingBank: 0,
    captaincyDevelopmentBank: 0,
    reputationDevelopmentBank: 0,
    wicketkeepingDevelopmentBank: 0,
    fieldingDevelopmentBank: 0,
    battingConsistencyDevelopmentBank: 0,
    bowlingConsistencyDevelopmentBank: 0,
    injuryPronenessDevelopmentBank: 0,
    pressureDevelopmentBank: 0,
    bigMatchDevelopmentBank: 0,
    unrealizedPotentialBattingLoss: 0,
    unrealizedPotentialBowlingLoss: 0,
    consecutivePoorBattingSeasons: 0,
    consecutivePoorBowlingSeasons: 0,
    consecutivePoorReputationSeasons: 0,
    eliteReputationSeasons: 0,
    majorReputationAchievements: 0,
    lastSeasonMatches: 0,
    lastSeasonRuns: 0,
    lastSeasonWickets: 0,
    lastSeasonMatchesCaptained: 0,
    lastSeasonMatchesViceCaptained: 0,
    lastSeasonReputationPoints: 0,
    ratingHistory: [{
      season: baselineSeason,
      batting: player.currentBatting,
      bowling: player.currentBowling,
      potentialBatting: player.potentialBatting,
      potentialBowling: player.potentialBowling,
      captaincy: player.captaincy ?? 50,
      reputation: player.reputation ?? 5,
    }],
  };
}

/** Independent seeded bowling-style choices keep existing regen attributes stable. */
function generatedBowlingSubtype(player: Pick<Player, "id" | "bowlingStyle" | "bowlingHand">): Pick<Player, "paceSpeedBand" | "spinStyle"> {
  const random = seededRandom(`regen-bowling-subtype:${player.id}`)();
  if (player.bowlingStyle === "Pacer") {
    return { paceSpeedBand: random < 0.05 ? "express" : random < 0.35 ? "fast" : random < 0.80 ? "fast_medium" : "medium" };
  }
  if (player.bowlingStyle === "Spinner" && player.bowlingHand) {
    return { spinStyle: player.bowlingHand === "Left-hand"
      ? random < 0.72 ? "left_arm_orthodox" : random < 0.94 ? "left_arm_wrist_spin" : "mystery_spin"
      : random < 0.55 ? "off_spin" : random < 0.90 ? "leg_spin" : "mystery_spin" };
  }
  return {};
}

export function normalizeRegenName(name: string): string {
  return name.replace(/\s*\(R\)\s*$/i, "").replace(/-\d+\s*$/, "");
}

function withValidPotential(player: Player): Player {
  const potentialBatting = Math.max(player.currentBatting, player.potentialBatting ?? player.currentBatting);
  const potentialBowling = Math.max(player.currentBowling, player.potentialBowling ?? player.currentBowling);
  return potentialBatting === player.potentialBatting && potentialBowling === player.potentialBowling
    ? player : { ...player, potentialBatting, potentialBowling };
}

/** Only repair the development fields when loading a previously migrated save.
 * Keep historical ratings and already earned fractional progress untouched. */
const regenFacePools = defaultFacePools();

function withRegenDetails(player: Player): Player {
  const career = player.careerState;
  if (!career || (career.origin !== "generated" && !player.id.startsWith("regen-"))) return player;
  if (player.nationality === "Overseas") {
    const area = player.state?.trim() || overseasOrigin(player.country, hashSeed(`origin:${player.id}`));
    if (area && (!player.state || !player.youthPathwayId)) {
      const year = Number(player.dateOfBirth?.slice(0, 4)) || (career.lastAgedSeason ?? career.generatedSeason ?? (Number(player.id.split("-")[1]) || 2027)) - player.age;
      player = {
        ...player, state: area,
        youthPathwayId: player.youthPathwayId ?? `${player.country}:${area}:${Math.floor(year / 3)}`,
      };
    }
  }
  // An explicit null is a portrait removed in the editor.
  if (player.faceRecipe !== undefined || career.faceRecipe) return player;
  const state = player.state?.trim();
  const origin = player.nationality === "Indian" ? (state ? `India: ${state}` : "India") : player.country;
  // Independent of the simulation RNG, club and current season.
  const random = seededRandom(`regen-portrait:${player.id}`);
  const faceRecipe = randomFace(regenFacePools, DEFAULT_FACE, random, undefined, origin);
  return { ...player, careerState: { ...career, faceRecipe } };
}

export function withDevelopmentProfile(player: Player, baselineSeason: number): Player {
  const valid = withValidPotential(player);
  return withRegenDetails(valid.careerState?.longevity != null ? valid
    : { ...valid, careerState: initializePlayerCareerState(valid, baselineSeason) });
}

export function initializeCareerPlayers(
  players: Record<string, Player>,
  baselineSeason: number,
): Record<string, Player> {
  return Object.fromEntries(Object.entries(players).map(([id, player]) => {
    // Older regens either have no consistency fields or have the old match-engine
    // fallback of 50 persisted as though it were a generated rating. Migrate that
    // legacy placeholder once; versioned modern regens may legitimately rate 50.
    const existingBattingConsistency = player.battingConsistency ?? player.stamina;
    const existingBowlingConsistency = player.bowlingConsistency ?? player.consistency;
    let playerWithConsistency = player;
    if (player.careerState?.origin === "generated") {
      const needsLegacySecondaryMigration = (player.careerState.secondaryAttributesGenerationVersion ?? 0) < 1;
      const generated = generatedConsistencyAndDurability(
        player.age,
        seededRandom(`regen-consistency-backfill:${player.id}:${player.careerState.generatedSeason ?? baselineSeason}`),
        seededRandom(`regen-injury-backfill:${player.id}:${player.careerState.generatedSeason ?? baselineSeason}`),
      );
      const battingConsistency = (
        needsLegacySecondaryMigration && existingBattingConsistency === 50
          ? undefined
          : existingBattingConsistency
      ) ?? generated.battingConsistency;
      const bowlingConsistency = (
        needsLegacySecondaryMigration && existingBowlingConsistency === 50
          ? undefined
          : existingBowlingConsistency
      ) ?? generated.bowlingConsistency;
      const subtype = generatedBowlingSubtype(player);
      playerWithConsistency = {
        ...player,
        paceSpeedBand: player.paceSpeedBand ?? subtype.paceSpeedBand,
        spinStyle: player.spinStyle ?? subtype.spinStyle,
        stamina: battingConsistency,
        battingConsistency,
        consistency: bowlingConsistency,
        bowlingConsistency,
        bowlingEconomyControl: Number.isFinite(player.bowlingEconomyControl)
          ? player.bowlingEconomyControl
          : generatedEconomyControl(
            player.currentBowling ?? 0,
            seededRandom(`regen-economy-control-backfill:${player.id}`),
          ),
        careerState: {
          ...player.careerState,
          secondaryAttributesGenerationVersion: 1,
        },
      };
      if (playerWithConsistency.nationality === "Indian" && !playerWithConsistency.state?.trim()) {
        playerWithConsistency = {
          ...playerWithConsistency,
          state: selectIndianRegenState(seededRandom(
            `regen-state-backfill:${player.id}:${player.careerState.generatedSeason ?? baselineSeason}`,
          )).name,
        };
      }
      if ((!playerWithConsistency.isCapped || (playerWithConsistency.internationalDebutSeason !== undefined
        && !playerWithConsistency.internationalDebutDate
        && (playerWithConsistency.t20iStats?.matches ?? 0) === 0)) && !playerWithConsistency.dateOfBirth) {
        const referenceSeason = player.careerState.lastAgedSeason
          ?? player.careerState.generatedSeason
          ?? baselineSeason;
        playerWithConsistency = {
          ...playerWithConsistency,
          dateOfBirth: generatedRegenDateOfBirth(
            referenceSeason,
            playerWithConsistency.age,
            seededRandom(`regen-date-of-birth-backfill:${player.id}:${referenceSeason}`),
          ),
        };
      }
      if ((player.careerState.phaseRatingsGenerationVersion ?? 0) < 1) {
        const generatedSeason = player.careerState.generatedSeason ?? baselineSeason;
        playerWithConsistency = {
          ...playerWithConsistency,
          ...generatedPhaseRatings(
            playerWithConsistency,
            playerWithConsistency.bowlingStyle,
            seededRandom(`regen-phase-backfill:${player.id}:${generatedSeason}:batting`),
            seededRandom(`regen-phase-backfill:${player.id}:${generatedSeason}:bowling`),
          ),
          careerState: {
            ...playerWithConsistency.careerState!,
            phaseRatingsGenerationVersion: 1,
          },
        };
      }
      if ((player.careerState.idolGenerationVersion ?? 0) < 1) {
        const generationSeason = player.careerState.generatedSeason ?? baselineSeason;
        const birthYear = Number(playerWithConsistency.dateOfBirth?.slice(0, 4));
        const cohort = Number.isFinite(birthYear) && birthYear > 1900
          ? Math.floor(birthYear / 3)
          : Math.floor((generationSeason - playerWithConsistency.age) / 3);
        playerWithConsistency = {
          ...playerWithConsistency,
          idol: playerWithConsistency.idol ?? chooseGeneratedIdol(playerWithConsistency, players, `legacy:${player.id}`, generationSeason),
          youthPathwayId: playerWithConsistency.youthPathwayId ?? (playerWithConsistency.state ? `${playerWithConsistency.state}:${cohort}` : undefined),
          careerState: { ...playerWithConsistency.careerState!, idolGenerationVersion: 1 },
        };
      }
    }
    const ability = Math.max(playerWithConsistency.currentBatting ?? 0, playerWithConsistency.currentBowling ?? 0);
    const startingReputation = playerWithConsistency.reputation ?? 5;
    const reputation = Math.max(startingReputation, ability >= 87 ? 9 : 0);
    const syntheticCapWithoutAppearance = playerWithConsistency.isCapped
      && playerWithConsistency.internationalDebutSeason !== undefined
      && !playerWithConsistency.internationalDebutDate
      && (playerWithConsistency.t20iStats?.matches ?? 0) === 0;
    const hasInternationalAppearance = Boolean(playerWithConsistency.internationalDebutDate)
      || (playerWithConsistency.t20iStats?.matches ?? 0) > 0;
    const normalizedPlayer = withValidPotential({
      ...playerWithConsistency,
      country: playerWithConsistency.country ?? (playerWithConsistency.nationality === "Indian" ? "India" : "Overseas"),
      reputation,
      isCapped: hasInternationalAppearance || (playerWithConsistency.isCapped && !syntheticCapWithoutAppearance),
      internationalCallUpSeason: playerWithConsistency.internationalCallUpSeason
        ?? (syntheticCapWithoutAppearance || (!playerWithConsistency.isCapped && ability >= 86) ? baselineSeason : undefined),
      internationalDebutSeason: syntheticCapWithoutAppearance ? undefined : playerWithConsistency.internationalDebutSeason,
      internationalDebutCountry: syntheticCapWithoutAppearance ? undefined : playerWithConsistency.internationalDebutCountry,
      bowlingUsage: playerWithConsistency.bowlingUsage ?? classifyBowlingUsage(playerWithConsistency),
    });
    const careerState = initializePlayerCareerState(normalizedPlayer, baselineSeason);
    const reputationCareerState = reputation > startingReputation
      ? { ...careerState, reputationDevelopmentBank: Math.max(0, careerState.reputationDevelopmentBank) }
      : careerState;
    return [id, withRegenDetails(enforceBattingPositionEligibility(reconcileCaptaincyDevelopment({
      ...normalizedPlayer,
      name: player.careerState?.origin === "generated" || id.startsWith("regen-")
        ? normalizeRegenName(player.name)
        : player.name,
      careerState: reputationCareerState,
    })))];
  }));
}

function generatedRegenDateOfBirth(season: number, age: number, random: () => number): string {
  const month = integerBetween(random, 1, 12);
  const daysInMonth = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
  const day = integerBetween(random, 1, daysInMonth);
  const birthdayAfterSeasonStart = month > 4 || (month === 4 && day > 1);
  const year = season - age - (birthdayAfterSeasonStart ? 1 : 0);
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export function normalizeCareerSeasonPerformance(value: unknown): Record<string, CareerSeasonPerformance> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  return Object.fromEntries(Object.entries(value as Record<string, unknown>).flatMap(([id, raw]) => {
    if (!raw || typeof raw !== "object") return [];
    const stat = raw as Partial<CareerSeasonPerformance>;
    const number = (candidate: unknown) => Number.isFinite(Number(candidate)) ? Number(candidate) : 0;
    return [[id, {
      id,
      name: typeof stat.name === "string" ? stat.name : undefined,
      teamId: typeof stat.teamId === "string" ? stat.teamId : undefined,
      matches: number(stat.matches),
      runs: number(stat.runs),
      balls: number(stat.balls),
      wickets: number(stat.wickets),
      runsConceded: number(stat.runsConceded),
      oversBowled: number(stat.oversBowled),
      battingInnings: stat.battingInnings == null ? undefined : number(stat.battingInnings),
      battingPositionSum: stat.battingPositionSum == null ? undefined : number(stat.battingPositionSum),
      battingContextRuns: stat.battingContextRuns == null ? undefined : number(stat.battingContextRuns),
      bowlingContextWickets: stat.bowlingContextWickets == null ? undefined : number(stat.bowlingContextWickets),
      bowlingExpectedRuns: stat.bowlingExpectedRuns == null ? undefined : number(stat.bowlingExpectedRuns),
      bowlingPhaseBalls: stat.bowlingPhaseBalls == null ? undefined : number(stat.bowlingPhaseBalls),
      developmentDotBalls: stat.developmentDotBalls == null ? undefined : number(stat.developmentDotBalls),
      developmentDotBallSample: stat.developmentDotBallSample == null ? undefined : number(stat.developmentDotBallSample),
      dismissals: stat.dismissals == null ? undefined : number(stat.dismissals),
      dotBalls: number(stat.dotBalls),
      catches: number(stat.catches),
      stumpings: number(stat.stumpings),
      runOuts: number(stat.runOuts),
      fours: number(stat.fours),
      sixes: number(stat.sixes),
      maidens: number(stat.maidens),
      battingPerformanceBonus: number(stat.battingPerformanceBonus),
      bowlingPerformanceBonus: number(stat.bowlingPerformanceBonus),
      emergingPoints: number(stat.emergingPoints),
      emergingBattingImpact: number(stat.emergingBattingImpact),
      emergingBowlingImpact: number(stat.emergingBowlingImpact),
      matchesCaptained: number(stat.matchesCaptained),
      matchesViceCaptained: number(stat.matchesViceCaptained),
      teamMatches: number(stat.teamMatches),
    }]];
  }));
}

export interface ReputationDevelopmentInput {
  reputation: number;
  reputationBank: number;
  ability: number;
  matches: number;
  teamMatches: number;
  mvpRank?: number;
  mvpCandidateCount?: number;
  playerOfMatchAwards?: number;
  playoffPlayerOfMatchAwards?: number;
  wonOrangeCap?: boolean;
  wonPurpleCap?: boolean;
  wonSeasonMvp?: boolean;
  wonEmergingPlayer?: boolean;
  championshipCaptain?: boolean;
  playedInChampionshipFinal?: boolean;
  injuryProtectedAbsence?: boolean;
  unsoldAuctionStreak?: number;
  consecutivePoorSeasons?: number;
  eliteReputationSeasons?: number;
  majorReputationAchievements?: number;
}

export interface ReputationDevelopmentResult {
  reputation: number;
  bank: number;
  points: number;
  consecutivePoorSeasons: number;
  eliteReputationSeasons: number;
  majorReputationAchievements: number;
}

/** Reputation uses a slow 100-point ladder with hard achievement milestones. */
export function calculateReputationDevelopment(input: ReputationDevelopmentInput): ReputationDevelopmentResult {
  const startingReputation = Math.round(clamp(input.reputation, 1, 10));
  const existingEliteSeasons = Math.max(0, Math.floor(input.eliteReputationSeasons ?? 0));
  const existingMajorAchievements = Math.max(0, Math.floor(input.majorReputationAchievements ?? 0));
  if (startingReputation >= 10) {
    return {
      reputation: 10,
      bank: Math.max(0, input.reputationBank),
      points: 0,
      consecutivePoorSeasons: 0,
      eliteReputationSeasons: existingEliteSeasons,
      majorReputationAchievements: existingMajorAchievements,
    };
  }

  const matches = Math.max(0, input.matches);
  const candidateCount = Math.max(0, Math.floor(input.mvpCandidateCount ?? 0));
  const mvpRank = Math.max(0, Math.floor(input.mvpRank ?? 0));
  const rankShare = candidateCount > 0 && mvpRank > 0 ? mvpRank / candidateCount : 1;
  const eliteSeason = matches > 0 && (mvpRank > 0 && (mvpRank <= 3 || rankShare <= 0.1));
  const poorSeason = matches >= 8 && (mvpRank <= 0 || rankShare > 0.75);
  const consecutivePoorSeasons = poorSeason ? (input.consecutivePoorSeasons ?? 0) + 1 : 0;
  const eliteReputationSeasons = existingEliteSeasons + (eliteSeason ? 1 : 0);
  const majorAchievementsThisSeason = Number(Boolean(input.wonOrangeCap))
    + Number(Boolean(input.wonPurpleCap))
    + Number(Boolean(input.wonSeasonMvp))
    + Number(Boolean(input.championshipCaptain));
  const majorReputationAchievements = existingMajorAchievements + majorAchievementsThisSeason;

  let positivePoints = matches >= 12 ? 25 : matches >= 8 ? 15 : matches >= 4 ? 5 : 0;
  let negativePoints = matches === 0
    ? (input.injuryProtectedAbsence ? 0 : -40)
    : matches <= 3
      ? (input.injuryProtectedAbsence ? 0 : -10)
      : 0;

  positivePoints += input.ability >= 87
    ? 30
    : input.ability >= 86
      ? 20
      : input.ability >= 82
        ? 12
        : input.ability >= 78
          ? 5
          : 0;
  positivePoints += mvpRank <= 0
    ? 0
    : mvpRank <= 3
      ? 65
      : rankShare <= 0.1
        ? 45
        : rankShare <= 0.25
          ? 25
          : rankShare <= 0.5
            ? 10
            : 0;
  positivePoints += Number(Boolean(input.wonOrangeCap)) * 60;
  positivePoints += Number(Boolean(input.wonPurpleCap)) * 60;
  positivePoints += Math.min(24, Math.max(0, input.playerOfMatchAwards ?? 0) * 8);
  positivePoints += Math.max(0, input.playoffPlayerOfMatchAwards ?? 0) * 15;
  positivePoints += Number(Boolean(input.playedInChampionshipFinal)) * 10;

  if (consecutivePoorSeasons >= 2) negativePoints -= 20;
  const unsoldStreak = Math.max(0, Math.floor(input.unsoldAuctionStreak ?? 0));
  if (unsoldStreak > 0) negativePoints -= unsoldStreak >= 2 ? 30 : 20;

  const positiveMultiplier = startingReputation <= 4
    ? 1.25
    : startingReputation <= 6
      ? 1
      : startingReputation === 7
        ? 0.7
        : startingReputation === 8
          ? 0.45
          : 0.2;
  const positiveLimit = startingReputation <= 4 ? 200 : startingReputation <= 8 ? 100 : 50;
  const negativeMultiplier = startingReputation <= 6 ? 1 : startingReputation <= 8 ? 0.65 : 0.3;
  const points = Math.round(
    Math.min(positiveLimit, positivePoints * positiveMultiplier)
    + negativePoints * negativeMultiplier,
  );

  const milestoneFloor = input.ability >= 87 || input.wonSeasonMvp || input.championshipCaptain
    ? 9
    : input.wonEmergingPlayer
      ? 7
      : 1;
  const milestoneApplied = startingReputation < milestoneFloor;
  let reputation = Math.max(startingReputation, milestoneFloor);
  let bank = (milestoneApplied
    ? Math.max(0, clamp(input.reputationBank, -99, 99))
    : clamp(input.reputationBank, -99, 99)) + points;
  while (bank >= 100 && reputation < 10) {
    const target = reputation + 1;
    // A hard award/ability jump lands on its stated rating for this season;
    // excess positive progress is retained for future seasons, not used to
    // leap straight through the milestone.
    if (milestoneApplied && target > milestoneFloor) {
      bank = 99;
      break;
    }
    const canReachEight = target !== 8 || input.ability >= 82 || eliteSeason;
    const canReachNine = target !== 9
      || input.ability >= 87
      || Boolean(input.wonSeasonMvp)
      || Boolean(input.championshipCaptain)
      || majorAchievementsThisSeason > 0
      || eliteReputationSeasons >= 2;
    const canReachTen = target !== 10
      || majorReputationAchievements >= 2
      || eliteReputationSeasons >= 4;
    if (!canReachEight || !canReachNine || !canReachTen) {
      bank = 99;
      break;
    }
    reputation = target;
    bank -= 100;
  }
  while (bank <= -100 && reputation > 1) {
    reputation -= 1;
    bank += 100;
  }

  if (reputation < milestoneFloor) {
    reputation = milestoneFloor;
    bank = Math.max(0, bank);
  }

  return {
    reputation,
    bank: clamp(bank, -99, 99),
    points,
    consecutivePoorSeasons,
    eliteReputationSeasons,
    majorReputationAchievements,
  };
}

export interface WicketkeepingDevelopmentInput {
  currentRating: number;
  age: number;
  role: Player["role"];
  isPartTimeWk: boolean;
  matches: number;
  catches: number;
  stumpings: number;
  random: () => number;
}

export function calculateWicketkeepingDevelopment(input: WicketkeepingDevelopmentInput): number {
  const { currentRating, age, role, isPartTimeWk, matches, catches, stumpings, random } = input;
  const isDedicatedKeeper = role === "WK-Batsman";
  if (!isDedicatedKeeper && !isPartTimeWk) {
    return 0;
  }

  const dismissals = catches + stumpings;
  const hasKeptInMatches = matches >= 4 && (isDedicatedKeeper || dismissals >= 1);

  // 1. Youth Growth Phase (Age <= 25)
  if (age <= 25 && hasKeptInMatches) {
    const experienceBonus = matches >= 10 ? 0.8 : matches >= 6 ? 0.5 : 0.25;
    const dismissalBonus = Math.min(0.4, dismissals * 0.04);
    const ceilingDampening = currentRating >= 88 ? 0.15 : currentRating >= 80 ? 0.35 : currentRating >= 72 ? 0.65 : 1.0;
    const variation = 0.85 + random() * 0.3;
    return (experienceBonus + dismissalBonus) * ceilingDampening * variation;
  }

  // 2. Part-Time Conversion (Age 24-29)
  if (isPartTimeWk && hasKeptInMatches && currentRating < 75) {
    const conversionGrowth = (matches >= 8 ? 0.65 : 0.35) * (0.9 + random() * 0.2);
    return conversionGrowth;
  }

  // 3. Dedicated Keeper Bench Rust (Age > 23, 0 matches)
  if (isDedicatedKeeper && matches === 0 && age > 23) {
    return -0.35;
  }

  // 4. Veteran Decline (Age >= 33)
  if (age >= 33) {
    const ageFactor = Math.min(1.6, 0.35 * (age - 32));
    const variation = 0.9 + random() * 0.2;
    return -ageFactor * variation;
  }

  return 0;
}

export interface FieldingDevelopmentInput {
  currentRating: number;
  age: number;
  matches: number;
  injuryAbsenceShare: number;
  random: () => number;
}

export function calculateFieldingDevelopment(input: FieldingDevelopmentInput): number {
  const { currentRating, age, matches, injuryAbsenceShare, random } = input;
  const variation = 0.9 + random() * 0.2;

  // 1. Youth Athletic Prime (Age <= 24)
  if (age <= 24 && matches >= 8 && currentRating < 86) {
    const youthGrowth = (currentRating < 70 ? 0.5 : 0.3) * variation;
    return youthGrowth;
  }

  // 2. Prime (Age 25-30): Stable
  if (age >= 25 && age <= 30) {
    return 0;
  }

  // 3. Early Athletic Loss (Age 31-33)
  if (age >= 31 && age <= 33) {
    const earlyLoss = (0.35 + 0.15 * (age - 30)) * variation;
    const injuryPenalty = injuryAbsenceShare >= 0.4 ? 0.3 : 0;
    return -(earlyLoss + injuryPenalty);
  }

  // 4. Veteran Agility Decline (Age >= 34)
  if (age >= 34) {
    const veteranLoss = (0.75 + 0.25 * (age - 33)) * variation;
    const injuryPenalty = injuryAbsenceShare >= 0.3 ? 0.4 : 0;
    return -(veteranLoss + injuryPenalty);
  }

  return 0;
}

export interface InjuryPronenessProgressionInput {
  currentRating: number;
  age: number;
  isPacer: boolean;
  oversBowled: number;
  injuryAbsenceShare: number;
  random: () => number;
}

export function calculateInjuryPronenessProgression(input: InjuryPronenessProgressionInput): number {
  const { currentRating, age, isPacer, oversBowled, injuryAbsenceShare, random } = input;
  const variation = 0.9 + random() * 0.2;

  let delta = 0;

  // 1. Fast Bowler Accumulated Mileage (Age >= 29)
  if (isPacer && age >= 29) {
    const ageWear = (0.35 + 0.2 * (age - 28)) * variation;
    const workloadWear = oversBowled >= 45 ? 0.35 : oversBowled >= 30 ? 0.2 : 0;
    delta += ageWear + workloadWear;
  } else if (!isPacer && age >= 33) {
    delta += 0.25 * (age - 32) * variation;
  }

  // 2. Severe Injury Scar Tissue
  if (injuryAbsenceShare >= 0.5) {
    delta += 0.7 * variation;
  }

  // Dampen as it approaches ceiling 88
  if (currentRating >= 80) {
    delta *= 0.35;
  }

  return Math.max(0, delta);
}

export interface ConsistencyProgressionInput {
  currentRating: number;
  age: number;
  matches: number;
  hasMeaningfulSample: boolean;
  random: () => number;
}

export function calculateConsistencyProgression(input: ConsistencyProgressionInput): number {
  const { currentRating, age, matches, hasMeaningfulSample, random } = input;
  const variation = 0.85 + random() * 0.3;

  // 1. Youth Maturation (Age <= 26): Minimal, subtle positive drift
  if (age <= 26 && matches >= 8 && hasMeaningfulSample && currentRating < 75) {
    return 0.35 * variation;
  }

  // 2. Late Career Drift (Age >= 35): Minimal fatigue drift
  if (age >= 35) {
    return -0.25 * variation;
  }

  return 0;
}

export interface MentalProgressionInput {
  pressureRating: number;
  bigMatchRating: number;
  age: number;
  stats: CareerSeasonPerformance;
  random: () => number;
}

export function calculatePressureAndBigMatchProgression(input: MentalProgressionInput): {
  pressureDelta: number;
  bigMatchDelta: number;
} {
  const { pressureRating, bigMatchRating, age, stats, random } = input;
  const variation = 0.9 + random() * 0.2;

  let pressureDelta = 0;
  if (stats.matches >= 10 && pressureRating < 80) {
    pressureDelta = 0.35 * variation;
  } else if (age >= 32 && pressureRating < 70) {
    pressureDelta = 0.2 * variation;
  }

  let bigMatchDelta = 0;
  const playoffPotm = stats.playoffPlayerOfMatchAwards ?? 0;
  if (playoffPotm > 0) {
    bigMatchDelta += playoffPotm * 1.5 * variation;
  }
  if (stats.playedInChampionshipFinal) {
    bigMatchDelta += 0.8 * variation;
  }
  if (stats.championshipCaptain) {
    bigMatchDelta += 1.0 * variation;
  }

  if (bigMatchRating >= 85) bigMatchDelta *= 0.25;
  if (pressureRating >= 85) pressureDelta *= 0.25;

  return {
    pressureDelta,
    bigMatchDelta,
  };
}

function performanceProtection(performance: number, age: number): number {
  return declineProtectionLimit(age) * smoothstep01((performance - .8) / .55);
}

function applyBank(value: number, bank: number, delta: number, minimum = 0, maximum = 97): { value: number; bank: number } {
  const total = bank + delta;
  const whole = total >= 0 ? Math.floor(total) : Math.ceil(total);
  return {
    value: clamp(value + whole, minimum, maximum),
    bank: total - whole,
  };
}

function applyAbilityBank(
  value: number,
  bank: number,
  delta: number,
  effectivePotential: number,
): { value: number; bank: number } {
  const total = bank + delta;
  // Positive fractional and whole-point movement share one hard ceiling. Any
  // excess is discarded rather than stored for an unexplained future jump.
  const cappedTotal = total > 0
    ? Math.min(total, Math.max(0, Math.min(CAREER_POLICY.maximumPotentialRating, effectivePotential) - value))
    : total;
  // A substantial review can show up in a high rating sooner. Round only
  // towards this year's movement, leaving a buffer either side of the
  // half-point to prevent a tiny change undoing a previous review. Carry the
  // signed remainder so rounding can never create extra long-term growth.
  const rounding = delta * cappedTotal > 0
    ? .34 * smoothstep01((value - 79) / 10) * smoothstep01((Math.abs(delta) - .05) / .55)
    : 0;
  const whole = Math.sign(cappedTotal) * Math.floor(Math.abs(cappedTotal) + rounding);
  return {
    value: clamp(value + whole, 0, Math.min(CAREER_POLICY.maximumPotentialRating, effectivePotential)),
    bank: cappedTotal - whole,
  };
}

// Centre each season on what this skill was expected to deliver at the time.
// Old results then provide stability without automatically repeating old gains.
function reviewDiscipline(
  player: Player, skill: Discipline, stats: CareerSeasonPerformance,
  season: number, state: PlayerCareerState, climate: number, context?: DevelopmentContext[string],
) {
  const current = skill === "batting" ? player.currentBatting : player.currentBowling;
  const evaluate = (line: CareerSeasonPerformance) => skill === "batting"
    ? calculateBattingSeasonPerformance(line, player) : calculateBowlingSeasonPerformance(line);
  const expectation = performanceStandard(skill, current, climate);
  const confidence = disciplineSampleConfidence(stats, skill) * participationConfidence(stats.matches);
  const performance = evaluate(stats) + (context?.[skill] ?? 0);
  const score = clamp(1 + performance - expectation, 0, 1.65);
  let weight = confidence;
  let sum = score * weight;
  // External appearances are evidence for development, never IPL production
  // or awards. A full IPL workload receives most of the weight.
  for (const level of ["international", "domestic"] as const) {
    const line = context?.[level];
    if (!line) continue;
    const domestic = level === "domestic";
    const share = disciplineSampleConfidence(line, skill) * participationConfidence(line.matches)
      * (domestic ? .3 : .55) * (1 - .8 * confidence);
    const neutral = competitionStandard(level, skill, current, line);
    sum += share * clamp(1 + evaluate(line) - neutral, domestic ? .8 : .55, domestic ? 1.2 : 1.45);
    weight += share;
  }
  const observed = weight ? sum / weight : 1;
  const evidence = { score: observed, confidence: Math.min(.65 + .35 * confidence, weight) };
  // An established player's last three full seasons carry 55/30/15 percent.
  // Teenagers turn over that history faster. Missed years are never filled in.
  const recent = .55 + .23 * Math.max(smoothstep01((26 - player.age) / 7), smoothstep01((current - 89) / 10));
  let combined = recent * observed, total = recent;
  for (const prior of state.developmentEvidence ?? []) {
    const gap = season - prior.season;
    if (gap !== 1 && gap !== 2) continue;
    const share = prior[skill].confidence * (1 - recent) * (gap === 1 ? 2/3 : 1/3);
    combined += prior[skill].score * share;
    total += share;
  }
  // Prior seasons can reinforce a trend or cushion a reversal. Preserve at
  // least this year's own weighted contribution, even after opposite results.
  const floor = 1 + recent * (observed - 1);
  const bound = 1 + 1.5 * (observed - 1);
  const form = clamp(combined / total, Math.min(floor, bound), Math.max(floor, bound));
  return { performance, expectation, evidence, form };
}

function hasMeaningfulDisciplineSample(
  stats: CareerSeasonPerformance,
  skill: "batting" | "bowling",
): boolean {
  return skill === "batting"
    ? stats.balls >= 60
    : cricketOversToBalls(stats.oversBowled) >= 72;
}

function potentialPerformanceEvidence(skill: Discipline, form: number, production: number, current: number): number {
  const productionStart = (skill === "batting" ? 500 : 20) * performanceStandard(skill, current);
  const productionSpan = skill === "batting" ? 240 : 12;
  const corroboration = 0.12 * clamp((production - productionStart) / productionSpan, 0, 1)
    * smoothstep01((form - 0.95) / 0.3);
  return form + corroboration;
}

function dynamicPotentialGain(
  current: number,
  potential: number,
  evidence: number,
  consecutiveExcellentSeasons: number,
  awardEvidence: number,
): number {
  const exceptionalGain = interpolateAnchors(current, [
    [70, 3], [75, 2.4], [80, 1.85], [85, 1.45], [89, 1.2],
    [92, 0.8], [95, 0.45], [97, 0.25], [99, 0.12],
  ]);
  const evidenceStrength = interpolateAnchors(evidence, [[1.08, 0], [1.22, 0.35], [1.38, 0.74], [1.53, 1]]);
  const streakMultiplier = 1 + 0.25 * clamp(consecutiveExcellentSeasons - 1, 0, 4);
  const gapFactor = interpolateAnchors(Math.max(0, potential - current), [[1, 1], [5, 0.65], [10, 0.25], [16, 0.1]]);
  // The ceiling itself matters, even for a low-CA prospect. One outlier
  // cannot keep ratcheting an already exceptional PA upwards.
  const elite = smoothstep01((potential - 86) / 9);
  const proof = smoothstep01((consecutiveExcellentSeasons - 1) / 2);
  const difficulty = interpolateAnchors(potential, [[80, 1], [86, .94], [90, .78], [94, .52], [99, .3]]);
  const ordinary = exceptionalGain * (evidenceStrength * streakMultiplier + awardEvidence)
    * difficulty * (1 - elite * (1 - proof));
  // At the top the raw performance scale runs out of headroom. Several
  // consecutive exceptional seasons can still move an already realised PA.
  const sustained = .55 * proof * smoothstep01((current - 90) / 6)
    * smoothstep01((evidence - 1.015) / .08);
  return Math.max(ordinary, sustained) * gapFactor;
}

function unrealizedPotentialCompression(
  age: number,
  current: number,
  potential: number,
  performance: number,
  matches: number,
  meaningfulSample: boolean,
  consecutivePoorSeasons: number,
): number {
  const gap = Math.max(0, potential - current);
  if (age <= 26 || gap <= 0) return 0;

  const agePressure = .04 * (age - 26) + .075 * Math.max(0, age - 29) ** 1.35;
  const performancePressure = meaningfulSample
    ? 1.15 * clamp((1.34 - performance) / 0.64, 0, 1) ** 1.6
      + Math.min(0.6, Math.max(0, consecutivePoorSeasons - 1) * 0.2)
        * clamp((0.78 - performance) / 0.36, 0, 1)
    : matches === 0 ? 1 : 0.8;
  const abilityFactor = 1.05 - 0.3 * smoothstep01((current - 80) / 12);
  const gapFactor = clamp(gap / 6, 0.45, 1.25);
  return Math.min(gap, agePressure * performancePressure * abilityFactor * gapFactor);
}

function updatePotential(
  player: Player,
  skill: "batting" | "bowling",
  current: number,
  potential: number,
  performance: number,
  stats: CareerSeasonPerformance,
  currentBank: number,
  currentLoss: number,
  consecutivePoorSeasons: number,
  consecutiveExcellentSeasons: number,
  lowUsageSeasons: number,
  injuryAbsenceShare: number,
  reviewConfidence: number,
) {
  const sample = disciplineSampleConfidence(stats, skill);
  const iplConfidence = sample * participationConfidence(stats.matches);
  // Non-IPL results can support a prospect's projection. They carry less
  // weight than first-team evidence and cannot start an IPL excellence streak.
  const confidence = iplConfidence + .5 * Math.max(0, reviewConfidence - iplConfidence);
  const ageEligibility = interpolateAnchors(player.age, [
    [17, 1.15], [23, 1.15], [24, 1], [28, 1], [29, 0.95], [30, 0.85],
    [31, 0.7], [32, 0.5], [33, 0.3], [34, 0.15], [35, 0],
  ]);
  const wonDisciplineCap = skill === "batting" ? stats.wonOrangeCap : stats.wonPurpleCap;
  const awards = Math.min(0.48, (wonDisciplineCap ? 0.3 : 0)
    + (stats.wonEmergingPlayer ? 0.4 : 0) + (stats.wonSeasonMvp ? 0.4 : 0)
    + Math.min(0.2, Math.max(0, (stats.playerOfMatchAwards ?? 0) - 1) * 0.07));
  const evidence = potentialPerformanceEvidence(skill, performance, skill === "batting" ? stats.runs : stats.wickets, current);
  const speed = Math.sqrt(worldRules().playerGrowthPercent / 100);
  const gain = dynamicPotentialGain(current, potential, evidence, consecutiveExcellentSeasons,
    awards * smoothstep01((evidence - 1.1) / 0.3)) * ageEligibility * confidence * speed;
  const protection = 1 - 0.7 * clamp(injuryAbsenceShare, 0, 1);
  const ageLossFactor = interpolateAnchors(player.age, [[18, 0.45], [23, 0.65], [28, 1]]);
  const poorSeasonSeverity = smoothstep01((0.78 - performance) / 0.36);
  const poorSeasonLoss = Math.min(2, 0.25 * Math.max(1, consecutivePoorSeasons) ** 1.35)
    * poorSeasonSeverity * confidence * ageLossFactor;
  const unusedLoss = stats.matches === 0 && player.age >= 28
    ? 0.25 * clamp(lowUsageSeasons - 2, 0, 1) * (1 - reviewConfidence) : 0;
  const requestedLoss = Math.min(Math.max(0, CAREER_POLICY.maximumYoungUnrealizedPotentialLoss - currentLoss),
    (poorSeasonLoss + unusedLoss) * protection * worldRules().playerDeclinePercent / 100);
  const coverage = Math.max(sample, reviewConfidence);
  const ageCompression = unrealizedPotentialCompression(player.age, current, potential, performance,
    stats.matches, false, consecutivePoorSeasons) * (1 - coverage)
    + unrealizedPotentialCompression(player.age, current, potential, performance,
      stats.matches, true, consecutivePoorSeasons) * coverage;
  const maximum = CAREER_POLICY.maximumPotentialRating;
  const compression = ageCompression * protection * worldRules().playerDeclinePercent / 100;
  const netLoss = Math.max(0, requestedLoss + compression - gain);
  const total = clamp(currentBank + gain - requestedLoss - compression, current - potential, maximum - potential);
  const applied = applyBank(potential, 0, total, current, maximum);
  return {
    potential: applied.value,
    bank: applied.bank,
    loss: currentLoss + Math.min(requestedLoss, netLoss, Math.max(0, potential - current)),
    gain,
    reduction: requestedLoss + compression,
  };
}

function recordDevelopmentResult(
  previousAbility: number,
  previousPotential: number,
  ability: number,
  change: AbilityChangeBreakdown,
  potential: ReturnType<typeof updatePotential>,
  review: ReturnType<typeof reviewDiscipline>,
): PlayerDevelopmentResult {
  return {
    performance: review.performance,
    expectation: review.expectation,
    sampleConfidence: review.evidence.confidence,
    abilityChange: ability - previousAbility,
    potentialChange: potential.potential - previousPotential,
    opportunityGrowth: change.naturalAndOpportunityGrowth,
    performanceGrowth: change.performanceGrowth,
    formAndInactivityLoss: change.poorFormLoss,
    agingLoss: -change.agingDecline,
    potentialGrowth: potential.gain,
    potentialLoss: -potential.reduction,
    atAbilityCeiling: ability >= potential.potential,
  };
}

export type PlayerDevelopmentPhase = "development" | "prime" | "decline";

export interface AbilityChangeBreakdown {
  phase: PlayerDevelopmentPhase;
  naturalAndOpportunityGrowth: number;
  performanceGrowth: number;
  poorFormLoss: number;
  agingDecline: number;
  declineProtection: number;
  finalDelta: number;
}

function playerDevelopmentPhase(age: number): PlayerDevelopmentPhase {
  if (age <= 27) return "development";
  if (age <= 32) return "prime";
  return "decline";
}

function backgroundOpportunityFactor(age: number): number {
  return clamp(0.6 - Math.max(0, age - 17) * 0.025, 0.3, 0.6);
}

function backgroundCatchUpMultiplier(age: number, current: number, potential: number): number {
  const ratingMultiplier = interpolateAnchors(current, [
    [67, 2.2],
    [70, 2.1],
    [73, 1.75],
    [76, 1.4],
    [79, 1.15],
    [82, 1],
  ]);
  const headroomActivation = interpolateAnchors(Math.max(0, potential - current), [
    [5, 0],
    [10, 0.35],
    [15, 0.7],
    [20, 1],
  ]);
  const ageActivation = interpolateAnchors(age, [
    [19, 1],
    [20, 0.9],
    [21, 0.8],
    [22, 0.7],
    [23, 0.55],
    [24, 0.4],
    [25, 0.25],
    [26, 0.15],
    [27, 0.05],
    [28, 0],
  ]);
  return 1 + Math.max(0, ratingMultiplier - 1) * headroomActivation * ageActivation;
}

function opportunityFactor(matches: number, age: number): number {
  return interpolateAnchors(matches, [
    [0, backgroundOpportunityFactor(age)],
    [3, 0.45],
    [7, 0.65],
    [11, 0.85],
    [14, 1],
  ]);
}

function participationConfidence(matches: number): number {
  return smoothstep01((matches - 2) / 8);
}

function disciplineSampleConfidence(stats: CareerSeasonPerformance, skill: "batting" | "bowling"): number {
  const sample = skill === "batting"
    ? stats.balls
    : cricketOversToBalls(stats.oversBowled);
  const fullConfidenceSample = skill === "batting" ? 110 : 132;
  return smoothstep01((sample - 10) / (fullConfidenceSample - 10));
}

function developmentPerformanceMultiplier(performance: number): number {
  return interpolateAnchors(performance, [
    [0.45, 0],
    [0.65, 0.35],
    [0.85, 0.75],
    [1.05, 1],
    [1.25, 1.25],
    [1.45, 1.5],
  ]);
}

function annualNegativeMovementCap(age: number, current: number): number {
  // Young, unproven players are protected. A 96-rated youngster still has
  // to justify that rating. Ageing remains possible late in a long career.
  const elite = smoothstep01((current - 80) / 15);
  return 1.5 + 1.75 * smoothstep01((age - 23) / 7)
    + (3 - 1.75 * smoothstep01((age - 23) / 7)) * elite
    + .25 * Math.max(0, age - 33) + .3 * Math.max(0, age - 38);
}

function poorPerformanceLoss(age: number, current: number, form: number, streak: number) {
  const elite = smoothstep01((current - 79) / 17);
  const deficit = Math.max(0, .99 - form);
  const repeat = 1 + .15 * Math.min(3, Math.max(0, streak - 1));
  const ageFactor = 1 - .4 * smoothstep01((26 - age) / 7) * (1 - elite);
  return deficit * (4.7 + 6.5 * elite) * repeat * ageFactor;
}

export function calculateLowUsagePressure(
  previousPressure: number,
  matches: number,
  injuryAbsenceShare = 0,
): number {
  const current = Math.max(0, previousPressure);
  // Time that was genuinely unavailable through injury must not build the same
  // selection-related inactivity history as time spent healthy on the bench.
  const availableShare = 1 - clamp(injuryAbsenceShare, 0, 1);
  const pressureChange = clamp(1 - Math.max(0, matches) / 3, -1.5, 1);
  const availabilityAdjustedChange = pressureChange > 0
    ? pressureChange * availableShare
    : pressureChange;
  return Math.max(0, current + availabilityAdjustedChange);
}

function inactivityAbilityLoss(age: number, current: number, lowUsagePressure: number): number {
  if (lowUsagePressure <= 1) return 0;
  const initialPressure = Math.min(1, lowUsagePressure - 1) * 0.2;
  const sustainedPressure = Math.max(0, lowUsagePressure - 2) * 0.15;
  const elite = smoothstep01((current - 86) / 10);
  return Math.min(.8, initialPressure + sustainedPressure) * Math.max(smoothstep01((age - 26) / 2), elite)
    + elite * Math.min(1, (lowUsagePressure - 1) * .5);
}

/** All inputs to form movement are relative to the expectation for this CA.
 * Missing evidence must not be interpreted as failure. */
export function calculateAbilityChange(input: {
  player: Player;
  stats: CareerSeasonPerformance;
  skill: "batting" | "bowling";
  current: number;
  potential: number;
  performance: number;
  meaningfulSample: boolean;
  consecutivePoorSeasons: number;
  lowUsageSeasons: number;
  injuryProtectedAbsence: boolean;
  injuryAbsenceShare?: number;
  random: () => number;
  evidenceConfidence?: number;
  coachRating?: number;
  longevity?: number;
}): AbilityChangeBreakdown {
  const { player, stats, skill, current, potential, performance } = input;
  const age = physicalAge(player, skill, player.age, input.longevity);
  const phase = playerDevelopmentPhase(age);
  const sample = disciplineSampleConfidence(stats, skill);
  const confidence = input.evidenceConfidence ?? sample * participationConfidence(stats.matches);
  const absence = clamp(input.injuryAbsenceShare ?? (input.injuryProtectedAbsence ? 1 : 0), 0, 1);
  const injuryProtection = 1 - .7 * absence;
  const variation = .92 + input.random() * .16;
  const learning = learningFactor(player, skill, input.coachRating);
  const headroom = headroomFactor(current, potential);
  const abilityDifficulty = highAbilityGrowthFactor(current);
  const youth = naturalGrowthBase(player.age);
  const background = backgroundOpportunityFactor(player.age) * backgroundCatchUpMultiplier(player.age, current, potential);
  const exposure = Math.max(opportunityFactor(stats.matches, player.age), Math.min(.65, confidence));
  const opportunity = background * (1 - confidence) + exposure * developmentPerformanceMultiplier(performance) * confidence;
  const natural = youth * opportunity * headroom * abilityDifficulty * variation * learning
    * (1 - .7 * absence * (1 - sample)) * (1 - smoothstep01((age - 29) / 5));

  // Production corroborates form. Raw totals cannot independently override a
  // poor season, and a finisher can progress without opener-sized totals.
  const production = skill === "batting" ? stats.runs : stats.wickets;
  const threshold = performanceStandard(skill, current) * (skill === "batting" ? 300 : 14);
  const volume = clamp((production - threshold) / (skill === "batting" ? 500 : 18), 0, 1);
  const positive = Math.max(0, performance - 1.01);
  const mature = 1 - smoothstep01((age - 31) / 7);
  const reward = (positive * (4.9 + 2.1 * volume)) * (.88 + .12 * abilityDifficulty)
    * confidence * mature * headroom * learning * variation;

  const baseAging = agingDecline(age) * roleDeclineBase(player, skill);
  const protectedAmount = baseAging * performanceProtection(performance, age) * confidence;
  const aging = baseAging - protectedAmount;
  const poor = poorPerformanceLoss(player.age, current, performance, input.consecutivePoorSeasons) * confidence;
  const unused = inactivityAbilityLoss(player.age, current, input.lowUsageSeasons) * (1 - confidence);
  // Age, selection and form can reflect the same decline. Keep the dominant
  // cause and progressively discount overlapping losses in the same review.
  const loss = (Math.max(poor, unused) + .25 * Math.min(poor, unused)) * injuryProtection;
  const overlap = .5 * Math.min(aging, loss);
  const {playerGrowthPercent, playerDeclinePercent} = worldRules();
  const naturalAndOpportunityGrowth = natural * playerGrowthPercent / 100;
  const performanceGrowth = reward * playerGrowthPercent / 100;
  const agingLoss = aging * playerDeclinePercent / 100;
  const formLoss = (loss - overlap) * playerDeclinePercent / 100;
  const gains = naturalAndOpportunityGrowth + performanceGrowth;
  const losses = agingLoss + formLoss;
  const limit = annualNegativeMovementCap(player.age, current);
  const scale = losses > gains + limit ? (gains + limit) / losses : 1;
  return {
    phase, naturalAndOpportunityGrowth, performanceGrowth,
    poorFormLoss: -formLoss * scale,
    agingDecline: agingLoss * scale,
    declineProtection: protectedAmount * playerDeclinePercent / 100,
    finalDelta: Math.max(-limit, gains - losses),
  };
}

export function developPlayerAfterSeason(
  player: Player,
  stats: CareerSeasonPerformance,
  season: number,
  seed: string,
  injuryProtectedAbsence = false,
  injuryAbsenceShare = injuryProtectedAbsence ? 1 : 0,
  bowlingCoachRating?: number,
  battingCoachRating?: number,
  climate = 0,
  context?: DevelopmentContext[string],
): Player {
  if (player.careerState?.lastDevelopmentSeason != null && player.careerState.lastDevelopmentSeason >= season) return player;
  player = withValidPotential(player);
  const state = initializePlayerCareerState(player, season - 1);
  const random = seededRandom(`${seed}:${season}:${player.id}:development`);
  const lowUsagePressure = calculateLowUsagePressure(
    state.lowUsagePressure ?? state.consecutiveLowUsageSeasons,
    stats.matches,
    injuryAbsenceShare,
  );
  const batReview = reviewDiscipline(player, "batting", stats, season, state, climate, context);
  const bowlReview = reviewDiscipline(player, "bowling", stats, season, state, climate, context);
  const battingDevelopmentForm = batReview.form;
  const bowlingDevelopmentForm = bowlReview.form;
  const meaningfulBattingSample = hasMeaningfulDisciplineSample(stats, "batting");
  const meaningfulBowlingSample = hasMeaningfulDisciplineSample(stats, "bowling");
  const previousReview = state.lastDevelopmentSeason === season - 1;
  const consecutivePoorBattingSeasons = meaningfulBattingSample && batReview.evidence.score < 0.78
    ? (previousReview ? state.consecutivePoorBattingSeasons ?? 0 : 0) + 1
    : 0;
  const consecutivePoorBowlingSeasons = meaningfulBowlingSample && bowlReview.evidence.score < 0.78
    ? (previousReview ? state.consecutivePoorBowlingSeasons ?? 0 : 0) + 1
    : 0;
  const excellentStreak = (skill: "batting" | "bowling", form: number, production: number, previous: number) => {
    const confidence = disciplineSampleConfidence(stats, skill) * participationConfidence(stats.matches);
    const current = skill === "batting" ? player.currentBatting : player.currentBowling;
    const required = 1.2 - .12 * smoothstep01((current - 90) / 8);
    return confidence >= 0.75 && potentialPerformanceEvidence(skill, form, production, current) >= required
      ? Math.min((previousReview ? previous : 0) + 1, 5) : 0;
  };
  const consecutiveExcellentBattingSeasons = excellentStreak("batting", batReview.evidence.score, stats.runs, state.consecutiveExcellentBattingSeasons ?? 0);
  const consecutiveExcellentBowlingSeasons = excellentStreak("bowling", bowlReview.evidence.score, stats.wickets, state.consecutiveExcellentBowlingSeasons ?? 0);
  // Reassess PA before applying CA so a proven season can open new headroom.
  const potentialBatting = updatePotential(player, "batting", player.currentBatting, player.potentialBatting,
    battingDevelopmentForm, stats, state.potentialBattingBank, state.unrealizedPotentialBattingLoss,
    consecutivePoorBattingSeasons, consecutiveExcellentBattingSeasons, lowUsagePressure, injuryAbsenceShare, batReview.evidence.confidence);
  const potentialBowling = updatePotential(player, "bowling", player.currentBowling, player.potentialBowling,
    bowlingDevelopmentForm, stats, state.potentialBowlingBank, state.unrealizedPotentialBowlingLoss,
    consecutivePoorBowlingSeasons, consecutiveExcellentBowlingSeasons, lowUsagePressure, injuryAbsenceShare, bowlReview.evidence.confidence);
  const battingChange = calculateAbilityChange({
    player, stats, skill: "batting", current: player.currentBatting, potential: potentialBatting.potential,
    longevity: state.longevity, coachRating: battingCoachRating, evidenceConfidence: batReview.evidence.confidence,
    performance: battingDevelopmentForm, meaningfulSample: meaningfulBattingSample,
    consecutivePoorSeasons: consecutivePoorBattingSeasons, lowUsageSeasons: lowUsagePressure,
    injuryProtectedAbsence, injuryAbsenceShare, random,
  });
  const bowlingChange = calculateAbilityChange({
    player, stats, skill: "bowling", current: player.currentBowling, potential: potentialBowling.potential,
    longevity: state.longevity, coachRating: bowlingCoachRating, evidenceConfidence: bowlReview.evidence.confidence,
    performance: bowlingDevelopmentForm, meaningfulSample: meaningfulBowlingSample,
    consecutivePoorSeasons: consecutivePoorBowlingSeasons, lowUsageSeasons: lowUsagePressure,
    injuryProtectedAbsence, injuryAbsenceShare, random,
  });
  const batting = applyAbilityBank(player.currentBatting, state.battingDevelopmentBank, battingChange.finalDelta, potentialBatting.potential);
  const bowling = applyAbilityBank(player.currentBowling, state.bowlingDevelopmentBank, bowlingChange.finalDelta, potentialBowling.potential);
  const captaincyMatchesPlayed = (state.captaincyMatchesPlayed ?? 0) + Math.max(0, stats.matches);
  const captaincyMatchesLed = (state.captaincyMatchesLed ?? state.lastSeasonMatchesCaptained ?? 0) + Math.max(0, stats.matchesCaptained ?? 0);
  const captaincyViceMatches = (state.captaincyViceMatches ?? state.lastSeasonMatchesViceCaptained ?? 0) + Math.max(0, stats.matchesViceCaptained ?? 0);
  const leadershipAptitude = state.captaincyAptitude ?? captaincyAptitude(player.id);
  const careerMatches = Math.max(captaincyMatchesPlayed, recordedCaptaincyExperience(player));
  const captaincyRating = Math.max(player.captaincy ?? 50,
    captaincyExperienceFloor(Math.max(player.currentBatting, player.currentBowling), careerMatches));
  const captaincyRandom = seededRandom(`${seed}:${season}:${player.id}:captaincy-development`);
  const captaincyDelta = calculateCaptaincyDevelopment({
    captaincy: captaincyRating,
    age: player.age,
    ability: Math.max(player.currentBatting ?? 0, player.currentBowling ?? 0),
    matches: stats.matches,
    teamMatches: stats.teamMatches ?? stats.matches,
    matchesCaptained: stats.matchesCaptained,
    matchesViceCaptained: stats.matchesViceCaptained,
    careerMatches,
    careerMatchesCaptained: captaincyMatchesLed,
    careerMatchesViceCaptained: captaincyViceMatches,
    aptitude: leadershipAptitude,
    variation: 0.9 + captaincyRandom() * 0.2,
  });
  const captaincy = applyBank(
    captaincyRating,
    state.captaincyDevelopmentBank,
    captaincyDelta,
    0,
    95,
  );
  const reputation = calculateReputationDevelopment({
    reputation: player.reputation ?? 5,
    reputationBank: state.reputationDevelopmentBank,
    ability: Math.max(batting.value, bowling.value),
    matches: stats.matches,
    teamMatches: stats.teamMatches ?? stats.matches,
    mvpRank: stats.mvpRank,
    mvpCandidateCount: stats.mvpCandidateCount,
    playerOfMatchAwards: stats.playerOfMatchAwards,
    playoffPlayerOfMatchAwards: stats.playoffPlayerOfMatchAwards,
    wonOrangeCap: stats.wonOrangeCap,
    wonPurpleCap: stats.wonPurpleCap,
    wonSeasonMvp: stats.wonSeasonMvp,
    wonEmergingPlayer: stats.wonEmergingPlayer,
    championshipCaptain: stats.championshipCaptain,
    playedInChampionshipFinal: stats.playedInChampionshipFinal,
    injuryProtectedAbsence,
    unsoldAuctionStreak: state.unsoldAuctionStreak,
    consecutivePoorSeasons: state.consecutivePoorReputationSeasons,
    eliteReputationSeasons: state.eliteReputationSeasons,
    majorReputationAchievements: state.majorReputationAchievements,
  });

  const secondaryRandom = seededRandom(`${seed}:${season}:${player.id}:secondary-development`);

  // 1. Wicketkeeping Rating Lifecycle
  const currentWk = player.wicketkeepingRating ?? (player.role === "WK-Batsman" ? 75 : 20);
  const wkDelta = calculateWicketkeepingDevelopment({
    currentRating: currentWk,
    age: player.age,
    role: player.role,
    isPartTimeWk: Boolean(player.isPartTimeWk),
    matches: stats.matches,
    catches: stats.catches ?? 0,
    stumpings: stats.stumpings ?? 0,
    random: secondaryRandom,
  });
  const wicketkeeping = applyBank(currentWk, state.wicketkeepingDevelopmentBank ?? 0, wkDelta, 10, 96);

  // 2. Fielding Rating Lifecycle (Athletic decay past 31)
  const currentFielding = player.fieldingRating ?? 60;
  const fieldingDelta = calculateFieldingDevelopment({
    currentRating: currentFielding,
    age: player.age,
    matches: stats.matches,
    injuryAbsenceShare,
    random: secondaryRandom,
  });
  const fielding = applyBank(currentFielding, state.fieldingDevelopmentBank ?? 0, fieldingDelta, 20, 95);

  // 3. Injury Proneness Lifecycle (Pacer mileage wear past 29)
  const currentInjury = player.injuryProneness ?? 43;
  const injuryDelta = calculateInjuryPronenessProgression({
    currentRating: currentInjury,
    age: player.age,
    isPacer: player.role === "Pace Bowler" || player.bowlingStyle === "Pacer",
    oversBowled: stats.oversBowled ?? 0,
    injuryAbsenceShare,
    random: secondaryRandom,
  });
  const injury = applyBank(currentInjury, state.injuryPronenessDevelopmentBank ?? 0, injuryDelta, 10, 90);

  // 4. Batting & Bowling Consistency Lifecycle (Minimal shifts)
  const currentBattingConsistency = player.battingConsistency ?? player.stamina ?? 50;
  const currentBowlingConsistency = player.bowlingConsistency ?? player.consistency ?? 50;
  const battingConsistencyDelta = calculateConsistencyProgression({
    currentRating: currentBattingConsistency,
    age: player.age,
    matches: stats.matches,
    hasMeaningfulSample: meaningfulBattingSample,
    random: secondaryRandom,
  });
  const bowlingConsistencyDelta = calculateConsistencyProgression({
    currentRating: currentBowlingConsistency,
    age: player.age,
    matches: stats.matches,
    hasMeaningfulSample: meaningfulBowlingSample,
    random: secondaryRandom,
  });
  const battingConsistency = applyBank(currentBattingConsistency, state.battingConsistencyDevelopmentBank ?? 0, battingConsistencyDelta, 10, 90);
  const bowlingConsistency = applyBank(currentBowlingConsistency, state.bowlingConsistencyDevelopmentBank ?? 0, bowlingConsistencyDelta, 10, 90);

  // 5. Mental Ratings: Pressure & Big Match Lifecycle
  const currentPressure = player.pressureRating ?? 50;
  const currentBigMatch = player.bigMatchRating ?? 50;
  const mentalDeltas = calculatePressureAndBigMatchProgression({
    pressureRating: currentPressure,
    bigMatchRating: currentBigMatch,
    age: player.age,
    stats,
    random: secondaryRandom,
  });
  const pressure = applyBank(currentPressure, state.pressureDevelopmentBank ?? 0, mentalDeltas.pressureDelta, 15, 90);
  const bigMatch = applyBank(currentBigMatch, state.bigMatchDevelopmentBank ?? 0, mentalDeltas.bigMatchDelta, 15, 90);

  const economyControl = Number.isFinite(player.bowlingEconomyControl)
    ? applyBank(player.bowlingEconomyControl!, state.bowlingEconomyControlDevelopmentBank ?? 0,
      calculateEconomyControlDevelopment({ age: player.age, currentRating: player.bowlingEconomyControl!,
        oversBowled: stats.oversBowled, coachRating: bowlingCoachRating }), 1, 99)
    : undefined;
  const updated: Player = {
    ...player,
    currentBatting: batting.value,
    currentBowling: bowling.value,
    potentialBatting: potentialBatting.potential,
    potentialBowling: potentialBowling.potential,
    captaincy: captaincy.value,
    reputation: reputation.reputation,
    stamina: battingConsistency.value,
    battingConsistency: battingConsistency.value,
    consistency: bowlingConsistency.value,
    bowlingConsistency: bowlingConsistency.value,
    bowlingEconomyControl: economyControl?.value ?? player.bowlingEconomyControl,
    fieldingRating: fielding.value,
    wicketkeepingRating: wicketkeeping.value,
    injuryProneness: injury.value,
    pressureRating: pressure.value,
    bigMatchRating: bigMatch.value,
    powerplayBatting: player.powerplayBatting,
    middleOversBatting: player.middleOversBatting,
    deathBatting: player.deathBatting,
    powerplayBowling: player.powerplayBowling,
    middleOversBowling: player.middleOversBowling,
    deathBowling: player.deathBowling,
    paceRating: player.paceRating,
    spinRating: player.spinRating,
    careerState: {
      ...state,
      // Keep the legacy field synchronized so older saves/builds can migrate
      // without abruptly discarding accumulated low-usage history.
      consecutiveLowUsageSeasons: lowUsagePressure,
      lowUsagePressure,
      lastDevelopmentSeason: season,
      developmentEvidence: [
        ...(state.developmentEvidence ?? []).filter(e => e.season === season - 1),
        { season, batting: batReview.evidence, bowling: bowlReview.evidence },
      ],
      latestDevelopment: {
        season,
        batting: recordDevelopmentResult(player.currentBatting, player.potentialBatting, batting.value, battingChange, potentialBatting, batReview),
        bowling: recordDevelopmentResult(player.currentBowling, player.potentialBowling, bowling.value, bowlingChange, potentialBowling, bowlReview),
      },
      battingDevelopmentBank: batting.bank,
      bowlingDevelopmentBank: bowling.bank,
      potentialBattingBank: potentialBatting.bank,
      potentialBowlingBank: potentialBowling.bank,
      captaincyDevelopmentBank: captaincy.bank,
      captaincyDevelopmentVersion: 1,
      captaincyAptitude: leadershipAptitude,
      captaincyMatchesPlayed,
      captaincyMatchesLed,
      captaincyViceMatches,
      reputationDevelopmentBank: reputation.bank,
      wicketkeepingDevelopmentBank: wicketkeeping.bank,
      fieldingDevelopmentBank: fielding.bank,
      battingConsistencyDevelopmentBank: battingConsistency.bank,
      bowlingConsistencyDevelopmentBank: bowlingConsistency.bank,
      bowlingEconomyControlDevelopmentBank: economyControl?.bank ?? 0,
      injuryPronenessDevelopmentBank: injury.bank,
      pressureDevelopmentBank: pressure.bank,
      bigMatchDevelopmentBank: bigMatch.bank,
      unrealizedPotentialBattingLoss: potentialBatting.loss,
      unrealizedPotentialBowlingLoss: potentialBowling.loss,
      consecutivePoorBattingSeasons,
      consecutivePoorBowlingSeasons,
      consecutiveExcellentBattingSeasons,
      consecutiveExcellentBowlingSeasons,
      consecutivePoorReputationSeasons: reputation.consecutivePoorSeasons,
      eliteReputationSeasons: reputation.eliteReputationSeasons,
      majorReputationAchievements: reputation.majorReputationAchievements,
      lastSeasonMatches: stats.matches,
      lastSeasonRuns: stats.runs,
      lastSeasonWickets: stats.wickets,
      lastSeasonMatchesCaptained: stats.matchesCaptained ?? 0,
      lastSeasonMatchesViceCaptained: stats.matchesViceCaptained ?? 0,
      lastSeasonReputationPoints: reputation.points,
      ratingHistory: [
        ...state.ratingHistory.filter((entry) => entry.season !== season),
        {
          season,
          batting: batting.value,
          bowling: bowling.value,
          potentialBatting: potentialBatting.potential,
          potentialBowling: potentialBowling.potential,
          captaincy: captaincy.value,
          reputation: reputation.reputation,
          fieldingRating: fielding.value,
          wicketkeepingRating: wicketkeeping.value,
          injuryProneness: injury.value,
          battingConsistency: battingConsistency.value,
          bowlingConsistency: bowlingConsistency.value,
          bowlingEconomyControl: economyControl?.value ?? player.bowlingEconomyControl,
          pressureRating: pressure.value,
          bigMatchRating: bigMatch.value,
        },
      ].sort((left, right) => left.season - right.season).slice(-4),
    },
  };
  updated.potential = potentialLabel(updated);
  return enforceBattingPositionEligibility(updated);
}

export function calculateCareerContinuationScore(player: Player, projectedAge: number): number {
  const rating = Math.max(player.currentBatting ?? 0, player.currentBowling ?? 0);
  const state = initializePlayerCareerState(player, projectedAge - 1);
  let score = 60 + clamp(rating - 75, 0, 5) * 8;
  const reputation = player.reputation ?? 5;
  if (reputation <= 4) score -= 10;
  else if (reputation >= 10) score += 20;
  else if (reputation >= 9) score += 15;
  else if (reputation >= 8) score += 10;
  else if (reputation >= 7) score += 5;
  if (state.lastSeasonMatches >= 10) score += 10;
  if (state.lastSeasonRuns >= 300 || state.lastSeasonWickets >= 12) score += 10;
  if (state.lastSeasonMatches === 0) score -= 10;
  score -= state.unsoldAuctionStreak * 12;
  const history = state.ratingHistory;
  if (history.length >= 3) {
    const twoYearsAgo = history[history.length - 3];
    const oldRating = Math.max(twoYearsAgo.batting, twoYearsAgo.bowling);
    score -= Math.min(18, Math.max(0, oldRating - rating) * 3);
  }
  const shiftedAge = projectedAge - worldRules().retirementAgeShift;
  if (shiftedAge >= 35) score -= (shiftedAge - 34) * 3;
  return score;
}

function retirementRecord(player: Player, season: number, age: number, reason: RetirementReason, announcedOn?: string): CareerRetirementRecord {
  return {
    playerId: player.id,
    name: player.name,
    announcedOn,
    season,
    age,
    rating: Math.max(player.currentBatting ?? 0, player.currentBowling ?? 0),
    role: player.role,
    nationality: player.nationality,
    reason,
  };
}

function removePlayers(
  players: Record<string, Player>,
  teams: Record<string, Team>,
  retiring: Array<{ player: Player; record: CareerRetirementRecord }>,
): CareerLifecycleResult {
  if (retiring.length === 0) return { players, teams, retirements: [], retiredPlayers: [] };
  const ids = new Set(retiring.map((entry) => entry.player.id));
  const remainingPlayers = Object.fromEntries(Object.entries(players).filter(([id]) => !ids.has(id)));
  const remainingTeams = Object.fromEntries(Object.entries(teams).map(([id, team]) => [id, {
    ...team,
    squad: team.squad.filter((playerId) => !ids.has(playerId)),
    retainedPlayers: team.retainedPlayers.filter((playerId) => !ids.has(playerId)),
    captainContinuityId: team.captainContinuityId && ids.has(team.captainContinuityId)
      ? null
      : team.captainContinuityId,
    viceCaptainContinuityId: team.viceCaptainContinuityId && ids.has(team.viceCaptainContinuityId)
      ? null
      : team.viceCaptainContinuityId,
  }]));
  return {
    players: remainingPlayers,
    teams: remainingTeams,
    retirements: retiring.map((entry) => entry.record),
    retiredPlayers: retiring.map((entry) => entry.player),
  };
}

const INTERNATIONAL_ROLE_TARGETS: Record<AuctionRoleGroup, number> = {
  BAT: 0.28,
  WK: 0.12,
  AR: 0.22,
  PACE: 0.23,
  SPIN: 0.15,
};

const MAJOR_OVERSEAS_COUNTRIES = new Set([
  "Australia",
  "England",
  "South Africa",
  "West Indies",
  "New Zealand",
  "Sri Lanka",
  "Afghanistan",
]);

interface InternationalSelectionCandidate {
  player: Player;
  stats: CareerSeasonPerformance;
  role: AuctionRoleGroup;
  ability: number;
  impactScore: number;
  selectionScore: number;
  awardExemption: boolean;
}

function internationalAgeReadiness(age: number): number {
  if (age <= 20) return 55;
  if (age <= 25) return 100;
  if (age <= 30) return 85;
  if (age <= 33) return 70;
  return 45;
}

function internationalImpactScore(stats: CareerSeasonPerformance): number {
  const rank = Math.max(0, Math.floor(stats.mvpRank ?? 0));
  const count = Math.max(0, Math.floor(stats.mvpCandidateCount ?? 0));
  if (rank <= 0 || count <= 0) return 0;
  if (count === 1) return 100;
  return clamp((1 - (rank - 1) / (count - 1)) * 100, 0, 100);
}

function internationalRoleNeedBonus(players: Player[], country: string, role: AuctionRoleGroup): number {
  const capped = players.filter((player) => player.isCapped && player.country === country);
  const roleCount = capped.filter((player) => getAuctionRoleGroup(player) === role).length;
  const actualShare = capped.length > 0 ? roleCount / capped.length : 0;
  return clamp((INTERNATIONAL_ROLE_TARGETS[role] - actualShare) * 16, 0, 4);
}

function callUpInternationalPlayer(
  player: Player,
  completedSeason: number,
): Player {
  return {
    ...player,
    internationalCallUpSeason: player.internationalCallUpSeason ?? completedSeason,
  };
}

/**
 * Identifies post-season international call-ups. A cap and debut date are
 * awarded only when the player appears in a simulated international match.
 */
export function applyInternationalCappingAfterSeason(input: {
  players: Record<string, Player>;
  performance: Record<string, CareerSeasonPerformance>;
  completedSeason: number;
  seed: string;
}): { players: Record<string, Player>; selections: InternationalCappingRecord[] } {
  const players = { ...input.players };
  const selections: InternationalCappingRecord[] = [];

  const addSelection = (
    player: Player,
    reason: InternationalCappingReason,
    selectionScore?: number,
  ) => {
    if (players[player.id]?.isCapped || players[player.id]?.internationalCallUpSeason !== undefined) return;
    const calledUpPlayer = callUpInternationalPlayer(players[player.id], input.completedSeason);
    players[player.id] = calledUpPlayer;
    selections.push({
      playerId: player.id,
      name: player.name,
      country: calledUpPlayer.country ?? "Unknown",
      season: input.completedSeason,
      role: getAuctionRoleGroup(player),
      reason,
      selectionScore,
    });
  };

  Object.values(players).forEach((player) => {
    if (player.isCapped) return;
    const ability = Math.max(player.currentBatting ?? 0, player.currentBowling ?? 0);
    const stats = input.performance[player.id];
    if (ability >= 86) {
      addSelection(player, "elite-ability");
    } else if ((stats?.runs ?? 0) >= 400) {
      addSelection(player, "season-runs");
    } else if ((stats?.wickets ?? 0) >= 21) {
      addSelection(player, "season-wickets");
    }
  });

  const currentPlayers = Object.values(players);
  const candidates = currentPlayers.flatMap((player): InternationalSelectionCandidate[] => {
    if (player.isCapped) return [];
    const ability = Math.max(player.currentBatting ?? 0, player.currentBowling ?? 0);
    const stats = input.performance[player.id];
    if (!stats || ability < 78 || ability > 85) return [];
    if (!(stats.matches >= 5 || (ability >= 85 && stats.matches >= 2))) return [];
    const role = getAuctionRoleGroup(player);
    const impactScore = internationalImpactScore(stats);
    const variation = seededRandom(
      `${input.seed}:${input.completedSeason}:${player.id}:international-selection`,
    )() * 6 - 3;
    const awardBonus = Number(Boolean(stats.wonSeasonMvp)) * 5
      + Number(Boolean(stats.wonOrangeCap)) * 4
      + Number(Boolean(stats.wonPurpleCap)) * 4
      + Number(Boolean(stats.wonEmergingPlayer)) * 3
      + Number((stats.playoffPlayerOfMatchAwards ?? 0) > 0) * 2;
    const selectionScore = ability * 0.6
      + impactScore * 0.25
      + clamp(player.reputation ?? 5, 1, 10)
      + internationalAgeReadiness(player.age) * 0.05
      + awardBonus
      + internationalRoleNeedBonus(currentPlayers, player.country ?? "Overseas", role)
      + variation;
    return [{
      player,
      stats,
      role,
      ability,
      impactScore,
      selectionScore: Math.round(selectionScore * 10) / 10,
      awardExemption: Boolean(
        stats.wonSeasonMvp
        || stats.wonEmergingPlayer
        || stats.wonOrangeCap
        || stats.wonPurpleCap
      ),
    }];
  });

  const indianCandidates = candidates.filter((candidate) => candidate.player.nationality === "Indian");
  (["BAT", "WK", "AR", "PACE", "SPIN"] as AuctionRoleGroup[]).forEach((role) => {
    const peers = indianCandidates.filter((candidate) => candidate.role === role);
    if (peers.length === 0) return;
    const abilityOrder = [...peers].sort((left, right) =>
      right.ability - left.ability || right.selectionScore - left.selectionScore || left.player.id.localeCompare(right.player.id));
    const impactOrder = [...peers].sort((left, right) =>
      right.impactScore - left.impactScore || right.selectionScore - left.selectionScore || left.player.id.localeCompare(right.player.id));
    const abilityQualifiers = new Set(
      abilityOrder.slice(0, Math.max(1, Math.ceil(peers.length * 0.35))).map((candidate) => candidate.player.id),
    );
    const impactQualifiers = new Set(
      impactOrder.slice(0, Math.max(1, Math.ceil(peers.length * 0.4))).map((candidate) => candidate.player.id),
    );
    const strongestAbility = abilityOrder[0].ability;
    peers
      .filter((candidate) => candidate.selectionScore >= 80)
      .filter((candidate) => abilityQualifiers.has(candidate.player.id))
      .filter((candidate) => candidate.ability >= strongestAbility - 3)
      .filter((candidate) => candidate.awardExemption || impactQualifiers.has(candidate.player.id))
      .sort((left, right) => right.selectionScore - left.selectionScore || left.player.id.localeCompare(right.player.id))
      .forEach((candidate) => addSelection(candidate.player, "india-selection", candidate.selectionScore));
  });

  const overseasCandidates = candidates.filter((candidate) => candidate.player.nationality === "Overseas");
  const countries = Array.from(new Set(overseasCandidates.map((candidate) => candidate.player.country ?? "Overseas")));
  countries.forEach((country) => {
    const majorCountry = MAJOR_OVERSEAS_COUNTRIES.has(country);
    const threshold = majorCountry ? 72 : 69;
    const limit = majorCountry ? 4 : 1;
    overseasCandidates
      .filter((candidate) => (candidate.player.country ?? "Overseas") === country)
      .filter((candidate) => candidate.selectionScore >= threshold)
      .sort((left, right) => right.selectionScore - left.selectionScore || left.player.id.localeCompare(right.player.id))
      .slice(0, limit)
      .forEach((candidate) => addSelection(candidate.player, "overseas-selection", candidate.selectionScore));
  });

  return { players, selections };
}

export function processPostSeasonCareer(input: {
  previousSeasons?: Record<string, CareerSeasonPerformance>[];
  developmentContext?: DevelopmentContext;
  careerStaff?: CareerStaffState;
  players: Record<string, Player>;
  teams: Record<string, Team>;
  performance: Record<string, CareerSeasonPerformance>;
  completedSeason: number;
  seed: string;
  injuredPlayerIds?: Set<string>;
  injuryAbsenceShares?: ReadonlyMap<string, number>;
  reputationAchievements?: CareerReputationAchievements;
}): CareerLifecycleResult {
  const rankedMvp = rankMvpCandidates(Object.entries(input.performance).map(([id, stats]) => ({
    id,
    name: stats.name ?? input.players[id]?.name ?? id,
    teamId: stats.teamId ?? input.players[id]?.currentTeamId ?? "",
    runs: stats.runs,
    balls: stats.balls,
    wickets: stats.wickets,
    runsConceded: stats.runsConceded,
    oversBowled: stats.oversBowled,
    matches: stats.matches,
    dotBalls: stats.dotBalls,
    catches: stats.catches,
    stumpings: stats.stumpings,
    runOuts: stats.runOuts,
    fours: stats.fours,
    sixes: stats.sixes,
    maidens: stats.maidens,
    battingPerformanceBonus: stats.battingPerformanceBonus,
    bowlingPerformanceBonus: stats.bowlingPerformanceBonus,
  })));
  const mvpRankByPlayerId = new Map(rankedMvp.map((candidate, index) => [candidate.id, index + 1]));
  const achievements = input.reputationAchievements ?? {};
  const championFinalPlayerIds = new Set(achievements.championFinalPlayerIds ?? []);
  const teamMatches = Object.values(input.performance).reduce<Record<string, number>>((totals, stats) => {
    const teamId = stats.teamId;
    if (teamId) totals[teamId] = Math.max(totals[teamId] ?? 0, stats.matches);
    return totals;
  }, {});
  const enrichedPerformance = Object.fromEntries(Object.entries(input.players).map(([id, player]) => [id,
    input.performance[id]
      ? {
          ...input.performance[id],
          teamMatches: teamMatches[input.performance[id].teamId ?? player.currentTeamId ?? ""]
            ?? input.performance[id].matches,
          mvpRank: mvpRankByPlayerId.get(id),
          mvpCandidateCount: rankedMvp.length,
          playerOfMatchAwards: achievements.playerOfMatchCounts?.[id] ?? 0,
          playoffPlayerOfMatchAwards: achievements.playoffPlayerOfMatchCounts?.[id] ?? 0,
          wonOrangeCap: achievements.orangeCapPlayerId === id,
          wonPurpleCap: achievements.purpleCapPlayerId === id,
          wonSeasonMvp: (achievements.seasonMvpPlayerId ?? rankedMvp[0]?.id) === id,
          wonEmergingPlayer: achievements.emergingPlayerId === id,
          championshipCaptain: achievements.championCaptainId === id,
          playedInChampionshipFinal: championFinalPlayerIds.has(id),
        }
      : { matches: 0, runs: 0, balls: 0, wickets: 0, runsConceded: 0, oversBowled: 0, teamMatches: 0 },
  ]));
  const climate = scoringClimate(input.performance, input.previousSeasons ?? []);
  const developed = Object.fromEntries(Object.entries(input.players).map(([id, player]) => {
    const injuryAbsenceShare = input.injuryAbsenceShares
      ? (input.injuryAbsenceShares.get(id) ?? 0)
      : (input.injuredPlayerIds?.has(id) ? 1 : 0);
    return [id, developPlayerAfterSeason(
      player,
      enrichedPerformance[id],
      input.completedSeason,
      input.seed,
      injuryAbsenceShare > 0,
      injuryAbsenceShare,
      specialistCoachRating(player, "bowling", input.careerStaff),
      specialistCoachRating(player, "batting", input.careerStaff),
      climate,
      input.developmentContext?.[id],
    )];
  }));
  return {
    // International appearances now own the uncapped-to-capped transition.
    // Domestic/IPL performance can earn a call-up, but cannot itself award a cap.
    players: developed,
    teams: input.teams,
    retirements: [],
    retiredPlayers: [],
    newlyCappedPlayers: [],
  };
}

function isYoungDevelopmentPoolPlayer(player: Player): boolean {
  return player.age <= CAREER_POLICY.youngDevelopmentPoolMaxAge
    && getRawAuctionPotential(player) >= CAREER_POLICY.auctionEligibilityRating;
}

function requiredUnsoldAuctionsForRetirement(player: Player, rating: number): number | null {
  let required: number | null = null;
  if (rating <= CAREER_POLICY.lowRatedUnsoldRetirementRating) {
    required = CAREER_POLICY.lowRatedUnsoldRetirementYears;
  } else if (rating <= CAREER_POLICY.midRatedUnsoldRetirementRating) {
    required = CAREER_POLICY.midRatedUnsoldRetirementYears;
  } else if (
    rating <= CAREER_POLICY.establishedUnsoldRetirementRating
    && player.age >= CAREER_POLICY.establishedUnsoldRetirementMinimumAge
  ) {
    required = CAREER_POLICY.establishedUnsoldRetirementYears;
  }
  if (
    required !== null
    && player.age <= CAREER_POLICY.youngProspectRetirementProtectionAge
    && getRawAuctionPotential(player) >= CAREER_POLICY.youngProspectRetirementProtectionPotential
  ) {
    required += 1;
  }
  return required;
}

function discretionaryRetirementPriority(player: Player, reason: RetirementReason): number {
  const rating = Math.max(player.currentBatting ?? 0, player.currentBowling ?? 0);
  const state = initializePlayerCareerState(player, player.age - 1);
  const reasonPriority = reason === "below-auction-standard" ? 80 : 60;
  return reasonPriority
    + state.belowAuctionStandardSeasons * 12
    + state.unsoldAuctionStreak * 10
    + Math.max(0, player.age - 30) * 2
    + Math.max(0, 75 - rating) * 3
    + Math.max(0, 5 - (player.reputation ?? 5)) * 2;
}

function veteranRetirementThreshold(player: Player, rawAge: number): number | null {
  const age = rawAge - worldRules().retirementAgeShift;
  const isPacer = player.role === "Pace Bowler"
    || (player.role === "All-Rounder" && player.bowlingStyle === "Pacer");
  const isSpinner = player.role === "Spin Bowler"
    || (player.role === "All-Rounder" && player.bowlingStyle === "Spinner");

  if (isPacer) {
    if (age < 37) return null;
    if (age === 37) return 78;
    if (age === 38) return 81;
    if (age === 39) return 84;
    if (age === 40) return 88;
    return 100;
  }
  if (isSpinner) {
    if (age < 38) return null;
    if (age === 38) return 75;
    if (age === 39) return 78;
    if (age === 40) return 80;
    if (age === 41) return 82;
    if (age === 42) return 88;
    return 100;
  }
  if (age < 38) return null;
  if (age === 38) return 77;
  if (age === 39) return 79;
  if (age === 40) return 81;
  if (age === 41) return 88;
  return 100;
}

export function isMandatoryVeteranRetirement(player: Player, age = player.age): boolean {
  const threshold = veteranRetirementThreshold(player, age);
  return threshold !== null && Math.max(player.currentBatting ?? 0, player.currentBowling ?? 0) < threshold;
}

export function processPostAuctionCareer(input: {
  announcementDate?: string;
  players: Record<string, Player>;
  teams: Record<string, Team>;
  auctionedPlayerIds: string[];
  season: number;
  auctionType?: AuctionType;
  priorRetirementsThisSeason?: number;
}): CareerLifecycleResult {
  const auctioned = new Set(input.auctionedPlayerIds);
  const updated = Object.fromEntries(Object.entries(input.players).map(([id, player]) => {
    const state = initializePlayerCareerState(player, input.season - 1);
    if (state.lastRetirementEvaluationSeason === input.season) return [id, player];
    const unsoldAuctionStreak = player.currentTeamId
      ? 0
      : auctioned.has(id)
        ? state.unsoldAuctionStreak + 1
        : state.unsoldAuctionStreak;
    const belowAuctionStandard = !player.isIplRetired && !player.currentTeamId
      && getRawAuctionRating(player) < CAREER_POLICY.auctionEligibilityRating
      && !isYoungDevelopmentPoolPlayer(player);
    const belowAuctionStandardSeasons = belowAuctionStandard
      ? state.belowAuctionStandardSeasons + 1
      : 0;
    return [id, {
      ...player,
      careerState: {
        ...state,
        unsoldAuctionStreak,
        belowAuctionStandardSeasons,
        lastRetirementEvaluationSeason: input.season,
      },
    }];
  }));
  const mandatory: Array<{ player: Player; record: CareerRetirementRecord }> = [];
  const discretionary: Array<{ player: Player; record: CareerRetirementRecord; priority: number }> = [];
  Object.values(updated).forEach((player) => {
    const rating = Math.max(player.currentBatting ?? 0, player.currentBowling ?? 0);
    // Contracted players have already survived the pre-retention retirement
    // pass and may have consumed a retention slot or auction purse. They must
    // not retire immediately after being retained or bought. Their next
    // retirement decision belongs to the following pre-retention pass.
    if (player.currentTeamId) return;
    if (
      isMandatoryVeteranRetirement(player)
    ) {
      mandatory.push({ player, record: retirementRecord(player, input.season, player.age, "natural", input.announcementDate) });
      return;
    }
    if (player.isIplRetired) return;
    const streak = player.careerState?.unsoldAuctionStreak ?? 0;
    const belowStandardSeasons = player.careerState?.belowAuctionStandardSeasons ?? 0;
    if (belowStandardSeasons >= CAREER_POLICY.belowAuctionStandardRetirementSeasons) {
      const record = retirementRecord(player, input.season, player.age, "below-auction-standard", input.announcementDate);
      discretionary.push({ player, record, priority: discretionaryRetirementPriority(player, record.reason) });
      return;
    }
    const requiredUnsoldAuctions = requiredUnsoldAuctionsForRetirement(player, rating);
    if (requiredUnsoldAuctions !== null && streak >= requiredUnsoldAuctions) {
      const record = retirementRecord(player, input.season, player.age, "persistent-unsold", input.announcementDate);
      discretionary.push({ player, record, priority: discretionaryRetirementPriority(player, record.reason) });
    }
  });
  const auctionType = input.auctionType ?? getAuctionTypeForSeason(input.season);
  const discretionaryLimit = auctionType === "mega"
    ? CAREER_POLICY.maximumMegaAuctionDiscretionaryRetirements
    : CAREER_POLICY.maximumMiniAuctionDiscretionaryRetirements;
  const availableDiscretionaryPlaces = Math.max(
    0,
    discretionaryLimit - mandatory.length - Math.max(0, input.priorRetirementsThisSeason ?? 0),
  );
  const selectedDiscretionary = discretionary
    .sort((left, right) => right.priority - left.priority || left.player.id.localeCompare(right.player.id))
    .slice(0, availableDiscretionaryPlaces)
    .map(({ player, record }) => ({ player, record }));
  const retiring = [...mandatory, ...selectedDiscretionary];
  return removePlayers(updated, input.teams, retiring);
}

const OVERSEAS_COUNTRIES = [
  ["Australia", 28], ["England", 29], ["South Africa", 29], ["West Indies", 19],
  ["New Zealand", 16], ["Sri Lanka", 10], ["Afghanistan", 8], ["Bangladesh", 2],
  ["Zimbabwe", 2], ["Ireland", 1],
] as const;

// These countries cannot produce new career-mode players, including through
// forced scouting intake data from an older or externally modified save.
const BLOCKED_REGEN_COUNTRIES = new Set(["pakistan"]);

function permittedForcedRegenCountry(country: string | undefined): string | undefined {
  if (!country) return undefined;
  return BLOCKED_REGEN_COUNTRIES.has(country.trim().toLocaleLowerCase("en-GB")) ? undefined : country;
}

const OVERSEAS_ELITE_TALENT_MULTIPLIERS: Record<string, number> = {
  Australia: 1.2,
  England: 1.15,
  "South Africa": 1.15,
  "West Indies": 0.85,
  "New Zealand": 0.8,
  "Sri Lanka": 0.55,
  Afghanistan: 0.55,
  Bangladesh: 0.25,
  Zimbabwe: 0.12,
  Ireland: 0.1,
  Associate: 0.03,
};

function weightedChoice<T>(entries: ReadonlyArray<readonly [T, number]>, random: () => number): T {
  const total = entries.reduce((sum, [, weight]) => sum + Math.max(0, weight), 0);
  let roll = random() * Math.max(1, total);
  for (const [value, weight] of entries) {
    roll -= Math.max(0, weight);
    if (roll <= 0) return value;
  }
  return entries[entries.length - 1][0];
}

export function getRegenIndianProbability(input: {
  currentIndianShare: number;
  currentAbility: number;
  potential: number;
}): number {
  // These are conditional talent-tier probabilities and deliberately do not
  // receive pool-balance correction. Elite arrivals remain predominantly
  // overseas even while the complete intake trends Indian.
  if (input.currentAbility >= 90) return 0.1;
  if (input.currentAbility >= 87) return 0.15;
  if (input.currentAbility >= 83) return 0.3;
  if (input.currentAbility >= 80) return 0.45;

  const poolCorrection = (CAREER_POLICY.targetIndianPlayerShare - input.currentIndianShare) * 2.5;
  const potentialBonus = input.potential >= 94
    ? 0.12
    : input.potential >= 89
      ? 0.08
      : input.potential >= 84
        ? 0.03
        : 0;
  return clamp(0.68 + poolCorrection + potentialBonus, 0.35, 0.92);
}

export function getOverseasCountryTalentMultiplier(country: string, currentAbility: number): number {
  if (currentAbility < 80) return 1;
  const eliteMultiplier = OVERSEAS_ELITE_TALENT_MULTIPLIERS[country] ?? OVERSEAS_ELITE_TALENT_MULTIPLIERS.Associate;
  const strength = currentAbility >= 87 ? 1 : currentAbility >= 83 ? 0.65 : 0.35;
  return 1 + (eliteMultiplier - 1) * strength;
}

function chooseOverseasCountry(
  players: Record<string, Player>,
  currentAbility: number,
  random: () => number,
): string {
  // Associate nations are a near-zero combined outcome: about one player per 20-40 seasons.
  const associateChance = currentAbility >= 90
    ? 0.0002
    : currentAbility >= 87
      ? 0.0008
      : currentAbility >= 83
        ? 0.002
        : 0.006;
  if (random() < associateChance) return "Associate";
  const overseas = Object.values(players).filter((player) => player.nationality === "Overseas");
  const totalWeight = OVERSEAS_COUNTRIES.reduce((sum, [, weight]) => sum + weight, 0);
  const weightedDeficits = OVERSEAS_COUNTRIES.map(([country, weight]) => {
    const actual = overseas.filter((player) => player.country === country).length;
    const target = Math.max(1, overseas.length * weight / totalWeight);
    const rawCorrection = clamp(target / Math.max(0.75, actual), 0.45, 2.2);
    const deficitStrength = currentAbility >= 83 ? 0.25 : 1;
    const deficitCorrection = 1 + (rawCorrection - 1) * deficitStrength;
    return [
      country,
      weight * deficitCorrection * getOverseasCountryTalentMultiplier(country, currentAbility),
    ] as const;
  });
  return weightedChoice(weightedDeficits, random);
}

function chooseRole(players: Record<string, Player>, random: () => number): AuctionRoleGroup {
  const targets = REGEN_ROLE_TARGETS;
  const total = Math.max(1, Object.keys(players).length);
  const currentCounts = { BAT: 0, WK: 0, AR: 0, PACE: 0, SPIN: 0 } satisfies Record<AuctionRoleGroup, number>;
  Object.values(players).forEach((player) => { currentCounts[getAuctionRoleGroup(player)] += 1; });
  return weightedChoice((Object.keys(currentCounts) as AuctionRoleGroup[]).map((role) => {
    const targetCount = targets[role] * total;
    // Correct gaps gradually while preserving a healthy mix inside every intake.
    const correction = clamp(targetCount / Math.max(1, currentCounts[role]), 0.65, 1.75);
    return [role, targets[role] * correction] as const;
  }), random);
}

type ProspectCategory = "raw" | "good" | "great" | "elite" | "generational";
type MatureCategory = "good" | "great" | "elite" | "magnificent";

interface RegenTalentBand {
  weight: number;
  strongWeight: number;
  current: readonly [number, number];
  potential: readonly [number, number];
  minimumGap: number;
  maximumGap: number;
}

/**
 * Talent groups are deliberately explicit so the published ratios, CA/PA
 * bands and development headroom cannot drift apart in separate code paths.
 */
export const REGEN_TALENT_DISTRIBUTION = {
  prospect: {
    raw: {
      weight: 0.35,
      strongWeight: 0,
      current: [62, 69],
      potential: [70, 78],
      minimumGap: 6,
      maximumGap: 16,
    },
    good: {
      weight: 0.45,
      strongWeight: 0,
      current: [68, 75],
      potential: [78, 84],
      minimumGap: 5,
      maximumGap: 14,
    },
    great: {
      weight: 0.18,
      strongWeight: 0.85,
      current: [73, 79],
      potential: [84, 89],
      minimumGap: 6,
      maximumGap: 16,
    },
    elite: {
      weight: 0.018,
      strongWeight: 0.14,
      current: [77, 83],
      potential: [89, 94],
      minimumGap: 7,
      maximumGap: 17,
    },
    generational: {
      weight: 0.002,
      strongWeight: 0.01,
      current: [80, 85],
      potential: [94, 97],
      minimumGap: 9,
      maximumGap: 17,
    },
  },
  established: {
    good: {
      weight: 0.6,
      strongWeight: 0,
      current: [77, 81],
      potential: [79, 84],
      minimumGap: 1,
      maximumGap: 4,
    },
    great: {
      weight: 0.28,
      strongWeight: 0.55,
      current: [82, 86],
      potential: [84, 89],
      minimumGap: 1,
      maximumGap: 4,
    },
    elite: {
      weight: 0.1,
      strongWeight: 0.33,
      current: [87, 90],
      potential: [89, 93],
      minimumGap: 1,
      maximumGap: 3,
    },
    magnificent: {
      weight: 0.02,
      strongWeight: 0.12,
      current: [89, 91],
      potential: [91, 93],
      minimumGap: 1,
      maximumGap: 3,
    },
  },
} as const satisfies {
  prospect: Record<ProspectCategory, RegenTalentBand>;
  established: Record<MatureCategory, RegenTalentBand>;
};

const PROSPECT_CATEGORIES: ProspectCategory[] = ["raw", "good", "great", "elite", "generational"];
const MATURE_CATEGORIES: MatureCategory[] = ["good", "great", "elite", "magnificent"];

function integerBetween(random: () => number, minimum: number, maximum: number): number {
  return minimum + Math.floor(random() * (maximum - minimum + 1));
}

function ratingsFromTalentBand(
  band: RegenTalentBand,
  random: () => number,
): { current: number; potential: number } {
  const current = integerBetween(random, band.current[0], band.current[1]);
  const potentialMinimum = Math.min(
    band.potential[1],
    Math.max(band.potential[0], current + band.minimumGap),
  );
  const potentialMaximum = Math.max(
    potentialMinimum,
    Math.min(band.potential[1], current + band.maximumGap),
  );
  return {
    current,
    potential: integerBetween(random, potentialMinimum, potentialMaximum),
  };
}

function chooseProspectCategory(forceStrong: boolean, random: () => number): ProspectCategory {
  return weightedChoice(PROSPECT_CATEGORIES.map((category) => [
    category,
    forceStrong
      ? REGEN_TALENT_DISTRIBUTION.prospect[category].strongWeight
      : REGEN_TALENT_DISTRIBUTION.prospect[category].weight,
  ] as const), random);
}

function chooseMatureCategory(forceStrong: boolean, random: () => number): MatureCategory {
  return weightedChoice(MATURE_CATEGORIES.map((category) => [
    category,
    forceStrong
      ? REGEN_TALENT_DISTRIBUTION.established[category].strongWeight
      : REGEN_TALENT_DISTRIBUTION.established[category].weight,
  ] as const), random);
}

function youngRatings(category: ProspectCategory, random: () => number): { current: number; potential: number } {
  return ratingsFromTalentBand(REGEN_TALENT_DISTRIBUTION.prospect[category], random);
}

function matureRatings(category: MatureCategory, random: () => number): { current: number; potential: number } {
  return ratingsFromTalentBand(REGEN_TALENT_DISTRIBUTION.established[category], random);
}

function normalizeGeneratedTalent(
  age: number,
  mature: boolean,
  ratings: { current: number; potential: number },
  random: () => number,
): { current: number; potential: number } {
  if (ratings.current >= CAREER_POLICY.minimumGeneratedCurrentRating) return ratings;

  // A very small number of teenage long-term projects may enter below the
  // normal intake floor, but only with genuinely elite potential.
  const isHighPotentialProject = !mature
    && age <= CAREER_POLICY.highPotentialProjectMaxAge
    && random() < 0.18;
  if (isHighPotentialProject) {
    return {
      current: ratings.current,
      potential: Math.max(
        ratings.potential,
        integerBetween(random, CAREER_POLICY.highPotentialProjectMinimumPotential, 94),
      ),
    };
  }

  return {
    current: CAREER_POLICY.minimumGeneratedCurrentRating,
    // Preserve the raw-prospect development gap when lifting a player onto the
    // auctionable CA floor instead of flattening them into a near-peak player.
    potential: Math.max(CAREER_POLICY.minimumGeneratedCurrentRating + 6, ratings.potential),
  };
}

function generatedSkills(
  role: AuctionRoleGroup,
  current: number,
  potential: number,
  random: () => number,
  maximumPotential = 97,
): Pick<Player, "currentBatting" | "currentBowling" | "potentialBatting" | "potentialBowling"> {
  if (role === "BAT" || role === "WK") {
    const secondary = integerBetween(random, 10, 48);
    return { currentBatting: current, potentialBatting: potential, currentBowling: secondary, potentialBowling: Math.min(65, secondary + integerBetween(random, 0, 5)) };
  }
  if (role === "PACE" || role === "SPIN") {
    const secondary = integerBetween(random, 10, 55);
    return { currentBatting: secondary, potentialBatting: Math.min(68, secondary + integerBetween(random, 0, 7)), currentBowling: current, potentialBowling: potential };
  }
  const gap = integerBetween(random, 0, 11);
  const highCurrent = Math.min(97, Math.round(current + (gap >= 7 ? gap * 0.2 : gap * 0.4)));
  const lowCurrent = Math.max(0, highCurrent - gap);
  const potentialGap = integerBetween(random, 0, 8);
  const highPotential = Math.min(
    maximumPotential,
    Math.round(potential + (potentialGap >= 7 ? potentialGap * 0.2 : potentialGap * 0.4)),
  );
  const lowPotential = Math.max(lowCurrent, highPotential - potentialGap);
  return random() < 0.5
    ? { currentBatting: highCurrent, currentBowling: lowCurrent, potentialBatting: highPotential, potentialBowling: lowPotential }
    : { currentBatting: lowCurrent, currentBowling: highCurrent, potentialBatting: lowPotential, potentialBowling: highPotential };
}

function addIndianProspectPotential(
  skills: Pick<Player, "currentBatting" | "currentBowling" | "potentialBatting" | "potentialBowling">,
  role: AuctionRoleGroup,
  random: () => number,
): typeof skills {
  const roll = random();
  const minimumPotential = roll < 0.025
    ? integerBetween(random, 94, 97)
    : roll < 0.14
      ? integerBetween(random, 89, 94)
      : undefined;
  if (minimumPotential === undefined) return skills;
  if (role === "BAT" || role === "WK") {
    return { ...skills, potentialBatting: Math.max(skills.potentialBatting, minimumPotential) };
  }
  if (role === "PACE" || role === "SPIN") {
    return { ...skills, potentialBowling: Math.max(skills.potentialBowling, minimumPotential) };
  }
  return skills.potentialBatting >= skills.potentialBowling
    ? { ...skills, potentialBatting: Math.max(skills.potentialBatting, minimumPotential) }
    : { ...skills, potentialBowling: Math.max(skills.potentialBowling, minimumPotential) };
}

function constrainGeneratedPotentialForAge(
  skills: Pick<Player, "currentBatting" | "currentBowling" | "potentialBatting" | "potentialBowling">,
  age: number,
): typeof skills {
  const maximumGap = age >= 31 ? 3 : age >= 29 ? 6 : Number.POSITIVE_INFINITY;
  if (!Number.isFinite(maximumGap)) return skills;
  return {
    ...skills,
    potentialBatting: Math.max(
      skills.currentBatting,
      Math.min(skills.potentialBatting, skills.currentBatting + maximumGap),
    ),
    potentialBowling: Math.max(
      skills.currentBowling,
      Math.min(skills.potentialBowling, skills.currentBowling + maximumGap),
    ),
  };
}

function generatedBattingProfile(
  role: AuctionRoleGroup,
  currentBatting: number,
  currentBowling: number,
  random: () => number,
  defensiveRandom: () => number,
): Pick<Player,
  | "battingAggression"
  | "isOpener"
  | "onlyOpensOrBenched"
  | "isFinisher"
  | "isCoreBatter"
  | "hasBattedAt3"
  | "hasBattedAt4"
  | "hasBattedAt5"
  | "hasBattedAt6"
  | "hasBattedAt7"
  | "isPartTimeWk"
> {
  let isOpener = false;
  let isFinisher = false;
  let hasBattedAt3 = false;
  let hasBattedAt4 = false;
  let hasBattedAt5 = false;
  let hasBattedAt6 = false;
  let hasBattedAt7 = false;
  let battingAggression: number;
  const archetypeRoll = random();

  if (role === "BAT") {
    if (archetypeRoll < 0.3) {
      isOpener = true;
      hasBattedAt3 = random() < 0.55;
      battingAggression = integerBetween(random, 55, 92);
    } else if (archetypeRoll < 0.55) {
      hasBattedAt3 = true;
      hasBattedAt4 = true;
      battingAggression = integerBetween(random, 50, 78);
    } else if (archetypeRoll < 0.83) {
      hasBattedAt4 = true;
      hasBattedAt5 = true;
      hasBattedAt6 = random() < 0.25;
      battingAggression = integerBetween(random, 52, 84);
    } else {
      isFinisher = true;
      hasBattedAt5 = true;
      hasBattedAt6 = true;
      hasBattedAt7 = true;
      battingAggression = integerBetween(random, 76, 95);
    }
  } else if (role === "WK") {
    if (archetypeRoll < CAREER_POLICY.wicketkeeperOpenerShare) {
      isOpener = true;
      hasBattedAt3 = random() < 0.45;
      battingAggression = integerBetween(random, 55, 90);
    } else if (
      archetypeRoll
      < CAREER_POLICY.wicketkeeperOpenerShare + CAREER_POLICY.wicketkeeperMiddleOrderShare
    ) {
      hasBattedAt3 = true;
      hasBattedAt4 = true;
      hasBattedAt5 = random() < 0.45;
      battingAggression = integerBetween(random, 50, 82);
    } else {
      isFinisher = true;
      hasBattedAt5 = true;
      hasBattedAt6 = true;
      hasBattedAt7 = true;
      battingAggression = integerBetween(random, 72, 94);
    }
  } else if (role === "AR") {
    if (archetypeRoll < 0.12 && currentBatting >= currentBowling) {
      isOpener = true;
      hasBattedAt3 = true;
      hasBattedAt4 = random() < 0.35;
      battingAggression = integerBetween(random, 56, 88);
    } else if (archetypeRoll < 0.48) {
      hasBattedAt4 = true;
      hasBattedAt5 = true;
      hasBattedAt6 = true;
      battingAggression = integerBetween(random, 52, 84);
    } else {
      isFinisher = true;
      hasBattedAt5 = true;
      hasBattedAt6 = true;
      hasBattedAt7 = true;
      battingAggression = integerBetween(random, 70, 94);
    }
  } else {
    hasBattedAt7 = currentBatting >= 50;
    hasBattedAt6 = currentBatting >= 54 && random() < 0.35;
    const tailenderStyleRoll = random();
    battingAggression = tailenderStyleRoll < 0.12
      ? integerBetween(random, 35, 49)
      : tailenderStyleRoll < 0.28
        ? integerBetween(random, 71, 85)
        : integerBetween(random, 50, 70);
  }

  // Defensive batting identities remain possible, but are deliberately rare
  // and never assigned to a player generated specifically as a finisher.
  if (!isFinisher && defensiveRandom() < CAREER_POLICY.defensiveBattingProfileChance) {
    battingAggression = integerBetween(defensiveRandom, 40, 49);
  }

  const middleOrderCapable = hasBattedAt3 || hasBattedAt4 || hasBattedAt5;
  return {
    battingAggression,
    isOpener,
    onlyOpensOrBenched: isOpener && !hasBattedAt3 && random() < 0.14,
    isFinisher,
    isCoreBatter: currentBatting >= 76 && middleOrderCapable && !isFinisher,
    hasBattedAt3,
    hasBattedAt4,
    hasBattedAt5,
    hasBattedAt6,
    hasBattedAt7,
    isPartTimeWk: role === "BAT" ? random() < 0.06 : role === "AR" ? random() < 0.035 : false,
  };
}

function generatedCaptaincy(age: number, rating: number, reputation: number, random: () => number): number {
  const ageMaturity = clamp((age - 20) * 1.5, 0, 18);
  const abilityStanding = clamp((rating - 70) * 0.8, 0, 16);
  const variation = integerBetween(random, -8, 8);
  return Math.round(clamp(30 + ageMaturity + abilityStanding + reputation * 1.5 + variation, 25, 90));
}

function generatedBowlingTypeBattingRatings(
  currentBatting: number,
  random: () => number,
): Pick<Player, "paceRating" | "spinRating"> {
  // Matchup ratings are relative to core batting ability: 50 is neutral. A
  // shared level permits broad strength/weakness, while the opposed gap creates
  // pace or spin preferences without imposing a fixed total skill budget.
  const battingLevel = clamp((currentBatting - 70) / 20, -1, 1);
  const sharedMatchup = 3 * battingLevel + normalRandom(random, 0, 5.5);
  const paceSpinDifference = normalRandom(random, 0, 8);
  return {
    paceRating: boundedCompositeRating(
      random,
      50 + sharedMatchup + paceSpinDifference / 2,
      3.5,
      15,
      85,
    ),
    spinRating: boundedCompositeRating(
      random,
      50 + sharedMatchup - paceSpinDifference / 2,
      3.5,
      15,
      85,
    ),
  };
}

function generatedFieldingAndKeepingRatings(
  roleGroup: AuctionRoleGroup,
  age: number,
  isPartTimeWk: boolean,
  fieldingRandom: () => number,
  keepingRandom: () => number,
): Pick<Player, "fieldingRating" | "wicketkeepingRating"> {
  const athleticism = normalRandom(fieldingRandom, 0, 1);
  const fieldingAgeAdjustment = -Math.min(3, 0.75 * Math.max(age - 28, 0));
  const fieldingRating = boundedCompositeRating(
    fieldingRandom,
    60 + fieldingAgeAdjustment + 12 * 0.65 * athleticism,
    12 * Math.sqrt(1 - 0.65 ** 2),
    20,
    95,
  );

  type KeepingBackground = "untrained" | "emergency" | "occasional" | "formerSecondary" | "battingFirst" | "regular" | "specialist";
  let background: KeepingBackground;
  if (roleGroup === "WK") {
    const roll = keepingRandom();
    background = roll < 0.20 ? "battingFirst" : roll < 0.80 ? "regular" : "specialist";
  } else if (isPartTimeWk) {
    const roll = keepingRandom();
    background = roll < 0.55 ? "emergency" : roll < 0.90 ? "occasional" : "formerSecondary";
  } else {
    background = "untrained";
  }
  const keepingParameters: Record<KeepingBackground, {
    mean: number;
    standardDeviation: number;
    minimum: number;
    maximum: number;
  }> = {
    untrained: { mean: 20, standardDeviation: 6, minimum: 5, maximum: 38 },
    emergency: { mean: 40, standardDeviation: 6, minimum: 25, maximum: 55 },
    occasional: { mean: 52, standardDeviation: 7, minimum: 35, maximum: 69 },
    formerSecondary: { mean: 64, standardDeviation: 7, minimum: 45, maximum: 81 },
    battingFirst: { mean: 69, standardDeviation: 7, minimum: 50, maximum: 85 },
    regular: { mean: 77, standardDeviation: 7, minimum: 55, maximum: 93 },
    specialist: { mean: 85, standardDeviation: 5, minimum: 68, maximum: 96 },
  };
  const keeping = keepingParameters[background];
  const wicketkeepingRating = boundedCompositeRating(
    keepingRandom,
    keeping.mean + keeping.standardDeviation * 0.20 * athleticism,
    keeping.standardDeviation * Math.sqrt(1 - 0.20 ** 2),
    keeping.minimum,
    keeping.maximum,
  );
  return { fieldingRating, wicketkeepingRating };
}

function generatedMentalRatings(
  random: () => number,
): Pick<Player, "pressureRating" | "bigMatchRating"> {
  const composure = normalRandom(random, 0, 1);
  const sharedComposure = 12 * 0.65 * composure;
  const specificSpread = 12 * Math.sqrt(1 - 0.65 ** 2);
  return {
    pressureRating: boundedCompositeRating(random, 50 + sharedComposure, specificSpread, 15, 90),
    bigMatchRating: boundedCompositeRating(random, 50 + sharedComposure, specificSpread, 15, 90),
  };
}

// Use the same ability-based prior as unmeasured real players, with a separate
// skill spread so equally able bowlers can have different run-prevention styles.
function generatedEconomyControl(bowlingAbility: number, random: () => number): number {
  return boundedCompositeRating(random, 70 + (bowlingAbility - 82) * 0.65, 9, 1, 99);
}

function generatedConsistencyAndDurability(
  age: number,
  consistencyRandom: () => number,
  injuryRandom: () => number,
): Pick<Player,
  | "stamina" | "battingConsistency"
  | "consistency" | "bowlingConsistency"
  | "injuryProneness"
> {
  const repeatability = normalRandom(consistencyRandom, 0, 1);
  const sharedRepeatability = 13 * 0.45 * repeatability;
  const disciplineSpread = 13 * Math.sqrt(1 - 0.45 ** 2);
  const battingConsistency = boundedCompositeRating(
    consistencyRandom,
    50 + sharedRepeatability,
    disciplineSpread,
    10,
    90,
  );
  const bowlingConsistency = boundedCompositeRating(
    consistencyRandom,
    50 + sharedRepeatability,
    disciplineSpread,
    10,
    90,
  );
  const ageAdjustment = Math.min(3, 0.75 * Math.max(age - 29, 0));
  const injuryProneness = boundedCompositeRating(injuryRandom, 43 + ageAdjustment, 14, 10, 90);
  return {
    stamina: battingConsistency,
    battingConsistency,
    consistency: bowlingConsistency,
    bowlingConsistency,
    injuryProneness,
  };
}

function generatedPhaseRatings(
  profile: Pick<Player,
    | "isOpener" | "isFinisher"
    | "hasBattedAt3" | "hasBattedAt4" | "hasBattedAt5"
  >,
  bowlingStyle: Player["bowlingStyle"],
  battingRandom: () => number,
  bowlingRandom: () => number,
): Pick<Player,
  | "powerplayBatting" | "middleOversBatting" | "deathBatting"
  | "powerplayBowling" | "middleOversBowling" | "deathBowling"
> {
  const centredProfile = (
    priors: number[],
    random: () => number,
    targetPhase: number,
  ): [number, number, number] => {
    const strength = boundedNormalValue(random, 1, 0.12, 0.75, 1.25);
    const raw = priors.map((prior) => prior * strength + normalRandom(random, 0, 2.2));
    const mean = raw.reduce((sum, value) => sum + value, 0) / 3;
    const sharedLevel = boundedNormalValue(random, 0, 7, -12, 15);
    const ratings = raw.map((value) => Math.round(clamp(50 + sharedLevel + value - mean, 15, 95)));
    if (ratings[targetPhase] < 56 + sharedLevel * 0.35) {
      const weakest = ratings.reduce((best, value, index) => value < ratings[best] ? index : best, 0);
      const transfer = Math.min(Math.round(56 + sharedLevel * 0.35) - ratings[targetPhase], ratings[weakest] - 15);
      ratings[targetPhase] += transfer;
      ratings[weakest] -= transfer;
    }
    const weakest = ratings.reduce((best, value, index) => value < ratings[best] ? index : best, 0);
    const spreadShortfall = 8 - (ratings[targetPhase] - ratings[weakest]);
    if (spreadShortfall > 0) ratings[targetPhase] = Math.min(95, ratings[targetPhase] + spreadShortfall);
    return ratings as [number, number, number];
  };

  const middlePositionCount = [profile.hasBattedAt3, profile.hasBattedAt4, profile.hasBattedAt5]
    .filter(Boolean).length;
  const battingArchetypeRoll = battingRandom();
  let battingPrior: number[];
  let battingTarget: number;
  if (profile.isFinisher) {
    if (battingArchetypeRoll < 0.08) { battingPrior = [-18, -8, 32]; battingTarget = 2; }
    else if (battingArchetypeRoll < 0.58) { battingPrior = [-8, 0, 12]; battingTarget = 2; }
    else if (battingArchetypeRoll < 0.88) { battingPrior = [-7, 8, 10]; battingTarget = 2; }
    else { battingPrior = [-5, 12, 8]; battingTarget = 1; }
  } else if (profile.isOpener) {
    if (battingArchetypeRoll < 0.06) { battingPrior = [30, -5, -17]; battingTarget = 0; }
    else if (battingArchetypeRoll < 0.56) { battingPrior = [12, 2, -7]; battingTarget = 0; }
    else if (battingArchetypeRoll < 0.78) { battingPrior = [10, 8, -7]; battingTarget = 0; }
    else if (battingArchetypeRoll < 0.92) { battingPrior = [5, 12, -6]; battingTarget = 1; }
    else { battingPrior = [7, 4, 11]; battingTarget = 2; }
  } else if (middlePositionCount > 0) {
    if (battingArchetypeRoll < 0.58) { battingPrior = [-4, 11, 0]; battingTarget = 1; }
    else if (battingArchetypeRoll < 0.84) { battingPrior = [-6, 9, 10]; battingTarget = 2; }
    else { battingPrior = [7, 10, -5]; battingTarget = 1; }
  } else {
    if (battingArchetypeRoll < 0.75) { battingPrior = [-8, 0, 12]; battingTarget = 2; }
    else { battingPrior = [-5, 10, 8]; battingTarget = 1; }
  }
  const batting = centredProfile(battingPrior, battingRandom, battingTarget);

  let bowlingPrior: number[];
  let bowlingTarget: number;
  const archetypeRoll = bowlingRandom();
  if (bowlingStyle === "Spinner") {
    if (archetypeRoll < 0.08) { bowlingPrior = [-16, 31, -13]; bowlingTarget = 1; }
    else if (archetypeRoll < 0.75) { bowlingPrior = [-5, 11, -4]; bowlingTarget = 1; }
    else if (archetypeRoll < 0.90) { bowlingPrior = [9, 4, -5]; bowlingTarget = 0; }
    else { bowlingPrior = [-1, 4, 9]; bowlingTarget = 2; }
  } else if (bowlingStyle === "Pacer") {
    if (archetypeRoll < 0.05) { bowlingPrior = [31, -15, -7]; bowlingTarget = 0; }
    else if (archetypeRoll < 0.10) { bowlingPrior = [-7, -15, 31]; bowlingTarget = 2; }
    else if (archetypeRoll < 0.45) { bowlingPrior = [11, -5, 1]; bowlingTarget = 0; }
    else if (archetypeRoll < 0.75) { bowlingPrior = [2, -5, 11]; bowlingTarget = 2; }
    else { bowlingPrior = [8, -4, 8]; bowlingTarget = archetypeRoll < 0.875 ? 0 : 2; }
  } else {
    bowlingPrior = [-3, 8, 2]; bowlingTarget = 1;
  }
  const bowling = centredProfile(bowlingPrior, bowlingRandom, bowlingTarget);

  return {
    powerplayBatting: batting[0],
    middleOversBatting: batting[1],
    deathBatting: batting[2],
    powerplayBowling: bowling[0],
    middleOversBowling: bowling[1],
    deathBowling: bowling[2],
  };
}

function chooseGeneratedIdol(
  player: Player,
  existingPlayers: Record<string, Player>,
  seed: string,
  season: number,
): Player["idol"] {
  const random = seededRandom(`${seed}:${season}:${player.id}:idol`);
  // Most generated players have no named idol. This roll is independent of
  // ability generation, so adding relationships cannot change regen talent.
  if (random() >= 0.2) return undefined;
  const roleFamily = (candidate: Player) => candidate.role === "WK-Batsman" ? "keeper"
    : candidate.role === "Pace Bowler" ? "pace"
      : candidate.role === "Spin Bowler" ? "spin"
        : candidate.role === "All-Rounder" ? "allrounder" : "bat";
  const family = roleFamily(player);
  const candidates = Object.values(existingPlayers).filter((candidate) =>
    candidate.id !== player.id
    && roleFamily(candidate) === family
    && (candidate.age ?? 0) >= player.age + 5
    && Math.max(candidate.currentBatting, candidate.currentBowling) >= 80
    && (candidate.reputation ?? 0) >= 7
    && ((candidate.iplStats?.matches ?? 0) >= 25 || (candidate.careerStats?.batting.matches ?? 0) >= 100),
  );
  if (candidates.length === 0) return undefined;
  const weighted = candidates.map((candidate) => ({
    candidate,
    weight: 1
      + Math.max(0, Math.max(candidate.currentBatting, candidate.currentBowling) - 78) * 0.12
      + Math.max(0, (candidate.reputation ?? 0) - 6) * 0.65
      + (candidate.country === player.country ? 1.5 : 0)
      + (candidate.battingStyle === player.battingStyle ? 0.3 : 0)
      + (candidate.bowlingStyle && candidate.bowlingStyle === player.bowlingStyle ? 1.5 : 0)
      + (family === "allrounder" ? Math.max(0, 1.5 - Math.abs((candidate.currentBatting - candidate.currentBowling) - (player.currentBatting - player.currentBowling)) / 18) : 0),
  })).sort((a, b) => a.candidate.id.localeCompare(b.candidate.id));
  const totalWeight = weighted.reduce((sum, item) => sum + item.weight, 0);
  let selection = random() * totalWeight;
  const chosen = weighted.find((item) => (selection -= item.weight) <= 0)?.candidate
    ?? weighted[weighted.length - 1].candidate;
  const rating = 80 + Math.floor(random() * 16);
  return {
    playerId: chosen.id,
    name: chosen.name,
    rating,
    reason: `${player.name} drew inspiration from ${chosen.name}'s ${family === "keeper" ? "wicketkeeping" : family === "bat" ? "batting" : family === "allrounder" ? "all-round game" : "bowling"} before entering the professional game.`,
  };
}

function createGeneratedPlayer(input: {
  index: number;
  season: number;
  seed: string;
  players: Record<string, Player>;
  forceStrong: boolean;
  forceYoung?: boolean;
  targetCurrentRange?: readonly [number, number];
  minimumPotential?: number;
  forcedNationality?: Player["nationality"];
  forcedCountry?: string;
  forcedState?: string;
  forcedName?: string;
  preferredRole?: AuctionRoleGroup;
}): Player {
  const random = seededRandom(`${input.seed}:${input.season}:regen:${input.index}`);
  const currentIndianShare = Object.values(input.players).filter((player) => player.nationality === "Indian").length
    / Math.max(1, Object.keys(input.players).length);
  const exceptionalTeenProdigy = input.targetCurrentRange === undefined
    && random() < CAREER_POLICY.exceptionalTeenProdigyChance;
  // A separate deterministic stream means adding this exceptional roll does
  // not reshuffle every ordinary regen generated from an existing save seed.
  const ultraPotentialRandom = seededRandom(
    `${input.seed}:${input.season}:regen:${input.index}:ultra-potential`,
  );
  const ultraPotential = input.targetCurrentRange === undefined
    && ultraPotentialRandom() < CAREER_POLICY.ultraPotentialChance;
  const mature = exceptionalTeenProdigy || ultraPotential || input.forceYoung
    ? false
    : random() < CAREER_POLICY.establishedEntryChance;
  let ratings: { current: number; potential: number };
  if (exceptionalTeenProdigy) {
    ratings = {
      current: integerBetween(random, 89, 91),
      potential: integerBetween(random, 95, 97),
    };
  } else if (mature) {
    const category = chooseMatureCategory(input.forceStrong, random);
    ratings = matureRatings(category, random);
  } else {
    const category = chooseProspectCategory(input.forceStrong, random);
    ratings = youngRatings(category, random);
  }
  if (ultraPotential) {
    ratings.potential = Math.max(ratings.current, integerBetween(
      ultraPotentialRandom,
      98,
      CAREER_POLICY.maximumPotentialRating,
    ));
  }
  if (input.targetCurrentRange) {
    const [minimumCurrent, maximumCurrent] = input.targetCurrentRange;
    ratings.current = integerBetween(random, minimumCurrent, maximumCurrent);
    ratings.potential = Math.max(ratings.current, ratings.potential);
  }
  if (input.minimumPotential !== undefined) {
    ratings.potential = Math.max(ratings.current, ratings.potential, input.minimumPotential);
  }
  const roleGroup = input.preferredRole ?? chooseRole(input.players, random);
  const role = roleForGeneratedPlayer(roleGroup);
  let skills = generatedSkills(
    roleGroup,
    ratings.current,
    ratings.potential,
    random,
    ultraPotential ? CAREER_POLICY.maximumPotentialRating : 97,
  );
  if (ultraPotential) {
    if (skills.potentialBatting >= skills.potentialBowling) {
      skills = {
        ...skills,
        potentialBatting: ratings.potential,
        potentialBowling: Math.min(ratings.potential, skills.potentialBowling),
      };
    } else {
      skills = {
        ...skills,
        potentialBatting: Math.min(ratings.potential, skills.potentialBatting),
        potentialBowling: ratings.potential,
      };
    }
  }
  let generatedAbility = Math.max(skills.currentBatting, skills.currentBowling);
  const indianProbability = getRegenIndianProbability({
    currentIndianShare,
    currentAbility: generatedAbility,
    potential: Math.max(skills.potentialBatting, skills.potentialBowling),
  });
  const nationality: Player["nationality"] = input.forcedNationality
    ?? (random() < indianProbability ? "Indian" : "Overseas");
  const indianSquadPlayer = nationality === "Indian"
    && !exceptionalTeenProdigy
    && !ultraPotential
    && !mature
    && !input.forceYoung
    && generatedAbility < 80
    && random() < CAREER_POLICY.indianSquadPlayerChance;
  if (indianSquadPlayer) {
    ratings.current = integerBetween(random, 73, 79);
    ratings.potential = integerBetween(random, ratings.current, Math.min(84, ratings.current + 5));
    skills = generatedSkills(roleGroup, ratings.current, ratings.potential, random);
    const currentBatting = Math.min(80, skills.currentBatting);
    const currentBowling = Math.min(80, skills.currentBowling);
    skills = {
      ...skills,
      currentBatting,
      currentBowling,
      potentialBatting: Math.max(currentBatting, Math.min(85, skills.potentialBatting)),
      potentialBowling: Math.max(currentBowling, Math.min(85, skills.potentialBowling)),
    };
    generatedAbility = Math.max(skills.currentBatting, skills.currentBowling);
  }
  const age = exceptionalTeenProdigy
    ? 16
    : indianSquadPlayer
      ? integerBetween(random, 24, 29)
      : nationality === "Overseas" && generatedAbility >= 83
        ? integerBetween(random, 21, 27)
        : mature
          ? integerBetween(random, 26, 32)
          : nationality === "Indian"
            ? clamp(Math.round(normalRandom(random, 20, 1.5)), 16, 25)
            : clamp(Math.round(normalRandom(random, 22, 2)), 17, input.forceYoung ? 25 : 26);
  const normalizedRatings = normalizeGeneratedTalent(age, mature, ratings, random);
  if (normalizedRatings.current !== ratings.current || normalizedRatings.potential !== ratings.potential) {
    ratings = normalizedRatings;
    skills = generatedSkills(roleGroup, ratings.current, ratings.potential, random);
    generatedAbility = Math.max(skills.currentBatting, skills.currentBowling);
  }
  if (nationality === "Indian" && !mature && !indianSquadPlayer && !exceptionalTeenProdigy) {
    skills = addIndianProspectPotential(skills, roleGroup, random);
  }
  skills = constrainGeneratedPotentialForAge(skills, age);
  const reputation = generatedAbility >= 87 ? 9 : generatedAbility >= 84 ? 8 : generatedAbility >= 79 ? 7 : generatedAbility >= 73 ? 6 : 4;
  const battingProfile = generatedBattingProfile(
    roleGroup,
    skills.currentBatting,
    skills.currentBowling,
    random,
    seededRandom(`${input.seed}:${input.season}:regen:${input.index}:defensive-profile`),
  );
  const country = permittedForcedRegenCountry(input.forcedCountry)
    ?? (nationality === "Indian" ? "India" : chooseOverseasCountry(input.players, generatedAbility, random));
  const stateRandom = seededRandom(`${input.seed}:${input.season}:regen:${input.index}:state`);
  const generatedStateAllocation = nationality === "Indian"
    ? (input.forcedState
      ? INDIAN_REGEN_STATE_DISTRIBUTION.find((state) => state.name === input.forcedState)
      : selectIndianRegenState(stateRandom))
    : undefined;
  const generatedState = nationality === "Indian"
    ? input.forcedState ?? generatedStateAllocation?.name
    : undefined;
  // Generated players enter the career before any simulated international appearance.
  const isCapped = false;
  const dateOfBirth = generatedRegenDateOfBirth(
    input.season,
    age,
    seededRandom(`${input.seed}:${input.season}:regen:${input.index}:date-of-birth`),
  );
  const serial = String(input.index + 1).padStart(3, "0");
  const id = `regen-${input.season}-${serial}-${hashSeed(`${input.seed}:${serial}`).toString(36)}`;
  // Use a separate seed so changing the name list never changes player
  // ratings, role, country selection, or any other simulation outcome.
  const generatedName = input.forcedName
    ?? (nationality === "Indian" && generatedStateAllocation
      ? generateIndianStateRegenName(
        generatedStateAllocation.id,
        seededRandom(`${input.seed}:${input.season}:regen:${input.index}:name`),
        Object.values(input.players).map((player) => player.name),
      )
      : generateRegenName(country, seededRandom(`${input.seed}:${input.season}:regen:${input.index}:name`)));
  const name = normalizeRegenName(generatedName);
  const bowlingTypeBattingRatings = generatedBowlingTypeBattingRatings(
    skills.currentBatting,
    seededRandom(`${input.seed}:${input.season}:regen:${input.index}:bowling-type-batting`),
  );
  const fieldingAndKeepingRatings = generatedFieldingAndKeepingRatings(
    roleGroup,
    age,
    Boolean(battingProfile.isPartTimeWk),
    seededRandom(`${input.seed}:${input.season}:regen:${input.index}:fielding-rating`),
    seededRandom(`${input.seed}:${input.season}:regen:${input.index}:wicketkeeping-rating`),
  );
  const mentalRatings = generatedMentalRatings(
    seededRandom(`${input.seed}:${input.season}:regen:${input.index}:mental-ratings`),
  );
  const consistencyAndDurability = generatedConsistencyAndDurability(
    age,
    seededRandom(`${input.seed}:${input.season}:regen:${input.index}:consistency-ratings`),
    seededRandom(`${input.seed}:${input.season}:regen:${input.index}:injury-proneness`),
  );
  // Resolve these in their historical RNG order so adding secondary ratings
  // does not reshuffle the established regen stream.
  const battingStyle: Player["battingStyle"] = random() < 0.3 ? "Left-hand" : "Right-hand";
  const bowlingStyle: Player["bowlingStyle"] = roleGroup === "PACE"
    ? "Pacer"
    : roleGroup === "SPIN"
      ? "Spinner"
      : roleGroup === "AR"
        ? (random() < CAREER_POLICY.paceBowlingAllRounderChance ? "Pacer" : "Spinner")
        : null;
  const bowlingHand: Player["bowlingHand"] = roleGroup === "BAT" || roleGroup === "WK"
    ? null
    : random() < 0.24 ? "Left-hand" : "Right-hand";
  const phaseRatings = generatedPhaseRatings(
    battingProfile,
    bowlingStyle,
    seededRandom(`${input.seed}:${input.season}:regen:${input.index}:batting-phase-ratings`),
    seededRandom(`${input.seed}:${input.season}:regen:${input.index}:bowling-phase-ratings`),
  );
  const captaincy = generatedCaptaincy(age, generatedAbility, reputation, random);
  const player: Player = {
    id,
    name,
    age,
    dateOfBirth,
    nationality,
    country,
    state: generatedState,
    youthPathwayId: generatedState ? `${generatedState}:${Math.floor((input.season - age) / 3)}` : undefined,
    role,
    battingStyle,
    bowlingStyle,
    bowlingHand,
    careerStats: {
      batting: { matches: 0, innings: 0, runs: 0, average: 0, strikeRate: 0, fifties: 0, hundreds: 0 },
      bowling: { matches: 0, wickets: 0, economy: 0, average: 0, bestFigures: "0/0" },
    },
    iplStats: { matches: 0, runs: 0, battingAverage: 0, strikeRate: 0, bowlingInnings: 0, bowlingAverage: 0, wickets: 0 },
    iplHistory: [],
    basePrice: calculateBasePrice(isCapped, nationality, generatedAbility, reputation),
    isCapped,
    internationalDebutSeason: undefined,
    internationalDebutCountry: undefined,
    isRetained: false,
    retainedByTeamId: null,
    currentTeamId: null,
    potential: "Established",
    ...skills,
    reputation,
    captaincy,
    ...battingProfile,
    aggression: battingProfile.battingAggression,
    ...bowlingTypeBattingRatings,
    ...fieldingAndKeepingRatings,
    ...mentalRatings,
    ...consistencyAndDurability,
    ...phaseRatings,
    // Give every regen a latent rating, including batters who later bowl part-time.
    // An independent stream preserves all existing generated attributes.
    bowlingEconomyControl: generatedEconomyControl(
      skills.currentBowling ?? 0,
      seededRandom(`${input.seed}:${input.season}:regen:${input.index}:economy-control`),
    ),
    isWicketkeeper: roleGroup === "WK",
    bowlingUsage: roleGroup === "WK"
      ? "does_not_bowl"
      : roleGroup === "PACE" || roleGroup === "SPIN"
        ? "frontline"
        : roleGroup === "AR"
          ? "regular"
          : "does_not_bowl",
  };
  Object.assign(player, generatedBowlingSubtype(player));
  player.potential = potentialLabel(player);
  player.careerState = {
    ...initializePlayerCareerState(player, input.season),
    origin: "generated",
    generatedSeason: input.season,
    secondaryAttributesGenerationVersion: 1,
    phaseRatingsGenerationVersion: 1,
    idolGenerationVersion: 1,
    lastAgedSeason: input.season,
  };
  player.idol = chooseGeneratedIdol(player, input.players, input.seed, input.season);
  return withRegenDetails(enforceBattingPositionEligibility(player));
}

/**
 * Materialise one member of a future auction intake for a completed scouting
 * assignment. The normal retention-pool preparation recognises the generated
 * season and subtracts this player from the intake it would otherwise create,
 * so scouting reveals talent without creating a second, inflationary pool.
 */
export function createScoutingGeneratedPlayer(input: {
  index: number;
  season: number;
  seed: string;
  players: Record<string, Player>;
  nationality: Player["nationality"];
  country: string;
  state?: string;
  forcedName?: string;
  preferredRole?: AuctionRoleGroup;
  targetCurrentRange?: readonly [number, number];
  minimumPotential?: number;
  forceYoung?: boolean;
}): Player {
  return createGeneratedPlayer({
    index: input.index,
    season: input.season,
    seed: `${input.seed}:scouting-intake`,
    players: input.players,
    forceStrong: false,
    forceYoung: input.forceYoung,
    targetCurrentRange: input.targetCurrentRange,
    minimumPotential: input.minimumPotential,
    forcedNationality: input.nationality,
    forcedCountry: input.country,
    forcedState: input.state,
    forcedName: input.forcedName,
    preferredRole: input.preferredRole,
  });
}

function generatedRating(player: Player): number {
  return Math.max(player.currentBatting ?? 0, player.currentBowling ?? 0);
}

function capGeneratedRating(player: Player, maximumRating: number): Player {
  const cappedCurrent = {
    ...player,
    currentBatting: Math.min(player.currentBatting ?? 0, maximumRating),
    currentBowling: Math.min(player.currentBowling ?? 0, maximumRating),
  };
  const capped = {
    ...cappedCurrent,
    ...constrainGeneratedPotentialForAge(cappedCurrent, player.age),
  };
  return { ...capped, potential: potentialLabel(capped) };
}

function capGeneratedPotential(player: Player, maximumPotential: number): Player {
  const capped = {
    ...player,
    potentialBatting: Math.max(
      player.currentBatting ?? 0,
      Math.min(player.potentialBatting ?? 0, maximumPotential),
    ),
    potentialBowling: Math.max(
      player.currentBowling ?? 0,
      Math.min(player.potentialBowling ?? 0, maximumPotential),
    ),
  };
  return { ...capped, potential: potentialLabel(capped) };
}

function isLikelyRetirementWithin(player: Player, seasonsAhead: number): boolean {
  const horizon = Math.max(1, Math.floor(seasonsAhead));
  const rating = Math.max(player.currentBatting ?? 0, player.currentBowling ?? 0);
  const projectedAge = player.age + horizon;
  if (isMandatoryVeteranRetirement(player, projectedAge)) {
    return true;
  }
  const state = initializePlayerCareerState(player, projectedAge - horizon);
  if (player.currentTeamId) return false;
  if (
    getRawAuctionRating(player) < CAREER_POLICY.auctionEligibilityRating
    && !isYoungDevelopmentPoolPlayer(player)
    && state.belowAuctionStandardSeasons + horizon >= CAREER_POLICY.belowAuctionStandardRetirementSeasons
  ) return true;
  const requiredUnsoldAuctions = requiredUnsoldAuctionsForRetirement(
    { ...player, age: projectedAge },
    rating,
  );
  return requiredUnsoldAuctions !== null
    && state.unsoldAuctionStreak + horizon >= requiredUnsoldAuctions;
}

export interface RegenRetirementForecast {
  nextSeason: number;
  followingSeason: number;
  requiredReserve: number;
}

export function forecastRegenRetirementDemand(
  players: Iterable<Player>,
  season?: number,
): RegenRetirementForecast {
  let nextSeason = 0;
  let followingSeason = 0;
  Array.from(players).forEach((player) => {
    if (isLikelyRetirementWithin(player, 1)) {
      nextSeason += 1;
    } else if (isLikelyRetirementWithin(player, 2)) {
      followingSeason += 1;
    }
  });
  const nextSeasonLimit = season !== undefined && getAuctionTypeForSeason(season) === "mega"
    ? CAREER_POLICY.maximumMegaAuctionDiscretionaryRetirements
    : CAREER_POLICY.maximumMiniAuctionDiscretionaryRetirements;
  const followingSeasonLimit = season !== undefined && getAuctionTypeForSeason(season + 1) === "mega"
    ? CAREER_POLICY.maximumMegaAuctionDiscretionaryRetirements
    : CAREER_POLICY.maximumMiniAuctionDiscretionaryRetirements;
  return {
    nextSeason,
    followingSeason,
    requiredReserve: Math.min(nextSeason, nextSeasonLimit)
      + Math.ceil(Math.min(followingSeason, followingSeasonLimit) / 2),
  };
}

function countCompetitiveEmergingEligiblePlayers(input: {
  players: Iterable<Player>;
  season: number;
  initialSeason: number;
  previousWinnerNames: Iterable<string>;
}): number {
  const previousWinnerNames = Array.from(input.previousWinnerNames);
  return Array.from(input.players).filter((player) => (
    getEmergingPlayerEligibility({
      player,
      season: input.season,
      initialSeason: input.initialSeason,
      previousWinnerNames,
    }).eligible
    && getRawAuctionRating(player) >= CAREER_POLICY.minimumEmergingCandidateAuctionRating
  )).length;
}

function hasAuctionHighPotentialPlayer(
  players: Iterable<Player>,
  teams: Record<string, Team>,
): boolean {
  const contractedPlayerIds = new Set(Object.values(teams).flatMap((team) => team.squad));
  return Array.from(players).some((player) => (
    !contractedPlayerIds.has(player.id)
    && isPlayerAuctionEligible(player)
    && Math.max(player.potentialBatting ?? 0, player.potentialBowling ?? 0)
      >= CAREER_POLICY.minimumAuctionHighPotential
  ));
}

export function prepareRetentionPlayerPool(input: {
  announcementDate?: string;
  players: Record<string, Player>;
  teams: Record<string, Team>;
  season: number;
  seed: string;
  baselineMarketProfile?: AuctionMarketProfile;
  initialSeason?: number;
  preserveContractedPlayers?: boolean;
  previousEmergingWinnerNames?: Iterable<string>;
}): CareerLifecycleResult & { generatedPlayers: Player[]; marketProfile: AuctionMarketProfile } {
  const initialized = initializeCareerPlayers(input.players, input.season - 1);
  const aged = Object.fromEntries(Object.entries(initialized).map(([id, player]) => {
    const state = initializePlayerCareerState(player, input.season - 1);
    if (state.lastAgedSeason === input.season) return [id, player];
    return [id, { ...player, age: player.age + 1, careerState: { ...state, lastAgedSeason: input.season } }];
  }));
  // Preserve the existing hard veteran rule before squad construction. Every
  // discretionary retirement is deferred to the single post-auction pass.
  const openingContracts = new Set(input.preserveContractedPlayers
    ? Object.values(input.teams).flatMap(team => team.squad) : []);
  const mandatoryVeterans = Object.values(aged).flatMap((player) => {
    if (
      isMandatoryVeteranRetirement(player)
      && !openingContracts.has(player.id)
    ) {
      return [{ player, record: retirementRecord(player, input.season, player.age, "natural", input.announcementDate) }];
    }
    return [];
  });
  let result = removePlayers(aged, input.teams, mandatoryVeterans);
  const baseline = input.baselineMarketProfile ?? createAuctionMarketProfile(Object.values(initialized));

  if (Object.keys(result.players).length > CAREER_POLICY.maximumPlayerPool) {
    const excess = Object.keys(result.players).length - CAREER_POLICY.maximumPlayerPool;
    const candidates = Object.values(result.players).filter((player) => !player.isIplRetired).sort((left, right) => {
      const leftState = initializePlayerCareerState(left, input.season - 1);
      const rightState = initializePlayerCareerState(right, input.season - 1);
      const leftPriority = getRawAuctionRating(left) + Math.max(0, getRawAuctionPotential(left) - getRawAuctionRating(left)) * 0.25 - leftState.unsoldAuctionStreak * 2;
      const rightPriority = getRawAuctionRating(right) + Math.max(0, getRawAuctionPotential(right) - getRawAuctionRating(right)) * 0.25 - rightState.unsoldAuctionStreak * 2;
      return leftPriority - rightPriority || right.age - left.age || left.id.localeCompare(right.id);
    }).slice(0, excess);
    const capped = removePlayers(result.players, result.teams, candidates.map((player) => ({
      player,
      record: retirementRecord(player, input.season, player.age, "player-pool-cap", input.announcementDate),
    })));
    result = {
      ...capped,
      retirements: [...result.retirements, ...capped.retirements],
      retiredPlayers: [...result.retiredPlayers, ...capped.retiredPlayers],
    };
  }

  const existingCurrentSeasonPlayers = Object.values(result.players).filter((player) => (
    player.careerState?.origin === "generated"
    && player.careerState.generatedSeason === input.season
  ));
  const existingCurrentSeasonIntake = existingCurrentSeasonPlayers.length;
  const preIntakePoolSize = Math.max(0, Object.keys(result.players).length - existingCurrentSeasonIntake);
  const existingCurrentSeasonIds = new Set(existingCurrentSeasonPlayers.map((player) => player.id));
  const preIntakePlayers = Object.values(result.players).filter((player) => !existingCurrentSeasonIds.has(player.id));
  const preIntakeAuctionEligiblePlayers = preIntakePlayers.filter(isPlayerAuctionEligible);
  const preIntakeAuctionEligiblePoolSize = preIntakeAuctionEligiblePlayers.length;
  const retirementForecast = forecastRegenRetirementDemand(preIntakePlayers, input.season);
  // Grace-period players remain part of the save but cannot fill an auction
  // place. Base the hard floor on usable auction entrants so those players do
  // not crowd out the replacement intake or leave teams short after a mega.
  const hardMinimumNeed = Math.max(0, CAREER_POLICY.minimumPlayerPool - preIntakeAuctionEligiblePoolSize);
  const proactivePoolTarget = CAREER_POLICY.minimumPlayerPool + retirementForecast.requiredReserve;
  const proactiveNeed = Math.max(0, proactivePoolTarget - preIntakeAuctionEligiblePoolSize);
  // Five arrivals preserve a visible yearly pathway. Forecast demand is capped
  // at 30, but restoring the hard 310-player floor is allowed to exceed it.
  const desiredGeneratedCount = Math.min(
    CAREER_POLICY.maximumPlayerPool - preIntakePoolSize,
    Math.max(
      CAREER_POLICY.minimumAnnualGeneratedPlayers,
      hardMinimumNeed,
      Math.min(CAREER_POLICY.maximumAnnualGeneratedPlayers, proactiveNeed),
    ),
  );
  const required = Math.max(0, desiredGeneratedCount - existingCurrentSeasonIntake);
  const generatedPlayers: Player[] = [];
  let expanded = { ...result.players };
  // One standout prospect per intake keeps elite talent scarce. Include any
  // pre-existing players from this season so repeat preparation is safe too.
  let eliteGeneratedCount = Object.values(expanded).filter((player) => (
    player.careerState?.origin === "generated"
    && player.careerState.generatedSeason === input.season
    && generatedRating(player) > 82
  )).length;
  let elitePotentialCount = Object.values(expanded).filter((player) => (
    player.careerState?.origin === "generated"
    && player.careerState.generatedSeason === input.season
    && Math.max(player.potentialBatting ?? 0, player.potentialBowling ?? 0) > 90
    && Math.max(player.potentialBatting ?? 0, player.potentialBowling ?? 0) <= 97
  )).length;
  let highPotentialCount = Object.values(expanded).filter((player) => (
    player.careerState?.origin === "generated"
    && player.careerState.generatedSeason === input.season
    && Math.max(player.potentialBatting ?? 0, player.potentialBowling ?? 0) > 88
    && Math.max(player.potentialBatting ?? 0, player.potentialBowling ?? 0) <= 97
  )).length;
  const highPotentialLimit = Math.max(
    1,
    Math.ceil(desiredGeneratedCount * CAREER_POLICY.standardHighPotentialSharePerIntake),
  );
  let generationIndex = existingCurrentSeasonIntake;
  const generateIntakePlayer = (options: {
    forceYoung?: boolean;
    targetCurrentRange?: readonly [number, number];
    minimumPotential?: number;
  } = {}): Player | null => {
    if (Object.keys(expanded).length >= CAREER_POLICY.maximumPlayerPool) return null;
    let player = createGeneratedPlayer({
      index: generationIndex,
      season: input.season,
      seed: input.seed,
      players: expanded,
      forceStrong: false,
      forceYoung: options.forceYoung,
      targetCurrentRange: options.targetCurrentRange,
      minimumPotential: options.minimumPotential,
    });
    generationIndex += 1;
    if (generatedRating(player) > 82) {
      if (eliteGeneratedCount >= CAREER_POLICY.maximumStandardEliteCurrentPerIntake) {
        player = capGeneratedRating(player, 82);
      }
      else eliteGeneratedCount += 1;
    }
    const generatedPotential = Math.max(player.potentialBatting ?? 0, player.potentialBowling ?? 0);
    const isUltraPotential = generatedPotential > 97;
    if (generatedPotential > 90 && !isUltraPotential) {
      if (elitePotentialCount >= CAREER_POLICY.maximumStandardElitePotentialPerIntake) {
        player = capGeneratedPotential(player, 90);
      }
      else elitePotentialCount += 1;
    }
    if (
      Math.max(player.potentialBatting ?? 0, player.potentialBowling ?? 0) > 88
      && !isUltraPotential
    ) {
      if (highPotentialCount >= highPotentialLimit) player = capGeneratedPotential(player, 88);
      else highPotentialCount += 1;
    }
    expanded[player.id] = player;
    generatedPlayers.push(player);
    return player;
  };

  for (let index = 0; index < required; index += 1) {
    generateIntakePlayer();
  }

  const initialSeason = input.initialSeason ?? input.season;
  const previousEmergingWinnerNames = Array.from(input.previousEmergingWinnerNames ?? []);
  let emergingEligibleCount = countCompetitiveEmergingEligiblePlayers({
    players: Object.values(expanded),
    season: input.season,
    initialSeason,
    previousWinnerNames: previousEmergingWinnerNames,
  });
  while (
    emergingEligibleCount < CAREER_POLICY.minimumEmergingEligiblePlayers
    && Object.keys(expanded).length < CAREER_POLICY.maximumPlayerPool
  ) {
    const player = generateIntakePlayer({
      forceYoung: true,
      targetCurrentRange: [
        CAREER_POLICY.minimumEmergingCandidateAuctionRating,
        CAREER_POLICY.maximumEmergingCandidateCurrentRating,
      ],
    });
    if (!player) break;
    emergingEligibleCount = countCompetitiveEmergingEligiblePlayers({
      players: Object.values(expanded),
      season: input.season,
      initialSeason,
      previousWinnerNames: previousEmergingWinnerNames,
    });
  }

  if (
    !hasAuctionHighPotentialPlayer(Object.values(expanded), result.teams)
    && Object.keys(expanded).length < CAREER_POLICY.maximumPlayerPool
  ) {
    generateIntakePlayer({
      forceYoung: true,
      targetCurrentRange: [67, 78],
      minimumPotential: CAREER_POLICY.minimumAuctionHighPotential,
    });
  }
  // Apply after recruitment to avoid repeatedly filling the emerging-player quota.
  if (input.season === input.initialSeason) {
    for (const player of Object.values(expanded)) {
      if (player.careerState?.origin !== "generated") continue;
      expanded[player.id] = {
        ...player,
        currentBatting: Math.min(71, player.currentBatting),
        currentBowling: Math.min(71, player.currentBowling),
      };
    }
    generatedPlayers.forEach((player, index) => { generatedPlayers[index] = expanded[player.id]; });
  }
  expanded = applyAuctionMarketRatings(expanded, baseline, input.season === input.initialSeason);
  if (Object.keys(expanded).length > CAREER_POLICY.maximumPlayerPool) {
    const generatedIds = new Set(generatedPlayers.map((player) => player.id));
    const excess = Object.keys(expanded).length - CAREER_POLICY.maximumPlayerPool;
    const trimCandidates = Object.values(expanded)
      .filter((player) => !generatedIds.has(player.id))
      .sort((left, right) => (
        getRawAuctionRating(left) - getRawAuctionRating(right)
        || right.age - left.age
        || left.id.localeCompare(right.id)
      ))
      .slice(0, excess)
      .map((player) => ({
        player,
        record: retirementRecord(player, input.season, player.age, "player-pool-cap", input.announcementDate),
      }));
    const trimmed = removePlayers(expanded, result.teams, trimCandidates);
    expanded = trimmed.players;
    return {
      ...result,
      players: expanded,
      teams: trimmed.teams,
      retirements: [...result.retirements, ...trimmed.retirements],
      retiredPlayers: [...result.retiredPlayers, ...trimmed.retiredPlayers],
      generatedPlayers,
      marketProfile: baseline,
    };
  }
  return { ...result, players: expanded, generatedPlayers, marketProfile: baseline };
}

export function isHistoricallyImportantRetiree(player: Player, referencedPlayerIds: Set<string> = new Set()): boolean {
  const rating = Math.max(player.currentBatting ?? 0, player.currentBowling ?? 0);
  return referencedPlayerIds.has(player.id)
    || rating >= 80
    || (player.iplStats?.matches ?? 0) >= 50
    || (player.iplStats?.runs ?? 0) >= 1_000
    || (player.iplStats?.wickets ?? 0) >= 50;
}

export function createHistoricalPlayerSnapshot(
  player: Player,
  record: CareerRetirementRecord,
): HistoricalPlayerSnapshot {
  return {
    faceRecipe: player.faceRecipe === undefined ? player.careerState?.faceRecipe : player.faceRecipe ?? undefined,
    id: player.id,
    name: player.name,
    role: player.role,
    nationality: player.nationality,
    country: player.country,
    state: player.state,
    dateOfBirth: player.dateOfBirth,
    battingStyle: player.battingStyle,
    bowlingStyle: player.bowlingStyle,
    bowlingHand: player.bowlingHand,
    bowlingUsage: player.bowlingUsage,
    isCapped: player.isCapped,
    internationalDebutSeason: player.internationalDebutSeason,
    internationalDebutCountry: player.internationalDebutCountry,
    internationalDebutDate: player.internationalDebutDate,
    currentBatting: player.currentBatting,
    potentialBatting: player.potentialBatting,
    currentBowling: player.currentBowling,
    potentialBowling: player.potentialBowling,
    isOpener: player.isOpener,
    hasBattedAt3: player.hasBattedAt3,
    hasBattedAt4: player.hasBattedAt4,
    hasBattedAt5: player.hasBattedAt5,
    hasBattedAt6: player.hasBattedAt6,
    hasBattedAt7: player.hasBattedAt7,
    isFinisher: player.isFinisher,
    isWicketkeeper: player.isWicketkeeper,
    reputation: player.reputation,
    captaincy: player.captaincy,
    retirementAge: record.age,
    retirementSeason: record.season,
    finalRating: record.rating,
    careerStats: player.careerStats,
    iplStats: player.iplStats,
    t20iStats: player.t20iStats,
    iplHistory: player.iplHistory,
    iplTitleSeasons: player.iplTitleSeasons ? [...player.iplTitleSeasons] : undefined,
    iplRunnerUpSeasons: player.iplRunnerUpSeasons ? [...player.iplRunnerUpSeasons] : undefined,
    iplOrangeCapSeasons: player.iplOrangeCapSeasons ? [...player.iplOrangeCapSeasons] : undefined,
    iplPurpleCapSeasons: player.iplPurpleCapSeasons ? [...player.iplPurpleCapSeasons] : undefined,
    iplMvpSeasons: player.iplMvpSeasons ? [...player.iplMvpSeasons] : undefined,
    iplEmergingPlayerSeasons: player.iplEmergingPlayerSeasons ? [...player.iplEmergingPlayerSeasons] : undefined,
  };
}
