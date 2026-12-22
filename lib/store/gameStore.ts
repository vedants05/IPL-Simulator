"use client";
import { buildBoards, readyForAuction, type ReleaseRecord } from "@/lib/logic/auctionRecruitment";
import { applyOpeningAbility, correctOpeningPotential } from "@/lib/data/openingRatings";
import { IPL_AVAILABILITY, isIplAuctionWithdrawn, iplAvailabilityWindow, isOffseasonInjuryCheckDate, type AvailabilityPeriod } from "@/lib/logic/matchAvailability";
import { generateSeasonAvailability, reviewSeasonAvailability } from "@/lib/logic/seasonAvailabilityReview";
import { internationalProgrammePreview, type InternationalCareerState } from "@/lib/logic/international";
import { type PitchPreparationPlan, type PitchPreparations } from "@/lib/logic/pitchPreparation";
import { staffRolesAreCompatible } from "@/lib/logic/staffRoleRules";
import { create } from "zustand";
import { mergeT20IRetirement } from '@/lib/logic/internationalRetirements';
import { applyOpeningIplRetirements } from '@/lib/logic/iplRetirement';
import { hasEditorAccess, refreshEditorAccess } from "@/lib/store/editorAccessStore";
import { normalizeEditorUsage, recordEditorUsage } from "@/lib/logic/editorUsage";
import { copyFaceRecipe, isFaceRecipe, type FaceRecipe } from "@/lib/logic/regenFace";
import { persist } from "zustand/middleware";
import { gameStatePersistStorage } from "@/lib/storage/gameStateStorage";
import { chargeStaffTransfer, loadBusiness, saveBusiness, serviceEffects } from "@/lib/logic/commercial/engine";
import { v4 as uuidv4 } from "uuid";
import {
  GameState,
  Player,
  Team,
  AuctionState,
  AuctionSet,
  SkipSetSummary,
  SkipSetResultItem,
  BidEntry,
  AuctionTargetPriority,
  AuctionType,
  TradeOffer,
  TradeRecord,
} from "@/lib/types";
import { registerAuctionPlayers } from "@/lib/logic/playerBasePrice";
import { auctionDraw, auctionSeed } from "@/lib/logic/auctionRandom";
import { fetchPlayersFromSupabase, fetchRosterUpdate } from "@/lib/supabase/fetchPlayers";
import { buildOpeningTradeRecords } from "@/lib/data/openingTrades";
import { recoverHistoricalTrades } from "@/lib/logic/playerHistory";
import { OPENING_RETENTIONS } from "@/lib/data/openingRetentionLists";
import { isRemovedPlayingProfile, REMOVED_PLAYING_PROFILE_IDS } from "@/lib/data/removedPlayingProfiles";
import { correctIplCareerStats } from "@/lib/data/iplCareerCorrections";
import { correctBenStokesIplHistory } from "@/lib/logic/playerHistory";
import { fetchTeamsFromSupabase } from "@/lib/supabase/fetchTeams";
import { correctNumberSevenBattingPosition, correctNarineBattingPosition, correctWillJacksOpeningRole, enforceBattingPositionEligibility } from "@/lib/logic/playerBattingPositions";
import { addInjuryDays, createPlayerInjury, INJURY_CATALOGUE, normalizeShoulderInjury } from "@/lib/logic/injuries";
import { calculateStaffRoleRatings, isStaffRatingRole, type StaffRatingAttributes } from "@/lib/logic/staffRatings";
import { loadStaffDirectory } from "@/lib/logic/staffDirectoryClient";
import type { ClubFigureProgression, ClubFigureTier, ClubFigureTierOverrides } from "@/lib/data/clubFigures";
import { getClubLegendTradeLocks } from "@/lib/data/clubFigures";
import { processClubFigureSeason } from "@/lib/logic/clubFigureProgression";
import { applyCareerRelationshipEvent, documentedRelationships, emptyCareerRelationshipState, progressCareerRelationships, relationshipId, restoreDomesticRelationshipRatings, restoreFranchiseRelationshipRatings, type CareerRelationshipState, type RelationshipEvent, type RelationshipMatch } from "@/lib/logic/careerRelationships";
import { createMinorRecordArchive, type MinorRecord, type MinorRecordArchive } from "@/lib/data/minorRecords";
import { applyOffseasonStatsToCareer, generateOffseasonStats, offseasonPeriodKey, type OffseasonStatsPeriod } from "@/lib/logic/offseasonStats";
import type { LeagueHistorySeason } from "@/lib/data/leagueHistory";
import { HISTORICAL_LEAGUE_HISTORY } from "@/lib/data/leagueHistory";
import {
  OTHER_LEAGUE_RECORDS,
  RETIRED_MAJOR_RECORDS,
  qualifiesForBattingAverageRecord,
  type OtherLeagueRecord,
} from "@/lib/data/leagueRecords";
import {
  createDefaultHomeBoundaryDimensions,
  createDefaultHomePitchSelections,
  getHomeStadium,
  isPitchRegisteredForTeam,
  normalizeHomeBoundaryDimensions,
  normalizeHomePitchSelections,
  type BoundaryDimensions,
  type HomeBoundaryDimensions,
  type HomePitchSelections,
  type IplTeamId,
} from "@/lib/data/pitchCurator";
import { getSeasonAccessStorageKey } from "@/lib/config/featureFlags";
import { legacyCareerSnapshotStorageKey } from "@/lib/logic/careerSnapshotStorage";
import { addDaysToDateKey } from "@/lib/logic/careerCalendar";
import {
  deriveCustomPitch,
  isCustomCuratorPitch,
  MAX_PITCHES_PER_STADIUM,
  PITCH_DESTRUCTION_DAYS,
  type CustomCuratorPitch,
  type PitchProject,
  type PitchSliderSettings,
  type PitchSoil,
} from "@/lib/logic/pitchCreator";
import {
  calculateOutfieldPreparationTiming,
  createDefaultHomeOutfieldSettings,
  normalizeBoundaryPreset,
  normalizeHomeOutfieldSettings,
  normalizeOutfieldPreparationProject,
  normalizeOutfieldSettings,
  type BoundaryPreset,
  type HomeOutfieldSettings,
  type OutfieldPreparationProject,
  type OutfieldSettings,
} from "@/lib/logic/stadiumManagement";
import {
  getPlayerSeasonHistory,
  mergePlayerIplHistory,
  upsertPlayerContractHistory,
  upsertPlayerIplHistory,
  wasPlayerAcquiredViaRtm,
} from "@/lib/logic/playerHistory";
import {
  buildAuctionSets,
  getNextBidAmount,
  roundDownToLegalBid,
  canTeamBidOnPlayer,
  canTeamAffordBid,
  getTotalPurseLakhs,
  getMaxAuctionTargets,
  calculateTotalRetentionCost,
  getPlayerRetentionCost,
  getMaxCappedRetentions,
  getMaxUncappedRetentions,
  getMaxTotalRetentions,
  findRTMEligibleTeam,
} from "@/lib/logic/auctionRules";
import {
  DEFAULT_WORLD_RULES,
  getRtmCardsForRetentions,
  normalizeWorldRules,
  setActiveWorldRules,
  worldRules,
  type WorldRules,
} from "@/lib/logic/worldRules";
import {
  buildInitialTeamPurses,
  processBid,
  canAIBidAtAmount,
  pickBiddingTeam,
  nextAIBidDelay,
  resetLotCache,
  resetAuctionQuirks,
  getCachedValuation,
  decideAIRetentions,
  AuctionContext,
  getLotValuation,
  ratingOf,
  isKeeper,
  computePlayerFit,
  getSquadComp,
  getQuirks,
  isPriorityAuctionSale,
  youngProspectAuctionStrength,
} from "@/lib/logic/auctionEngine";
import {
  applyMatchToIplCareerStats,
  applyMatchToT20CareerStats,
  type IplCareerMatchUpdate,
} from "@/lib/logic/iplCareerStats";
import {
  processBackgroundInjuries as resolveBackgroundInjuries,
  processMatchInjuries as resolveMatchInjuries,
  reconcileInjuryRecoveries,
  calculateInjuryAbsenceShares,
  type InjuryProcessingResult,
  type InjurySystemState,
  type MatchInjuryParticipant,
  type PlayerInjury,
  type InjurySystemModifiers,
} from "@/lib/logic/injuries";
import {
  getMaxInjuryReplacementsPerTeam,
  eligibleInjuryReplacementCandidates,
  getInjuryReplacementPoolIds,
  injuryQualifiesForReplacement,
  recoverInjuryReplacementRecords,
  replacementForInjury,
  scoreInjuryReplacementCandidate,
  teamReplacementCount,
  type InjuryReplacementRecord,
} from "@/lib/logic/injuryReplacements";
import {
  calculateTeamTradeValue,
  requestedTradeValue,
  getRequestedTradePremium,
  calculateTradePackageValue,
  getTeamTradeWillingness,
  isTradeBalanced,
  isAITradeDay,
  getTradeWindowDates,
  getTradeNegotiationCloseDate,
  isTradeWindowOpen,
  getTradeSalaryBand,
  isLegalTradeSalary,
  getMiniTradeOverdraftLakhs,
  tradeRecordForOffer,
} from "@/lib/logic/tradeEngine";
import { getTradeablePlayers } from "@/lib/logic/tradeAvailability";
import { reviewCaptain, captaincySuccessor } from "@/lib/logic/captaincyReview";
import { mergeDeveloperActivity, staffReviewActivities, internationalRetirementActivities, restoreInternationalActivityName, type DeveloperActivity } from "@/lib/logic/developerActivity";
import {
  createHistoricalPlayerSnapshot,
  initializeCareerPlayers,
  withDevelopmentProfile,
  normalizeCareerSeasonPerformance,
  normalizeRegenName,
  prepareRetentionPlayerPool,
  processPostAuctionCareer,
  processPostSeasonCareer,
  type CareerLifecycleResult,
  type CareerRetirementRecord,
  type CareerReputationAchievements,
  type HistoricalPlayerSnapshot,
} from "@/lib/logic/careerLifecycle";
import {
  createScoutingAssignment,
  createDeepScoutingAssignment,
  getScoutingRegion,
  reconcileCompletedScoutingAssignments,
  type ScoutingAssignment,
  type ScoutingAssignmentKind,
  type ScoutingMarket,
  type ScoutingNetwork,
  type ScoutingReport,
} from "@/lib/logic/scoutingAssignments";
import {
  getMiniAuctionPurseLakhs,
  getMiniRetentionDeduction,
  getOfficialMiniAuctionKeeps,
  hasOfficialOpeningRetentions,
  calculateMiniAuctionKeptSalary,
  enforceMiniAuctionRetentionLimits,
  getMiniAuctionContractPrice,
  repairMiniAuctionRetentionState,
  selectAIMiniAuctionKeeps,
  reviewAIMiniAuctionRetentions,
  validateMiniAuctionRetentions,
} from "@/lib/logic/miniAuctionRetention";
import { getAuctionTypeForSeason } from "@/lib/logic/auctionCycle";
import {
  domesticBattingNeeds, domesticBattingPriority, isIndianSpecialistBatter, isFullTimeKeeper,
  applyAuctionMarketRatings,
  getAuctionBowlingRating,
  createAuctionMarketProfile,
  getAuctionRating,
  getRawAuctionRating,
  isPlayerAuctionEligible,
  normalizeAuctionMarketProfile,
  type AuctionMarketProfile,
} from "@/lib/logic/auctionMarket";
import { rankEmergingPlayerCandidates } from "@/lib/logic/seasonAwards";
import { processAIStaffMarket } from "@/lib/logic/aiStaffMarket";
import { reconcileAIMidseasonRecruitment } from "@/lib/logic/aiStaffRecruitment";
import { processStaffSeasonPerformanceReview } from "@/lib/logic/staffPerformanceReview";
import { processAnnualStaffDevelopment } from "@/lib/logic/staffDevelopment";
import { convertRetiredPlayersToStaff } from "@/lib/logic/playerToStaffConversion";
import {
  emptyCareerStaffState,
  appointCareerStaff,
  initializeCareerStaffState,
  normalizeCareerStaffState,
  reconcileNationalStaffEligibility,
  enforceHeadCoachSecondaryRoles,
  poachCareerStaff,
  releaseCareerStaff,
  renewCareerStaffContract,
  synchronizeCareerStaffProfiles,
  recalculateStaffFinances,
  MAX_STAFF_CONTRACT_ROLES,
  type CareerStaffContract,
  type CareerStaffState,
  type StaffDepartureReason,
  type StaffDirectoryMember,
  type StaffStartingAssignment,
} from "@/lib/logic/staffContracts";

export const INITIAL_ACTIVE_SEASON = 2027;
const OPENING_CAPTAINS: Record<string, string> = {
  CSK: "ruturaj-gaikwad",
  DC: "kl-rahul",
  GT: "shubman-gill",
  LSG: "nicholas-pooran",
  MI: "rohit-sharma",
  PBKS: "shreyas-iyer",
  RR: "riyan-parag",
  RCB: "rajat-patidar",
  SRH: "pat-cummins",
};

export function getSeasonDates(activeSeason: number) {
  const offseasonYear = activeSeason - 1;
  if (activeSeason === INITIAL_ACTIVE_SEASON) {
    return {
      retentionDate: `${offseasonYear}-11-18`,
      auctionDate: `${offseasonYear}-12-16`
    };
  }
  
  // Pseudo-random day between 10 and 20 for November
  const seed1 = Math.abs(Math.sin(offseasonYear * 1000));
  const retentionDay = 10 + Math.floor(seed1 * 11); // 10 to 20
  
  // Pseudo-random day between 10 and 28 for December
  const seed2 = Math.abs(Math.sin(offseasonYear * 2000));
  let auctionDay = 10 + Math.floor(seed2 * 19); // 10 to 28
  if (auctionDay === 25) {
    auctionDay = 24; // Never on the 25th
  }
  
  const pad = (n: number) => String(n).padStart(2, "0");
  return {
    retentionDate: `${offseasonYear}-11-${pad(retentionDay)}`,
    auctionDate: `${offseasonYear}-12-${pad(auctionDay)}`
  };
}

export function getActiveSeasonYear(): string {
  const state = useGameStore.getState();
  return String(state.auction?.season ?? state.currentSeason);
}

// ---------------------------------------------------------------------------
// Store actions interface
// ---------------------------------------------------------------------------
interface GameStateAdditions {
  /** Permanent history for this career, independent of the browser's editor unlock. */
  editorUsed: boolean;
  editorFirstUsedAt: string | null;
  isPaused: boolean;
  speed: number;
  skipSetSummary: SkipSetSummary | null;
  auctionTargets: Record<string, number>;
  auctionTargetPriorities: Record<string, AuctionTargetPriority>;
  /** User scouting/auction shortlist. Unlike season UI state, this persists across seasons. */
  playerShortlist: string[];
  /** Manual player edits for this save, re-applied whenever the roster is rebuilt from the database. */
  playerOverrides: Record<string, Partial<Player>>;
  /** Attribute values pinned per player; re-applied on every state update so development never moves them. */
  frozenPlayerAttributes: Record<string, Partial<Player>>;
  /** Manual staff edits for this save, re-applied after every directory sync. */
  staffOverrides: Record<string, Partial<CareerStaffContract>>;
  /** Frozen staff values keyed by field, or "attr:<coaching attribute>"; pinned on every state update. */
  frozenStaffAttributes: Record<string, Record<string, number>>;
  /** Save-wide league rules (purses, retention limits, squad caps). */
  worldRules: WorldRules;
  acceleratedPlanningState: 'nominating' | 'results' | null;
  userAcceleratedTargets: string[];
  aiAcceleratedTargets: Record<string, string[]>;
  aiAcceleratedBackups: Record<string, string[]>;
  clubFigureTierOverrides: ClubFigureTierOverrides;
  clubFigureProgression: ClubFigureProgression;
  offseasonStats: OffseasonStatsPeriod | null;
  careerT20ProcessedOffseasonKeys: string[];
  simulatedLeagueHistory: LeagueHistorySeason[];
  lastRolledOverSeason: number | null;
  careerSeasonArchives: Array<{
    season: number;
    fixtures: unknown[];
    timelineFixtures?: unknown[];
    standings: unknown[];
    playerStats: Record<string, unknown>;
    playerMatchLogs?: Record<string, unknown[]>;
    minorRecordAuctionSales?: Array<{ playerId: string; teamId: string; price: number }>;
    leagueRecords?: OtherLeagueRecord[];
  }>;
  careerRelationships: CareerRelationshipState;
  minorRecordArchive: MinorRecordArchive | null;
  careerIplProcessedMatchKeys: string[];
  careerT20ProcessedMatchKeys: string[];
  careerIplTrackingSeason: number | null;
  careerFastForwardTargetDate: string | null;
  homePitchSelections: HomePitchSelections;
  homeBoundaryDimensions: HomeBoundaryDimensions;
  boundaryPresetsByTeam: Partial<Record<IplTeamId, BoundaryPreset[]>>;
  homeOutfieldSettings: HomeOutfieldSettings;
  outfieldProjectsByTeam: Partial<Record<IplTeamId, OutfieldPreparationProject>>;
  customPitchesByTeam: Partial<Record<IplTeamId, CustomCuratorPitch[]>>;
  pitchProjectsByTeam: Partial<Record<IplTeamId, PitchProject>>;
  pitchPreparations: PitchPreparations;
  activeInjuries: Record<string, PlayerInjury>;
  injuryHistory: PlayerInjury[];
  processedInjuryMatchIds: string[];
  processedInjuryDateKeys: string[];
  injuryReplacementRecords: InjuryReplacementRecord[];
  tradeRecords: TradeRecord[];
  tradeNegotiations?: Array<{ offer: TradeRecord; closesOn: string; status: "pending" | "completed" | "collapsed"; resolvedOn?: string }>;
  tradeOffers: TradeOffer[];
  tradeNegotiationCooldowns: Record<string, string>;
  clubTradeLabels: Record<string, Record<string, "untradeable" | "trade_block">>;
  developerActivity: DeveloperActivity[];
  availabilityPeriods: readonly AvailabilityPeriod[];
  reviewedAvailabilitySeason: number;
  refreshSeasonAvailability: (international?: InternationalCareerState | null) => void;
  processedAITradeDateKeys: string[];
  auctionMarketProfile: AuctionMarketProfile | null;
  retiredPlayerSnapshots: Record<string, HistoricalPlayerSnapshot>;
  lastCareerPostseasonSeason: number | null;
  lastCareerAgedSeason: number | null;
  lastCareerAuctionProcessedSeason: number | null;
  pendingRetirementIntake: number;
  lastCareerRetirements: CareerRetirementRecord[];
  careerRetirementHistory: CareerRetirementRecord[];
  lastCareerGeneratedPlayerIds: string[];
  scoutingAssignments: ScoutingAssignment[];
  scoutingReports: ScoutingReport[];
  scoutingNetworks: Record<string, ScoutingNetwork>;
  careerStaff: CareerStaffState;
  delegateStaffToCeo: boolean;
}

function leagueHistoryResultFingerprint(record: LeagueHistorySeason): string {
  return JSON.stringify({
    championTeamId: record.championTeamId,
    runnerUpTeamId: record.runnerUpTeamId,
    orangeCap: record.orangeCap,
    purpleCap: record.purpleCap,
    mvp: record.mvp,
    standings: record.standings,
  });
}

/**
 * Repairs saves written by the old rollover race. That race could relabel the
 * just-completed season as the following year while its fixtures were still
 * mounted. Emerging Player is deliberately excluded from the fingerprint:
 * its prior-winner rule is why that one field differed on the corrupt copy.
 */
function removeRelabelledLeagueHistoryCopies(records: LeagueHistorySeason[]): {
  records: LeagueHistorySeason[];
  removedSeasons: Set<number>;
} {
  const ordered = [...records].sort((left, right) => left.season - right.season);
  const kept: LeagueHistorySeason[] = [];
  const removedSeasons = new Set<number>();
  for (const record of ordered) {
    const previous = kept[kept.length - 1];
    if (
      previous
      && record.season === previous.season + 1
      && leagueHistoryResultFingerprint(record) === leagueHistoryResultFingerprint(previous)
    ) {
      removedSeasons.add(record.season);
      continue;
    }
    kept.push(record);
  }
  return { records: kept.sort((left, right) => right.season - left.season), removedSeasons };
}

function archivedFixtureSeason(archive: { fixtures: unknown[] }): number | null {
  for (const fixture of archive.fixtures) {
    if (!fixture || typeof fixture !== "object") continue;
    const candidate = fixture as { stage?: unknown; date?: unknown };
    if (candidate.stage !== "final" || typeof candidate.date !== "string") continue;
    const year = Number(candidate.date.slice(0, 4));
    if (Number.isInteger(year) && year >= INITIAL_ACTIVE_SEASON) return year;
  }
  return null;
}

interface GameActions {
  initNewGame: (userTeamId: string) => Promise<void>;
  rosterRevision?: { saveId: string; etag: string };
  playerMigrationVersion?: number;
  refreshPlayersFromSupabase: (background?: boolean) => Promise<void>;
  refreshFloaterEligibility: () => Promise<void>;
  retainPlayer: (playerId: string) => void;
  releaseRetention: (playerId: string) => void;
  confirmRetentions: () => void;
  autoRetainPlayers: () => void;
  startAuction: () => void;
  placeBid: (teamId: string, amount: number) => void;
  passBid: () => void;
  // RTM actions — user as original team (offer phase)
  exerciseRtm: () => void;
  declineRtm: () => void;
  // RTM actions — user as winner team (winner_counter phase)
  raiseCounter: (amount: number) => void;
  passCounter: () => void;
  // RTM actions — user as original team (original_match phase)
  matchCounter: () => void;
  foldToCounter: () => void;
  tickTimer: () => void;
  tickRTMTimer: () => void;
  dismissSoldFlash: () => void;
  resetGame: () => void;
  setPaused: (paused: boolean) => void;
  togglePaused: () => void;
  setUserTeam: (teamId: string) => void;
  increaseSpeed: () => void;
  decreaseSpeed: () => void;
  skipCurrentSet: () => void;
  skipAllAuction: () => Promise<void>;
  skipToAcceleratedAuction: (preserveUserPurse?: boolean) => void;
  dismissSkipSetSummary: () => void;
  setAuctionTarget: (playerId: string, maxBidLakhs: number, priority?: AuctionTargetPriority) => void;
  removeAuctionTarget: (playerId: string) => void;
  setPlayerShortlist: (playerIds: string[]) => void;
  setPlayerPortrait: (playerId: string, faceRecipe: FaceRecipe | null) => void;
  applyPlayerEdit: (playerId: string, patch: Partial<Player>, frozenKeys?: Array<keyof Player>) => void;
  resetPlayerToDatabase: (playerId: string) => Promise<"reset" | "not-in-database" | "unavailable">;
  setPlayerInjury: (playerId: string, injury: { conditionId: string; daysOut: number } | null) => void;
  setPlayerContractPrice: (playerId: string, priceLakhs: number) => void;
  transferPlayer: (playerId: string, toTeamId: string | null, salaryLakhs?: number) => boolean;
  confirmUserAcceleratedTargets: (targets: string[]) => void;
  startAcceleratedAuctionFromPlanning: () => void;
  setClubFigureTierOverride: (figureId: string, tier: ClubFigureTier) => void;
  recordSimulatedLeagueSeason: (season: LeagueHistorySeason) => void;
  recordIplMatchStats: (updates: IplCareerMatchUpdate[]) => number;
  beginNextSeasonRetention: (
    captainIdsByTeam?: Record<string, string | null | undefined>,
    viceCaptainIdsByTeam?: Record<string, string | null | undefined>,
    auctionType?: AuctionType,
    onStage?: (stage: string) => void,
    previousInternational?: InternationalCareerState | null,
  ) => Promise<boolean>;
  archiveCareerSeason: (archive: {
    developmentContext?: import("@/lib/logic/developmentContext").DevelopmentContext;
    season: number;
    fixtures: unknown[];
    timelineFixtures?: unknown[];
    standings: unknown[];
    playerStats: Record<string, unknown>;
    playerMatchLogs?: Record<string, unknown[]>;
    minorRecordAuctionSales?: Array<{ playerId: string; teamId: string; price: number }>;
    relationshipMatches?: RelationshipMatch[];
    captainIdsByTeam?: Record<string, string | null>;
    leagueRecords?: OtherLeagueRecord[];
    reputationAchievements?: CareerReputationAchievements;
  }, onStage?: (stage: string) => void) => Promise<void>;
  recordRelationshipEvent: (event: RelationshipEvent) => void;
  saveMinorRecordArchive: (season: number, records: MinorRecord[]) => void;
  setCareerFastForwardTarget: (targetDate: string | null) => void;
  completeOffseasonAutomatically: () => Promise<boolean>;
  setHomePitchSelection: (teamId: string, pitchId: string) => void;
  prepareHomePitch: (teamId: string, pitchId: string, plan: PitchPreparationPlan, date: string, matchDate?: string) => boolean;
  setHomeBoundaryDimensions: (
    teamId: string,
    dimensions: Partial<BoundaryDimensions>,
  ) => void;
  saveBoundaryPreset: (
    teamId: string,
    name: string,
    dimensions: BoundaryDimensions,
  ) => string | null;
  applyBoundaryPreset: (teamId: string, presetId: string) => boolean;
  deleteBoundaryPreset: (teamId: string, presetId: string) => boolean;
  startOutfieldPreparation: (teamId: string, target: OutfieldSettings) => boolean;
  reconcileOutfieldProjects: () => void;
  startPitchCreation: (
    teamId: string,
    soil: PitchSoil,
    sliders: PitchSliderSettings,
  ) => boolean;
  startPitchDestruction: (teamId: string, pitchId: string) => boolean;
  reconcilePitchProjects: () => void;
  processMatchInjuries: (input: {
    matchId: string;
    date: string;
    season: number;
    seed: string;
    teamIds: [string, string];
    participants: MatchInjuryParticipant[];
    modifiers?: InjurySystemModifiers;
    modifiersByTeam?: Record<string, InjurySystemModifiers>;
  }) => InjuryProcessingResult;
  processBackgroundInjuries: (input: {
    date: string;
    season: number;
    seed: string;
    generationEnabled: boolean;
    offseason?: boolean;
    preseason?: boolean;
    preseasonStartDate?: string;
    firstFixtureDate?: string;
    seasonFinalDate?: string;
    modifiersByTeam?: Record<string, InjurySystemModifiers>;
  }) => InjuryProcessingResult;
  reconcileInjuries: (date: string) => PlayerInjury[];
  signInjuryReplacement: (input: {
    injuryId: string;
    replacementPlayerId: string;
    date: string;
    seasonFinalDate?: string;
    teamFinalLeagueDate?: string;
  }) => boolean;
  processAIInjuryReplacements: (input: {
    date: string;
    seasonFinalDate?: string;
    teamFinalLeagueDates: Record<string, string | undefined>;
  }) => InjuryReplacementRecord[];
  processCompletedAuctionCareer: () => CareerRetirementRecord[];
  executeTrade: (input: {
    proposerTeamId: string;
    recipientTeamId: string;
    offeredPlayerIds: string[];
    requestedPlayerIds: string[];
    salaries: Record<string, number>;
    date: string;
    finalDate?: string;
    auctionType?: AuctionType;
    explanation?: string;
    validateOnly?: boolean;
    stageNegotiation?: boolean;
  }) => boolean;
  setTradeNegotiationCooldown: (teamId: string, recoversOn: string | null) => void;
  setClubTradeLabel: (teamId: string, playerId: string, label: "untradeable" | "trade_block" | null) => void;
  processAITrades: (input: { date: string; finalDate?: string; standingsTeamIds: string[] }) => TradeRecord[];
  startScoutingAssignment: (input: {
    market: ScoutingMarket;
    regionId: string;
    kind: ScoutingAssignmentKind;
  }) => { ok: boolean; message: string };
  cancelScoutingAssignment: (assignmentId: string) => { ok: boolean; message: string };
  startDeepScoutingAssignment: (reportId: string) => { ok: boolean; message: string };
  reconcileScoutingAssignments: (date?: string) => number;
  reconcileAIStaffRecruitment: (date?: string) => { searchesStarted: number; appointments: number; retries: number };
  setDelegateStaffToCeo: (delegated: boolean) => void;
  setWorldRules: (patch: Partial<WorldRules>) => void;
  resetWorldRules: () => void;
  setTeamFinances: (teamId: string, finances: { totalPurse?: number; remainingPurse?: number }) => void;
  setTeamStaffBudget: (teamId: string, annualBudget: number) => void;
  applyStaffEdit: (staffId: string, patch: Partial<CareerStaffContract>, frozenKeys?: string[]) => void;
  resetStaffToDatabase: (staffId: string) => Promise<"reset" | "not-in-database" | "unavailable">;
  transferStaffMember: (
    staffId: string,
    toTeamId: string | null,
    terms: { roles: string[]; primaryRole: string; annualSalary: number; endSeason: number | null },
  ) => boolean;
  initializeCareerStaff: (
    members: StaffDirectoryMember[],
    assignments: StaffStartingAssignment[],
  ) => boolean;
  releaseStaffMember: (input: {
    staffId: string;
    reason: StaffDepartureReason;
    effectiveOn?: string;
  }) => boolean;
  appointStaffMember: (input: {
    staffId: string;
    teamId: string;
    roles: string[];
    primaryRole: string;
    endSeason: number | null;
    annualSalary: number;
    effectiveOn?: string;
  }) => boolean;
  renewStaffMember: (input: {
    staffId: string;
    endSeason: number | null;
    annualSalary: number;
    roles: string[];
    primaryRole: string;
    effectiveOn?: string;
  }) => boolean;
  poachStaffMember: (input: {
    staffId: string;
    teamId: string;
    roles: string[];
    primaryRole: string;
    endSeason: number | null;
    annualSalary: number;
    effectiveOn?: string;
  }) => boolean;
  setStaffNegotiationCooldown: (staffId: string, until: string | null) => void;
  setStaffNegotiationSession: (staffId: string, session: import("@/lib/logic/staffNegotiations").StaffNegotiationSession | null) => void;
}

// ---------------------------------------------------------------------------
// Full store type
// ---------------------------------------------------------------------------
type Store = GameState & GameStateAdditions & GameActions;



function appendHistoricalRetirees(
  existing: Record<string, HistoricalPlayerSnapshot>,
  lifecycle: CareerLifecycleResult,
  referencedPlayerIds: Set<string> = new Set(),
): Record<string, HistoricalPlayerSnapshot> {
  if (lifecycle.retirements.length === 0) return existing;
  const records = new Map(lifecycle.retirements.map((record) => [record.playerId, record]));
  const output = { ...existing };
  lifecycle.retiredPlayers.forEach((player) => {
    if (isRemovedPlayingProfile(player.id, player.name)) return;
    const record = records.get(player.id);
    // Season history can retain appearances even if an older aggregate is incomplete.
    const hasIplAppearance = (player.iplStats?.matches ?? 0) > 0
      || (player.iplHistory ?? []).some((season) => (season.seasonStats?.matches ?? 0) > 0);
    if (!record || !hasIplAppearance) return;
    output[player.id] = createHistoricalPlayerSnapshot(player, record);
  });
  return output;
}

async function fetchStartingStaffDirectory(): Promise<{
  members: StaffDirectoryMember[];
  assignments: StaffStartingAssignment[];
}> {
  const result = await loadStaffDirectory();
  return { members: result.members as unknown as StaffDirectoryMember[], assignments: result.assignments as StaffStartingAssignment[] };
}

// Fields refreshPlayersFromSupabase already keeps from the save and which career
// development legitimately changes, so an edit must not pin them permanently.
const SAVE_OWNED_PLAYER_FIELDS = new Set<keyof Player>([
  "faceRecipe",
  "bowlingEconomyControl",
  "age",
  "currentBatting",
  "currentBowling",
  "potentialBatting",
  "potentialBowling",
  "potential",
  "captaincy",
  "reputation",
  "country",
]);

// Everything the editor can change and a database reset should restore.
const DATABASE_RESETTABLE_PLAYER_FIELDS: Array<keyof Player> = [
  "faceRecipe",
  "name", "age", "dateOfBirth", "nationality", "country", "state", "role", "battingStyle", "bowlingStyle", "bowlingHand",
  "bowlingUsage", "paceSpeedBand", "spinStyle",
  "isCapped", "potential", "currentBatting", "potentialBatting", "currentBowling", "potentialBowling", "captaincy", "reputation",
  "isIplCaptaincyUnavailable", "setForRelease",
  "isWicketkeeper", "isPartTimeWk", "isOpener", "isFinisher", "isCoreBatter", "canFloat", "onlyOpensOrBenched",
  "hasBattedAt3", "hasBattedAt4", "hasBattedAt5", "hasBattedAt6", "hasBattedAt7",
  "powerplayBatting", "middleOversBatting", "deathBatting", "powerplayBowling", "middleOversBowling", "deathBowling",
  "stamina", "consistency", "battingConsistency", "bowlingConsistency", "battingAggression", "aggression",
  "bigMatchRating", "pressureRating", "fieldingRating", "wicketkeepingRating", "injuryProneness", "paceRating", "spinRating",
];

function withEditedPlayer(
  state: Pick<Store, "players" | "auction" | "auctionMarketProfile" | "careerRetirementHistory" | "lastCareerRetirements" | "retiredPlayerSnapshots">,
  playerId: string,
  patch: Partial<Player>,
): Record<string, Player> {
  const editedPlayers = {
    ...state.players,
    [playerId]: enforceBattingPositionEligibility({ ...state.players[playerId], ...patch }),
  };
  if (patch.captaincy !== undefined && editedPlayers[playerId].careerState) {
    editedPlayers[playerId] = { ...editedPlayers[playerId], careerState: {
      ...editedPlayers[playerId].careerState!, captaincyDevelopmentVersion: 1,
    } };
  }
  const retiredPlayerIds = getRetiredPlayerIds(state);
  const activePlayers = Object.fromEntries(
    Object.entries(editedPlayers).filter(([id]) => !retiredPlayerIds.has(id)),
  );
  return {
    ...editedPlayers,
    ...applyAuctionMarketRatings(
      activePlayers,
      state.auctionMarketProfile ?? createAuctionMarketProfile(Object.values(activePlayers)),
      state.auction?.season === INITIAL_ACTIVE_SEASON,
    ),
  };
}

function getPlayerCurrentContractPrice(
  state: Pick<Store, "auction" | "currentSeason">,
  player: Player,
): number {
  const season = String(state.auction?.season ?? state.currentSeason);
  const sale = state.auction?.saleHistory.find((entry) => entry.playerId === player.id);
  if (sale) return sale.price;
  return getPlayerSeasonHistory(player.iplHistory, season)?.price ?? 0;
}

// Fields the directory sync always rewrites from the database, so edits to them must be re-applied.
const STAFF_SYNC_OWNED_FIELDS = new Set<keyof CareerStaffContract>([
  "fullName", "country", "loyalty", "ambition", "adaptability", "coachingPhilosophy", "preferredTeamStrategy", "traits",
]);
const STAFF_RATING_FIELDS = new Set<keyof CareerStaffContract>([
  "coachingAttributes", "reputation", "currentAbility", "potentialAbility", "roleRatings",
]);

function deriveStaffContractRatings(contract: CareerStaffContract): CareerStaffContract {
  const roleRatings = calculateStaffRoleRatings({ ...contract.coachingAttributes, reputation: contract.reputation });
  const primary = isStaffRatingRole(contract.primaryRole) ? contract.primaryRole : "coach";
  const currentAbility = roleRatings[primary];
  return {
    ...contract,
    coachingAttributes: { ...contract.coachingAttributes, reputation: contract.reputation },
    roleRatings,
    currentAbility,
    potentialAbility: Math.max(currentAbility, Math.min(95, Math.round(contract.potentialAbility))),
  };
}

function applyStaffOverrides(
  careerStaff: CareerStaffState,
  overrides: Record<string, Partial<CareerStaffContract>>,
): CareerStaffState {
  let contracts = careerStaff.contracts;
  Object.entries(overrides).forEach(([staffId, override]) => {
    const contract = contracts[staffId];
    if (!contract) return;
    const changed = Object.entries(override).filter(([key, value]) => (
      JSON.stringify(contract[key as keyof CareerStaffContract]) !== JSON.stringify(value)
    ));
    if (changed.length === 0) return;
    if (contracts === careerStaff.contracts) contracts = { ...contracts };
    contracts[staffId] = { ...contract, ...Object.fromEntries(changed) };
  });
  return enforceHeadCoachSecondaryRoles(contracts === careerStaff.contracts ? careerStaff : { ...careerStaff, contracts });
}

function pinFrozenStaffAttributes(
  careerStaff: CareerStaffState,
  freezes: Record<string, Record<string, number>>,
): CareerStaffState {
  let contracts = careerStaff.contracts;
  Object.entries(freezes).forEach(([staffId, frozen]) => {
    const contract = contracts[staffId];
    if (!contract) return;
    let next = contract;
    let ratingsChanged = false;
    Object.entries(frozen).forEach(([key, value]) => {
      if (key.startsWith("attr:")) {
        const attribute = key.slice(5) as keyof StaffRatingAttributes;
        if (next.coachingAttributes[attribute] === value) return;
        next = { ...next, coachingAttributes: { ...next.coachingAttributes, [attribute]: value } };
        ratingsChanged = true;
      } else if (next[key as keyof CareerStaffContract] !== value) {
        next = { ...next, [key]: value };
        if (key === "reputation") ratingsChanged = true;
      }
    });
    if (next === contract) return;
    if (ratingsChanged) next = deriveStaffContractRatings(next);
    if (contracts === careerStaff.contracts) contracts = { ...contracts };
    contracts[staffId] = next;
  });
  return contracts === careerStaff.contracts ? careerStaff : { ...careerStaff, contracts };
}

function pinFrozenPlayerAttributes(
  players: Record<string, Player>,
  freezes: Record<string, Partial<Player>>,
): Record<string, Player> {
  let next = players;
  Object.entries(freezes).forEach(([playerId, frozen]) => {
    const player = next[playerId];
    if (!player) return;
    const changed = Object.entries(frozen).filter(([key, value]) => player[key as keyof Player] !== value);
    if (changed.length === 0) return;
    if (next === players) next = { ...players };
    next[playerId] = { ...player, ...Object.fromEntries(changed) };
  });
  return next;
}

function getRetiredPlayerIds(state: Pick<Store, "careerRetirementHistory" | "lastCareerRetirements" | "retiredPlayerSnapshots">): Set<string> {
  return new Set([
    ...REMOVED_PLAYING_PROFILE_IDS,
    ...state.careerRetirementHistory.map((record) => record.playerId),
    ...state.lastCareerRetirements.map((record) => record.playerId),
    ...Object.keys(state.retiredPlayerSnapshots),
  ]);
}

const normalizeRecordPlayerName = (name: string) => name
  .replace(/\s*\(R\)\s*$/i, "")
  .normalize("NFKD")
  .replace(/[\u0300-\u036f]/g, "")
  .toLocaleLowerCase("en-GB")
  .replace(/[^a-z0-9]/g, "");

function getReferencedRecordPlayerIds(
  players: Record<string, Player>,
  archives: Array<{ leagueRecords?: OtherLeagueRecord[] }>,
): Set<string> {
  const referencedNames = new Set(
    [OTHER_LEAGUE_RECORDS, ...archives.map((archive) => archive.leagueRecords ?? [])]
      .flat()
      .flatMap((record) => [...(record.playerNames ?? []), record.holder])
      .map(normalizeRecordPlayerName),
  );
  return new Set(Object.values(players)
    .filter((player) => referencedNames.has(normalizeRecordPlayerName(player.name)))
    .map((player) => player.id));
}

function getMajorRecordPlayerIds(
  players: Player[],
  existing: Record<string, HistoricalPlayerSnapshot>,
): Set<string> {
  const dynamicPlayers = [
    ...players.map((player) => ({ id: player.id, name: player.name, iplStats: player.iplStats })),
    ...Object.values(existing).map((player) => ({ id: player.id, name: player.name, iplStats: player.iplStats })),
  ];
  const resolvedNames = new Set(dynamicPlayers.map((player) => normalizeRecordPlayerName(player.name)));
  const protectedIds = new Set<string>();
  const categories = [
    {
      id: "appearances" as const,
      value: (player: (typeof dynamicPlayers)[number]) => player.iplStats.matches,
      qualifies: () => true,
    },
    {
      id: "runs" as const,
      value: (player: (typeof dynamicPlayers)[number]) => player.iplStats.runs,
      qualifies: (player: (typeof dynamicPlayers)[number]) => player.iplStats.runs > 0,
    },
    {
      id: "wickets" as const,
      value: (player: (typeof dynamicPlayers)[number]) => player.iplStats.wickets,
      qualifies: (player: (typeof dynamicPlayers)[number]) => player.iplStats.wickets > 0,
    },
    {
      id: "batting-average" as const,
      value: (player: (typeof dynamicPlayers)[number]) => player.iplStats.battingAverage,
      qualifies: (player: (typeof dynamicPlayers)[number]) => qualifiesForBattingAverageRecord(player.iplStats),
    },
  ];

  categories.forEach((category) => {
    const dynamicEntries = dynamicPlayers
      .filter(category.qualifies)
      .map((player) => ({ id: player.id, value: category.value(player) }));
    const staticEntries = RETIRED_MAJOR_RECORDS[category.id]
      .filter((entry) => !resolvedNames.has(normalizeRecordPlayerName(entry.name)))
      .filter((entry) => category.id !== "batting-average" || qualifiesForBattingAverageRecord({
        matches: entry.matches ?? 0,
        runs: entry.runs ?? 0,
        battingAverage: entry.value,
      }))
      .map((entry) => ({ id: null, value: entry.value }));
    [...dynamicEntries, ...staticEntries]
      .sort((left, right) => right.value - left.value)
      .slice(0, 5)
      .forEach((entry) => {
        if (entry.id) protectedIds.add(entry.id);
      });
  });

  return protectedIds;
}

function withoutRetiredInjuries(
  injuries: Record<string, PlayerInjury>,
  retiredIds: Set<string>,
): Record<string, PlayerInjury> {
  return Object.fromEntries(Object.entries(injuries).filter(([playerId]) => !retiredIds.has(playerId)));
}

function withoutRetiredInjuryHistory(
  injuries: PlayerInjury[],
  retiredIds: Set<string>,
): PlayerInjury[] {
  return injuries.filter((injury) => !retiredIds.has(injury.playerId));
}

function applyInjuryReplacementSigning(input: {
  injury: PlayerInjury;
  replacementPlayerId: string;
  date: string;
  season: number;
  seasonFinalDate?: string;
  teamFinalLeagueDate?: string;
  players: Record<string, Player>;
  teams: Record<string, Team>;
  activeInjuries: Record<string, PlayerInjury>;
  records: InjuryReplacementRecord[];
  unsoldPlayerIds: readonly string[];
}): { players: Record<string, Player>; teams: Record<string, Team>; records: InjuryReplacementRecord[]; record: InjuryReplacementRecord } | null {
  const team = input.teams[input.injury.teamId];
  if (!team || replacementForInjury(input.records, input.injury.id)) return null;
  if (!injuryQualifiesForReplacement(input.injury, {
    date: input.date,
    season: input.season,
    seasonFinalDate: input.seasonFinalDate,
    teamFinalLeagueDate: input.teamFinalLeagueDate,
  })) return null;
  if (teamReplacementCount(input.records, team.id, input.season) >= getMaxInjuryReplacementsPerTeam()) return null;
  const eligible = eligibleInjuryReplacementCandidates({
    injury: input.injury,
    players: input.players,
    unsoldPlayerIds: input.unsoldPlayerIds,
    records: input.records,
    season: input.season,
  });
  const replacement = eligible.find((candidate) => candidate.id === input.replacementPlayerId);
  if (!replacement) return null;
  const availableSquad = team.squad.filter((playerId) => !input.activeInjuries[playerId]);
  if (availableSquad.length >= (team.maxSquadSize ?? worldRules().maxSquadSize)) return null;
  const activeOverseas = availableSquad.filter(
    (playerId) => input.players[playerId]?.nationality === "Overseas",
  ).length;
  if (replacement.nationality === "Overseas" && activeOverseas >= (team.overseasPlayersMax ?? worldRules().maxOverseasInSquad)) return null;

  const record: InjuryReplacementRecord = {
    id: `injury-replacement:${input.season}:${input.injury.id}:${replacement.id}`,
    season: input.season,
    teamId: team.id,
    injuryId: input.injury.id,
    injuredPlayerId: input.injury.playerId,
    injuredPlayerName: input.injury.playerName,
    replacementPlayerId: replacement.id,
    replacementPlayerName: replacement.name,
    signedOn: input.date,
    salary: replacement.basePrice,
  };
  const updatedReplacement: Player = {
    ...replacement,
    currentTeamId: team.id,
    isRetained: false,
    retainedByTeamId: null,
    iplHistory: upsertPlayerIplHistory(replacement.iplHistory, {
      teamId: team.id,
      season: String(input.season),
      price: replacement.basePrice,
      isInjuryReplacement: true,
      replacedPlayerId: input.injury.playerId,
      replacementInjuryId: input.injury.id,
    }),
  };
  const nextSquad = Array.from(new Set([...team.squad, replacement.id]));
  const nextPlayers = { ...input.players, [replacement.id]: updatedReplacement };
  const nextActiveOverseas = nextSquad.filter(
    (playerId) => !input.activeInjuries[playerId] && nextPlayers[playerId]?.nationality === "Overseas",
  ).length;
  return {
    players: nextPlayers,
    teams: {
      ...input.teams,
      [team.id]: {
        ...team,
        squad: nextSquad,
        overseasPlayersCurrent: nextActiveOverseas,
      },
    },
    records: [...input.records, record],
    record,
  };
}

function getAdditionalHomePitchIds(
  customPitchesByTeam: Partial<Record<IplTeamId, CustomCuratorPitch[]>>,
) {
  return Object.fromEntries(
    Object.entries(customPitchesByTeam).map(([teamId, pitches]) => [
      teamId,
      (pitches ?? []).map((pitch) => pitch.id),
    ]),
  ) as Partial<Record<IplTeamId, string[]>>;
}

function normalizeCustomPitches(
  value: unknown,
): Partial<Record<IplTeamId, CustomCuratorPitch[]>> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const supplied = value as Record<string, unknown>;
  const normalized: Partial<Record<IplTeamId, CustomCuratorPitch[]>> = {};

  Object.keys(supplied).forEach((teamId) => {
    const stadium = getHomeStadium(teamId);
    const pitches = supplied[teamId];
    if (!stadium || !Array.isArray(pitches)) return;
    const capacity = Math.max(0, MAX_PITCHES_PER_STADIUM - stadium.pitches.length);
    const seen = new Set<string>();
    const valid = pitches.filter((pitch): pitch is CustomCuratorPitch => {
      if (
        !pitch
        || typeof pitch !== "object"
        || !isCustomCuratorPitch(pitch as CustomCuratorPitch)
      ) return false;
      const candidate = pitch as CustomCuratorPitch;
      if (
        candidate.teamId !== teamId
        || typeof candidate.id !== "string"
        || !candidate.id
        || seen.has(candidate.id)
      ) return false;
      seen.add(candidate.id);
      return true;
    }).slice(0, capacity);
    if (valid.length > 0) normalized[stadium.teamId] = valid;
  });

  return normalized;
}

function normalizePitchProjects(
  value: unknown,
): Partial<Record<IplTeamId, PitchProject>> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const supplied = value as Record<string, unknown>;
  const normalized: Partial<Record<IplTeamId, PitchProject>> = {};

  Object.entries(supplied).forEach(([teamId, project]) => {
    const stadium = getHomeStadium(teamId);
    if (!stadium || !project || typeof project !== "object") return;
    const candidate = project as Partial<PitchProject>;
    if (
      candidate.teamId !== teamId
      || (candidate.kind !== "create" && candidate.kind !== "destroy")
      || typeof candidate.id !== "string"
      || typeof candidate.startedOn !== "string"
      || typeof candidate.completesOn !== "string"
    ) return;
    if (
      candidate.kind === "create"
      && candidate.pitch
      && isCustomCuratorPitch(candidate.pitch)
      && candidate.pitch.teamId === teamId
    ) {
      normalized[stadium.teamId] = candidate as PitchProject;
    } else if (
      candidate.kind === "destroy"
      && typeof candidate.pitchId === "string"
      && typeof candidate.pitchName === "string"
    ) {
      normalized[stadium.teamId] = candidate as PitchProject;
    }
  });

  return normalized;
}

function normalizeBoundaryPresetsByTeam(
  value: unknown,
): Partial<Record<IplTeamId, BoundaryPreset[]>> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const supplied = value as Record<string, unknown>;
  const normalized: Partial<Record<IplTeamId, BoundaryPreset[]>> = {};

  Object.entries(supplied).forEach(([teamId, presets]) => {
    const stadium = getHomeStadium(teamId);
    if (!stadium || !Array.isArray(presets)) return;
    const seen = new Set<string>();
    const valid = presets.flatMap((preset) => {
      const candidate = normalizeBoundaryPreset(preset, stadium.teamId);
      if (!candidate || seen.has(candidate.id)) return [];
      seen.add(candidate.id);
      return [candidate];
    });
    if (valid.length > 0) normalized[stadium.teamId] = valid;
  });

  return normalized;
}

function normalizeOutfieldProjectsByTeam(
  value: unknown,
): Partial<Record<IplTeamId, OutfieldPreparationProject>> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const supplied = value as Record<string, unknown>;
  const normalized: Partial<Record<IplTeamId, OutfieldPreparationProject>> = {};
  Object.entries(supplied).forEach(([teamId, project]) => {
    const stadium = getHomeStadium(teamId);
    if (!stadium) return;
    const candidate = normalizeOutfieldPreparationProject(project, stadium.teamId);
    if (candidate) normalized[stadium.teamId] = candidate;
  });
  return normalized;
}

function pickSoftSquadTarget(saveId: string, season: number, teamId: string): number {
  const roll = auctionDraw(auctionSeed(saveId, season), "squad-size", teamId);
  if (roll < 0.20) return 23;
  if (roll < 0.65) return 24;
  return 25;
}

// ---------------------------------------------------------------------------
// Helper: pick next player in sets
// ---------------------------------------------------------------------------
function pickNextLot(sets: AuctionSet[]): { setIndex: number; playerIndex: number } | null {
  for (let si = 0; si < sets.length; si++) {
    const set = sets[si];
    if (!set.isCompleted) {
      const unauctionedCount = set.playerIds.length - set.currentIndex;
      if (unauctionedCount > 0) {
        // The draw was fixed when the sets were built. All playback modes consume it in order.
        return { setIndex: si, playerIndex: set.currentIndex };
      }
    }
  }
  return null;
}

function allSetsComplete(sets: AuctionSet[]): boolean {
  return sets.every((s) => s.isCompleted);
}

function getAvailableAuctionPlayerIds(
  players: Record<string, Player>,
  teams: Record<string, Team>,
  season: number,
  periods: readonly AvailabilityPeriod[],
  resolvedPlayerIds: Iterable<string> = [],
): string[] {
  const contractedPlayerIds = new Set(Object.values(teams).flatMap((team) => team.squad));
  const resolved = new Set(resolvedPlayerIds);
  return Object.values(players)
    .filter((player) => (
      !contractedPlayerIds.has(player.id)
      && !resolved.has(player.id)
      && !isIplAuctionWithdrawn(player.id, season, periods)
      && isPlayerAuctionEligible(player)
    ))
    .map((player) => player.id);
}

function removeResolvedAuctionTargets<T>(
  targets: Record<string, T>,
  resolvedPlayerIds: Iterable<string>
): Record<string, T> {
  const remainingTargets = { ...targets };
  Array.from(resolvedPlayerIds).forEach((playerId) => delete remainingTargets[playerId]);
  return remainingTargets;
}

const MAX_PERSISTED_AUTOMATIC_BIDS = 24;
// Newest first. Preserve each bidder's final offer even on long simulated lots.
function compactOffers(bids: BidEntry[]) {
  if (bids.length <= MAX_PERSISTED_AUTOMATIC_BIDS) return bids;
  const seen = new Set<string>();
  const final = new Set<BidEntry>();
  for (const bid of bids) {
    if (!seen.has(bid.teamId)) final.add(bid);
    seen.add(bid.teamId);
  }
  let spare = MAX_PERSISTED_AUTOMATIC_BIDS - final.size;
  return bids.filter(bid => final.has(bid) || spare-- > 0);
}

const compactAuctions = new WeakMap<NonNullable<GameState["auction"]>, NonNullable<GameState["auction"]>>();
function compactAuctionBidHistory(auction: GameState["auction"]): GameState["auction"] {
  if (!auction) return null;
  const cached = compactAuctions.get(auction);
  if (cached) return cached;
  const result = auction.biddingHistory.length <= MAX_PERSISTED_AUTOMATIC_BIDS && auction.saleHistory.every(sale => sale.bids.length <= MAX_PERSISTED_AUTOMATIC_BIDS)
    ? auction : {
      ...auction,
      biddingHistory: compactOffers(auction.biddingHistory),
      saleHistory: auction.saleHistory.map(sale => sale.bids.length <= MAX_PERSISTED_AUTOMATIC_BIDS ? sale : {
        ...sale, bids: compactOffers(sale.bids),
      }),
    };
  compactAuctions.set(auction, result);
  return result;
}

function compactCompletedAuctionForRollover(auction: GameState["auction"]): GameState["auction"] {
  if (!auction || auction.phase !== "completed") return compactAuctionBidHistory(auction);
  return {
    ...auction,
    allPlayerIds: [],
    soldPlayerIds: [],
    unsoldPlayerIds: [],
    sets: [],
    saleHistory: [],
    biddingHistory: [],
    currentPlayer: null,
  };
}

function getTargetBidBlockReason(
  team: Team,
  player: Player,
  bidAmount: number,
  players: Record<string, Player>,
  boughtEarlierInSkip: boolean,
  protectedTargetReserve = 0
): string | null {
  if (team.remainingPurse - bidAmount < protectedTargetReserve) {
    return "Funds reserved for higher-priority targets";
  }
  if (boughtEarlierInSkip && !canTeamAffordBid(team, bidAmount, players)) {
    return "Insufficient Purse remaining after earlier skipped purchases";
  }

  if (team.squad.length >= team.maxSquadSize) return "Max Squad Size Reached";
  if (player.nationality === "Overseas" && team.overseasPlayersCurrent >= team.overseasPlayersMax) {
    return "Hit Overseas Limit";
  }
  if (team.remainingPurse < bidAmount) return "Insufficient Purse";
  if (!canTeamAffordBid(team, bidAmount, players)) {
    const squad = team.squad.map((id) => players[id]).filter(Boolean);
    const isKeeperPlayer = (p: Player) => !!(p.isWicketkeeper || p.isPartTimeWk || p.role === "WK-Batsman");
    const bowlers = squad.filter((p) => p.role === "Pace Bowler" || p.role === "Spin Bowler").length;
    const spinners = squad.filter((p) => p.role === "Spin Bowler").length;
    const keepers = squad.filter(isKeeperPlayer).length;
    const indianBowlers = squad.filter((p) => p.nationality === "Indian" && (p.role === "Pace Bowler" || p.role === "Spin Bowler")).length;
    const batting = domesticBattingNeeds(squad);
    const missingRoles = bowlers < 5 || spinners < 2 || keepers < 2 || indianBowlers < 4 || batting.starters > 0 || batting.core > 0;
    return missingRoles ? "Other roles required" : "Insufficient Purse - You need to purchase more players!";
  }
  return null;
}

function canTeamBidDuringSkip(
  t: Team,
  p: Player,
  nextBid: number,
  playerId: string,
  newPlayers: Record<string, Player>,
  ctx: AuctionContext,
  userTeamId: string,
  targetMaxBid?: number,
  protectedTargetReserve = 0,
  isSkipAll = false
): boolean {
  if (t.id === userTeamId) {
    if (isSkipAll) {
      if (t.squad.length >= (t.maxSquadSize ?? worldRules().maxSquadSize)) return false;
      const { canBid } = canTeamBidOnPlayer(t, p, newPlayers, false);
      if (!canBid) return false;
      if (targetMaxBid !== undefined && !canTeamAffordBid(t, nextBid, newPlayers)) return false;
      if (t.remainingPurse - nextBid < protectedTargetReserve) return false;
      if (targetMaxBid !== undefined) {
        return nextBid <= targetMaxBid;
      } else {
        return canAIBidAtAmount(t, p, nextBid, playerId, newPlayers, ctx);
      }
    } else {
      // Skipping must leave the user with one accelerated-auction squad slot and,
      // once the 18-player minimum is reached, ₹2 Cr. The final ₹50L is a
      // hard floor for every skipped purchase; manual bidding remains untouched.
      if (t.squad.length >= 24) return false;
      if (t.remainingPurse - nextBid < 50) return false;
      if (t.squad.length >= (t.minSquadSize ?? worldRules().minSquadSize) && t.remainingPurse >= 200 && t.remainingPurse - nextBid < 200) return false;
      const { canBid } = canTeamBidOnPlayer(t, p, newPlayers, false);
      if (!canBid) return false;
      if (!canTeamAffordBid(t, nextBid, newPlayers)) return false;
      if (t.remainingPurse - nextBid < protectedTargetReserve) return false;
      if (targetMaxBid !== undefined) return nextBid <= targetMaxBid;

      const squad = t.squad.map(id => newPlayers[id]).filter(Boolean);

    // ---- WICKETKEEPER-OPENER EXCLUSION RULE ----
    const isOpenerWK = isKeeper(p) && (p.isOpener || p.onlyOpensOrBenched);
    if (isOpenerWK) {
      const specialPairs = [
        ["yashasvi-jaiswal", "vaibhav-suryavanshi"],
        ["travis-head", "abhishek-sharma"],
        ["shubman-gill", "sai-sudharsan"],
        ["prabhsimran-singh", "priyansh-arya"]
      ];
      const hasSpecialPair = specialPairs.some(pair => 
        t.squad.some(id => id.startsWith(pair[0])) && t.squad.some(id => id.startsWith(pair[1]))
      );
      const playerRating = ratingOf(p);
      const openersAboveRating = squad.filter(x => x.isOpener && ratingOf(x) > playerRating).length;

      if (hasSpecialPair || openersAboveRating >= 2) {
        return false;
      }
    }

    if (p.nationality === "Overseas") {
      const overseas = squad.filter(x => x.nationality === "Overseas").length;
      if (overseas >= 8) return false;
    }

    const currentSquadSize = squad.length;
    const minSquad = t.minSquadSize ?? worldRules().minSquadSize;
    if (currentSquadSize >= minSquad) {
      if (currentSquadSize >= t.maxSquadSize) return false;
    } else {
      if (currentSquadSize >= t.maxSquadSize) return false;
    }

    const slotsToMinimum = Math.max(0, minSquad - currentSquadSize);
    const fillerReserve = Math.max(0, slotsToMinimum - 1) * 30;

    if (currentSquadSize < minSquad) {
      const slotsNeeded = minSquad - currentSquadSize;
      const neededReserve = Math.max((slotsNeeded - 1) * 30, fillerReserve);
      if (t.remainingPurse - nextBid < neededReserve) return false;
    } else {
      // Even if above minSquad, retain the normal affordability checks.
      if (t.remainingPurse - nextBid < fillerReserve) return false;

      // Lower cushion from 200 Lakhs to 50 Lakhs to prevent bidding lockouts for cheap backups
      if (t.remainingPurse >= 50 && nextBid >= 50) {
        if (t.remainingPurse - nextBid < 50) return false;
      }
      if (t.remainingPurse - nextBid < 0) return false;
    }

    const valuation = getLotValuation(playerId, t, p, newPlayers, ctx);
    if (valuation === 0) return false;
    if (nextBid > valuation) return false;

    return true;
    }
  } else {
    return canAIBidAtAmount(t, p, nextBid, playerId, newPlayers, ctx);
  }
}

function getProtectedTargetReserve(
  currentPlayerId: string,
  pendingTargetIds: Set<string>,
  targets: Record<string, number>,
  priorities: Record<string, AuctionTargetPriority>,
  team: Team,
  players: Record<string, Player>
): number {
  const rank: Record<AuctionTargetPriority, number> = { low: 0, medium: 1, high: 2 };
  const currentPriority = priorities[currentPlayerId] ?? "medium";
  return Array.from(pendingTargetIds).reduce((reserve, playerId) => {
    const priority = priorities[playerId] ?? "medium";
    if (rank[priority] <= rank[currentPriority]) return reserve;
    const player = players[playerId];
    if (!player) return reserve;
    if (!canTeamBidOnPlayer(team, player, players, false).canBid) return reserve;
    if (!canTeamAffordBid(team, player.basePrice, players)) return reserve;
    return reserve + (targets[playerId] ?? 0);
  }, 0);
}

function canAffordTargetRtm(
  team: Team,
  amount: number,
  players: Record<string, Player>,
  isUserTeam: boolean,
  priority: AuctionTargetPriority,
  protectedReserve: number
): boolean {
  if (!canTeamAffordBid(team, amount, players)) return false;
  if (isUserTeam && team.remainingPurse - amount < 50) return false;
  return !isUserTeam || priority === "high" || team.remainingPurse - amount >= protectedReserve;
}

function getAIAcceleratedNominationsAndBackups(
  team: Team,
  unsoldPlayerIds: string[],
  allPlayers: Record<string, Player>,
  auction: AuctionState
): { targets: string[]; backups: string[] } {
  const quirks = auction.recruitment?.[team.id]?.marketSeed ? undefined : getQuirks(team);
  const squad = team.squad.map(id => allPlayers[id]).filter(Boolean);
  const comp = getSquadComp(squad);

  const slotsLeft = Math.max(0, team.maxSquadSize - squad.length);
  if (slotsLeft <= 0) return { targets: [], backups: [] };

  const ctx: AuctionContext = {
    remainingPlayerIds: unsoldPlayerIds,
    soldPlayerIds: auction.soldPlayerIds ?? [],
    currentLotIndex: auction.currentLotIndex,
    totalLots: auction.allPlayerIds.length,
    isAcceleratedPhase: true,
    auctionType: auction.type,
    season: String(auction.season), recruitment: auction.recruitment,
    unsold: auction.unsoldPlayerIds,
  };

  const scored = unsoldPlayerIds
    .map(id => {
      const p = allPlayers[id];
      if (!p) return null;

      // 1. Fit Squad Rules: Check if this player can legally be bid on (overseas cap, role limit, squad full)
      const { canBid } = canTeamBidOnPlayer(team, p, allPlayers);
      if (!canBid) return null;

      // 2. Budget / Affordability: Check if they can afford this player at base price and have enough reserved for other slots
      if (!canTeamAffordBid(team, p.basePrice, allPlayers, auction.recruitment?.[team.id]?.marketSeed ? "planned" : "accelerated-5-plus-5", p)) return null;
      if (team.remainingPurse < p.basePrice) return null;

      // 3. Keepers/Bowler constraints check
      if (p.nationality === "Overseas" && comp.overseas >= team.overseasPlayersMax) return null;

      // 4. Valuation check: Does the team actually value this player at least at base price?
      const valuation = getLotValuation(p.id, team, p, allPlayers, ctx);
      if (valuation < p.basePrice) return null;

      // 5. Fit check: Fit score must be positive
      const fit = quirks ? computePlayerFit(p, team, comp, quirks) : valuation / Math.max(1, p.basePrice);
      if (fit <= 0 && !isPriorityAuctionSale(p)) return null;

      const rating = ratingOf(p);
      const isKeeperPriority = isKeeper(p) && (comp.keepers ?? 0) < 2;
      const isBowlerPriority = rating >= 75 && ((p.role === "Pace Bowler" && comp.pacers78 < 3) || (p.role === "Spin Bowler" && comp.spinOptions75 < 2));
      
      let score = fit * rating;
      if (isKeeperPriority) score += 50;
      if (isBowlerPriority) score += 30;
      score += 30 * domesticBattingPriority(p, comp.domesticNeeds);
      score += youngProspectAuctionStrength(p) * (auction.type === "mini" ? 80 : 45);
      // Add extra weight based on how much the team values the player relative to base price
      score += (valuation / p.basePrice) * 10;

      return { id, score, fit };
    })
    .filter((x): x is { id: string; score: number; fit: number } => x !== null);

  scored.sort((a, b) => b.score - a.score);

  // Nominate the best options, capped by available slots and max of 5 nominations
  const nomCount = Math.min(5, slotsLeft);
  const targets = scored.slice(0, nomCount).map(x => x.id);
  const backups = scored.slice(nomCount, nomCount * 2).map(x => x.id);
  return { targets, backups };
}

// ---------------------------------------------------------------------------
// Only nominated players, their backups and priority listings are recalled.
// Keep the non-nominees in the unsold ledger for next year's registration.
function acceleratedPool(unsold: string[], players: Record<string, Player>, nominations: string[]) {
  const nominated = new Set(nominations);
  const pool = Array.from(new Set(unsold)).map(id => players[id]).filter(p =>
    p && !p.currentTeamId && (nominated.has(p.id) || isPriorityAuctionSale(p)));
  return pool.sort((a,b) => Number(getRawAuctionRating(b)>=80)-Number(getRawAuctionRating(a)>=80)
    || a.basePrice - b.basePrice || ratingOf(b) - ratingOf(a) || a.id.localeCompare(b.id));
}

// Store
// ---------------------------------------------------------------------------
function previousFinish(state: Store, teamId: string) {
  const season = state.currentSeason-1;
  const history = state.simulatedLeagueHistory.find(row=>row.season===season);
  if (history?.championTeamId===teamId) return 1;
  const table = history?.standings ?? state.careerSeasonArchives.find(row=>row.season===season)?.standings;
  const rank = table?.findIndex(row=>(row as {teamId?: string})?.teamId===teamId) ?? -1;
  return rank<0 ? undefined : rank+1;
}

let tradeBlockCache: { players: Store["players"]; teams: Store["teams"]; archives: Store["careerSeasonArchives"]; injuries: Store["activeInjuries"]; trades: Store["tradeRecords"]; season: number; finalDate?: string; idsByTeam: Map<string, Set<string>> } | undefined;

export const useGameStore = create<Store>()(
  persist(
    (rawSet, get) => {
    const set: typeof rawSet = (partial, replace) => rawSet((state) => {
      let next = typeof partial === "function" ? partial(state) : partial;
      if (!next) return next;
      if (next.players) {
        const pinned = pinFrozenPlayerAttributes(next.players, next.frozenPlayerAttributes ?? state.frozenPlayerAttributes);
        if (pinned !== next.players) next = { ...next, players: pinned };
      }
      if (next.careerStaff) {
        const pinned = pinFrozenStaffAttributes(next.careerStaff, next.frozenStaffAttributes ?? state.frozenStaffAttributes);
        if (pinned !== next.careerStaff) next = { ...next, careerStaff: pinned };
      }
      return next;
    }, replace as false);
    const setEditorState: typeof rawSet = (partial, replace) => set((state) => {
      const next = typeof partial === "function" ? partial(state) : partial;
      if (!next || !state.saveId) return next;
      return { ...next, ...recordEditorUsage(state) };
    }, replace as false);
    return ({
      // ----- State -----
      saveId: "",
      saveCreatedAt: "",
      editorUsed: false,
      editorFirstUsedAt: null,
      fixtureSeed: "",
      currentDate: "2026-11-15",
      currentSeason: INITIAL_ACTIVE_SEASON,
      auctionCycle: 1,
      players: {},
      teams: {},
      userTeamId: "",
      auction: null,
      isSetupComplete: false,
      isPaused: false,
      speed: 1,
      skipSetSummary: null,
      auctionTargets: {},
      auctionTargetPriorities: {},
      playerShortlist: [],
      playerOverrides: {},
      frozenPlayerAttributes: {},
      staffOverrides: {},
      frozenStaffAttributes: {},
      worldRules: DEFAULT_WORLD_RULES,
      acceleratedPlanningState: null,
      userAcceleratedTargets: [],
      aiAcceleratedTargets: {},
      aiAcceleratedBackups: {},
      clubFigureTierOverrides: {},
      clubFigureProgression: {},
      offseasonStats: null,
      careerT20ProcessedOffseasonKeys: [],
      simulatedLeagueHistory: [],
      lastRolledOverSeason: null,
      careerSeasonArchives: [],
      minorRecordArchive: null,
      careerRelationships: emptyCareerRelationshipState(),
      careerIplProcessedMatchKeys: [],
      careerT20ProcessedMatchKeys: [],
      careerIplTrackingSeason: null,
      careerFastForwardTargetDate: null,
      homePitchSelections: createDefaultHomePitchSelections(),
      homeBoundaryDimensions: createDefaultHomeBoundaryDimensions(),
      boundaryPresetsByTeam: {},
      homeOutfieldSettings: createDefaultHomeOutfieldSettings(),
      outfieldProjectsByTeam: {},
      customPitchesByTeam: {},
      pitchProjectsByTeam: {},
      pitchPreparations: {},
      activeInjuries: {},
      injuryHistory: [],
      processedInjuryMatchIds: [],
      processedInjuryDateKeys: [],
      injuryReplacementRecords: [],
      tradeRecords: [],
      tradeOffers: [],
      tradeNegotiationCooldowns: {},
      clubTradeLabels: {},
      developerActivity: [],
      availabilityPeriods: IPL_AVAILABILITY,
      reviewedAvailabilitySeason: INITIAL_ACTIVE_SEASON,
      processedAITradeDateKeys: [],
      auctionMarketProfile: null,
      retiredPlayerSnapshots: {},
      lastCareerPostseasonSeason: null,
      lastCareerAgedSeason: null,
      lastCareerAuctionProcessedSeason: null,
      pendingRetirementIntake: 0,
      lastCareerRetirements: [],
      careerRetirementHistory: [],
      lastCareerGeneratedPlayerIds: [],
      scoutingAssignments: [],
      scoutingReports: [],
      scoutingNetworks: {},
      careerStaff: emptyCareerStaffState(),
      delegateStaffToCeo: false,

      // ----- Actions -----
      initNewGame: async (userTeamId) => {
        if (typeof window !== "undefined") {
          localStorage.removeItem(getSeasonAccessStorageKey(userTeamId));
          localStorage.removeItem(legacyCareerSnapshotStorageKey(userTeamId));
          const legacyCommercialPrefix = `ipl_commercial_state_${userTeamId.toLowerCase()}_`;
          Object.keys(localStorage)
            .filter((key) => key.startsWith(legacyCommercialPrefix))
            .forEach((key) => localStorage.removeItem(key));
        }
        const [fetchedPlayers, fetchedTeams, staffDirectory] = await Promise.all([
          fetchPlayersFromSupabase(),
          fetchTeamsFromSupabase(),
          fetchStartingStaffDirectory(),
        ]);
        if (fetchedPlayers.length === 0) {
          throw new Error("The player roster did not load. No game state was created.");
        }
        if (fetchedTeams.length === 0 || !fetchedTeams.some((team) => team.id === userTeamId)) {
          throw new Error("The selected IPL team did not load. No game state was created.");
        }
        const validTeamIds = new Set(fetchedTeams.map((team) => team.id));
        const responseHasTeamAssignments = fetchedPlayers.some((player) => (
          Boolean(player.currentTeamId && validTeamIds.has(player.currentTeamId))
        ));
        const startingTeamByPlayer = new Map(fetchedPlayers.map((player) => {
          const historicalTeamId = [...(player.iplHistory ?? [])]
            .filter((entry) => (
              entry.teamId !== "UNSOLD"
              && validTeamIds.has(entry.teamId)
            ))
            .sort((left, right) => Number(right.season) - Number(left.season))[0]?.teamId;
          const currentTeamId = (
            player.currentTeamId
            && validTeamIds.has(player.currentTeamId)
          )
            ? player.currentTeamId
            : null;
          const startingTeamId = responseHasTeamAssignments
            ? currentTeamId
            : historicalTeamId ?? null;
          return [player.id, startingTeamId] as const;
        }));

        let playersMap: Record<string, Player> = {};
        fetchedPlayers.forEach((p: Player) => {
          const openingPlayer = applyOpeningAbility(p);
          playersMap[p.id] = { ...openingPlayer, currentTeamId: null, isRetained: false, retainedByTeamId: null };
        });

        const newSaveId = uuidv4();
        let teamsMap: Record<string, Team> = {};
        fetchedTeams.forEach((t) => {
          const teamPlayers = fetchedPlayers.filter((player) => (
            startingTeamByPlayer.get(player.id) === t.id
          ));
          teamsMap[t.id] = {
            ...t,
            squad: teamPlayers.map((p: Player) => p.id),
            captainContinuityId: teamPlayers.some(p => p.id === OPENING_CAPTAINS[t.id])
              ? OPENING_CAPTAINS[t.id] : null,
            retainedPlayers: [],
            remainingPurse: getTotalPurseLakhs(),
            spentAmount: 0,
            minSquadSize: worldRules().minSquadSize,
            maxSquadSize: worldRules().maxSquadSize,
            overseasPlayersMax: worldRules().maxOverseasInSquad,
            softSquadTarget: t.id === userTeamId ? 24 : pickSoftSquadTarget(newSaveId, INITIAL_ACTIVE_SEASON, t.id),
          };
        });
        if ((teamsMap[userTeamId]?.squad.length ?? 0) === 0) {
          throw new Error(`No contracted players were loaded for ${userTeamId}. No game state was created.`);
        }

        const careerStaff = initializeCareerStaffState(
          staffDirectory.members,
          staffDirectory.assignments,
          INITIAL_ACTIVE_SEASON,
        );
        const retentionDate = getSeasonDates(INITIAL_ACTIVE_SEASON).retentionDate;
        const opening = applyOpeningIplRetirements(playersMap, teamsMap, retentionDate);
        const initializedPlayers = initializeCareerPlayers(opening.players, INITIAL_ACTIVE_SEASON - 1);
        const auctionMarketProfile = createAuctionMarketProfile(Object.values(initializedPlayers));
        const preparedPool = prepareRetentionPlayerPool({
          announcementDate: retentionDate,
          players: initializedPlayers,
          teams: opening.teams,
          season: INITIAL_ACTIVE_SEASON,
          seed: newSaveId,
          baselineMarketProfile: auctionMarketProfile,
          initialSeason: INITIAL_ACTIVE_SEASON,
          preserveContractedPlayers: true,
          previousEmergingWinnerNames: HISTORICAL_LEAGUE_HISTORY
            .filter((record) => record.season < INITIAL_ACTIVE_SEASON && record.emergingPlayer)
            .map((record) => record.emergingPlayer!.name),
        });
        const openingAuctionType = getAuctionTypeForSeason(INITIAL_ACTIVE_SEASON);
        const openingTeamByPlayer = new Map(
          Object.values(preparedPool.teams).flatMap((team) => team.squad.map((playerId) => [playerId, team.id] as const)),
        );
        playersMap = registerAuctionPlayers(Object.fromEntries(Object.entries(preparedPool.players).map(([id, player]) => {
          const teamId = openingTeamByPlayer.get(id) ?? null;
          return [id, {
            ...player,
            currentTeamId: teamId,
            isRetained: openingAuctionType === "mini" && teamId !== null,
            retainedByTeamId: openingAuctionType === "mini" ? teamId : null,
          }];
        })), INITIAL_ACTIVE_SEASON);
        teamsMap = Object.fromEntries(Object.entries(preparedPool.teams).map(([id, preparedTeam]) => {
          const official = openingAuctionType === "mini" ? OPENING_RETENTIONS[id] : undefined;
          const team = official ? { ...preparedTeam, openingRetentionDeduction: official.deduction } : preparedTeam;
          const retainedPlayers = openingAuctionType === "mini"
            ? getOfficialMiniAuctionKeeps(team, INITIAL_ACTIVE_SEASON, playersMap) ?? enforceMiniAuctionRetentionLimits(
                team,
                team.squad.filter((playerId) => Boolean(playersMap[playerId])),
                playersMap,
                INITIAL_ACTIVE_SEASON,
              )
            : [];
          const spentAmount = openingAuctionType === "mini"
            ? calculateMiniAuctionKeptSalary(retainedPlayers, id, playersMap, INITIAL_ACTIVE_SEASON)
              + getMiniRetentionDeduction(team, INITIAL_ACTIVE_SEASON)
            : 0;
          const totalPurse = openingAuctionType === "mini"
            ? getMiniAuctionPurseLakhs(team, INITIAL_ACTIVE_SEASON) : getTotalPurseLakhs();
          if (official) {
            const validation = validateMiniAuctionRetentions({ team, keptIds: retainedPlayers, players: playersMap, season: INITIAL_ACTIVE_SEASON });
            if (!validation.valid) throw new Error(`${team.name}: ${validation.errors.join(" ")}`);
          }
          return [id, {
            ...team,
            retainedPlayers,
            totalPurse,
            spentAmount,
            remainingPurse: Math.max(0, totalPurse - spentAmount),
            rtmCardsTotal: openingAuctionType === "mini" ? 0 : getRtmCardsForRetentions(0),
          }];
        }));
        if (openingAuctionType === "mini") {
          const retainedIds = new Set(Object.values(teamsMap).flatMap((team) => team.retainedPlayers));
          playersMap = Object.fromEntries(Object.entries(playersMap).map(([id, player]) => [id, {
            ...player,
            isRetained: retainedIds.has(id),
            retainedByTeamId: retainedIds.has(id) ? player.currentTeamId : null,
          }]));
        }
        set({
          saveId: newSaveId,
          playerMigrationVersion: undefined,
          saveCreatedAt: new Date().toISOString(),
          editorUsed: false,
          editorFirstUsedAt: null,
          fixtureSeed: uuidv4(),
          currentDate: getSeasonDates(INITIAL_ACTIVE_SEASON).retentionDate,
          currentSeason: INITIAL_ACTIVE_SEASON,
          auctionCycle: 1,
          players: playersMap,
          teams: teamsMap,
          userTeamId,
          auctionTargets: {},
          auctionTargetPriorities: {},
          playerOverrides: {},
          frozenPlayerAttributes: {},
          staffOverrides: {},
          frozenStaffAttributes: {},
          worldRules: setActiveWorldRules(DEFAULT_WORLD_RULES),
          playerShortlist: [],
          acceleratedPlanningState: null,
          userAcceleratedTargets: [],
          aiAcceleratedTargets: {},
          aiAcceleratedBackups: {},
          clubFigureTierOverrides: {},
          clubFigureProgression: {},
          offseasonStats: null,
          careerT20ProcessedOffseasonKeys: [],
          simulatedLeagueHistory: [],
          lastRolledOverSeason: null,
          careerSeasonArchives: [],
          minorRecordArchive: null,
          careerRelationships: emptyCareerRelationshipState(),
          careerIplProcessedMatchKeys: [],
          careerT20ProcessedMatchKeys: [],
          careerIplTrackingSeason: INITIAL_ACTIVE_SEASON,
          careerFastForwardTargetDate: null,
          homePitchSelections: createDefaultHomePitchSelections(),
          homeBoundaryDimensions: createDefaultHomeBoundaryDimensions(),
          boundaryPresetsByTeam: {},
          homeOutfieldSettings: createDefaultHomeOutfieldSettings(),
          outfieldProjectsByTeam: {},
          customPitchesByTeam: {},
          pitchProjectsByTeam: {},
          pitchPreparations: {},
          activeInjuries: {},
          injuryHistory: [],
          processedInjuryMatchIds: [],
          processedInjuryDateKeys: [],
          injuryReplacementRecords: [],
          tradeRecords: buildOpeningTradeRecords(playersMap),
          tradeNegotiations: [],
          tradeOffers: [],
          tradeNegotiationCooldowns: {},
          clubTradeLabels: {},
          developerActivity: [],
          availabilityPeriods: IPL_AVAILABILITY,
          reviewedAvailabilitySeason: INITIAL_ACTIVE_SEASON,
          processedAITradeDateKeys: [],
          auctionMarketProfile,
          retiredPlayerSnapshots: appendHistoricalRetirees(
            {},
            preparedPool,
            getReferencedRecordPlayerIds(initializedPlayers, []),
          ),
          lastCareerPostseasonSeason: null,
          lastCareerAgedSeason: INITIAL_ACTIVE_SEASON,
          lastCareerAuctionProcessedSeason: null,
          pendingRetirementIntake: 0,
          lastCareerRetirements: preparedPool.retirements,
          careerRetirementHistory: preparedPool.retirements,
          lastCareerGeneratedPlayerIds: preparedPool.generatedPlayers.map((player) => player.id),
          scoutingAssignments: [],
          scoutingReports: [],
          scoutingNetworks: {},
          careerStaff,
          delegateStaffToCeo: false,
          auction: {
            type: openingAuctionType,
            season: INITIAL_ACTIVE_SEASON,
            phase: "retention",
            allPlayerIds: [],
            soldPlayerIds: [],
            unsoldPlayerIds: [],
            currentLotIndex: 0,
            currentPlayer: null,
            currentBid: 0,
            currentHighBidderTeamId: null,
            biddingHistory: [],
            timerSeconds: 10,
            sets: [],
            currentSetIndex: 0,
            teamPurses: {},
            isAcceleratedPhase: false,
            rtm: null,
            soldFlash: null,
            unsoldFlash: null,
            saleHistory: [],
          },
          isSetupComplete: false,
          isPaused: false,
          speed: 1,
          skipSetSummary: null,
        });
      },

      refreshFloaterEligibility: async () => {
        const fresh = await fetchPlayersFromSupabase(true);
        if (!fresh.length) return;
        const eligibility = new Map(fresh.filter(player => typeof player.canFloat === "boolean").map(player => [player.id, player.canFloat]));
        set(state => ({ players: Object.fromEntries(Object.entries(state.players).map(([id, player]) => {
          const canFloat = state.playerOverrides[id]?.canFloat ?? eligibility.get(id);
          return [id, canFloat === undefined ? player : { ...player, canFloat }];
        })) }));
      },

      refreshPlayersFromSupabase: async (background = false) => {
        const { saveId, rosterRevision } = get();
        const known = background && rosterRevision?.saveId === saveId ? rosterRevision?.etag : undefined;
        const update = background && typeof window !== "undefined"
          ? await fetchRosterUpdate(known)
          : { players: await fetchPlayersFromSupabase(true), etag: undefined };
        if (!update || get().saveId !== saveId) return;
        const fetchedPlayers = update.players;
        if (fetchedPlayers.length === 0) {
          throw new Error("The player contract roster could not be loaded.");
        }
        const state = get();
        if (Object.keys(state.players).length === 0) return;

        const retiredPlayerIds = getRetiredPlayerIds(state);
        const refreshedRetiredSnapshots = { ...state.retiredPlayerSnapshots };
        const refreshedPlayers = Object.fromEntries(
          Object.entries(state.players).filter(([playerId]) => !retiredPlayerIds.has(playerId)),
        );
        const careerSeason = String(state.auction?.season ?? state.currentSeason);
        const finalSalesByPlayer = new Map<string, NonNullable<typeof state.auction>["saleHistory"][number]>();
        (state.auction?.saleHistory ?? []).forEach((sale) => finalSalesByPlayer.set(sale.playerId, sale));

        fetchedPlayers.forEach((freshPlayer) => {
          // Missing from the active map can mean retired, not newly added to
          // the database. Retirement history is authoritative for this save.
          if (retiredPlayerIds.has(freshPlayer.id)) {
            const snapshot = refreshedRetiredSnapshots[freshPlayer.id];
            if (snapshot && (snapshot.t20iStats?.matches ?? 0) === 0 && (freshPlayer.t20iStats?.matches ?? 0) > 0) {
              refreshedRetiredSnapshots[freshPlayer.id] = { ...snapshot, t20iStats: freshPlayer.t20iStats };
            }
            return;
          }
          const savedPlayer = state.players[freshPlayer.id];
          if (!savedPlayer) {
            refreshedPlayers[freshPlayer.id] = freshPlayer;
            return;
          }

          let iplHistory = mergePlayerIplHistory(freshPlayer.iplHistory, savedPlayer.iplHistory);
          if (state.currentSeason === INITIAL_ACTIVE_SEASON) {
            const canonicalOpeningContract = getPlayerSeasonHistory(freshPlayer.iplHistory, "2026");
            if (canonicalOpeningContract) {
              iplHistory = upsertPlayerIplHistory(iplHistory, canonicalOpeningContract);
            }
          }
          const finalSale = finalSalesByPlayer.get(savedPlayer.id);
          const existingCareerEntry = getPlayerSeasonHistory(iplHistory, careerSeason);

          if (finalSale) {
            iplHistory = upsertPlayerIplHistory(iplHistory, {
              teamId: finalSale.teamId,
              season: careerSeason,
              price: finalSale.price,
              isRtm: wasPlayerAcquiredViaRtm(finalSale),
            });
          } else if (savedPlayer.currentTeamId) {
            const team = state.teams[savedPlayer.currentTeamId];
            const isRetained = savedPlayer.isRetained || team?.retainedPlayers.includes(savedPlayer.id);
            const reconstructedPrice = existingCareerEntry?.price
              || (isRetained
                ? getPlayerRetentionCost(savedPlayer.id, team?.retainedPlayers ?? [savedPlayer.id], state.players)
                : savedPlayer.basePrice);

            iplHistory = upsertPlayerIplHistory(iplHistory, {
              teamId: savedPlayer.currentTeamId,
              season: careerSeason,
              price: reconstructedPrice,
              isRtm: existingCareerEntry?.isRtm,
            });
          }

          const savedIplStats = savedPlayer.iplStats;
          const freshIplStats = freshPlayer.iplStats;
          const bowlingBalls = Math.max(savedIplStats?.bowlingBalls ?? 0, freshIplStats.bowlingBalls ?? 0);
          const runsConceded = Math.max(savedIplStats?.runsConceded ?? 0, freshIplStats.runsConceded ?? 0);
          const wickets = Math.max(savedIplStats?.wickets ?? 0, freshIplStats.wickets ?? 0);
          const savedBestWickets = savedIplStats?.bestBowlingWickets ?? 0;
          const savedBestRuns = savedIplStats?.bestBowlingRuns ?? Number.POSITIVE_INFINITY;
          const freshBestWickets = freshIplStats.bestBowlingWickets ?? 0;
          const freshBestRuns = freshIplStats.bestBowlingRuns ?? Number.POSITIVE_INFINITY;
          const freshBestIsBetter = freshBestWickets > savedBestWickets
            || (freshBestWickets === savedBestWickets && freshBestWickets > 0 && freshBestRuns < savedBestRuns);
          const bestBowlingWickets = freshBestIsBetter ? freshBestWickets : savedBestWickets;
          const bestBowlingRuns = freshBestIsBetter ? freshBestRuns : savedBestRuns;

          refreshedPlayers[freshPlayer.id] = {
            ...freshPlayer,
            ...mergeT20IRetirement(savedPlayer, freshPlayer),
            basePrice: savedPlayer.basePrice,
            registrationSeason: savedPlayer.registrationSeason ?? (state.auction?.phase === "live" ? state.currentSeason : undefined),
            isIplRetired: savedPlayer.isIplRetired,
            iplRetirement: savedPlayer.iplRetirement,
            age: savedPlayer.age,
            currentBatting: savedPlayer.currentBatting,
            currentBowling: savedPlayer.currentBowling,
            potentialBatting: savedPlayer.potentialBatting,
            potentialBowling: savedPlayer.potentialBowling,
            potential: savedPlayer.potential,
            captaincy: savedPlayer.captaincy ?? freshPlayer.captaincy,
            reputation: savedPlayer.reputation ?? freshPlayer.reputation,
            country: savedPlayer.country ?? freshPlayer.country,
            careerState: savedPlayer.careerState,
            faceRecipe: savedPlayer.faceRecipe,
            currentTeamId: savedPlayer.currentTeamId,
            isRetained: savedPlayer.isRetained,
            retainedByTeamId: savedPlayer.retainedByTeamId,
            iplStats: {
              ...freshPlayer.iplStats,
              ...(savedPlayer.iplStats ?? {}),
              // These are cumulative career figures. Older saves may contain
              // zeros written before the database columns were populated, so
              // never let a smaller persisted value hide a newer DB baseline.
              matches: Math.max(savedPlayer.iplStats?.matches ?? 0, freshPlayer.iplStats?.matches ?? 0),
              innings: Math.max(savedPlayer.iplStats?.innings ?? 0, freshPlayer.iplStats?.innings ?? 0),
              notOuts: Math.max(savedPlayer.iplStats?.notOuts ?? 0, freshPlayer.iplStats?.notOuts ?? 0),
              runs: Math.max(savedPlayer.iplStats?.runs ?? 0, freshPlayer.iplStats?.runs ?? 0),
              ballsFaced: Math.max(savedPlayer.iplStats?.ballsFaced ?? 0, freshPlayer.iplStats?.ballsFaced ?? 0),
              battingAverage: (Math.max(savedPlayer.iplStats?.innings ?? 0, freshPlayer.iplStats?.innings ?? 0) - Math.max(savedPlayer.iplStats?.notOuts ?? 0, freshPlayer.iplStats?.notOuts ?? 0)) > 0
                ? Math.round((Math.max(savedPlayer.iplStats?.runs ?? 0, freshPlayer.iplStats?.runs ?? 0) / (Math.max(savedPlayer.iplStats?.innings ?? 0, freshPlayer.iplStats?.innings ?? 0) - Math.max(savedPlayer.iplStats?.notOuts ?? 0, freshPlayer.iplStats?.notOuts ?? 0))) * 100) / 100
                : (freshPlayer.iplStats.battingAverage || 0),
              strikeRate: Math.max(savedPlayer.iplStats?.ballsFaced ?? 0, freshPlayer.iplStats?.ballsFaced ?? 0) > 0
                ? Math.round((Math.max(savedPlayer.iplStats?.runs ?? 0, freshPlayer.iplStats?.runs ?? 0) / Math.max(savedPlayer.iplStats?.ballsFaced ?? 0, freshPlayer.iplStats?.ballsFaced ?? 0)) * 1000) / 10
                : (freshPlayer.iplStats.strikeRate || 0),
              highScore: Math.max(savedPlayer.iplStats?.highScore ?? 0, freshPlayer.iplStats?.highScore ?? 0),
              fifties: Math.max(savedPlayer.iplStats?.fifties ?? 0, freshPlayer.iplStats?.fifties ?? 0),
              hundreds: Math.max(savedPlayer.iplStats?.hundreds ?? 0, freshPlayer.iplStats?.hundreds ?? 0),
              fours: Math.max(savedPlayer.iplStats?.fours ?? 0, freshPlayer.iplStats?.fours ?? 0),
              sixes: Math.max(savedPlayer.iplStats?.sixes ?? 0, freshPlayer.iplStats?.sixes ?? 0),
              bowlingInnings: Math.max(savedIplStats?.bowlingInnings ?? 0, freshIplStats.bowlingInnings ?? 0),
              bowlingBalls,
              runsConceded,
              wickets,
              bowlingAverage: wickets > 0 ? Math.round((runsConceded / wickets) * 100) / 100 : 0,
              economy: bowlingBalls > 0 ? Math.round((runsConceded / (bowlingBalls / 6)) * 100) / 100 : 0,
              bestBowlingWickets,
              bestBowlingRuns: Number.isFinite(bestBowlingRuns) ? bestBowlingRuns : 0,
              bestBowlingFigures: bestBowlingWickets > 0 && Number.isFinite(bestBowlingRuns)
                ? `${bestBowlingWickets}/${bestBowlingRuns}`
                : (freshIplStats.bestBowlingFigures || "-"),
              fourWickets: Math.max(savedIplStats?.fourWickets ?? 0, freshIplStats.fourWickets ?? 0),
              fiveWickets: Math.max(savedIplStats?.fiveWickets ?? 0, freshIplStats.fiveWickets ?? 0),
              catches: Math.max(savedIplStats?.catches ?? 0, freshIplStats.catches ?? 0),
              stumpings: Math.max(savedIplStats?.stumpings ?? 0, freshIplStats.stumpings ?? 0),
              runOuts: Math.max(savedIplStats?.runOuts ?? 0, freshIplStats.runOuts ?? 0),
            },
            careerStats: {
              batting: {
                matches: Math.max(savedPlayer.careerStats?.batting.matches ?? 0, freshPlayer.careerStats?.batting.matches ?? 0),
                innings: Math.max(savedPlayer.careerStats?.batting.innings ?? 0, freshPlayer.careerStats?.batting.innings ?? 0),
                runs: Math.max(savedPlayer.careerStats?.batting.runs ?? 0, freshPlayer.careerStats?.batting.runs ?? 0),
                average: freshPlayer.careerStats?.batting.average || savedPlayer.careerStats?.batting.average || 0,
                strikeRate: freshPlayer.careerStats?.batting.strikeRate || savedPlayer.careerStats?.batting.strikeRate || 0,
                fifties: Math.max(savedPlayer.careerStats?.batting.fifties ?? 0, freshPlayer.careerStats?.batting.fifties ?? 0),
                hundreds: Math.max(savedPlayer.careerStats?.batting.hundreds ?? 0, freshPlayer.careerStats?.batting.hundreds ?? 0),
              },
              bowling: {
                matches: Math.max(savedPlayer.careerStats?.bowling.matches ?? 0, freshPlayer.careerStats?.bowling.matches ?? 0),
                wickets: Math.max(savedPlayer.careerStats?.bowling.wickets ?? 0, freshPlayer.careerStats?.bowling.wickets ?? 0),
                economy: freshPlayer.careerStats?.bowling.economy || savedPlayer.careerStats?.bowling.economy || 0,
                average: freshPlayer.careerStats?.bowling.average || savedPlayer.careerStats?.bowling.average || 0,
                bestFigures: freshPlayer.careerStats?.bowling.bestFigures || savedPlayer.careerStats?.bowling.bestFigures || "-",
              },
            },
            iplHistory,
            powerplayBatting: freshPlayer.powerplayBatting,
            middleOversBatting: freshPlayer.middleOversBatting,
            deathBatting: freshPlayer.deathBatting,
            powerplayBowling: freshPlayer.powerplayBowling,
            middleOversBowling: freshPlayer.middleOversBowling,
            deathBowling: freshPlayer.deathBowling,
            stamina: freshPlayer.stamina,
            consistency: freshPlayer.consistency,
            battingConsistency: freshPlayer.battingConsistency,
            bowlingConsistency: freshPlayer.bowlingConsistency,
            bowlingEconomyControl: savedPlayer.careerState?.lastDevelopmentSeason !== undefined
              ? savedPlayer.bowlingEconomyControl ?? freshPlayer.bowlingEconomyControl
              : freshPlayer.bowlingEconomyControl,
            bigMatchRating: freshPlayer.bigMatchRating,
            pressureRating: freshPlayer.pressureRating,
            battingAggression: freshPlayer.battingAggression ?? freshPlayer.aggression,
            aggression: freshPlayer.aggression ?? freshPlayer.battingAggression,
            fieldingRating: freshPlayer.fieldingRating,
            wicketkeepingRating: freshPlayer.wicketkeepingRating,
            injuryProneness: freshPlayer.injuryProneness,
            paceRating: freshPlayer.paceRating,
            spinRating: freshPlayer.spinRating,
          };
        });
        Object.entries(state.playerOverrides).forEach(([playerId, override]) => {
          const player = refreshedPlayers[playerId];
          if (player) refreshedPlayers[playerId] = enforceBattingPositionEligibility({ ...player, ...override });
        });
        const currentPlayerId = state.auction?.currentPlayer?.id;
        const refreshedCurrentPlayer = currentPlayerId
          ? refreshedPlayers[currentPlayerId] ?? state.auction?.currentPlayer ?? null
          : null;
        const refreshedSummary = state.skipSetSummary
          ? {
              ...state.skipSetSummary,
              results: state.skipSetSummary.results.map((result) => ({
                ...result,
                player: refreshedPlayers[result.player.id] ?? result.player,
              })),
            }
          : null;

        const refreshedMarketPlayers = registerAuctionPlayers(applyAuctionMarketRatings(
          refreshedPlayers,
          state.auctionMarketProfile ?? createAuctionMarketProfile(Object.values(refreshedPlayers)),
          state.auction?.season === INITIAL_ACTIVE_SEASON,
        ), state.currentSeason);
        set({
          rosterRevision: update.etag ? { saveId, etag: update.etag } : undefined,
          playerMigrationVersion: undefined,
          players: refreshedMarketPlayers,
          retiredPlayerSnapshots: refreshedRetiredSnapshots,
          teams: Object.fromEntries(Object.entries(state.teams).map(([teamId, team]) => [teamId, {
            ...team,
            squad: team.squad.filter((id) => !retiredPlayerIds.has(id)),
            retainedPlayers: team.retainedPlayers.filter((id) => !retiredPlayerIds.has(id)),
            captainContinuityId: team.captainContinuityId && retiredPlayerIds.has(team.captainContinuityId)
              ? null
              : team.captainContinuityId,
          }])),
          auction: state.auction
            ? {
                ...state.auction,
                allPlayerIds: state.auction.allPlayerIds.filter((id) => !retiredPlayerIds.has(id)),
                soldPlayerIds: state.auction.soldPlayerIds.filter((id) => !retiredPlayerIds.has(id)),
                unsoldPlayerIds: state.auction.unsoldPlayerIds.filter((id) => !retiredPlayerIds.has(id)),
                sets: state.auction.sets.map((set) => ({
                  ...set,
                  playerIds: set.playerIds.filter((id) => !retiredPlayerIds.has(id)),
                })),
                currentPlayer: currentPlayerId && retiredPlayerIds.has(currentPlayerId) ? null : refreshedCurrentPlayer,
                ...(currentPlayerId && retiredPlayerIds.has(currentPlayerId)
                  ? { currentBid: 0, currentHighBidderTeamId: null, biddingHistory: [] }
                  : {}),
              }
            : null,
          auctionTargets: removeResolvedAuctionTargets(state.auctionTargets, retiredPlayerIds),
          auctionTargetPriorities: removeResolvedAuctionTargets(state.auctionTargetPriorities, retiredPlayerIds),
          skipSetSummary: refreshedSummary,
        });
      },

      retainPlayer: (playerId) => {
        const { teams, userTeamId, players, auction, currentSeason } = get();
        const team = teams[userTeamId];
        if (!team) return;
        if (team.retainedPlayers.includes(playerId)) return;

        const player = players[playerId];
        if (!player) return;
        if (auction?.type === "mini") {
          if (player.setForRelease) return;
          if (!team.squad.includes(playerId) || player.currentTeamId !== userTeamId) return;
          const newRetained = [...team.retainedPlayers, playerId];
          const validation = validateMiniAuctionRetentions({ team, keptIds: newRetained, players, season: currentSeason });
          if (!validation.valid) return;
          set((state) => ({
            teams: {
              ...state.teams,
              [userTeamId]: {
                ...team,
                retainedPlayers: newRetained,
                totalPurse: getMiniAuctionPurseLakhs(team, currentSeason),
                remainingPurse: validation.remainingPurse,
                spentAmount: validation.totalSalary + getMiniRetentionDeduction(team, currentSeason),
              },
            },
            players: {
              ...state.players,
              [playerId]: { ...player, isRetained: true, retainedByTeamId: userTeamId },
            },
          }));
          return;
        }
        if (team.retainedPlayers.length >= getMaxTotalRetentions()) return;
        if (!isPlayerAuctionEligible(player)) return;

        const isPlayerCapped = player.isCapped || player.nationality === "Overseas";
        const cappedCount = team.retainedPlayers.filter((id) => {
          const p = players[id];
          return p && (p.isCapped || p.nationality === "Overseas");
        }).length;
        const uncappedCount = team.retainedPlayers.length - cappedCount;

        if (isPlayerCapped && cappedCount >= getMaxCappedRetentions()) return;
        if (!isPlayerCapped && uncappedCount >= getMaxUncappedRetentions()) return;

        const newRetained = [...team.retainedPlayers, playerId];
        const newTotalCost = calculateTotalRetentionCost(newRetained, players);

        set((state) => ({
          teams: {
            ...state.teams,
            [userTeamId]: {
              ...team,
              retainedPlayers: newRetained,
              remainingPurse: getTotalPurseLakhs() - newTotalCost,
              spentAmount: newTotalCost,
            },
          },
          players: {
            ...state.players,
            [playerId]: { ...player, isRetained: true, retainedByTeamId: userTeamId },
          },
        }));
      },

      releaseRetention: (playerId) => {
        const { teams, userTeamId, players, auction, currentSeason } = get();
        const team = teams[userTeamId];
        if (!team) return;
        if (!team.retainedPlayers.includes(playerId)) return;

        const player = players[playerId];
        if (auction?.type === "mega" && player?.megaTradeRetentionSeason === currentSeason && player.lastTradedToTeamId === userTeamId) return;
        const newRetained = team.retainedPlayers.filter((id) => id !== playerId);
        const newTotalCost = auction?.type === "mini"
          ? calculateMiniAuctionKeptSalary(newRetained, userTeamId, players, currentSeason) + getMiniRetentionDeduction(team, currentSeason)
          : calculateTotalRetentionCost(newRetained, players);
        const totalPurse = auction?.type === "mini" ? getMiniAuctionPurseLakhs(team, currentSeason) : getTotalPurseLakhs();

        set((state) => ({
          teams: {
            ...state.teams,
            [userTeamId]: {
              ...team,
              retainedPlayers: newRetained,
              totalPurse,
              remainingPurse: Math.max(0, totalPurse - newTotalCost),
              spentAmount: newTotalCost,
            },
          },
          players: {
            ...state.players,
            [playerId]: { ...player, isRetained: false, retainedByTeamId: null },
          },
        }));
      },

      autoRetainPlayers: () => {
        const { teams, userTeamId, players, auction, currentSeason } = get();
        const team = teams[userTeamId];
        if (!team) return;

        if (auction?.type === "mini") {
          const autoRetainedIds = getOfficialMiniAuctionKeeps(team, currentSeason, players) ?? selectAIMiniAuctionKeeps(team, players, currentSeason, get().availabilityPeriods, [...get().injuryHistory, ...Object.values(get().activeInjuries)], previousFinish(get(),team.id));
          const validation = validateMiniAuctionRetentions({ team, keptIds: autoRetainedIds, players, season: currentSeason });
          if (!validation.valid) return;
          const retainedSet = new Set(autoRetainedIds);
          const updatedPlayers = { ...players };
          team.squad.forEach((playerId) => {
            const player = updatedPlayers[playerId];
            if (!player) return;
            updatedPlayers[playerId] = {
              ...player,
              isRetained: retainedSet.has(playerId),
              retainedByTeamId: retainedSet.has(playerId) ? userTeamId : null,
            };
          });
          set({
            teams: {
              ...teams,
              [userTeamId]: {
                ...team,
                retainedPlayers: autoRetainedIds,
                totalPurse: getMiniAuctionPurseLakhs(team, currentSeason),
                remainingPurse: validation.remainingPurse,
                spentAmount: validation.totalSalary + getMiniRetentionDeduction(team, currentSeason),
                rtmCardsTotal: 0,
              },
            },
            players: updatedPlayers,
          });
          return;
        }

        const resetTeams = { ...teams };
        const resetPlayers = { ...players };

        team.retainedPlayers.forEach((pid) => {
          const p = resetPlayers[pid];
          if (p) resetPlayers[pid] = { ...p, isRetained: false, retainedByTeamId: null };
        });

        resetTeams[userTeamId] = {
          ...team,
          retainedPlayers: [],
          remainingPurse: getTotalPurseLakhs(),
          spentAmount: 0,
        };

        const autoRetainedIds = decideAIRetentions(resetTeams[userTeamId], resetPlayers, currentSeason);

        autoRetainedIds.forEach((pid) => {
          const p = resetPlayers[pid];
          if (p) resetPlayers[pid] = { ...p, isRetained: true, retainedByTeamId: userTeamId };
        });

        const newTotalCost = calculateTotalRetentionCost(autoRetainedIds, resetPlayers);

        set({
          teams: {
            ...teams,
            [userTeamId]: {
              ...team,
              retainedPlayers: autoRetainedIds,
              remainingPurse: getTotalPurseLakhs() - newTotalCost,
              spentAmount: newTotalCost,
            },
          },
          players: resetPlayers,
        });
      },

      refreshSeasonAvailability: (international) => {
        const state = get();
        const periods = reviewSeasonAvailability(state.availabilityPeriods, state.currentSeason, state.currentDate, state.activeInjuries, state.injuryHistory, international, state.players);
        if (periods.length === state.availabilityPeriods.length && periods.every((period, index) => period === state.availabilityPeriods[index])) return;
        const changes: DeveloperActivity[] = state.availabilityPeriods.flatMap(previous => {
          const period = periods.find(candidate => candidate.id === previous.id);
          if (period === previous) return [];
          return [{
            id: [previous.id, "review", state.currentDate, period?.status, period?.endsOn].join(":"),
            season: previous.season, date: state.currentDate, category: "availability" as const,
            title: (state.players[previous.playerId]?.name ?? previous.playerId) + (period && period.status !== "cleared" ? " · availability updated" : " · availability cleared"),
            detail: period ? period.reason + " · " + iplAvailabilityWindow(period) : previous.reason,
          }];
        });
        set({ availabilityPeriods: periods, developerActivity: mergeDeveloperActivity(state.developerActivity, changes) });
      },

      confirmRetentions: () => {
        get().refreshSeasonAvailability();
        const currentState = get();
        const { teams, userTeamId } = currentState;
        const retiredPlayerIds = getRetiredPlayerIds(currentState);
        const activePlayers = Object.fromEntries(
          Object.entries(currentState.players).filter(([playerId]) => !retiredPlayerIds.has(playerId)),
        );
        const auctionMarketProfile = normalizeAuctionMarketProfile(
          currentState.auctionMarketProfile,
          Object.values(activePlayers),
        );
        const seed = auctionSeed(currentState.saveId || currentState.fixtureSeed, currentState.currentSeason);
        const marketPlayers = registerAuctionPlayers(applyAuctionMarketRatings(
          activePlayers,
          auctionMarketProfile,
          currentState.currentSeason === INITIAL_ACTIVE_SEASON,
        ), currentState.currentSeason);
        const players = Object.fromEntries(Object.entries(marketPlayers).map(([id, player]) => [
          id,
          isPlayerAuctionEligible(player)
            ? player
            : { ...player, isRetained: false, retainedByTeamId: null },
        ]));

        if (currentState.auction?.type === "mini") {
          const selections: Record<string, string[]> = {};
          const releases: Record<string, Record<string, ReleaseRecord>> = {};
          const reviewEvents: DeveloperActivity[] = [];
          for (const team of Object.values(teams)) {
            const official = getOfficialMiniAuctionKeeps(team, currentState.currentSeason, players);
            const review = team.id !== userTeamId && !official
              ? reviewAIMiniAuctionRetentions(team, players, currentState.currentSeason, currentState.availabilityPeriods,
                  [...currentState.injuryHistory, ...Object.values(currentState.activeInjuries)], previousFinish(currentState,team.id))
              : undefined;
            const keptIds = team.id === userTeamId ? team.retainedPlayers : official ?? review?.keptIds ?? [];
            Object.entries(review?.releases ?? {}).forEach(([id, detail]) => reviewEvents.push({
              id: "mini-retention-release:" + currentState.currentSeason + ":" + id,
              season: currentState.currentSeason, date: currentState.currentDate, category: "auction",
              title: team.name + " released " + players[id].name, detail,
            }));
            const validation = validateMiniAuctionRetentions({
              team,
              keptIds,
              players,
              season: currentState.currentSeason,
            });
            // Never enter an auction with an impossible or negative purse.
            // The UI exposes the user-team validation; AI selection is also
            // checked here so corrupted saves cannot bypass the invariant.
            if (!validation.valid) return;
            selections[team.id] = keptIds;
            const records: Record<string, ReleaseRecord> = {};
            const previousContracts = official ? OPENING_RETENTIONS[team.id]?.released ?? []
              : team.squad.flatMap(id => players[id]?.currentTeamId === team.id
                ? [[id, getMiniAuctionContractPrice(players[id], team.id, currentState.currentSeason)] as const] : []);
            for (const [id, salary] of previousContracts) {
              const player = players[id];
              if (!player || keptIds.includes(id) || player.isIplRetired) continue;
              const covered = keptIds.some(other => players[other]?.role === player.role &&
                Math.max(players[other].currentBatting, players[other].currentBowling) >=
                Math.max(player.currentBatting, player.currentBowling));
              records[id] = { salary, reason: review?.releaseReasons[id] ?? (covered ? "cover" : "cost") };
            }
            releases[team.id] = records;
          }

          const keptByPlayer = new Map<string, string>();
          Object.entries(selections).forEach(([teamId, playerIds]) => {
            playerIds.forEach((playerId) => keptByPlayer.set(playerId, teamId));
          });
          const updatedPlayers = Object.fromEntries(Object.entries(players).map(([playerId, player]) => {
            const retainedTeamId = keptByPlayer.get(playerId);
            if (!retainedTeamId) {
              const previousTeam = player.currentTeamId ? teams[player.currentTeamId] : undefined;
              const releasedCaptain = previousTeam?.captainContinuityId === playerId;
              return [playerId, {
                ...player,
                currentTeamId: null,
                isRetained: false,
                retainedByTeamId: null,
                iplCaptaincyUninterestedThroughSeason: releasedCaptain
                  ? currentState.currentSeason
                  : player.iplCaptaincyUninterestedThroughSeason,
              }];
            }
            const contractPrice = getMiniAuctionContractPrice(
              player,
              retainedTeamId,
              currentState.currentSeason,
            );
            return [playerId, {
              ...player,
              currentTeamId: retainedTeamId,
              isRetained: true,
              retainedByTeamId: retainedTeamId,
              iplHistory: upsertPlayerIplHistory(player.iplHistory, {
                teamId: retainedTeamId,
                season: String(currentState.currentSeason),
                price: contractPrice,
              }),
            }];
          })) as Record<string, Player>;

          const updatedTeams = Object.fromEntries(Object.values(teams).map((team) => {
            const keptIds = selections[team.id];
            const totalSalary = calculateMiniAuctionKeptSalary(
              keptIds,
              team.id,
              players,
              currentState.currentSeason,
            ) + getMiniRetentionDeduction(team, currentState.currentSeason);
            const totalPurse = getMiniAuctionPurseLakhs(team, currentState.currentSeason);
            return [team.id, {
              ...team,
              totalPurse,
              retainedPlayers: keptIds,
              squad: keptIds,
              captainContinuityId: keptIds.includes(team.captainContinuityId ?? "")
                ? team.captainContinuityId
                : null,
              viceCaptainContinuityId: keptIds.includes(team.viceCaptainContinuityId ?? "")
                ? team.viceCaptainContinuityId
                : null,
              spentAmount: totalSalary,
              remainingPurse: Math.max(0, totalPurse - totalSalary),
              overseasPlayersCurrent: keptIds.filter(
                (playerId) => updatedPlayers[playerId]?.nationality === "Overseas",
              ).length,
              rtmCardsTotal: 0,
              rtmCardsUsed: 0,
            }];
          })) as Record<string, Team>;
          resetAuctionQuirks();
          const allPlayerIds = getAvailableAuctionPlayerIds(updatedPlayers, updatedTeams, currentState.currentSeason, currentState.availabilityPeriods);
          const sets = buildAuctionSets(allPlayerIds.map((id) => updatedPlayers[id]).filter(Boolean), false, seed);
          const teamPurses = buildInitialTeamPurses(updatedTeams);
          const dates = getSeasonDates(currentState.currentSeason);
          set((state) => ({
            teams: updatedTeams,
            players: updatedPlayers,
            auctionMarketProfile,
            currentDate: dates.auctionDate,
            developerActivity: mergeDeveloperActivity(state.developerActivity, reviewEvents),
            isSetupComplete: true,
            auction: state.auction ? {
              ...state.auction,
              phase: "live",
              recruitment: buildBoards(updatedTeams, updatedPlayers, allPlayerIds, true, state.careerStaff, seed,
                { season: currentState.currentSeason, releases }),
              allPlayerIds,
              sets,
              teamPurses,
              rtm: null,
            } : null,
          }));
          return;
        }

        // Never release a superstar acquired with a pre-mega trade commitment,
        // including when loading a save created partway through retention.
        const userRequired = (teams[userTeamId]?.squad ?? []).filter((id) => players[id]?.megaTradeRetentionSeason === currentState.currentSeason && players[id]?.lastTradedToTeamId === userTeamId);
        if (userRequired.some((id) => !teams[userTeamId]?.retainedPlayers.includes(id))) return;

        // Fresh per-auction AI quirks (fuzzed roster targets, temperament,
        // budget envelopes) — sampled once per auction inside the engine
        resetAuctionQuirks();

        // Build player pool: all non-retained players
        const allPlayerIds = Object.values(players)
          .filter((p) => !retiredPlayerIds.has(p.id) && !p.isRetained && !isIplAuctionWithdrawn(p.id, currentState.currentSeason, currentState.availabilityPeriods) && isPlayerAuctionEligible(p))
          .map((p) => p.id);

        // AI teams: engine weighs each player's estimated worth against the
        // retention slab costs (loyalty DNA, reputation, age, potential…)
        const updatedTeams = { ...teams };
        const updatedPlayers = { ...players };

        // A completed-season squad is only the retention candidate list. Once
        // retention choices are being confirmed, every unretained player is
        // formally released before the auction begins.
        Object.entries(updatedPlayers).forEach(([playerId, player]) => {
          if (player.isRetained) return;
          updatedPlayers[playerId] = {
            ...player,
            currentTeamId: null,
            retainedByTeamId: null,
          };
        });

        Object.values(teams).forEach((team) => {
          if (team.id === userTeamId) return;

          const retainedIds = decideAIRetentions({
            ...team,
            squad: team.squad.filter(id => !isIplAuctionWithdrawn(id, currentState.currentSeason, currentState.availabilityPeriods)
              || players[id]?.megaTradeRetentionSeason === currentState.currentSeason),
          }, players, currentState.currentSeason);
          const releasedCaptainId = team.captainContinuityId;
          if (
            releasedCaptainId
            && !retainedIds.includes(releasedCaptainId)
            && updatedPlayers[releasedCaptainId]
          ) {
            updatedPlayers[releasedCaptainId] = {
              ...updatedPlayers[releasedCaptainId],
              iplCaptaincyUninterestedThroughSeason: get().currentSeason,
            };
          }
          retainedIds.forEach((pid) => {
            const p = players[pid];
            if (!p) return;
            const retentionCost = getPlayerRetentionCost(pid, retainedIds, players);
            const updatedHistory = [
              ...p.iplHistory.filter((h) => h.season !== getActiveSeasonYear()),
              { teamId: team.id, season: getActiveSeasonYear(), price: retentionCost },
            ];
            updatedPlayers[pid] = {
              ...p,
              isRetained: true,
              retainedByTeamId: team.id,
              currentTeamId: team.id,
              iplHistory: updatedHistory,
            };
            const poolIdx = allPlayerIds.indexOf(pid);
            if (poolIdx !== -1) allPlayerIds.splice(poolIdx, 1);
          });

          const totalCost = calculateTotalRetentionCost(retainedIds, updatedPlayers);

          updatedTeams[team.id] = {
            ...team,
            retainedPlayers: retainedIds,
            captainContinuityId: retainedIds.includes(team.captainContinuityId ?? "")
              ? team.captainContinuityId
              : null,
            viceCaptainContinuityId: retainedIds.includes(team.viceCaptainContinuityId ?? "")
              ? team.viceCaptainContinuityId
              : null,
            remainingPurse: getTotalPurseLakhs() - totalCost,
            spentAmount: totalCost,
            squad: retainedIds,
            // The previous season's full-squad counter must not survive the
            // retention cut. Auction eligibility reads this field directly.
            overseasPlayersCurrent: retainedIds.filter(
              (playerId) => updatedPlayers[playerId]?.nationality === "Overseas",
            ).length,
            // RTM cards = 6 minus number of retentions (per IPL rules)
            rtmCardsTotal: getRtmCardsForRetentions(retainedIds.length),
          };
        });

        // User team retentions history update
        const userTeam = updatedTeams[userTeamId];
        const releasedUserCaptainId = userTeam.captainContinuityId;
        if (
          releasedUserCaptainId
          && !userTeam.retainedPlayers.includes(releasedUserCaptainId)
          && updatedPlayers[releasedUserCaptainId]
        ) {
          updatedPlayers[releasedUserCaptainId] = {
            ...updatedPlayers[releasedUserCaptainId],
            iplCaptaincyUninterestedThroughSeason: get().currentSeason,
          };
        }
        const validUserRetainedPlayers = userTeam.retainedPlayers.filter((pid) => (
          Boolean(updatedPlayers[pid]) && isPlayerAuctionEligible(updatedPlayers[pid])
        ));
        validUserRetainedPlayers.forEach((pid) => {
          const p = updatedPlayers[pid];
          if (!p) return;
          const retentionCost = getPlayerRetentionCost(pid, validUserRetainedPlayers, players);
          const updatedHistory = [
            ...p.iplHistory.filter((h) => h.season !== getActiveSeasonYear()),
            { teamId: userTeamId, season: getActiveSeasonYear(), price: retentionCost },
          ];
          updatedPlayers[pid] = {
            ...p,
            isRetained: true,
            retainedByTeamId: userTeamId,
            currentTeamId: userTeamId,
            iplHistory: updatedHistory,
          };
        });

        updatedTeams[userTeamId] = {
          ...userTeam,
          retainedPlayers: validUserRetainedPlayers,
          squad: validUserRetainedPlayers,
          captainContinuityId: validUserRetainedPlayers.includes(userTeam.captainContinuityId ?? "")
            ? userTeam.captainContinuityId
            : null,
          viceCaptainContinuityId: validUserRetainedPlayers.includes(userTeam.viceCaptainContinuityId ?? "")
            ? userTeam.viceCaptainContinuityId
            : null,
          overseasPlayersCurrent: validUserRetainedPlayers.filter(
            (playerId) => updatedPlayers[playerId]?.nationality === "Overseas",
          ).length,
          rtmCardsTotal: getRtmCardsForRetentions(validUserRetainedPlayers.length),
        };

        const sets = buildAuctionSets(
          allPlayerIds.map((id) => updatedPlayers[id]).filter(Boolean), false, seed, true
        );

        const teamPurses = buildInitialTeamPurses(updatedTeams);
        const dates = getSeasonDates(get().currentSeason);

        set((state) => ({
          teams: updatedTeams,
          players: updatedPlayers,
          auctionMarketProfile,
          currentDate: dates.auctionDate,
          isSetupComplete: true,
          auction: state.auction
            ? {
                ...state.auction,
                phase: "live",
              recruitment: buildBoards(updatedTeams, updatedPlayers, allPlayerIds, false, state.careerStaff, seed,
                { season: currentState.currentSeason, releases: {} }),
                allPlayerIds,
                sets,
                teamPurses,
              }
            : null,
        }));
      },

      startAuction: () => {
        const { auction, players, teams } = get();
        if (!auction || auction.phase !== "live") return;

        if (auction.currentPlayer) {
          // Resuming a live auction must not erase a bid, an RTM or its timer.
          if (!auction.rtm && !auction.soldFlash && !auction.unsoldFlash) scheduleAIBids(auction.currentPlayer);
          return;
        }
        _hammerLotId = null;
        const updatedTeams = { ...teams };

        let activeSets = auction.sets;
        const seed = auctionSeed(get().saveId || get().fixtureSeed, auction.season);
        if (activeSets?.length && !auction.currentPlayer && auction.currentSetIndex === 0
          && !auction.soldPlayerIds.length && !auction.unsoldPlayerIds.length
          && activeSets.every(set => set.currentIndex === 0 && !set.id.startsWith("accelerated"))) {
          activeSets = buildAuctionSets(auction.allPlayerIds.flatMap(id => {
            const player = players[id];
            return player && !isIplAuctionWithdrawn(id, auction.season, get().availabilityPeriods) ? [player] : [];
          }), false, seed, auction.type === "mega");
        }
        if (!activeSets || activeSets.length === 0) {
          const resolvedPlayerIds = [...auction.soldPlayerIds, ...auction.unsoldPlayerIds];
          const availablePlayerIds = getAvailableAuctionPlayerIds(players, teams, auction.season, get().availabilityPeriods, resolvedPlayerIds);
          const availablePlayers = availablePlayerIds
            .map((playerId) => players[playerId])
            .filter(Boolean)
            .map((player) => ({ ...player, isRetained: false, retainedByTeamId: null, currentTeamId: null }));
          activeSets = buildAuctionSets(availablePlayers, false, seed, auction.type === "mega");
          set((state) => ({
            players: Object.fromEntries(Object.entries(state.players).map(([playerId, player]) => [
              playerId,
              availablePlayerIds.includes(playerId)
                ? { ...player, isRetained: false, retainedByTeamId: null, currentTeamId: null }
                : player,
            ])),
            auction: state.auction ? {
              ...state.auction,
              allPlayerIds: Array.from(new Set([
                ...state.auction.soldPlayerIds,
                ...state.auction.unsoldPlayerIds,
                ...availablePlayerIds,
              ])),
              sets: activeSets,
              currentSetIndex: 0,
            } : null,
          }));
        }

        if (activeSets.length === 0) return;

        const next = pickNextLot(activeSets);
        if (!next) return;

        const currentSet = activeSets[next.setIndex];
        const playerId = currentSet.playerIds[next.playerIndex];
        const player = get().players[playerId];
        if (!player) return;

        set((state) => ({
          teams: updatedTeams,
          auction: state.auction
            ? {
                ...state.auction,
                sets: activeSets,
                recruitment: state.auction.recruitment && state.auction.recruitment[state.userTeamId] && !state.auction.recruitment[state.userTeamId].userTargets
                  ? { ...state.auction.recruitment, [state.userTeamId]: { ...state.auction.recruitment[state.userTeamId], userTargets: { ...state.auctionTargets } } }
                  : state.auction.recruitment,
                currentSetIndex: next.setIndex,
                currentPlayer: player,
                currentBid: player.basePrice,
                currentHighBidderTeamId: null,
                biddingHistory: [],
                timerSeconds: 10,
                rtm: null,
                soldFlash: null,
                unsoldFlash: null,
              }
            : null,
        }));

        // Fresh lot — reset AI valuation cache and kick off first round
        resetLotCache();
        scheduleAIBids(player);
      },

      placeBid: (teamId, amount) => {
        const { auction, teams, players } = get();
        if (!auction?.currentPlayer || auction.rtm || auction.soldFlash || auction.unsoldFlash || isIplAuctionWithdrawn(auction.currentPlayer.id, auction.season, get().availabilityPeriods)) return;

        const team = teams[teamId];
        const expected = auction.currentHighBidderTeamId ? getNextBidAmount(auction.currentBid) : auction.currentBid;
        if (!team || auction.phase !== "live" || teamId === auction.currentHighBidderTeamId || amount !== expected) return;
        if (teamId === get().userTeamId) {
          if (!canTeamBidOnPlayer(team, auction.currentPlayer, players, false).canBid ||
              !canTeamAffordBid(team, amount, players, auction.isAcceleratedPhase ? "accelerated-5-plus-5" : "original")) return;
        } else if (!canAIBidAtAmount(team, auction.currentPlayer, amount, auction.currentPlayer.id,
          players, liveBidContext(auction, auction.currentPlayer.id))) return;

        const updates = processBid(amount, teamId, auction.biddingHistory);

        set((state) => ({
          auction: state.auction ? { ...state.auction, ...updates } : null,
        }));
        if (teamId === get().userTeamId && auction.sets?.length) scheduleAIBids(auction.currentPlayer);
      },

      passBid: () => {
        const { auction, players } = get();
        if (!auction?.currentPlayer) return;
        simulateRemainingBids(auction.currentPlayer);
      },

      // ---- RTM: user is original team, AI is winner ----

      exerciseRtm: () => {
        const { auction, teams, userTeamId, players } = get();
        if (!auction?.rtm || auction.rtm.phase !== "offer") return;
        if (auction.rtm.originalTeamId !== userTeamId) return;
        if (!auction.currentPlayer) return;

        const { winnerTeamId, baseAmount } = auction.rtm;
        const userTeam = teams[userTeamId];
        if (userTeam && !canTeamAffordBid(userTeam, baseAmount, players)) return; // Cannot afford RTM

        const player = auction.currentPlayer;
        const winner = teams[winnerTeamId];
        if (!winner) return;
        const counterAmount = getAiRtmCounter(baseAmount, getRtmBidderValuation(auction, winner, players), rtmBudget(winner));
        if (counterAmount > baseAmount) {
          set((s) => ({
            auction: s.auction?.rtm
              ? {
                  ...s.auction,
                  rtm: { ...s.auction.rtm, phase: "original_match" as const, raisedAmount: counterAmount, timerSeconds: 15 },
                }
              : s.auction,
          }));
        } else {
          // AI doesn't counter → user gets player at baseAmount
          settleAuctionSale(player.id, userTeamId, baseAmount, true);
        }
      },

      declineRtm: () => {
        const { auction, userTeamId } = get();
        const rtm = auction?.rtm;
        if (!auction?.currentPlayer || rtm?.phase !== "offer" || rtm.originalTeamId !== userTeamId) return;
        settleAuctionSale(auction.currentPlayer.id, rtm.winnerTeamId, rtm.baseAmount);
      },

      // ---- RTM: user is winner, AI is original team ----

      raiseCounter: (amount) => {
        const { auction, teams, players, userTeamId } = get();
        if (!auction?.rtm || auction.rtm.phase !== "winner_counter") return;
        if (auction.rtm.winnerTeamId !== userTeamId) return;
        if (!auction.currentPlayer) return;

        const { originalTeamId, baseAmount } = auction.rtm;
        if (!Number.isFinite(amount) || amount < getNextBidAmount(baseAmount) || amount > (teams[userTeamId]?.remainingPurse ?? 0)) return;

        const originalTeam = teams[originalTeamId];
        const originalMatches = Boolean(originalTeam && originalTeam.remainingPurse >= amount
          && getRtmBidderValuation(auction, originalTeam, players) >= amount);
        settleAuctionSale(auction.currentPlayer.id, originalMatches ? originalTeamId : userTeamId, amount, originalMatches);
      },

      passCounter: () => {
        const { auction, userTeamId } = get();
        if (!auction?.rtm || auction.rtm.phase !== "winner_counter") return;
        if (auction.rtm.winnerTeamId !== userTeamId) return;
        if (!auction.currentPlayer) return;

        const { originalTeamId, baseAmount } = auction.rtm;
        settleAuctionSale(auction.currentPlayer.id, originalTeamId, baseAmount, true);
      },

      // ---- RTM: user is original team, counter-bid phase ----

      matchCounter: () => {
        const { auction, teams, userTeamId } = get();
        if (!auction?.rtm || auction.rtm.phase !== "original_match") return;
        if (auction.rtm.originalTeamId !== userTeamId) return;
        if (!auction.currentPlayer) return;

        const { raisedAmount } = auction.rtm;
        settleAuctionSale(auction.currentPlayer.id, userTeamId, raisedAmount, true);
      },

      foldToCounter: () => {
        const { auction, userTeamId } = get();
        if (!auction?.rtm || auction.rtm.phase !== "original_match") return;
        if (auction.rtm.originalTeamId !== userTeamId) return;
        if (!auction.currentPlayer) return;

        const { winnerTeamId, raisedAmount } = auction.rtm;
        settleAuctionSale(auction.currentPlayer.id, winnerTeamId, raisedAmount);
      },

      tickTimer: () => {
        const { auction, isPaused } = get();
        if (isPaused) return;
        if (!auction || auction.phase !== "live" || !auction.currentPlayer) return;
        if (auction.rtm) return;
        if (auction.soldFlash) return;
        if (auction.unsoldFlash) return;

        if (auction.timerSeconds <= 0) {
          hammerFall();
          return;
        }

        set((state) => ({
          auction: state.auction
            ? { ...state.auction, timerSeconds: state.auction.timerSeconds - 1 }
            : null,
        }));
      },

      tickRTMTimer: () => {
        const { auction, isPaused } = get();
        if (isPaused) return;
        if (!auction?.rtm) return;

        if (auction.rtm.timerSeconds <= 0) {
          // Auto-action on timeout based on phase and user role
          const { rtm } = auction;
          const { userTeamId } = get();
          if (rtm.phase === "offer" && rtm.originalTeamId === userTeamId) get().declineRtm();
          if (rtm.phase === "winner_counter" && rtm.winnerTeamId === userTeamId) get().passCounter();
          if (rtm.phase === "original_match" && rtm.originalTeamId === userTeamId) get().foldToCounter();
          return;
        }

        set((state) => ({
          auction: state.auction?.rtm
            ? { ...state.auction, rtm: { ...state.auction.rtm, timerSeconds: state.auction.rtm.timerSeconds - 1 } }
            : state.auction,
        }));
      },

      dismissSoldFlash: () => {
        const { auction } = get();
        if (auction?.phase !== "live" || (!auction.soldFlash && !auction.unsoldFlash)) return;
        advanceToNextLot();
      },

      setPaused: (paused: boolean) => {
        set({ isPaused: paused });
      },

      togglePaused: () => {
        set((state) => ({ isPaused: !state.isPaused }));
      },

      setUserTeam: (teamId: string) => {
        if (!get().teams[teamId]) return;
        set({ userTeamId: teamId });
      },

      increaseSpeed: () => {
        set((state) => {
          let nextSpeed = state.speed;
          if (state.speed === 1) nextSpeed = 2;
          else if (state.speed === 2) nextSpeed = 4;
          else if (state.speed === 4) nextSpeed = 8;
          return { speed: nextSpeed };
        });
      },

      decreaseSpeed: () => {
        set((state) => {
          let nextSpeed = state.speed;
          if (state.speed === 8) nextSpeed = 4;
          else if (state.speed === 4) nextSpeed = 2;
          else if (state.speed === 2) nextSpeed = 1;
          return { speed: nextSpeed };
        });
      },

      dismissSkipSetSummary: () => {
        const state = get();
        if (state.acceleratedPlanningState) {
          set({ skipSetSummary: null, isPaused: true });
        } else if (state.auction?.phase === "completed") {
          set({ skipSetSummary: null, isPaused: false });
        } else {
          set({ skipSetSummary: null, isPaused: false });
          advanceToNextLot();
        }
      },

      setAuctionTarget: (playerId, maxBidLakhs, priority = "medium") => {
        const { players, teams, userTeamId, auctionTargets, auction, currentSeason } = get();
        if (isIplAuctionWithdrawn(playerId, auction?.season ?? currentSeason, get().availabilityPeriods)) return;
        const player = players[playerId];
        const userTeam = teams[userTeamId];
        if (!player || !Number.isFinite(maxBidLakhs) || maxBidLakhs < player.basePrice) return;
        if (!userTeam) return;
        if (!canTeamBidOnPlayer(userTeam, player, players, false).canBid) return;
        if (!canTeamAffordBid(userTeam, player.basePrice, players)) return;
        if (auctionTargets[playerId] === undefined && Object.keys(auctionTargets).length >= getMaxAuctionTargets()) return;
        const legalMaxBid = roundDownToLegalBid(player.basePrice, maxBidLakhs);
        set((state) => ({
          auctionTargets: { ...state.auctionTargets, [playerId]: legalMaxBid },
          auctionTargetPriorities: { ...state.auctionTargetPriorities, [playerId]: priority },
        }));
      },

      removeAuctionTarget: (playerId) => {
        set((state) => {
          const auctionTargets = { ...state.auctionTargets };
          const auctionTargetPriorities = { ...state.auctionTargetPriorities };
          delete auctionTargets[playerId];
          delete auctionTargetPriorities[playerId];
          return { auctionTargets, auctionTargetPriorities };
        });
      },

      confirmUserAcceleratedTargets: (targets) => {
        const state = get();
        const { auction, players, teams, userTeamId } = state;
        if (!auction) return;

        const aiTargets: Record<string, string[]> = {};
        const aiBackups: Record<string, string[]> = {};
        Object.values(teams).forEach((team) => {
          if (team.id === userTeamId) return;
          const result = getAIAcceleratedNominationsAndBackups(team, auction.unsoldPlayerIds, players, auction);
          aiTargets[team.id] = result.targets;
          aiBackups[team.id] = result.backups;
        });

        set({
          userAcceleratedTargets: targets,
          aiAcceleratedTargets: aiTargets,
          aiAcceleratedBackups: aiBackups,
          acceleratedPlanningState: 'results',
        });
      },

      startAcceleratedAuctionFromPlanning: () => {
        const state = get();
        const { auction, players, userAcceleratedTargets, aiAcceleratedTargets, aiAcceleratedBackups } = state;
        if (!auction) return;

        const unsoldPlayers = acceleratedPool(auction.unsoldPlayerIds, players, [
          ...userAcceleratedTargets, ...Object.values(aiAcceleratedTargets).flat(), ...Object.values(aiAcceleratedBackups).flat(),
        ]);
        const allNominatedIds = new Set(unsoldPlayers.map(p => p.id));

        const updatedAuctionTargets = { ...state.auctionTargets };
        const updatedAuctionTargetPriorities = { ...state.auctionTargetPriorities };
        
        userAcceleratedTargets.forEach((id) => {
          const p = players[id];
          if (!p) return;
          const userTeam = state.teams[state.userTeamId];
          if (!userTeam) return;
          
          const ctx: AuctionContext = {
            remainingPlayerIds: Array.from(allNominatedIds),
            soldPlayerIds: auction.soldPlayerIds ?? [],
            currentLotIndex: auction.currentLotIndex,
            totalLots: auction.allPlayerIds.length,
            isAcceleratedPhase: true,
            auctionType: auction.type,
            season: String(auction.season), recruitment: auction.recruitment,
            unsold: auction.unsoldPlayerIds,
          };
          const valuation = getLotValuation(p.id, userTeam, p, players, ctx);
          
          updatedAuctionTargets[id] = Math.max(p.basePrice, valuation);
          updatedAuctionTargetPriorities[id] = "high";
        });

        if (unsoldPlayers.length > 0) {
          const acceleratedSets = [{
            id: "accelerated",
            name: "Accelerated Auction",
            playerIds: unsoldPlayers.map((p) => p.id),
            currentIndex: 0,
            isCompleted: false,
          }];

          const firstPlayer = unsoldPlayers[0];

          set((s) => ({
            acceleratedPlanningState: null,
            isPaused: false,
            auctionTargets: updatedAuctionTargets,
            auctionTargetPriorities: updatedAuctionTargetPriorities,
            auction: s.auction
              ? {
                  ...s.auction,
                  sets: acceleratedSets,
                  currentSetIndex: 0,
                  currentLotIndex: s.auction.currentLotIndex + 1,
                  currentPlayer: firstPlayer,
                  currentBid: firstPlayer.basePrice,
                  currentHighBidderTeamId: null,
                  biddingHistory: [],
                  timerSeconds: 10,
                  isAcceleratedPhase: true,
                  acceleratedPass: 1,
                  unsoldPlayerIds: auction.unsoldPlayerIds.filter(id => !allNominatedIds.has(id)),
                  soldFlash: null,
                  unsoldFlash: null,
                }
              : null,
          }));

          resetLotCache();
          scheduleAIBids(firstPlayer);
        } else {
          finishLiveAuction(auction);
        }
      },

      skipCurrentSet: () => {
        const state = get();
        const { auction, players, teams, userTeamId, auctionTargets, auctionTargetPriorities } = state;
        if (!auction || auction.phase !== "live" || auction.rtm) return;

        const currentSet = auction.sets[auction.currentSetIndex];
        if (!currentSet || currentSet.isCompleted) return;

        set({ speed: 1 });
        cancelPendingBid();
        _hammerLotId = null;

        const newTeams = { ...teams };
        const newPlayers = { ...players };
        const newSoldIds = [...(auction.soldPlayerIds ?? [])];
        const newUnsoldIds = [...(auction.unsoldPlayerIds ?? [])];
        const newSaleHistory = [...(auction.saleHistory ?? [])];
        let currentLotIndex = auction.currentLotIndex;

        const setPlayerIds = currentSet.playerIds;
        const startIndex = currentSet.currentIndex;
        const playersToAuctionIds = setPlayerIds.slice(startIndex);
        const pendingTargetIds = new Set(
          Object.keys(auctionTargets).filter(
            (id) => !auction.soldPlayerIds.includes(id) && !auction.unsoldPlayerIds.includes(id)
          )
        );

        const results: SkipSetResultItem[] = [];
        const totalLots = auction.sets?.reduce((sum, s) => sum + s.playerIds.length, 0) || auction.allPlayerIds?.length || 1;

        // The first player in this slice is the one already on the block, so it
        // keeps the current lot number; only subsequent players advance the lot.
        let isFirstProcessed = true;
        let userPurchasesDuringSkip = 0;

        playersToAuctionIds.forEach((playerId) => {
          const player = newPlayers[playerId];
          if (!player) return;

          const isCurrentLiveLot = isFirstProcessed && auction.currentPlayer?.id === player.id;
          if (!isFirstProcessed) currentLotIndex++;
          isFirstProcessed = false;
          if (!isCurrentLiveLot) resetLotCache();

          const ctx: AuctionContext = {
            remainingPlayerIds: remainingLots(auction, player.id, newSoldIds, newUnsoldIds),
            soldPlayerIds: newSoldIds,
            currentLotIndex,
            totalLots,
            isAcceleratedPhase: auction.isAcceleratedPhase,
            auctionType: auction.type,
            season: String(auction.season), recruitment: auction.recruitment,
            unsold: newUnsoldIds,
          };

          let currentBid = isCurrentLiveLot ? auction.currentBid : player.basePrice;
          let highBidderTeamId: string | null = isCurrentLiveLot
            ? auction.currentHighBidderTeamId
            : null;
          let biddingHistory: BidEntry[] = isCurrentLiveLot
            ? [...auction.biddingHistory]
            : [];

          let iterations = 0;
          const MAX_ITER = 300;
          const targetMaxBid = auctionTargets[player.id];
          const targetPriority = auctionTargetPriorities[player.id] ?? "medium";
          pendingTargetIds.delete(player.id);
          const protectedTargetReserve = getProtectedTargetReserve(
            player.id, pendingTargetIds, auctionTargets, auctionTargetPriorities, newTeams[userTeamId], newPlayers
          );
          while (iterations < MAX_ITER) {
            iterations++;
            const nextBid: number = highBidderTeamId ? getNextBidAmount(currentBid) : currentBid;

            const interested: Team[] = Object.values(newTeams).filter((t: Team): boolean => {
              if (t.id === highBidderTeamId) return false;
              if (t.id === userTeamId) {
                return targetMaxBid !== undefined && canTeamBidDuringSkip(
                  t, player, nextBid, player.id, newPlayers, ctx, userTeamId, targetMaxBid, protectedTargetReserve
                );
              }
              if (auction.isAcceleratedPhase) {
                return canAIBidAtAmount(t, player, nextBid, player.id, newPlayers, ctx);
              } else {
                return canAIBidAtAmount(t, player, nextBid, player.id, newPlayers, ctx);
              }
            });

            if (interested.length === 0) break;

            const bidder: Team | null | undefined = interested.find((team: Team) => team.id === userTeamId && targetMaxBid !== undefined)
              ?? pickBiddingTeam(interested, player, player.id, newPlayers, ctx, nextBid);
            if (!bidder) break;

            currentBid = nextBid;
            highBidderTeamId = bidder.id;
            biddingHistory = compactOffers([
              { teamId: bidder.id, amount: nextBid, timestamp: Date.now() },
              ...biddingHistory,
            ]);
          }

          if (!highBidderTeamId) {
            newUnsoldIds.push(player.id);
            results.push({
              player,
              status: "unsold",
              targetRemainsActive: targetMaxBid !== undefined && !auction.isAcceleratedPhase,
              targetMissReason: targetMaxBid !== undefined && auction.isAcceleratedPhase
                ? getTargetBidBlockReason(newTeams[userTeamId], player, player.basePrice, newPlayers, userPurchasesDuringSkip > 0, protectedTargetReserve) ?? "Too expensive"
                : undefined,
            });
          } else {
            let finalWinnerId = highBidderTeamId;
            let finalPrice = currentBid;
            let usedRtm = false;

            const rtmTeamId = findRTMEligibleTeam(player, newTeams, highBidderTeamId, currentBid, auction.season, newPlayers);

            if (rtmTeamId) {
              const rtmTeam = newTeams[rtmTeamId];
              const aiOrigValuation = rtmTeamId === userTeamId && targetMaxBid !== undefined
                ? targetMaxBid
                : getCachedValuation(rtmTeamId);
              const loyaltyBonus = 1.0 + (rtmTeam?.dna.loyalty ?? 50) / 100 * 0.25;
              const rtmCeiling = rtmTeamId === userTeamId ? aiOrigValuation : aiOrigValuation * loyaltyBonus;

              if (rtmCeiling >= currentBid && canAffordTargetRtm(rtmTeam, currentBid, newPlayers, rtmTeamId === userTeamId, targetPriority, protectedTargetReserve)) {
                const winnerTeam = newTeams[highBidderTeamId];
                const aiWinnerValuation = getCachedValuation(highBidderTeamId);

                if (aiWinnerValuation > currentBid * 1.05 && winnerTeam.remainingPurse >= currentBid * 1.05) {
                  const counterAmount = getAiRtmCounter(currentBid, aiWinnerValuation, rtmBudget(winnerTeam));

                  if (rtmCeiling >= counterAmount && canAffordTargetRtm(rtmTeam, counterAmount, newPlayers, rtmTeamId === userTeamId, targetPriority, protectedTargetReserve)) {
                    finalWinnerId = rtmTeamId;
                    finalPrice = counterAmount;
                    usedRtm = true;
                  } else {
                    finalWinnerId = highBidderTeamId;
                    finalPrice = counterAmount;
                  }
                } else {
                  finalWinnerId = rtmTeamId;
                  finalPrice = currentBid;
                  usedRtm = true;
                }
              }
            }

            // A skipped-auction target is a hard ceiling, including RTM counters.
            if (finalWinnerId === userTeamId && targetMaxBid !== undefined && rtmTeamId &&
                (finalPrice > targetMaxBid || (targetPriority !== "high" && newTeams[userTeamId].remainingPurse - finalPrice < protectedTargetReserve))) {
              finalWinnerId = rtmTeamId;
              finalPrice = currentBid;
              usedRtm = true;
            }

            const winnerTeam = newTeams[finalWinnerId];
            if (winnerTeam) {
              newTeams[finalWinnerId] = {
                ...winnerTeam,
                squad: [...winnerTeam.squad, player.id],
                remainingPurse: winnerTeam.remainingPurse - finalPrice,
                spentAmount: winnerTeam.spentAmount + finalPrice,
                rtmCardsUsed: usedRtm ? winnerTeam.rtmCardsUsed + 1 : winnerTeam.rtmCardsUsed,
                overseasPlayersCurrent:
                  player.nationality === "Overseas"
                    ? winnerTeam.overseasPlayersCurrent + 1
                    : winnerTeam.overseasPlayersCurrent,
              };
            }

            // Record the sale under the active IPL season, matching the
            // live settlement so skip-sold and live-sold
            // players have identical, accurate iplHistory.
            const updatedHistory = [
              ...player.iplHistory.filter((h) => h.season !== getActiveSeasonYear()),
              { teamId: finalWinnerId, season: getActiveSeasonYear(), price: finalPrice, purseLakhs: winnerTeam?.totalPurse, isRtm: usedRtm },
            ];

            newPlayers[player.id] = {
              ...player,
              currentTeamId: finalWinnerId,
              iplHistory: updatedHistory,
            };

            newSoldIds.push(player.id);

            newSaleHistory.push({
              playerId: player.id,
              teamId: finalWinnerId,
              price: finalPrice,
              lot: currentLotIndex,
              bids: biddingHistory,
            });

            let targetMissReason: string | undefined;
            if (targetMaxBid !== undefined && finalWinnerId !== userTeamId) {
              if (targetPriority !== "high" && newTeams[userTeamId].remainingPurse - finalPrice < protectedTargetReserve) {
                targetMissReason = "Funds reserved for higher-priority targets";
              } else if (usedRtm && finalPrice <= targetMaxBid) {
                targetMissReason = `${newTeams[finalWinnerId]?.name ?? finalWinnerId} exercised RTM`;
              } else if (finalPrice > targetMaxBid) {
                targetMissReason = "Too expensive";
              } else {
                targetMissReason = getTargetBidBlockReason(
                  newTeams[userTeamId], player, currentBid, newPlayers, userPurchasesDuringSkip > 0, protectedTargetReserve
                ) ?? "Too expensive";
              }
            }

            if (finalWinnerId === userTeamId) userPurchasesDuringSkip++;

            results.push({
              player: newPlayers[player.id],
              status: "sold",
              teamId: finalWinnerId,
              price: finalPrice,
              usedRtm,
              targetMissReason,
            });
          }
        });

        const updatedSets = auction.sets.map((s, i) => {
          if (i === auction.currentSetIndex) {
            return {
              ...s,
              currentIndex: s.playerIds.length,
              isCompleted: true,
            };
          }
          return s;
        });

        const updatedPurses: Record<string, { remaining: number; squadCount: number }> = {};
        Object.values(newTeams).forEach((t) => {
          updatedPurses[t.id] = { remaining: t.remainingPurse, squadCount: t.squad.length };
        });

        if (auction.isAcceleratedPhase) {
          ensureMinimumSquadSizes(newTeams, newPlayers, { allPlayerIds: auction.allPlayerIds, soldPlayerIds: newSoldIds, unsoldPlayerIds: newUnsoldIds, saleHistory: newSaleHistory });
          const updatedPurses: Record<string, { remaining: number; squadCount: number }> = {};
          Object.values(newTeams).forEach((t) => {
            updatedPurses[t.id] = { remaining: t.remainingPurse, squadCount: t.squad.length };
          });
          set({
            teams: newTeams,
            players: newPlayers,
            auctionTargets: removeResolvedAuctionTargets(auctionTargets, results.map((result) => result.player.id)),
            auctionTargetPriorities: removeResolvedAuctionTargets(auctionTargetPriorities, results.map((result) => result.player.id)),
            isPaused: false,
            skipSetSummary: null,
            auction: {
              ...auction,
              sets: updatedSets,
              phase: "completed",
              currentLotIndex,
              currentPlayer: null,
              soldPlayerIds: newSoldIds,
              unsoldPlayerIds: newUnsoldIds,
              saleHistory: newSaleHistory,
              teamPurses: updatedPurses,
              soldFlash: null,
              unsoldFlash: null,
              rtm: null,
            },
          });
          get().processCompletedAuctionCareer();
        } else {
          const soldResultIds = results
            .filter((result) => result.status === "sold")
            .map((result) => result.player.id);
          set({
            teams: newTeams,
            players: newPlayers,
            auctionTargets: removeResolvedAuctionTargets(auctionTargets, soldResultIds),
            auctionTargetPriorities: removeResolvedAuctionTargets(auctionTargetPriorities, soldResultIds),
            isPaused: true,
            skipSetSummary: {
              setIndex: auction.currentSetIndex,
              setName: currentSet.name,
              results,
            },
            auction: {
              ...auction,
              sets: updatedSets,
              currentLotIndex,
              soldPlayerIds: newSoldIds,
              unsoldPlayerIds: newUnsoldIds,
              saleHistory: newSaleHistory,
              teamPurses: updatedPurses,
              soldFlash: null,
              unsoldFlash: null,
              rtm: null,
            },
          });
        }
      },

      skipAllAuction: async () => {
        const state = get();
        const { auction, players, teams, userTeamId, auctionTargets, auctionTargetPriorities } = state;
        if (!auction || auction.phase !== "live" || auction.rtm) return;

        cancelPendingBid();
        _hammerLotId = null;

        const newTeams = { ...teams };
        const newPlayers = { ...players };
        let newSoldIds = [...(auction.soldPlayerIds ?? [])];
        let newUnsoldIds = [...(auction.unsoldPlayerIds ?? [])];
        let newSaleHistory = [...(auction.saleHistory ?? [])];
        let currentLotIndex = auction.currentLotIndex;
        const totalLots = auction.allPlayerIds.length;
        // The asynchronous simulation yields to the browser. Freeze the live
        // countdown until the new ledger and purses are committed together.
        set({ isPaused: true });
        const targetResults = new Map<string, SkipSetResultItem>();
        let userPurchasesDuringSkip = 0;
        const resolvedPlayerIds = new Set<string>([
          ...newSoldIds,
          ...Object.values(newTeams).flatMap((team) => team.squad),
        ]);
        let lastBrowserYieldAt = performance.now();
        const yieldToBrowserIfNeeded = async () => {
          if (performance.now() - lastBrowserYieldAt < 12) return;
          await new Promise<void>((resolve) => window.setTimeout(resolve, 0));
          lastBrowserYieldAt = performance.now();
        };

        // Gather all remaining players across all remaining sets
        const remainingPlayerIds: string[] = [];
        
        // 1. Current set remaining players
        const currentSet = auction.sets[auction.currentSetIndex];
        if (currentSet && !currentSet.isCompleted) {
          remainingPlayerIds.push(...currentSet.playerIds.slice(currentSet.currentIndex));
        }

        // 2. Future sets players
        for (let i = auction.currentSetIndex + 1; i < auction.sets.length; i++) {
          remainingPlayerIds.push(...auction.sets[i].playerIds);
        }

        const pendingTargetIds = new Set(remainingPlayerIds.filter((id) => auctionTargets[id] !== undefined));
        let isFirstProcessed = true;
        const simulateOne = (playerId: string, recall?: string[]) => {
          const player = newPlayers[playerId];
          if (!player) return;
          // A player can only be resolved once. Defensive de-duplication here
          // prevents overlapping/legacy auction sets from charging a team and
          // appending the same player to its squad twice.
          if (resolvedPlayerIds.has(playerId) || newUnsoldIds.includes(playerId)) return;

          const isCurrentLiveLot = !recall && isFirstProcessed && auction.currentPlayer?.id === player.id;
          isFirstProcessed = false;
          if (!isCurrentLiveLot) resetLotCache();

          const ctx: AuctionContext = {
            remainingPlayerIds: recall ?? remainingLots(auction, player.id, newSoldIds, newUnsoldIds),
            soldPlayerIds: newSoldIds,
            currentLotIndex,
            totalLots,
            isAcceleratedPhase: !!recall || auction.isAcceleratedPhase,
            acceleratedPass: recall ? 1 : auction.acceleratedPass,
            auctionType: auction.type,
            season: String(auction.season), recruitment: auction.recruitment,
            unsold: newUnsoldIds,
          };

          let currentBid = isCurrentLiveLot ? auction.currentBid : player.basePrice;
          let highBidderTeamId: string | null = isCurrentLiveLot
            ? auction.currentHighBidderTeamId
            : null;
          let biddingHistory: BidEntry[] = isCurrentLiveLot
            ? [...auction.biddingHistory]
            : [];

          let iterations = 0;
          const MAX_ITER = 300;
          const targetMaxBid = auctionTargets[player.id];
          const targetPriority = auctionTargetPriorities[player.id] ?? "medium";
          pendingTargetIds.delete(player.id);
          const protectedTargetReserve = getProtectedTargetReserve(
            player.id, pendingTargetIds, auctionTargets, auctionTargetPriorities, newTeams[userTeamId], newPlayers
          );
          while (iterations < MAX_ITER) {
            iterations++;
            const nextBid: number = highBidderTeamId ? getNextBidAmount(currentBid) : currentBid;

            const interested: Team[] = Object.values(newTeams).filter((t: Team): boolean => {
              if (t.id === highBidderTeamId) return false;
              return canTeamBidDuringSkip(t, player, nextBid, player.id, newPlayers, ctx, userTeamId, targetMaxBid, protectedTargetReserve, true);
            });

            if (interested.length === 0) break;

            const bidder: Team | null | undefined = interested.find((team: Team) => team.id === userTeamId && targetMaxBid !== undefined)
              ?? pickBiddingTeam(interested, player, player.id, newPlayers, ctx, nextBid);
            if (!bidder) break;

            currentBid = nextBid;
            highBidderTeamId = bidder.id;
            biddingHistory = compactOffers([
              { teamId: bidder.id, amount: nextBid, timestamp: Date.now() },
              ...biddingHistory,
            ]);
          }

          if (!highBidderTeamId) {
            newUnsoldIds.push(player.id);
            if (targetMaxBid !== undefined) {
              targetResults.set(player.id, {
                player,
                status: "unsold",
                targetMissReason: getTargetBidBlockReason(
                  newTeams[userTeamId], player, player.basePrice, newPlayers, userPurchasesDuringSkip > 0, protectedTargetReserve
                ) ?? "Too expensive",
              });
            }
          } else {
            let finalWinnerId = highBidderTeamId;
            let finalPrice = currentBid;
            let usedRtm = false;

            const rtmTeamId = findRTMEligibleTeam(player, newTeams, highBidderTeamId, currentBid, auction.season, newPlayers);

            if (rtmTeamId) {
              const rtmTeam = newTeams[rtmTeamId];
              const aiOrigValuation = rtmTeamId === userTeamId && targetMaxBid !== undefined
                ? targetMaxBid
                : getCachedValuation(rtmTeamId) || getLotValuation(player.id, rtmTeam, player, newPlayers, ctx);
              const loyaltyBonus = 1.0 + (rtmTeam?.dna.loyalty ?? 50) / 100 * 0.25;
              const rtmCeiling = rtmTeamId === userTeamId ? aiOrigValuation : aiOrigValuation * loyaltyBonus;

              if (rtmCeiling >= currentBid && canAffordTargetRtm(rtmTeam, currentBid, newPlayers, rtmTeamId === userTeamId, targetPriority, protectedTargetReserve)) {
                const winnerTeam = newTeams[highBidderTeamId];
                const aiWinnerValuation = getCachedValuation(highBidderTeamId) || getLotValuation(player.id, winnerTeam, player, newPlayers, ctx);

                if (aiWinnerValuation > currentBid * 1.05 && winnerTeam.remainingPurse >= currentBid * 1.05) {
                  const counterAmount = getAiRtmCounter(currentBid, aiWinnerValuation, rtmBudget(winnerTeam));

                  if (rtmCeiling >= counterAmount && canAffordTargetRtm(rtmTeam, counterAmount, newPlayers, rtmTeamId === userTeamId, targetPriority, protectedTargetReserve)) {
                    finalWinnerId = rtmTeamId;
                    finalPrice = counterAmount;
                    usedRtm = true;
                  } else {
                    finalWinnerId = highBidderTeamId;
                    finalPrice = counterAmount;
                  }
                } else {
                  finalWinnerId = rtmTeamId;
                  finalPrice = currentBid;
                  usedRtm = true;
                }
              }
            }

            if (finalWinnerId === userTeamId && targetMaxBid !== undefined && rtmTeamId &&
                (finalPrice > targetMaxBid || (targetPriority !== "high" && newTeams[userTeamId].remainingPurse - finalPrice < protectedTargetReserve))) {
              finalWinnerId = rtmTeamId;
              finalPrice = currentBid;
              usedRtm = true;
            }

            const winnerTeam = newTeams[finalWinnerId];
            if (winnerTeam) {
              newTeams[finalWinnerId] = {
                ...winnerTeam,
                squad: [...winnerTeam.squad, player.id],
                remainingPurse: winnerTeam.remainingPurse - finalPrice,
                spentAmount: winnerTeam.spentAmount + finalPrice,
                rtmCardsUsed: usedRtm ? winnerTeam.rtmCardsUsed + 1 : winnerTeam.rtmCardsUsed,
                overseasPlayersCurrent:
                  player.nationality === "Overseas"
                    ? winnerTeam.overseasPlayersCurrent + 1
                    : winnerTeam.overseasPlayersCurrent,
              };
            }

            const updatedHistory = [
              ...player.iplHistory.filter((h) => h.season !== getActiveSeasonYear()),
              { teamId: finalWinnerId, season: getActiveSeasonYear(), price: finalPrice, purseLakhs: winnerTeam?.totalPurse, isRtm: usedRtm },
            ];

            newPlayers[player.id] = {
              ...player,
              currentTeamId: finalWinnerId,
              iplHistory: updatedHistory,
            };

            newSoldIds.push(player.id);
            resolvedPlayerIds.add(player.id);

            newSaleHistory.push({
              playerId: player.id,
              teamId: finalWinnerId,
              price: finalPrice,
              lot: currentLotIndex,
              bids: biddingHistory,
            });

            if (targetMaxBid !== undefined) {
              let targetMissReason: string | undefined;
              if (finalWinnerId !== userTeamId) {
                if (targetPriority !== "high" && newTeams[userTeamId].remainingPurse - finalPrice < protectedTargetReserve) {
                  targetMissReason = "Funds reserved for higher-priority targets";
                } else if (usedRtm && finalPrice <= targetMaxBid) {
                  targetMissReason = `${newTeams[finalWinnerId]?.name ?? finalWinnerId} exercised RTM`;
                } else if (finalPrice > targetMaxBid) {
                  targetMissReason = "Too expensive";
                } else {
                  targetMissReason = getTargetBidBlockReason(
                    newTeams[userTeamId], player, currentBid, newPlayers, userPurchasesDuringSkip > 0, protectedTargetReserve
                  ) ?? "Too expensive";
                }
              }
              targetResults.set(player.id, {
                player: newPlayers[player.id],
                status: "sold",
                teamId: finalWinnerId,
                price: finalPrice,
                usedRtm,
                targetMissReason,
              });
              if (finalWinnerId === userTeamId) userPurchasesDuringSkip++;
            }
          }
          currentLotIndex++;
        };

        // Simulate all remaining players in regular sets
        for (let index = 0; index < remainingPlayerIds.length; index += 1) {
          simulateOne(remainingPlayerIds[index]);
          await yieldToBrowserIfNeeded();
        }

        const updatedSets = auction.sets.map((s) => ({
          ...s,
          currentIndex: s.playerIds.length,
          isCompleted: true,
        }));

        // Skip All delegates nominations for every club. Process the same
        // single recall pass with the same RTM, reserve and target checks.
        if (!auction.isAcceleratedPhase && newUnsoldIds.length) {
          const nominations = newUnsoldIds.filter(id => auctionTargets[id] !== undefined);
          const planning = { ...auction, soldPlayerIds: newSoldIds, unsoldPlayerIds: newUnsoldIds, currentLotIndex };
          resetLotCache();
          for (const team of Object.values(newTeams)) {
            const { targets, backups } = getAIAcceleratedNominationsAndBackups(team, newUnsoldIds, newPlayers, planning);
            nominations.push(...targets, ...backups);
            await yieldToBrowserIfNeeded();
          }
          const recall = acceleratedPool(newUnsoldIds, newPlayers, nominations).map(p => p.id);
          const recalled = new Set(recall);
          newUnsoldIds = newUnsoldIds.filter(id => !recalled.has(id));
          for (const id of recall) if (auctionTargets[id] !== undefined) pendingTargetIds.add(id);
          for (let index = 0; index < recall.length; index++) {
            simulateOne(recall[index], recall.slice(index + 1));
            await yieldToBrowserIfNeeded();
          }
        }

        // Supplement only squads below the legal minimum.
        ensureMinimumSquadSizes(newTeams, newPlayers, { allPlayerIds: auction.allPlayerIds, soldPlayerIds: newSoldIds, unsoldPlayerIds: newUnsoldIds, saleHistory: newSaleHistory });

        const updatedPurses: Record<string, { remaining: number; squadCount: number }> = {};
        Object.values(newTeams).forEach((t) => {
          updatedPurses[t.id] = { remaining: t.remainingPurse, squadCount: t.squad.length };
        });

        const completedTargetResults = Array.from(targetResults.values());

        set({
          teams: newTeams,
          players: newPlayers,
          auctionTargets: {},
          auctionTargetPriorities: {},
          isPaused: completedTargetResults.length > 0,
          acceleratedPlanningState: null,
          userAcceleratedTargets: [],
          aiAcceleratedTargets: {},
          aiAcceleratedBackups: {},
          skipSetSummary: completedTargetResults.length > 0 ? {
            setIndex: -1,
            setName: "Target Results",
            results: completedTargetResults,
          } : null,
          auction: {
            ...auction,
            sets: updatedSets,
            phase: "completed",
            currentLotIndex,
            currentPlayer: null,
            soldPlayerIds: newSoldIds,
            unsoldPlayerIds: newUnsoldIds,
            saleHistory: newSaleHistory,
            teamPurses: updatedPurses,
            soldFlash: null,
            unsoldFlash: null,
          },
        });
        get().processCompletedAuctionCareer();
      },

      setPlayerShortlist: (playerIds) => set((state) => ({
        playerShortlist: Array.from(new Set(playerIds)).filter((playerId) => Boolean(state.players[playerId])),
      })),

      setPlayerPortrait: (playerId, recipe) => {
        if (recipe !== null && !isFaceRecipe(recipe)) return;
        const faceRecipe = recipe && copyFaceRecipe(recipe);
        set((state) => {
          const player = state.players[playerId];
          if (!player) return state;
          const updated = { ...player, faceRecipe };
          return {
            players: { ...state.players, [playerId]: updated },
            auction: state.auction?.currentPlayer?.id === playerId
              ? { ...state.auction, currentPlayer: { ...state.auction.currentPlayer, faceRecipe } }
              : state.auction,
          };
        });
      },

      applyPlayerEdit: (playerId, patch, frozenKeys) => {
        if (!hasEditorAccess()) return;
        const state = get();
        const player = state.players[playerId];
        if (!player) return;

        const players = withEditedPlayer(state, playerId, patch);

        const persistedPatch = Object.fromEntries(
          Object.entries(patch).filter(([key]) => !SAVE_OWNED_PLAYER_FIELDS.has(key as keyof Player)),
        ) as Partial<Player>;

        const nextFreezes = { ...state.frozenPlayerAttributes };
        if (frozenKeys) {
          if (frozenKeys.length === 0) delete nextFreezes[playerId];
          else nextFreezes[playerId] = Object.fromEntries(frozenKeys.map((key) => [key, players[playerId][key]])) as Partial<Player>;
        } else if (nextFreezes[playerId]) {
          nextFreezes[playerId] = Object.fromEntries(
            Object.keys(nextFreezes[playerId]).map((key) => [key, players[playerId][key as keyof Player]]),
          ) as Partial<Player>;
        }

        setEditorState({
          players,
          playerOverrides: {
            ...state.playerOverrides,
            [playerId]: { ...state.playerOverrides[playerId], ...persistedPatch },
          },
          frozenPlayerAttributes: nextFreezes,
          auction: state.auction?.currentPlayer?.id === playerId
            ? { ...state.auction, currentPlayer: players[playerId] }
            : state.auction,
        });
      },

      resetPlayerToDatabase: async (playerId) => {
        if (!await refreshEditorAccess()) return "unavailable";
        const fetchedPlayers = await fetchPlayersFromSupabase();
        if (!hasEditorAccess()) return "unavailable";
        if (fetchedPlayers.length === 0) return "unavailable";
        const freshPlayer = fetchedPlayers.find((candidate) => candidate.id === playerId);
        const state = get();
        if (!freshPlayer || !state.players[playerId]) return "not-in-database";

        const patch = Object.fromEntries(
          DATABASE_RESETTABLE_PLAYER_FIELDS.map((key) => [key, freshPlayer[key]]),
        ) as Partial<Player>;
        if (state.players[playerId].careerState?.faceRecipe && patch.faceRecipe === undefined) patch.faceRecipe = null;
        const { [playerId]: _override, ...playerOverrides } = state.playerOverrides;
        const { [playerId]: _frozen, ...frozenPlayerAttributes } = state.frozenPlayerAttributes;
        const players = withEditedPlayer(state, playerId, patch);

        setEditorState({
          players,
          playerOverrides,
          frozenPlayerAttributes,
          auction: state.auction?.currentPlayer?.id === playerId
            ? { ...state.auction, currentPlayer: players[playerId] }
            : state.auction,
        });
        return "reset";
      },

      setPlayerInjury: (playerId, injury) => {
        if (!hasEditorAccess()) return;
        const state = get();
        const player = state.players[playerId];
        if (!player) return;

        const { [playerId]: existing, ...activeInjuries } = state.activeInjuries;
        const injuryHistory = existing
          ? [{ ...existing, endedOn: state.currentDate, resolution: "recovered" as const }, ...state.injuryHistory]
          : state.injuryHistory;

        if (!injury) {
          setEditorState({ activeInjuries, injuryHistory });
          return;
        }

        const definition = INJURY_CATALOGUE.find((candidate) => candidate.id === injury.conditionId);
        if (!definition) return;
        const daysOut = Math.max(1, Math.round(injury.daysOut));
        const created = createPlayerInjury({
          player,
          teamId: player.currentTeamId ?? "UNSOLD",
          season: state.currentSeason,
          date: state.currentDate,
          source: "background",
          seed: `editor:${state.currentDate}:${playerId}:${injury.conditionId}`,
          category: definition.category,
          conditionId: injury.conditionId,
        });
        const returnDate = addInjuryDays(state.currentDate, daysOut);
        setEditorState({
          activeInjuries: {
            ...activeInjuries,
            [playerId]: {
              ...created,
              actualReturnDate: returnDate,
              estimatedReturnEarliest: returnDate,
              estimatedReturnLatest: returnDate,
            },
          },
          injuryHistory,
        });
      },

      setPlayerContractPrice: (playerId, priceLakhs) => {
        if (!hasEditorAccess()) return;
        const state = get();
        const player = state.players[playerId];
        if (!player || !player.currentTeamId) return;
        const season = String(state.auction?.season ?? state.currentSeason);
        const price = Math.max(0, Math.round(priceLakhs));
        const previousPrice = getPlayerCurrentContractPrice(state, player);
        const team = state.teams[player.currentTeamId];
        const delta = price - previousPrice;

        setEditorState({
          players: {
            ...state.players,
            [playerId]: {
              ...player,
              iplHistory: upsertPlayerContractHistory(player.iplHistory, { teamId: player.currentTeamId, season, price }),
              openingContractPrice: player.openingContractSeason === Number(season) ? price : player.openingContractPrice,
            },
          },
          teams: team
            ? {
                ...state.teams,
                [team.id]: {
                  ...team,
                  remainingPurse: team.remainingPurse - delta,
                  spentAmount: Math.max(0, team.spentAmount + delta),
                },
              }
            : state.teams,
          auction: state.auction
            ? {
                ...state.auction,
                saleHistory: state.auction.saleHistory.map((sale) => (
                  sale.playerId === playerId ? { ...sale, price } : sale
                )),
              }
            : state.auction,
        });
      },

      transferPlayer: (playerId, toTeamId, salaryLakhs) => {
        if (!hasEditorAccess()) return false;
        const state = get();
        const player = state.players[playerId];
        if (!player) return false;
        if (state.auction?.phase === "live") return false;
        const fromTeamId = player.currentTeamId;
        if (fromTeamId === toTeamId) return false;
        if (toTeamId && (player.isIplRetired || !state.teams[toTeamId])) return false;

        const season = String(state.auction?.season ?? state.currentSeason);
        const previousPrice = getPlayerCurrentContractPrice(state, player);
        const salary = toTeamId ? Math.max(0, Math.round(salaryLakhs ?? previousPrice)) : 0;
        const overseasCount = (squad: string[]) => squad.filter((id) => state.players[id]?.nationality !== "Indian").length;

        const teams = { ...state.teams };
        const fromTeam = fromTeamId ? teams[fromTeamId] : undefined;
        if (fromTeam) {
          const squad = fromTeam.squad.filter((id) => id !== playerId);
          const remainingPurse = fromTeam.remainingPurse + previousPrice;
          teams[fromTeam.id] = {
            ...fromTeam,
            squad,
            retainedPlayers: fromTeam.retainedPlayers.filter((id) => id !== playerId),
            remainingPurse,
            spentAmount: Math.max(0, fromTeam.totalPurse - remainingPurse),
            overseasPlayersCurrent: overseasCount(squad),
            captainContinuityId: fromTeam.captainContinuityId === playerId ? null : fromTeam.captainContinuityId,
            viceCaptainContinuityId: fromTeam.viceCaptainContinuityId === playerId ? null : fromTeam.viceCaptainContinuityId,
          };
        }
        const toTeam = toTeamId ? teams[toTeamId] : undefined;
        if (toTeam) {
          const squad = toTeam.squad.includes(playerId) ? toTeam.squad : [...toTeam.squad, playerId];
          const remainingPurse = toTeam.remainingPurse - salary;
          teams[toTeam.id] = {
            ...toTeam,
            squad,
            remainingPurse,
            spentAmount: Math.max(0, toTeam.totalPurse - remainingPurse),
            overseasPlayersCurrent: overseasCount(squad),
          };
        }

        const players = {
          ...state.players,
          [playerId]: {
            ...player,
            currentTeamId: toTeamId,
            isRetained: false,
            retainedByTeamId: null,
            iplHistory: upsertPlayerContractHistory(player.iplHistory, { teamId: toTeamId ?? "UNSOLD", season, price: salary }),
          },
        };
        const existingInjury = state.activeInjuries[playerId];

        setEditorState({
          players,
          teams,
          activeInjuries: existingInjury && toTeamId
            ? { ...state.activeInjuries, [playerId]: { ...existingInjury, teamId: toTeamId } }
            : state.activeInjuries,
          auction: state.auction
            ? {
                ...state.auction,
                saleHistory: toTeamId
                  ? state.auction.saleHistory.map((sale) => (
                      sale.playerId === playerId ? { ...sale, teamId: toTeamId, price: salary } : sale
                    ))
                  : state.auction.saleHistory.filter((sale) => sale.playerId !== playerId),
                soldPlayerIds: toTeamId
                  ? state.auction.soldPlayerIds
                  : state.auction.soldPlayerIds.filter((id) => id !== playerId),
              }
            : state.auction,
        });
        return true;
      },

      skipToAcceleratedAuction: (preserveUserPurse = false) => {
        const state = get();
        const { auction, players, teams, userTeamId, auctionTargets, auctionTargetPriorities } = state;
        if (!auction || auction.phase !== "live" || auction.rtm) return;

        cancelPendingBid();
        _hammerLotId = null;

        const newTeams = { ...teams };
        const newPlayers = { ...players };
        let newSoldIds = [...(auction.soldPlayerIds ?? [])];
        let newUnsoldIds = [...(auction.unsoldPlayerIds ?? [])];
        let newSaleHistory = [...(auction.saleHistory ?? [])];
        let currentLotIndex = auction.currentLotIndex;
        const totalLots = auction.allPlayerIds.length;

        const remainingPlayerIds: string[] = [];

        const currentSet = auction.sets[auction.currentSetIndex];
        if (currentSet && !currentSet.isCompleted) {
          remainingPlayerIds.push(...currentSet.playerIds.slice(currentSet.currentIndex));
        }

        for (let i = auction.currentSetIndex + 1; i < auction.sets.length; i++) {
          remainingPlayerIds.push(...auction.sets[i].playerIds);
        }

        const pendingTargetIds = new Set(remainingPlayerIds.filter((id) => auctionTargets[id] !== undefined));
        let isFirstProcessed = true;
        const simulateOne = (playerId: string) => {
          const player = newPlayers[playerId];
          if (!player) return;
          if (
            newSoldIds.includes(playerId)
            || Object.values(newTeams).some((team) => team.squad.includes(playerId))
          ) return;

          const isCurrentLiveLot = isFirstProcessed && auction.currentPlayer?.id === player.id;
          isFirstProcessed = false;
          if (!isCurrentLiveLot) resetLotCache();

          const ctx: AuctionContext = {
            remainingPlayerIds: remainingLots(auction, player.id, newSoldIds, newUnsoldIds),
            soldPlayerIds: newSoldIds,
            currentLotIndex,
            totalLots,
            isAcceleratedPhase: auction.isAcceleratedPhase,
            auctionType: auction.type,
            season: String(auction.season), recruitment: auction.recruitment,
            unsold: newUnsoldIds,
          };

          let currentBid = isCurrentLiveLot ? auction.currentBid : player.basePrice;
          let highBidderTeamId: string | null = isCurrentLiveLot
            ? auction.currentHighBidderTeamId
            : null;
          let biddingHistory: BidEntry[] = isCurrentLiveLot
            ? [...auction.biddingHistory]
            : [];

          let iterations = 0;
          const MAX_ITER = 300;
          const targetMaxBid = auctionTargets[player.id];
          const targetPriority = auctionTargetPriorities[player.id] ?? "medium";
          pendingTargetIds.delete(player.id);
          const protectedTargetReserve = getProtectedTargetReserve(
            player.id, pendingTargetIds, auctionTargets, auctionTargetPriorities, newTeams[userTeamId], newPlayers
          );
          while (iterations < MAX_ITER) {
            iterations++;
            const nextBid: number = highBidderTeamId ? getNextBidAmount(currentBid) : currentBid;

            const interested: Team[] = Object.values(newTeams).filter((t: Team): boolean => {
              if (t.id === highBidderTeamId) return false;
              if (preserveUserPurse && t.id === userTeamId) return false;
              return canTeamBidDuringSkip(t, player, nextBid, player.id, newPlayers, ctx, userTeamId, targetMaxBid, protectedTargetReserve);
            });

            if (interested.length === 0) break;

            const bidder: Team | null | undefined = interested.find((team: Team) => team.id === userTeamId && targetMaxBid !== undefined)
              ?? pickBiddingTeam(interested, player, player.id, newPlayers, ctx, nextBid);
            if (!bidder) break;

            currentBid = nextBid;
            highBidderTeamId = bidder.id;
            biddingHistory = compactOffers([
              { teamId: bidder.id, amount: nextBid, timestamp: Date.now() },
              ...biddingHistory,
            ]);
          }

          if (!highBidderTeamId) {
            newUnsoldIds.push(player.id);
          } else {
            let finalWinnerId = highBidderTeamId;
            let finalPrice = currentBid;
            let usedRtm = false;

            const eligibleRtmTeamId = findRTMEligibleTeam(player, newTeams, highBidderTeamId, currentBid, auction.season, newPlayers);
            const rtmTeamId = preserveUserPurse && eligibleRtmTeamId === userTeamId
              ? null
              : eligibleRtmTeamId;

            if (rtmTeamId) {
              const rtmTeam = newTeams[rtmTeamId];
              const aiOrigValuation = rtmTeamId === userTeamId && targetMaxBid !== undefined
                ? targetMaxBid
                : getCachedValuation(rtmTeamId) || getLotValuation(player.id, rtmTeam, player, newPlayers, ctx);
              const loyaltyBonus = 1.0 + (rtmTeam?.dna.loyalty ?? 50) / 100 * 0.25;
              const rtmCeiling = rtmTeamId === userTeamId ? aiOrigValuation : aiOrigValuation * loyaltyBonus;

              if (rtmCeiling >= currentBid && canAffordTargetRtm(rtmTeam, currentBid, newPlayers, rtmTeamId === userTeamId, targetPriority, protectedTargetReserve)) {
                const winnerTeam = newTeams[highBidderTeamId];
                const aiWinnerValuation = getCachedValuation(highBidderTeamId) || getLotValuation(player.id, winnerTeam, player, newPlayers, ctx);

                if (aiWinnerValuation > currentBid * 1.05 && winnerTeam.remainingPurse >= currentBid * 1.05) {
                  const counterAmount = getAiRtmCounter(currentBid, aiWinnerValuation, rtmBudget(winnerTeam));

                  if (rtmCeiling >= counterAmount && canAffordTargetRtm(rtmTeam, counterAmount, newPlayers, rtmTeamId === userTeamId, targetPriority, protectedTargetReserve)) {
                    finalWinnerId = rtmTeamId;
                    finalPrice = counterAmount;
                    usedRtm = true;
                  } else {
                    finalWinnerId = highBidderTeamId;
                    finalPrice = counterAmount;
                  }
                } else {
                  finalWinnerId = rtmTeamId;
                  finalPrice = currentBid;
                  usedRtm = true;
                }
              }
            }

            if (finalWinnerId === userTeamId && targetMaxBid !== undefined && rtmTeamId &&
                (finalPrice > targetMaxBid || (targetPriority !== "high" && newTeams[userTeamId].remainingPurse - finalPrice < protectedTargetReserve))) {
              finalWinnerId = rtmTeamId;
              finalPrice = currentBid;
              usedRtm = true;
            }

            const winnerTeam = newTeams[finalWinnerId];
            if (winnerTeam) {
              newTeams[finalWinnerId] = {
                ...winnerTeam,
                squad: [...winnerTeam.squad, player.id],
                remainingPurse: winnerTeam.remainingPurse - finalPrice,
                spentAmount: winnerTeam.spentAmount + finalPrice,
                rtmCardsUsed: usedRtm ? winnerTeam.rtmCardsUsed + 1 : winnerTeam.rtmCardsUsed,
                overseasPlayersCurrent:
                  player.nationality === "Overseas"
                    ? winnerTeam.overseasPlayersCurrent + 1
                    : winnerTeam.overseasPlayersCurrent,
              };
            }

            const updatedHistory = [
              ...player.iplHistory.filter((h) => h.season !== getActiveSeasonYear()),
              { teamId: finalWinnerId, season: getActiveSeasonYear(), price: finalPrice, purseLakhs: winnerTeam?.totalPurse, isRtm: usedRtm },
            ];

            newPlayers[player.id] = {
              ...player,
              currentTeamId: finalWinnerId,
              iplHistory: updatedHistory,
            };

            newSoldIds.push(player.id);

            newSaleHistory.push({
              playerId: player.id,
              teamId: finalWinnerId,
              price: finalPrice,
              lot: currentLotIndex,
              bids: biddingHistory,
            });
          }
          currentLotIndex++;
        };

        remainingPlayerIds.forEach(simulateOne);

        // The user must enter accelerated planning with the official minimum
        // squad. Prefer the cheapest unsold legal backups and preserve ₹2 Cr
        // whenever the available purse makes that possible.
        const userTeam = newTeams[userTeamId];
        if (!preserveUserPurse && userTeam && userTeam.squad.length < (userTeam.minSquadSize ?? worldRules().minSquadSize)) {
          const minimum = userTeam.minSquadSize ?? worldRules().minSquadSize;
          const required = minimum - userTeam.squad.length;
          const candidates = Array.from(new Set(newUnsoldIds))
            .map(id => newPlayers[id])
            .filter((candidate): candidate is Player =>
              !!candidate && !candidate.currentTeamId &&
              canTeamBidOnPlayer(newTeams[userTeamId], candidate, newPlayers, false).canBid
            )
            .sort((a, b) => (a.basePrice - b.basePrice) || (ratingOf(b) - ratingOf(a)));
          const cheapestRequired = candidates.slice(0, required);
          const canPreserveTwoCrore = cheapestRequired.length === required &&
            cheapestRequired.reduce((total, candidate) => total + candidate.basePrice, 0) <= userTeam.remainingPurse - 200;

          for (const candidate of candidates) {
            const currentUserTeam = newTeams[userTeamId];
            if (currentUserTeam.squad.length >= minimum) break;
            if (candidate.basePrice > currentUserTeam.remainingPurse) continue;
            if (currentUserTeam.remainingPurse - candidate.basePrice < 50) continue;
            if (canPreserveTwoCrore && currentUserTeam.remainingPurse - candidate.basePrice < 200) continue;
            if (!canTeamBidOnPlayer(currentUserTeam, candidate, newPlayers, false).canBid) continue;

            newTeams[userTeamId] = {
              ...currentUserTeam,
              squad: [...currentUserTeam.squad, candidate.id],
              remainingPurse: currentUserTeam.remainingPurse - candidate.basePrice,
              spentAmount: currentUserTeam.spentAmount + candidate.basePrice,
              overseasPlayersCurrent: candidate.nationality === "Overseas"
                ? currentUserTeam.overseasPlayersCurrent + 1
                : currentUserTeam.overseasPlayersCurrent,
            };
            newPlayers[candidate.id] = {
              ...candidate,
              currentTeamId: userTeamId,
              iplHistory: [
                ...candidate.iplHistory.filter(history => history.season !== getActiveSeasonYear()),
                { teamId: userTeamId, season: getActiveSeasonYear(), price: candidate.basePrice, isRtm: false },
              ],
            };
            newSoldIds.push(candidate.id);
            newUnsoldIds = newUnsoldIds.filter(id => id !== candidate.id);
            newSaleHistory.push({
              playerId: candidate.id,
              teamId: userTeamId,
              price: candidate.basePrice,
              lot: currentLotIndex++,
              bids: [{ teamId: userTeamId, amount: candidate.basePrice, timestamp: Date.now() }],
            });
          }
        }

        const updatedSets = auction.sets.map((s) => ({
          ...s,
          currentIndex: s.playerIds.length,
          isCompleted: true,
        }));

        const unsoldPlayers = newUnsoldIds
          .map((id) => newPlayers[id])
          .filter(Boolean);

        const updatedPurses: Record<string, { remaining: number; squadCount: number }> = {};
        Object.values(newTeams).forEach((t) => {
          updatedPurses[t.id] = { remaining: t.remainingPurse, squadCount: t.squad.length };
        });

        if (unsoldPlayers.length > 0) {
          const soldDuringSkipIds = remainingPlayerIds.filter((id) => newSoldIds.includes(id));
          set({
            teams: newTeams,
            players: newPlayers,
            auctionTargets: removeResolvedAuctionTargets(auctionTargets, soldDuringSkipIds),
            auctionTargetPriorities: removeResolvedAuctionTargets(auctionTargetPriorities, soldDuringSkipIds),
            isPaused: true,
            acceleratedPlanningState: 'nominating',
            userAcceleratedTargets: [],
            aiAcceleratedTargets: {},
            aiAcceleratedBackups: {},
            skipSetSummary: remainingPlayerIds.length > 0 ? {
              setIndex: -1,
              setName: "Simulation Results",
              results: remainingPlayerIds.map((id) => {
                const p = newPlayers[id];
                const wasSold = newSoldIds.includes(id);
                const historyEntry = p.iplHistory.find((h) => h.season === getActiveSeasonYear());
                return {
                  player: p,
                  status: wasSold ? "sold" as const : "unsold" as const,
                  price: wasSold && historyEntry ? historyEntry.price : undefined,
                  teamId: wasSold && p.currentTeamId ? p.currentTeamId : undefined,
                  usedRtm: wasSold && historyEntry ? historyEntry.isRtm : false,
                };
              }),
            } : null,
            auction: {
              ...auction,
              sets: updatedSets,
              currentSetIndex: auction.sets.length - 1,
              currentLotIndex,
              currentPlayer: null,
              soldPlayerIds: newSoldIds,
              unsoldPlayerIds: newUnsoldIds,
              saleHistory: newSaleHistory,
              teamPurses: updatedPurses,
              soldFlash: null,
              unsoldFlash: null,
              rtm: null,
            },
          });
        } else {
          ensureMinimumSquadSizes(newTeams, newPlayers, { allPlayerIds: auction.allPlayerIds, soldPlayerIds: newSoldIds, unsoldPlayerIds: newUnsoldIds, saleHistory: newSaleHistory });
          const updatedPurses: Record<string, { remaining: number; squadCount: number }> = {};
          Object.values(newTeams).forEach((t) => {
            updatedPurses[t.id] = { remaining: t.remainingPurse, squadCount: t.squad.length };
          });
          set({
            teams: newTeams,
            players: newPlayers,
            auctionTargets: removeResolvedAuctionTargets(auctionTargets, remainingPlayerIds),
            auctionTargetPriorities: removeResolvedAuctionTargets(auctionTargetPriorities, remainingPlayerIds),
            isPaused: false,
            skipSetSummary: null,
            auction: {
              ...auction,
              sets: updatedSets,
              phase: "completed",
              currentLotIndex,
              currentPlayer: null,
              soldPlayerIds: newSoldIds,
              unsoldPlayerIds: newUnsoldIds,
              saleHistory: newSaleHistory,
              teamPurses: updatedPurses,
              soldFlash: null,
              unsoldFlash: null,
              rtm: null,
            },
          });
          get().processCompletedAuctionCareer();
        }
      },

      setClubFigureTierOverride: (figureId, tier) => {
        set((state) => ({
          clubFigureTierOverrides: {
            ...state.clubFigureTierOverrides,
            [figureId]: tier,
          },
        }));
      },

      prepareHomePitch: (teamId, pitchId, plan, date, matchDate) => {
        const state = get();
        const stadium = getHomeStadium(teamId);
        if (!stadium || teamId !== state.userTeamId || (!isPitchRegisteredForTeam(teamId, pitchId) && !(state.customPitchesByTeam[stadium.teamId] ?? []).some(pitch => pitch.id === pitchId))) return false;
        const next = { ...state.pitchPreparations[pitchId], plan, startedOn: date, matchDate };
        set(current => ({ pitchPreparations: { ...current.pitchPreparations, [pitchId]: next } }));
        return true;
      },
      setHomePitchSelection: (teamId, pitchId) => {
        const stadium = getHomeStadium(teamId);
        if (!stadium) return;
        set((state) => {
          const customPitches = state.customPitchesByTeam[stadium.teamId] ?? [];
          const isCustomPitch = customPitches.some((pitch) => pitch.id === pitchId);
          const project = state.pitchProjectsByTeam[stadium.teamId];
          const isBeingDestroyed = project?.kind === "destroy" && project.pitchId === pitchId;
          if (
            (!isPitchRegisteredForTeam(teamId, pitchId) && !isCustomPitch)
            || isBeingDestroyed
          ) return state;
          return {
            homePitchSelections: normalizeHomePitchSelections(
              {
                ...state.homePitchSelections,
                [teamId]: pitchId,
              },
              getAdditionalHomePitchIds(state.customPitchesByTeam),
            ),
          };
        });
      },

      setHomeBoundaryDimensions: (teamId, dimensions) => {
        const stadium = getHomeStadium(teamId);
        if (!stadium) return;
        set((state) => ({
          homeBoundaryDimensions: normalizeHomeBoundaryDimensions({
            ...state.homeBoundaryDimensions,
            [stadium.teamId]: {
              ...state.homeBoundaryDimensions[stadium.teamId],
              ...dimensions,
            },
          }),
        }));
      },

      saveBoundaryPreset: (teamId, name, dimensions) => {
        const stadium = getHomeStadium(teamId);
        const state = get();
        const trimmedName = name.trim().slice(0, 32);
        if (!stadium || teamId !== state.userTeamId || !trimmedName) return null;
        const normalizedDimensions = normalizeHomeBoundaryDimensions({
          ...state.homeBoundaryDimensions,
          [stadium.teamId]: dimensions,
        })[stadium.teamId];
        const existing = (state.boundaryPresetsByTeam[stadium.teamId] ?? [])
          .find((preset) => preset.name.toLocaleLowerCase("en-GB") === trimmedName.toLocaleLowerCase("en-GB"));
        const preset: BoundaryPreset = {
          id: existing?.id ?? `boundary-preset-${uuidv4()}`,
          teamId: stadium.teamId,
          name: trimmedName,
          dimensions: normalizedDimensions,
          createdOn: existing?.createdOn ?? state.currentDate,
        };
        set((current) => ({
          boundaryPresetsByTeam: {
            ...current.boundaryPresetsByTeam,
            [stadium.teamId]: [
              ...(current.boundaryPresetsByTeam[stadium.teamId] ?? [])
                .filter((candidate) => candidate.id !== preset.id),
              preset,
            ],
          },
        }));
        return preset.id;
      },

      applyBoundaryPreset: (teamId, presetId) => {
        const stadium = getHomeStadium(teamId);
        const state = get();
        if (!stadium || teamId !== state.userTeamId) return false;
        const preset = (state.boundaryPresetsByTeam[stadium.teamId] ?? [])
          .find((candidate) => candidate.id === presetId);
        if (!preset) return false;
        state.setHomeBoundaryDimensions(stadium.teamId, preset.dimensions);
        return true;
      },

      deleteBoundaryPreset: (teamId, presetId) => {
        const stadium = getHomeStadium(teamId);
        const state = get();
        if (!stadium || teamId !== state.userTeamId) return false;
        const presets = state.boundaryPresetsByTeam[stadium.teamId] ?? [];
        if (!presets.some((preset) => preset.id === presetId)) return false;
        set((current) => ({
          boundaryPresetsByTeam: {
            ...current.boundaryPresetsByTeam,
            [stadium.teamId]: presets.filter((preset) => preset.id !== presetId),
          },
        }));
        return true;
      },

      startOutfieldPreparation: (teamId, target) => {
        const stadium = getHomeStadium(teamId);
        const state = get();
        if (!stadium || teamId !== state.userTeamId || state.outfieldProjectsByTeam[stadium.teamId]) {
          return false;
        }
        const current = state.homeOutfieldSettings[stadium.teamId];
        const normalizedTarget = normalizeOutfieldSettings(target, stadium.teamId);
        if (
          current.grassHeightMm === normalizedTarget.grassHeightMm
          && current.moisturePercent === normalizedTarget.moisturePercent
          && current.firmnessGmax === normalizedTarget.firmnessGmax
        ) return false;
        const timing = calculateOutfieldPreparationTiming(
          stadium.teamId,
          current,
          normalizedTarget,
        );
        if (timing.totalDays < 1) return false;
        const project: OutfieldPreparationProject = {
          id: `outfield-project-${uuidv4()}`,
          teamId: stadium.teamId,
          startedOn: state.currentDate,
          completesOn: addDaysToDateKey(state.currentDate, timing.totalDays),
          preparationDays: timing.totalDays,
          target: normalizedTarget,
        };
        set((currentState) => ({
          outfieldProjectsByTeam: {
            ...currentState.outfieldProjectsByTeam,
            [stadium.teamId]: project,
          },
        }));
        return true;
      },

      reconcileOutfieldProjects: () => {
        set((state) => {
          const nextProjects = { ...state.outfieldProjectsByTeam };
          const nextSettings = { ...state.homeOutfieldSettings };
          let changed = false;
          Object.entries(state.outfieldProjectsByTeam).forEach(([teamId, project]) => {
            if (!project || project.completesOn > state.currentDate) return;
            const stadium = getHomeStadium(teamId);
            if (stadium) {
              nextSettings[stadium.teamId] = normalizeOutfieldSettings(
                project.target,
                stadium.teamId,
              );
              delete nextProjects[stadium.teamId];
            } else {
              delete nextProjects[teamId as IplTeamId];
            }
            changed = true;
          });
          if (!changed) return state;
          return {
            homeOutfieldSettings: nextSettings,
            outfieldProjectsByTeam: nextProjects,
          };
        });
      },

      startPitchCreation: (teamId, soil, sliders) => {
        const stadium = getHomeStadium(teamId);
        const state = get();
        if (!stadium || teamId !== state.userTeamId || state.pitchProjectsByTeam[stadium.teamId]) {
          return false;
        }
        const existingCustomPitches = state.customPitchesByTeam[stadium.teamId] ?? [];
        if (stadium.pitches.length + existingCustomPitches.length >= MAX_PITCHES_PER_STADIUM) {
          return false;
        }

        const pitch = deriveCustomPitch({
          id: `custom-pitch-${uuidv4()}`,
          teamId: stadium.teamId,
          stadium,
          soil,
          sliders,
          createdOn: state.currentDate,
        });
        const project: PitchProject = {
          id: `pitch-project-${uuidv4()}`,
          kind: "create",
          teamId: stadium.teamId,
          startedOn: state.currentDate,
          completesOn: addDaysToDateKey(state.currentDate, pitch.creationDays),
          pitch,
        };
        set((current) => ({
          pitchProjectsByTeam: {
            ...current.pitchProjectsByTeam,
            [stadium.teamId]: project,
          },
        }));
        return true;
      },

      startPitchDestruction: (teamId, pitchId) => {
        const stadium = getHomeStadium(teamId);
        const state = get();
        if (!stadium || teamId !== state.userTeamId || state.pitchProjectsByTeam[stadium.teamId]) {
          return false;
        }
        const pitch = (state.customPitchesByTeam[stadium.teamId] ?? [])
          .find((candidate) => candidate.id === pitchId);
        if (!pitch || state.homePitchSelections[stadium.teamId] === pitchId) return false;

        const project: PitchProject = {
          id: `pitch-project-${uuidv4()}`,
          kind: "destroy",
          teamId: stadium.teamId,
          startedOn: state.currentDate,
          completesOn: addDaysToDateKey(state.currentDate, PITCH_DESTRUCTION_DAYS),
          pitchId,
          pitchName: pitch.name,
        };
        set((current) => ({
          pitchProjectsByTeam: {
            ...current.pitchProjectsByTeam,
            [stadium.teamId]: project,
          },
        }));
        return true;
      },

      reconcilePitchProjects: () => {
        set((state) => {
          const nextProjects = { ...state.pitchProjectsByTeam };
          const nextCustomPitches: Partial<Record<IplTeamId, CustomCuratorPitch[]>> = Object.fromEntries(
            Object.entries(state.customPitchesByTeam).map(([teamId, pitches]) => [
              teamId,
              [...(pitches ?? [])],
            ]),
          );
          let changed = false;

          Object.entries(state.pitchProjectsByTeam).forEach(([teamId, project]) => {
            if (!project || project.completesOn > state.currentDate) return;
            const stadium = getHomeStadium(teamId);
            if (!stadium) {
              delete nextProjects[teamId as IplTeamId];
              changed = true;
              return;
            }
            const customPitches = nextCustomPitches[stadium.teamId] ?? [];
            if (project.kind === "create") {
              const hasCapacity = stadium.pitches.length + customPitches.length < MAX_PITCHES_PER_STADIUM;
              const alreadyExists = customPitches.some((pitch) => pitch.id === project.pitch.id);
              if (hasCapacity && !alreadyExists) {
                nextCustomPitches[stadium.teamId] = [
                  ...customPitches,
                  { ...project.pitch, createdOn: project.completesOn },
                ];
              }
            } else {
              nextCustomPitches[stadium.teamId] = customPitches
                .filter((pitch) => pitch.id !== project.pitchId);
            }
            delete nextProjects[stadium.teamId];
            changed = true;
          });

          if (!changed) return state;
          return {
            customPitchesByTeam: nextCustomPitches,
            pitchProjectsByTeam: nextProjects,
            homePitchSelections: normalizeHomePitchSelections(
              state.homePitchSelections,
              getAdditionalHomePitchIds(nextCustomPitches),
            ),
          };
        });
      },

      recordSimulatedLeagueSeason: (season) => {
        set((state) => ({
          // Old saves may still hold hundreds of automatic bids per player.
          // Release that legacy payload before the season-history write so
          // persistence does not stringify it during rollover.
          auction: compactCompletedAuctionForRollover(state.auction),
          simulatedLeagueHistory: [
            { ...season, source: "career" as const },
            ...state.simulatedLeagueHistory.filter((record) => record.season !== season.season),
          ].sort((left, right) => right.season - left.season),
        }));
      },

      recordIplMatchStats: (updates) => {
        let applied = 0;
        set((state) => {
          const isCurrentTrackingSeason = state.careerIplTrackingSeason === state.currentSeason;
          const processedIplKeys = new Set(
            isCurrentTrackingSeason ? state.careerIplProcessedMatchKeys : [],
          );
          const processedT20Keys = new Set(
            isCurrentTrackingSeason ? state.careerT20ProcessedMatchKeys : [],
          );
          let updatedPlayers = state.players;

          updates.forEach((update) => {
            let appliedThisMatch = false;
            if (!processedIplKeys.has(update.key)) {
              updatedPlayers = applyMatchToIplCareerStats(updatedPlayers, update.simulation);
              processedIplKeys.add(update.key);
              appliedThisMatch = true;
            }
            if (!processedT20Keys.has(update.key)) {
              updatedPlayers = applyMatchToT20CareerStats(updatedPlayers, update.simulation);
              processedT20Keys.add(update.key);
              appliedThisMatch = true;
            }
            if (appliedThisMatch) applied += 1;
          });

          if (applied === 0 && isCurrentTrackingSeason) return state;
          return {
            players: updatedPlayers,
            careerIplProcessedMatchKeys: Array.from(processedIplKeys),
            careerT20ProcessedMatchKeys: Array.from(processedT20Keys),
            careerIplTrackingSeason: state.currentSeason,
          };
        });
        return applied;
      },

      startScoutingAssignment: (input) => {
        const state = get();
        const result = createScoutingAssignment({
          ...input,
          currentDate: state.currentDate,
          currentSeason: state.currentSeason,
          saveSeed: state.saveId || state.fixtureSeed,
          assignments: state.scoutingAssignments,
        });
        if (!result.assignment) return { ok: false, message: result.message };
        set({ scoutingAssignments: [...state.scoutingAssignments, result.assignment] });
        return { ok: true, message: result.message };
      },

      cancelScoutingAssignment: (assignmentId) => {
        let result = { ok: false, message: "That scouting assignment is no longer active." };
        set((state) => {
          const assignment = state.scoutingAssignments.find((candidate) => candidate.id === assignmentId);
          if (!assignment || assignment.status !== "active") return state;

          // Active assignments normally have no output until their completion
          // date. Remove linked output defensively as well so cancellation is a
          // complete rollback if a partially migrated save contains any.
          const removedReports = state.scoutingReports.filter((report) => report.assignmentId === assignmentId);
          const remainingReports = state.scoutingReports.filter((report) => report.assignmentId !== assignmentId);
          const remainingReferencedPlayerIds = new Set(remainingReports.map((report) => report.playerId));
          const generatedPlayerIdsToRemove = new Set(removedReports
            .filter((report) => report.isNewDiscovery && !remainingReferencedPlayerIds.has(report.playerId))
            .map((report) => report.playerId));
          const players = { ...state.players };
          generatedPlayerIdsToRemove.forEach((playerId) => {
            const player = players[playerId];
            if (
              player?.currentTeamId === null
              && player.careerState?.origin === "generated"
              && player.careerState.generatedSeason === assignment.scheduledAuctionSeason
            ) delete players[playerId];
          });

          const regionName = getScoutingRegion(assignment.regionId)?.name ?? "the selected region";
          result = { ok: true, message: `Scouting assignment in ${regionName} cancelled. Scout slot ${assignment.slot} is available.` };
          return {
            players,
            scoutingAssignments: state.scoutingAssignments.filter((candidate) => candidate.id !== assignmentId),
            scoutingReports: remainingReports,
          };
        });
        return result;
      },

      startDeepScoutingAssignment: (reportId) => {
        const state = get();
        const report = state.scoutingReports.find((candidate) => candidate.id === reportId);
        if (!report) return { ok: false, message: "That scouting report is no longer available." };
        const player = state.players[report.playerId];
        if (!player) return { ok: false, message: "That player is no longer available to scout." };
        const result = createDeepScoutingAssignment({
          report,
          player,
          currentDate: state.currentDate,
          currentSeason: state.currentSeason,
          saveSeed: state.saveId || state.fixtureSeed,
          assignments: state.scoutingAssignments,
        });
        if (!result.assignment) return { ok: false, message: result.message };
        set({ scoutingAssignments: [...state.scoutingAssignments, result.assignment] });
        return { ok: true, message: result.message };
      },

      reconcileScoutingAssignments: (date) => {
        let completedCount = 0;
        set((state) => {
          const result = reconcileCompletedScoutingAssignments({
            currentDate: date ?? state.currentDate,
            currentSeason: state.currentSeason,
            saveSeed: state.saveId || state.fixtureSeed,
            players: state.players,
            assignments: state.scoutingAssignments,
            reports: state.scoutingReports,
            networks: state.scoutingNetworks,
            commercialConfidenceBonus: state.userTeamId ? serviceEffects(loadBusiness(state.saveId, state.userTeamId, state.currentSeason)).scoutingConfidence : 0,
          });
          completedCount = result.completedCount;
          if (completedCount === 0) return state;
          return {
            players: result.players,
            scoutingAssignments: result.assignments,
            scoutingReports: result.reports,
            scoutingNetworks: result.networks,
          };
        });
        return completedCount;
      },

      reconcileAIStaffRecruitment: (date) => {
        const snapshot = get();
        const currentDate = date ?? snapshot.currentDate;
        const month = Number(currentDate.slice(5, 7));
        const year = Number(currentDate.slice(0, 4));
        if (!snapshot.careerStaff.initialized || snapshot.auction?.phase !== "completed"
          || year !== snapshot.currentSeason || month < 3 || month > 6) {
          return { searchesStarted: 0, appointments: 0, retries: 0 };
        }
        const result = reconcileAIMidseasonRecruitment({
          state: snapshot.careerStaff,
          teamIds: Object.keys(snapshot.teams),
          userTeamId: snapshot.userTeamId,
          delegateUserTeam: snapshot.delegateStaffToCeo,
          currentDate,
          currentSeason: snapshot.currentSeason,
          seed: snapshot.saveId || snapshot.fixtureSeed,
        });
        if (result.state !== snapshot.careerStaff) set({ careerStaff: result.state });
        return { searchesStarted: result.searchesStarted, appointments: result.appointments, retries: result.retries };
      },

      setDelegateStaffToCeo: (delegated) => {
        set({ delegateStaffToCeo: delegated });
        if (delegated) get().reconcileAIStaffRecruitment();
      },

      setWorldRules: (patch) => {
        if (!hasEditorAccess()) return;
        const state = get();
        const rules = setActiveWorldRules({ ...state.worldRules, ...patch });
        const teams = Object.fromEntries(Object.entries(state.teams).map(([teamId, team]) => [teamId, {
          ...team,
          maxSquadSize: rules.maxSquadSize,
          minSquadSize: rules.minSquadSize,
          overseasPlayersMax: rules.maxOverseasInSquad,
          rtmCardsTotal: state.auction?.type === "mega" && state.auction.phase !== "completed"
            ? getRtmCardsForRetentions(team.retainedPlayers.length, rules)
            : team.rtmCardsTotal,
        }]));
        const staffBudgetChanged = rules.staffBudgetPercent !== state.worldRules.staffBudgetPercent;
        setEditorState({
          worldRules: rules,
          teams,
          careerStaff: staffBudgetChanged && state.careerStaff.initialized
            ? {
                ...state.careerStaff,
                financesByTeam: recalculateStaffFinances(state.careerStaff.contracts, state.careerStaff.financesByTeam, true),
              }
            : state.careerStaff,
        });
      },

      setTeamStaffBudget: (teamId, annualBudget) => {
        if (!hasEditorAccess()) return;
        const state = get();
        const finance = state.careerStaff.financesByTeam[teamId];
        if (!state.teams[teamId]) return;
        setEditorState({
          careerStaff: {
            ...state.careerStaff,
            financesByTeam: {
              ...state.careerStaff.financesByTeam,
              [teamId]: {
                annualBudget: Math.max(0, Math.round(annualBudget)),
                committedSalary: finance?.committedSalary ?? 0,
                compensationPaid: finance?.compensationPaid ?? 0,
                compensationReceived: finance?.compensationReceived ?? 0,
              },
            },
          },
        });
      },

      resetWorldRules: () => {
        if (!hasEditorAccess()) return;
        get().setWorldRules(DEFAULT_WORLD_RULES);
      },

      setTeamFinances: (teamId, finances) => {
        if (!hasEditorAccess()) return;
        const state = get();
        const team = state.teams[teamId];
        if (!team) return;
        const totalPurse = Math.max(0, Math.round(finances.totalPurse ?? team.totalPurse));
        const remainingPurse = Math.round(finances.remainingPurse ?? (team.remainingPurse + (totalPurse - team.totalPurse)));
        setEditorState({
          teams: {
            ...state.teams,
            [teamId]: {
              ...team,
              totalPurse,
              remainingPurse,
              spentAmount: Math.max(0, totalPurse - remainingPurse),
            },
          },
        });
      },

      applyStaffEdit: (staffId, patch, frozenKeys) => {
        if (!hasEditorAccess()) return;
        const state = get();
        const contract = state.careerStaff.contracts[staffId];
        if (!contract) return;

        const touchesRatings = Object.keys(patch).some((key) => STAFF_RATING_FIELDS.has(key as keyof CareerStaffContract))
          || "primaryRole" in patch;
        let next: CareerStaffContract = { ...contract, ...patch };
        if (touchesRatings) {
          next = deriveStaffContractRatings(next);
          // Marks the profile as career-owned so the directory sync keeps these ratings.
          if (next.lastDevelopedSeason === null) next = { ...next, lastDevelopedSeason: state.currentSeason - 1 };
        }

        const persistedPatch = Object.fromEntries(
          Object.entries(patch).filter(([key]) => STAFF_SYNC_OWNED_FIELDS.has(key as keyof CareerStaffContract)),
        ) as Partial<CareerStaffContract>;
        const staffOverrides = { ...state.staffOverrides };
        if (Object.keys(persistedPatch).length > 0) {
          staffOverrides[staffId] = { ...staffOverrides[staffId], ...persistedPatch };
        }

        const frozenValue = (key: string) => (
          key.startsWith("attr:")
            ? Number(next.coachingAttributes[key.slice(5) as keyof StaffRatingAttributes] ?? 1)
            : Number(next[key as keyof CareerStaffContract] ?? 0)
        );
        const frozenStaffAttributes = { ...state.frozenStaffAttributes };
        const keys = frozenKeys ?? Object.keys(frozenStaffAttributes[staffId] ?? {});
        if (keys.length === 0) delete frozenStaffAttributes[staffId];
        else frozenStaffAttributes[staffId] = Object.fromEntries(keys.map((key) => [key, frozenValue(key)]));

        const contracts = { ...state.careerStaff.contracts, [staffId]: next };
        setEditorState({
          careerStaff: reconcileNationalStaffEligibility({
            ...state.careerStaff,
            contracts,
            financesByTeam: "annualSalary" in patch
              ? recalculateStaffFinances(contracts, state.careerStaff.financesByTeam)
              : state.careerStaff.financesByTeam,
          }, state.currentSeason, state.currentDate),
          staffOverrides,
          frozenStaffAttributes,
        });
      },

      resetStaffToDatabase: async (staffId) => {
        if (!await refreshEditorAccess()) return "unavailable";
        let members: Array<Record<string, unknown> & { id: string }>;
        try {
          members = (await loadStaffDirectory()).members;
        } catch {
          return "unavailable";
        }
        if (!hasEditorAccess()) return "unavailable";
        const member = members.find((candidate) => candidate.id === staffId);
        const state = get();
        const contract = state.careerStaff.contracts[staffId];
        if (!member || !contract) return "not-in-database";

        const { [staffId]: _override, ...staffOverrides } = state.staffOverrides;
        const { [staffId]: _frozen, ...frozenStaffAttributes } = state.frozenStaffAttributes;
        // Clearing the development marker lets the sync take ratings from the database again.
        const resetSource: CareerStaffState = {
          ...state.careerStaff,
          contracts: { [staffId]: { ...contract, lastDevelopedSeason: null } },
        };
        const synced = synchronizeCareerStaffProfiles(resetSource, [member as StaffDirectoryMember], [], state.currentSeason);
        const restored = deriveStaffContractRatings({
          ...synced.contracts[staffId],
          dateOfBirth: typeof member.date_of_birth === "string" ? member.date_of_birth : contract.dateOfBirth,
        });

        setEditorState({
          careerStaff: {
            ...state.careerStaff,
            contracts: { ...state.careerStaff.contracts, [staffId]: restored },
          },
          staffOverrides,
          frozenStaffAttributes,
        });
        return "reset";
      },

      transferStaffMember: (staffId, toTeamId, terms) => {
        if (!hasEditorAccess()) return false;
        const state = get();
        const contract = state.careerStaff.contracts[staffId];
        if (!contract || contract.status === "retired") return false;
        if (toTeamId && !state.teams[toTeamId]) return false;
        const fromTeamId = contract.status === "contracted" ? contract.teamId : null;

        const primaryRole = terms.primaryRole || contract.primaryRole;
        const roles = Array.from(new Set([primaryRole, ...terms.roles])).slice(0, MAX_STAFF_CONTRACT_ROLES);
        if (!staffRolesAreCompatible(roles)) return false;
        const annualSalary = Math.max(0, Math.round(terms.annualSalary));
        const moved: CareerStaffContract = toTeamId
          ? {
              ...contract,
              teamId: toTeamId,
              roles,
              primaryRole,
              startSeason: state.currentSeason,
              endSeason: terms.endSeason,
              contractType: terms.endSeason == null ? "rolling" : "fixed_term",
              annualSalary,
              status: "contracted",
              joinedOn: state.currentDate,
              releasedOn: null,
            }
          : {
              ...contract,
              teamId: null,
              roles: [],
              primaryRole,
              startSeason: null,
              endSeason: null,
              contractType: null,
              status: "free_agent",
              releasedOn: state.currentDate,
            };
        const contracts = { ...state.careerStaff.contracts, [staffId]: deriveStaffContractRatings(moved) };
        const historyBase = state.careerStaff.employmentHistory.length;
        const employmentHistory = [
          ...state.careerStaff.employmentHistory,
          ...(fromTeamId ? [{
            id: `${staffId}:${state.currentSeason}:editor-released:${historyBase}`,
            staffId,
            teamId: fromTeamId,
            roles: contract.roles,
            season: state.currentSeason,
            effectiveOn: state.currentDate,
            kind: "released" as const,
            reason: "mutual_termination" as const,
            compensation: 0,
          }] : []),
          ...(toTeamId ? [{
            id: `${staffId}:${state.currentSeason}:editor-appointed:${historyBase + 1}`,
            staffId,
            teamId: toTeamId,
            roles,
            season: state.currentSeason,
            effectiveOn: state.currentDate,
            kind: "appointed" as const,
            compensation: 0,
          }] : []),
        ];

        setEditorState({
          careerStaff: {
            ...state.careerStaff,
            contracts,
            employmentHistory,
            financesByTeam: recalculateStaffFinances(contracts, state.careerStaff.financesByTeam),
          },
        });
        return true;
      },

      initializeCareerStaff: (members, assignments) => {
        let changed = false;
        set((state) => {
          const synchronized = state.careerStaff.initialized
            ? applyStaffOverrides(
                synchronizeCareerStaffProfiles(state.careerStaff, members, assignments, state.currentSeason),
                state.staffOverrides,
              )
            : initializeCareerStaffState(members, assignments, state.currentSeason);
          const next = reconcileNationalStaffEligibility(synchronized, state.currentSeason, state.currentDate);
          changed = next !== state.careerStaff;
          return changed ? { careerStaff: next } : state;
        });
        return changed;
      },

      releaseStaffMember: ({ staffId, reason, effectiveOn }) => {
        let released = false;
        set((state) => {
          const next = releaseCareerStaff(
            state.careerStaff,
            staffId,
            reason,
            state.currentSeason,
            effectiveOn ?? state.currentDate,
          );
          released = next !== state.careerStaff;
          return released ? { careerStaff: next } : state;
        });
        return released;
      },

      appointStaffMember: (input) => {
        let appointed = false;
        set((state) => {
          const next = appointCareerStaff(state.careerStaff, {
            ...input,
            startSeason: state.currentSeason,
            effectiveOn: input.effectiveOn ?? state.currentDate,
          });
          appointed = next !== state.careerStaff;
          return appointed ? { careerStaff: next } : state;
        });
        return appointed;
      },

      renewStaffMember: (input) => {
        let renewed = false;
        set((state) => {
          const next = renewCareerStaffContract(state.careerStaff, {
            ...input,
            season: state.currentSeason,
            effectiveOn: input.effectiveOn ?? state.currentDate,
          });
          renewed = next !== state.careerStaff;
          if (!renewed) return state;
          const member = next.contracts[input.staffId];
          const head = member?.teamId && !member.roles.includes("head_coach")
            ? Object.values(next.contracts).find((contract) => contract.status === "contracted" && contract.teamId === member.teamId && contract.roles.includes("head_coach"))
            : null;
          if (!member || !head) return { careerStaff: next };
          const leader = { kind: "staff" as const, id: head.staffSlug, name: head.fullName };
          const colleague = { kind: "staff" as const, id: member.staffSlug, name: member.fullName };
          const records = { ...documentedRelationships(state.players, next), ...state.careerRelationships.records };
          const trusted = ["preferred_assistant", "inner_circle_assistant"].some((type) => (records[relationshipId(type, leader, colleague)]?.rating ?? 0) >= 65);
          if (!trusted) return { careerStaff: next };
          const careerRelationships = applyCareerRelationshipEvent({ ...state.careerRelationships, records }, {
            id: `essential-retention:${next.employmentHistory[next.employmentHistory.length - 1]?.id ?? `${state.currentSeason}:${member.staffId}`}`,
            season: state.currentSeason,
            type: "essential_staff",
            subject: leader,
            partner: colleague,
            team: member.teamId ?? undefined,
            reason: `${member.fullName} renewed with ${member.teamId} in ${state.currentSeason}, remaining on ${head.fullName}'s coaching staff.`,
          });
          return { careerStaff: next, careerRelationships };
        });
        return renewed;
      },

      poachStaffMember: (input) => {
        let poached = false;
        set((state) => {
          const next = poachCareerStaff(state.careerStaff, {
            ...input,
            startSeason: state.currentSeason,
            effectiveOn: input.effectiveOn ?? state.currentDate,
          });
          poached = next !== state.careerStaff;
          if (poached && input.teamId === state.userTeamId) {
            const event = next.employmentHistory[next.employmentHistory.length - 1];
            try {
              const business = loadBusiness(state.saveId, input.teamId, state.currentSeason, undefined, undefined, state.currentDate);
              const charged = chargeStaffTransfer(business, event.id, event.effectiveOn, event.compensation, next.contracts[input.staffId].fullName);
              if (charged !== business) saveBusiness(state.saveId, charged, business.experience.revision);
            } catch {
              poached = false;
              return state;
            }
          }
          return poached ? { careerStaff: next } : state;
        });
        return poached;
      },

      setStaffNegotiationCooldown: (staffId, until) => set((state) => {
        const negotiationCooldowns = { ...state.careerStaff.negotiationCooldowns };
        if (until) negotiationCooldowns[staffId] = until;
        else delete negotiationCooldowns[staffId];
        return { careerStaff: { ...state.careerStaff, negotiationCooldowns } };
      }),

      setStaffNegotiationSession: (staffId, session) => set((state) => {
        const activeNegotiations = { ...state.careerStaff.activeNegotiations };
        if (session) activeNegotiations[staffId] = session;
        else delete activeNegotiations[staffId];
        return { careerStaff: { ...state.careerStaff, activeNegotiations } };
      }),

      beginNextSeasonRetention: async (captainIdsByTeam, viceCaptainIdsByTeam, requestedAuctionType, onStage, previousInternational) => {
          const state = get();
          const stage = async (message: string) => {
            onStage?.(message);
            await new Promise<void>((resolve) => globalThis.setTimeout(resolve, 0));
          };
          // The rollover state may have been persisted before navigation to
          // the auction page completed (for example, after a reload or a
          // storage-pressure crash). Treat that state as a successful retry so
          // the overview can finish routing instead of trapping the career.
          if (state.auction?.phase === "retention" && state.auction.season === state.currentSeason) {
            return true;
          }
          if (
            state.lastRolledOverSeason === state.currentSeason
          ) return false;

          const completedSeason = state.currentSeason;
          await stage(`Retention 1/10 · Reading season ${completedSeason} archive and final date...`);
          const completedSeasonFixtures = state.careerSeasonArchives.find((archive) => archive.season === completedSeason)?.fixtures as Array<{ stage?: string; date?: string }> | undefined;
          const completedSeasonFinalDate = completedSeasonFixtures?.find((fixture) => fixture.stage === "final")?.date ?? state.currentDate;
          await stage(`Retention 2/10 · Processing staff market for ${Object.keys(state.teams).length} teams...`);
          const marketCareerStaff = processAIStaffMarket({
            state: state.careerStaff,
            teamIds: Object.keys(state.teams),
            userTeamId: state.userTeamId,
            delegateUserTeam: state.delegateStaffToCeo,
            completedSeason,
            seed: state.saveId || state.fixtureSeed,
            effectiveOn: completedSeasonFinalDate ? addDaysToDateKey(completedSeasonFinalDate, 1) : undefined,
          }).state;
          const nextSeason = completedSeason + 1;
          const nextAuctionType = requestedAuctionType ?? getAuctionTypeForSeason(nextSeason);
          const dates = getSeasonDates(nextSeason);
          await stage(`Retention 3/10 · Normalizing archived player performance...`);
          const archivedPerformance = normalizeCareerSeasonPerformance(
            state.careerSeasonArchives.find((archive) => archive.season === completedSeason)?.playerStats,
          );
          await stage(`Retention 4/10 · Verifying postseason player development state...`);
          const fallbackPostseason = state.lastCareerPostseasonSeason === completedSeason
            ? { players: state.players, teams: state.teams, retirements: [], retiredPlayers: [] }
            : processPostSeasonCareer({
                careerStaff: state.careerStaff,
                players: state.players,
                teams: state.teams,
                performance: archivedPerformance,
                previousSeasons: state.careerSeasonArchives.filter(a => a.season < completedSeason).slice(0, 2)
                  .map(a => normalizeCareerSeasonPerformance(a.playerStats)),
                completedSeason,
                seed: state.saveId || state.fixtureSeed,
                injuredPlayerIds: new Set(Object.keys(state.activeInjuries)),
              });
          const fallbackOffseason = state.offseasonStats?.toSeason === nextSeason && state.offseasonStats.generatorVersion === 4
            ? { players: fallbackPostseason.players, period: state.offseasonStats }
            : generateOffseasonStats({
                players: fallbackPostseason.players,
                performance: archivedPerformance,
                completedSeason,
                seed: state.saveId || state.fixtureSeed,
                injuredPlayerIds: new Set(Object.keys(state.activeInjuries)),
              });
          const fallbackOffseasonKey = offseasonPeriodKey(fallbackOffseason.period);
          const fallbackPlayersWithT20 = state.careerT20ProcessedOffseasonKeys.includes(fallbackOffseasonKey)
            ? fallbackOffseason.players
            : applyOffseasonStatsToCareer(fallbackOffseason.players, fallbackOffseason.period);
          await stage(`Retention 5/10 · Normalizing auction market profile for ${Object.keys(fallbackPostseason.players).length} players...`);
          const marketProfile = normalizeAuctionMarketProfile(
            state.auctionMarketProfile,
            Object.values(fallbackPlayersWithT20),
          );
          await stage(`Retention 6/10 · Generating season ${nextSeason} player pool and retirement intake...`);
          const preparedPool = prepareRetentionPlayerPool({
            announcementDate: getSeasonDates(nextSeason).retentionDate,
            players: fallbackPlayersWithT20,
            teams: fallbackPostseason.teams,
            season: nextSeason,
            seed: state.saveId || state.fixtureSeed,
            baselineMarketProfile: marketProfile,
            initialSeason: INITIAL_ACTIVE_SEASON,
            previousEmergingWinnerNames: [
              ...HISTORICAL_LEAGUE_HISTORY,
              ...state.simulatedLeagueHistory,
            ]
              .filter((record) => record.season < nextSeason && record.emergingPlayer)
              .map((record) => record.emergingPlayer!.name),
          });
          const careerRetirements = [...fallbackPostseason.retirements, ...preparedPool.retirements];
          await stage(`Retention 7A/11 · Applying annual development to ${Object.keys(marketCareerStaff.contracts).length} staff contracts...`);
          const developedCareerStaff = processAnnualStaffDevelopment({
            state: marketCareerStaff,
            completedSeason,
            seed: state.saveId || state.fixtureSeed,
          }).state;
          await stage(`Retention 7B/11 · Converting ${careerRetirements.length} eligible retirees into staff candidates...`);
          const careerStaff = convertRetiredPlayersToStaff({
            state: developedCareerStaff,
            retiredPlayers: [...fallbackPostseason.retiredPlayers, ...preparedPool.retiredPlayers],
            retirements: careerRetirements,
            season: completedSeason,
            seed: state.saveId || state.fixtureSeed,
          }).state;
          await stage(`Retention 8/11 · Reconciling injuries and repricing ${Object.keys(preparedPool.players).length} players...`);
          const retiredIds = new Set(careerRetirements.map((record) => record.playerId));
          const liveMedical = get();
          let offseasonMedical: InjurySystemState = {
            activeInjuries: withoutRetiredInjuries(liveMedical.activeInjuries, retiredIds),
            injuryHistory: withoutRetiredInjuryHistory(liveMedical.injuryHistory, retiredIds),
            processedInjuryMatchIds: liveMedical.processedInjuryMatchIds,
            processedInjuryDateKeys: liveMedical.processedInjuryDateKeys,
          };
          const squadPlayers = Object.values(liveMedical.players).flatMap(player =>
            player.currentTeamId && !retiredIds.has(player.id) ? [{ player, teamId: player.currentTeamId }] : []);
          let injuryCheckDate = addInjuryDays(liveMedical.currentDate, 1);
          while (injuryCheckDate <= dates.retentionDate && !isOffseasonInjuryCheckDate(injuryCheckDate)) {
            injuryCheckDate = addInjuryDays(injuryCheckDate, 1);
          }
          for (; injuryCheckDate <= dates.retentionDate; injuryCheckDate = addInjuryDays(injuryCheckDate, 7)) {
            offseasonMedical = resolveBackgroundInjuries(offseasonMedical, {
              date: injuryCheckDate, season: completedSeason, seed: state.fixtureSeed, generationEnabled: true, offseason: true, squadPlayers,
            }).state;
          }
          const reconciledInjuries = reconcileInjuryRecoveries(offseasonMedical, dates.retentionDate).state;
          const miniSquadIds = new Set(Object.values(preparedPool.teams).flatMap((team) => team.squad));
          const unsold = new Set(state.auction?.season === completedSeason
            ? state.auction.allPlayerIds.filter(id => !state.auction!.soldPlayerIds.includes(id))
            : []);
          let resetPlayers = registerAuctionPlayers(Object.fromEntries(Object.entries(preparedPool.players).map(([id, player]) => [
            id,
            {
              ...player,
              isRetained: nextAuctionType === "mini" && miniSquadIds.has(id),
              retainedByTeamId: nextAuctionType === "mini" && miniSquadIds.has(id)
                ? player.currentTeamId
                : null,
              iplCaptaincyUninterestedThroughSeason:
                (player.iplCaptaincyUninterestedThroughSeason ?? -1) >= nextSeason
                  ? player.iplCaptaincyUninterestedThroughSeason
                  : undefined,
            },
          ])), nextSeason, unsold);
          await stage(`Retention 9/11 · Validating squads, captains, purses and retention limits...`);
          const resetTeams = Object.fromEntries(Object.entries(preparedPool.teams).map(([id, team]) => {
            // Long careers can contain stale squad/leadership references after
            // trades, retirements, or saves written during navigation. A
            // player may exist but no longer belong to this club; carrying
            // that ID into retention creates an illegal cross-team keep and
            // can make the next retention screen impossible to complete.
            const eligibleSquadIds = Array.from(new Set(team.squad)).filter((playerId) => (
              resetPlayers[playerId]?.currentTeamId === id
            ));
            const eligibleSquadIdSet = new Set(eligibleSquadIds);
            // Page-local leadership can briefly hydrate as null during the
            // rollover. Never let that transient value erase valid persisted
            // continuity: the incumbent keeps the role if and only if they
            // remain in this team's retention-candidate squad.
            const reviewedCaptainId = team.captainReview?.season === completedSeason && team.captainReview.replace && id !== state.userTeamId
              ? captaincySuccessor(team, resetPlayers, nextSeason)?.id : undefined;
            const incomingCaptain = team.captainContinuityId && resetPlayers[team.captainContinuityId]?.lastTradedSeason === completedSeason && resetPlayers[team.captainContinuityId]?.lastTradedToTeamId === id ? team.captainContinuityId : undefined;
            const incumbentCaptainId = reviewedCaptainId ?? incomingCaptain ?? captainIdsByTeam?.[id] ?? team.captainContinuityId ?? null;
            const incumbentViceCaptainId = viceCaptainIdsByTeam?.[id] ?? team.viceCaptainContinuityId ?? null;
            const miniKeptIds = nextAuctionType === "mini"
              ? enforceMiniAuctionRetentionLimits(
                  { ...team, squad: eligibleSquadIds },
                  eligibleSquadIds,
                  resetPlayers,
                  nextSeason,
                )
              : [];
            const miniKeptSalary = nextAuctionType === "mini"
              ? calculateMiniAuctionKeptSalary(miniKeptIds, team.id, resetPlayers, nextSeason)
              : 0;
            const megaRequiredIds = nextAuctionType === "mega" ? eligibleSquadIds.filter((playerId) => resetPlayers[playerId]?.megaTradeRetentionSeason === nextSeason && resetPlayers[playerId]?.lastTradedToTeamId === id) : [];
            const megaRequiredCost = calculateTotalRetentionCost(megaRequiredIds, resetPlayers);
            const board = state.auction?.recruitment?.[id];
            const targets = [board?.allOut, board?.specialistTarget, board?.needs[0]?.options[0]];
            const missed = Array.from(new Set(targets.filter((target): target is string =>
              !!target && !state.teams[id]?.squad.includes(target) && !!resetPlayers[target])));
            return [id, {
              ...team,
              missedRecruitmentTargets: { season: completedSeason, ids: missed },
              squad: eligibleSquadIds,
              // Preserve the completed squad so the retention screen can
              // choose from it. confirmRetentions releases everyone else.
              retainedPlayers: nextAuctionType === "mini"
                ? miniKeptIds
                : megaRequiredIds,
              captainContinuityId: incumbentCaptainId && eligibleSquadIdSet.has(incumbentCaptainId)
                ? incumbentCaptainId
                : null,
              captainDismissal: reviewedCaptainId && team.captainReview
                ? { season: nextSeason, playerId: team.captainReview.captainId }
                : team.captainDismissal,
              viceCaptainContinuityId: incumbentViceCaptainId
                  && incumbentViceCaptainId !== incumbentCaptainId
                  && eligibleSquadIdSet.has(incumbentViceCaptainId)
                ? incumbentViceCaptainId
                : null,
              totalPurse: nextAuctionType === "mini" ? getMiniAuctionPurseLakhs() : getTotalPurseLakhs(),
              remainingPurse: nextAuctionType === "mini"
                ? Math.max(0, getMiniAuctionPurseLakhs() - miniKeptSalary)
                : getTotalPurseLakhs() - megaRequiredCost,
              spentAmount: nextAuctionType === "mini" ? miniKeptSalary : megaRequiredCost,
              rtmCardsTotal: nextAuctionType === "mini" ? 0 : getRtmCardsForRetentions(0),
              // RTM usage belongs to one auction only. Carrying this counter
              // across seasons is invisible in the first 2028 mega auction,
              // but leaves later mega auctions (2031, 2034, ...) with cards
              // already marked as spent.
              rtmCardsUsed: 0,
              softSquadTarget: id === state.userTeamId ? 24 : pickSoftSquadTarget(state.saveId || state.fixtureSeed, nextSeason, id),
            }];
          }));
          const captainEvents: DeveloperActivity[] = Object.entries(resetTeams).flatMap(([id, team]) => {
            const review = state.teams[id]?.captainReview;
            if (!review?.replace || id === state.userTeamId || !team.captainContinuityId || team.captainContinuityId === review.captainId) return [];
            return [{ id: `captain-review:${id}:${completedSeason}:${review.captainId}`, date: dates.retentionDate, season: completedSeason, category: "captaincy" as const,
              title: `${state.players[review.captainId]?.name ?? review.captainId} replaced as ${team.shortName} captain`,
              detail: `${review.reason} Successor: ${resetPlayers[team.captainContinuityId]?.name ?? team.captainContinuityId}.` }];
          });
          const retainedPlayerIds = new Set(
            Object.values(resetTeams).flatMap((team) => team.retainedPlayers),
          );
          resetPlayers = Object.fromEntries(Object.entries(resetPlayers).map(([playerId, player]) => [
            playerId,
            {
              ...player,
              isRetained: retainedPlayerIds.has(playerId),
              retainedByTeamId: retainedPlayerIds.has(playerId) ? player.currentTeamId : null,
            },
          ]));
          await stage(`Retention 10/11 · Building historical retirement snapshots...`);
          const retiredPlayerSnapshots = appendHistoricalRetirees(
            appendHistoricalRetirees(
              state.retiredPlayerSnapshots,
              fallbackPostseason,
              getReferencedRecordPlayerIds(state.players, state.careerSeasonArchives),
            ),
            preparedPool,
            getReferencedRecordPlayerIds(state.players, state.careerSeasonArchives),
          );
          const generatedAvailability = generateSeasonAvailability({
            season: nextSeason, seed: state.saveId || state.fixtureSeed, players: resetPlayers,
            activeInjuries: state.activeInjuries, injuryHistory: state.injuryHistory,
            performance: archivedPerformance, international: internationalProgrammePreview(nextSeason), previousInternational,
          });
          const availabilityEvents: DeveloperActivity[] = generatedAvailability.map(period => ({
            id: period.id, season: nextSeason, date: dates.retentionDate, category: "availability",
            title: resetPlayers[period.playerId].name + " · " + (period.status === "provisional"
              ? "availability provisional" : period.status === "restricted" ? "restricted return" : "IPL absence confirmed"),
            detail: [period.reason, iplAvailabilityWindow(period), period.detail].filter(Boolean).join(" · "),
          }));
          await stage(`Retention 11/11 · Persisting ${Object.keys(resetPlayers).length} players and opening retention...`);
          set({
            currentSeason: nextSeason,
            currentDate: dates.retentionDate,
            auctionCycle: state.auctionCycle + 1,
            fixtureSeed: uuidv4(),
            players: resetPlayers,
            teams: resetTeams,
            availabilityPeriods: [...state.availabilityPeriods.filter(period => period.season !== nextSeason), ...generatedAvailability],
            reviewedAvailabilitySeason: nextSeason,
            developerActivity: mergeDeveloperActivity(state.developerActivity, [...captainEvents, ...availabilityEvents]),
            auction: {
              type: nextAuctionType,
              season: nextSeason,
              phase: "retention",
              allPlayerIds: [],
              soldPlayerIds: [],
              unsoldPlayerIds: [],
              currentLotIndex: 0,
              currentPlayer: null,
              currentBid: 0,
              currentHighBidderTeamId: null,
              biddingHistory: [],
              timerSeconds: 10,
              sets: [],
              currentSetIndex: 0,
              teamPurses: {},
              isAcceleratedPhase: false,
              rtm: null,
              soldFlash: null,
              unsoldFlash: null,
              saleHistory: [],
            },
            isSetupComplete: false,
            isPaused: false,
            skipSetSummary: null,
            auctionTargets: {},
            auctionTargetPriorities: {},
            playerShortlist: state.playerShortlist.filter((playerId) => Boolean(resetPlayers[playerId])),
            acceleratedPlanningState: null,
            userAcceleratedTargets: [],
            aiAcceleratedTargets: {},
            aiAcceleratedBackups: {},
            lastRolledOverSeason: completedSeason,
            offseasonStats: fallbackOffseason.period,
            careerT20ProcessedOffseasonKeys: Array.from(new Set([...state.careerT20ProcessedOffseasonKeys, fallbackOffseasonKey])),
            careerIplProcessedMatchKeys: [],
            careerT20ProcessedMatchKeys: [],
            careerIplTrackingSeason: nextSeason,
            activeInjuries: reconciledInjuries.activeInjuries,
            injuryHistory: reconciledInjuries.injuryHistory.filter(injury =>
              injury.sourceMatchId?.startsWith("International:") || injury.sourceMatchId?.startsWith("SMAT:")),
            processedInjuryMatchIds: [],
            processedInjuryDateKeys: [],
            tradeNegotiations: [],
            tradeOffers: [],
            tradeNegotiationCooldowns: {},
            processedAITradeDateKeys: state.processedAITradeDateKeys,
            auctionMarketProfile: marketProfile,
            retiredPlayerSnapshots,
            lastCareerPostseasonSeason: completedSeason,
            lastCareerAgedSeason: nextSeason,
            lastCareerAuctionProcessedSeason: null,
            pendingRetirementIntake: 0,
            lastCareerRetirements: careerRetirements,
            careerRetirementHistory: [
              ...state.careerRetirementHistory,
              ...careerRetirements,
            ].filter((record, index, records) => records.findIndex((candidate) => candidate.playerId === record.playerId && candidate.season === record.season) === index),
            lastCareerGeneratedPlayerIds: preparedPool.generatedPlayers.map((player) => player.id),
            careerStaff,
          });
          return true;
      },

      archiveCareerSeason: async (archive, onStage) => {
          const state = get();
          const stage = async (message: string) => {
            onStage?.(message);
            await new Promise<void>((resolve) => globalThis.setTimeout(resolve, 0));
          };
          const playerCount = Object.keys(state.players).length;
          const historyEntryCount = Object.values(state.players).reduce((total, player) => total + player.iplHistory.length, 0);
          await stage(`Archive 1/14 · Normalizing ${playerCount} players and ${historyEntryCount} history rows...`);
          const normalizedPlayers = Object.fromEntries(Object.entries(state.players).map(([id, player]) => {
            const historyBySeasonAndTeam = new Map<string, Player["iplHistory"][number]>();
            player.iplHistory.forEach((entry) => historyBySeasonAndTeam.set(`${String(entry.season)}:${entry.teamId}`, entry));
            return [id, {
              ...player,
              iplHistory: Array.from(historyBySeasonAndTeam.values()).sort((left, right) => (
                Number(left.season) - Number(right.season)
              )),
            }];
          }));
          await stage(`Archive 2/14 · Building compact archive from ${archive.fixtures.length} playoff fixtures...`);
          const { reputationAchievements, relationshipMatches, captainIdsByTeam, developmentContext, ...archiveForHistory } = archive;
          const previousArchive = state.careerSeasonArchives.find((record) => record.season === archive.season);
          // Aggregated season totals are tiny compared with delivery archives
          // and are the authoritative repair source for player profile history.
          // Completed IPL fixtures are the authoritative source. Merging an
          // older archive can reintroduce totals from other competitions.
          const archivedStats = Object.keys(archive.playerStats ?? {}).length > 0
            ? Object.fromEntries(Object.entries(archive.playerStats).map(([id, stats]) => {
                const player = state.players[id];
                if (!stats || typeof stats !== "object" || !player) return [id, stats];
                const age = player.age + archive.season - (player.careerState?.lastAgedSeason ?? state.currentSeason);
                return [id, { ageAtSeasonStart: age, ...stats }];
              }))
            : previousArchive?.playerStats ?? {};
          const compactArchive = { ...archiveForHistory, timelineFixtures: archive.timelineFixtures ?? previousArchive?.timelineFixtures, playerStats: archivedStats };
          const careerSeasonArchives = [
            compactArchive,
            ...state.careerSeasonArchives.filter((record) => record.season !== archive.season),
          ].sort((left, right) => right.season - left.season);
          // Keep a compact per-season contribution on the player's history.
          // The full fixture archive is intentionally compacted for storage,
          // but profiles must still be able to show a player's 2027/2028/etc.
          // output after the live fixtures have rolled over.
          const archivedSeason = String(archive.season);
          const typedArchivedStats = archivedStats as Record<string, {
            teamId?: string;
            matches?: number;
            runs?: number;
            balls?: number;
            wickets?: number;
            runsConceded?: number;
            oversBowled?: number;
            battingInnings?: number;
            dismissals?: number;
            highestScore?: number;
            bestBowling?: string;
            fours?: number;
            sixes?: number;
            dotBalls?: number;
            catches?: number;
            stumpings?: number;
            runOuts?: number;
            maidens?: number;
            powerplayWickets?: number;
          }>;
          await stage(`Archive 3/14 · Attaching season totals to ${Object.keys(typedArchivedStats).length} player records...`);
          const playersWithSeasonStats = Object.fromEntries(Object.entries(normalizedPlayers).map(([id, player]) => {
            const stats = typedArchivedStats[id];
            if (!stats) return [id, player];
            const seasonStats = {
              matches: stats.matches ?? 0,
              runs: stats.runs ?? 0,
              balls: stats.balls ?? 0,
              wickets: stats.wickets ?? 0,
              runsConceded: stats.runsConceded ?? 0,
              oversBowled: stats.oversBowled ?? 0,
              battingInnings: stats.battingInnings,
              dismissals: stats.dismissals,
              highestScore: stats.highestScore,
              bestBowling: stats.bestBowling,
              fours: stats.fours,
              sixes: stats.sixes,
              dotBalls: stats.dotBalls,
              catches: stats.catches,
              stumpings: stats.stumpings,
              runOuts: stats.runOuts,
              maidens: stats.maidens,
              powerplayWickets: stats.powerplayWickets,
            };
            const exactEntryIndex = player.iplHistory.findIndex((entry) => (
              String(entry.season) === archivedSeason
              && (!stats.teamId || entry.teamId === stats.teamId)
            ));
            const seasonEntryIndex = player.iplHistory.findIndex((entry) => String(entry.season) === archivedSeason);
            const targetEntryIndex = exactEntryIndex >= 0 ? exactEntryIndex : seasonEntryIndex;
            const iplHistory = targetEntryIndex >= 0
              ? player.iplHistory.map((entry, index) => (
                  index === targetEntryIndex ? { ...entry, seasonStats } : entry
                ))
              : upsertPlayerIplHistory(player.iplHistory, {
                  teamId: stats.teamId ?? player.currentTeamId ?? "UNSOLD",
                  season: archivedSeason,
                  price: 0,
                  seasonStats,
                });
            return [id, { ...player, iplHistory }];
          }));
          if (state.lastCareerPostseasonSeason === archive.season) {
            await stage(`Archive 14/14 · Repairing previously processed season ${archive.season}...`);
            set({ careerSeasonArchives, players: playersWithSeasonStats });
            return;
          }
          await stage(`Archive 4/14 · Updating club-figure progression for season ${archive.season}...`);
          const clubFigureProgression = processClubFigureSeason({
            progression: state.clubFigureProgression,
            players: normalizedPlayers,
            season: archive.season,
            playerStats: typedArchivedStats,
            achievements: reputationAchievements,
          });

          await stage(`Archive 5/14 · Reconciling ${Object.keys(state.activeInjuries).length} active injuries...`);
          const injuredPlayerIds = new Set([
            ...Object.keys(state.activeInjuries),
            ...state.injuryHistory
              .filter((injury) => injury.season === archive.season)
              .map((injury) => injury.playerId),
          ]);
          const seasonInjuries = [
            ...Object.values(state.activeInjuries),
            ...state.injuryHistory,
          ].filter((injury) => injury.season === archive.season);
          // The compact fixture list usually only contains the playoffs.
          const fixtureDates = ([...archive.fixtures, ...(compactArchive.timelineFixtures ?? [])] as Array<{ date?: string }>)
            .map((fixture) => fixture.date)
            .filter((date): date is string => Boolean(date))
            .sort();
          const injuryAbsenceShares = fixtureDates.length > 0
            ? calculateInjuryAbsenceShares(
                seasonInjuries,
                fixtureDates[0],
                fixtureDates[fixtureDates.length - 1],
              )
            : new Map<string, number>();
          await stage(`Archive 6/14 · Normalizing ${Object.keys(typedArchivedStats).length} performance records...`);
          const performance = normalizeCareerSeasonPerformance(typedArchivedStats);
          const previousEmergingWinners = [
            ...HISTORICAL_LEAGUE_HISTORY,
            ...state.simulatedLeagueHistory,
          ]
            .filter((record) => record.season < archive.season && record.emergingPlayer)
            .map((record) => record.emergingPlayer!.name);
          await stage(`Archive 7/14 · Ranking emerging-player candidates from ${Object.keys(performance).length} records...`);
          const emergingCandidates = rankEmergingPlayerCandidates({
            stats: Object.entries(performance).map(([id, stats]) => ({
              ...stats,
              id,
              name: stats.name ?? normalizedPlayers[id]?.name ?? id,
              teamId: stats.teamId ?? normalizedPlayers[id]?.currentTeamId ?? "",
            })),
            players: playersWithSeasonStats,
            season: archive.season,
            initialSeason: INITIAL_ACTIVE_SEASON,
            previousWinnerNames: previousEmergingWinners,
          });
          const emergingByPlayerId = new Map(emergingCandidates.map((candidate) => [candidate.id, candidate]));
          await stage(`Archive 8/14 · Building development inputs for ${Object.keys(performance).length} players...`);
          const developmentPerformance = Object.fromEntries(Object.entries(performance).map(([id, stats]) => {
            const emerging = emergingByPlayerId.get(id);
            return [id, {
              ...stats,
              emergingPoints: emerging?.emergingPoints ?? 0,
              emergingBattingImpact: emerging?.battingImpact ?? 0,
              emergingBowlingImpact: emerging?.bowlingImpact ?? 0,
            }];
          }));
          await stage(`Archive 9/14 · Applying postseason development to ${playerCount} players...`);
          const lifecycle = processPostSeasonCareer({
            careerStaff: state.careerStaff,
            players: normalizedPlayers,
            teams: state.teams,
            performance: developmentPerformance,
            developmentContext,
            previousSeasons: careerSeasonArchives.filter(a => a.season < archive.season).slice(0, 2)
              .map(a => normalizeCareerSeasonPerformance(a.playerStats)),
            completedSeason: archive.season,
            seed: state.saveId || state.fixtureSeed,
            injuredPlayerIds,
            injuryAbsenceShares,
            reputationAchievements,
          });
          const offseason = generateOffseasonStats({
            players: lifecycle.players,
            performance: developmentPerformance,
            completedSeason: archive.season,
            seed: state.saveId || state.fixtureSeed,
            injuredPlayerIds,
          });
          const offseasonKey = offseasonPeriodKey(offseason.period);
          const offseasonPlayersWithT20 = state.careerT20ProcessedOffseasonKeys.includes(offseasonKey)
            ? offseason.players
            : applyOffseasonStatsToCareer(offseason.players, offseason.period);
          await stage(`Archive 10/14 · Merging developed players and ${lifecycle.retirements.length} retirements...`);
          const retiredIds = new Set(lifecycle.retirements.map((record) => record.playerId));
          const developedPlayersWithSeasonStats = Object.fromEntries(Object.entries(offseasonPlayersWithT20).map(([id, player]) => [
            id,
            {
              ...player,
              iplHistory: playersWithSeasonStats[id]?.iplHistory ?? player.iplHistory,
            },
          ]));
          await stage(`Archive 11/14 · Reviewing ${Object.keys(state.careerStaff.contracts).length} coaching staff contracts...`);
          const reviewedCareerStaff = processStaffSeasonPerformanceReview({
            state: state.careerStaff,
            teams: state.teams,
            players: normalizedPlayers,
            userTeamId: state.userTeamId,
            delegateUserTeam: state.delegateStaffToCeo,
            completedSeason: archive.season,
            standings: archive.standings as Array<{ teamId: string; played?: number }>,
            playerStats: typedArchivedStats,
            leagueHistory: [...HISTORICAL_LEAGUE_HISTORY, ...state.simulatedLeagueHistory],
            seed: state.saveId || state.fixtureSeed,
          });
          const reviewedTeams = Object.fromEntries(Object.entries(lifecycle.teams).map(([teamId, team]) => {
            const review = reviewedCareerStaff.performanceReviews?.find((item) => item.season === archive.season && item.teamId === teamId);
            const wonPreviousSeason = state.simulatedLeagueHistory.some((item) => item.season === archive.season - 1 && item.championTeamId === teamId);
            const captainId = captainIdsByTeam?.[teamId] ?? team.captainContinuityId;
            const reviewTeam = { ...team, captainContinuityId: captainId };
            return [teamId, review ? { ...reviewTeam, captainReview: reviewCaptain(reviewTeam, review, wonPreviousSeason, captainId ? normalizedPlayers[captainId] : undefined, normalizedPlayers) } : reviewTeam];
          }));
          await stage(`Archive 12/14 · Applying annual staff development...`);
          const developedCareerStaff = processAnnualStaffDevelopment({
            state: reviewedCareerStaff,
            completedSeason: archive.season,
            seed: state.saveId || state.fixtureSeed,
          }).state;
          await stage(`Archive 13/14 · Converting eligible retirees into staff candidates...`);
          const careerStaff = convertRetiredPlayersToStaff({
            state: developedCareerStaff,
            retiredPlayers: lifecycle.retiredPlayers,
            retirements: lifecycle.retirements,
            season: archive.season,
            seed: state.saveId || state.fixtureSeed,
          }).state;
          const careerRelationships = progressCareerRelationships({
            state: state.careerRelationships,
            season: archive.season,
            players: normalizedPlayers,
            developedPlayers: developedPlayersWithSeasonStats,
            seasonPlayerStats: typedArchivedStats,
            teamRanks: Object.fromEntries((archive.standings as Array<{ teamId: string }>).map((row, index) => [row.teamId, index + 1])),
            staff: careerStaff,
            matches: relationshipMatches ?? [],
          });
          await stage(`Archive 14/14 · Persisting ${playerCount} players and ${careerSeasonArchives.length} season archives...`);
          set({
            careerSeasonArchives,
            clubFigureProgression,
            offseasonStats: offseason.period,
            careerT20ProcessedOffseasonKeys: Array.from(new Set([...state.careerT20ProcessedOffseasonKeys, offseasonKey])),
            players: developedPlayersWithSeasonStats,
            teams: reviewedTeams,
            activeInjuries: withoutRetiredInjuries(state.activeInjuries, retiredIds),
            injuryHistory: withoutRetiredInjuryHistory(state.injuryHistory, retiredIds),
            auctionTargets: removeResolvedAuctionTargets(state.auctionTargets, retiredIds),
            auctionTargetPriorities: removeResolvedAuctionTargets(state.auctionTargetPriorities, retiredIds),
            retiredPlayerSnapshots: appendHistoricalRetirees(
              state.retiredPlayerSnapshots,
              lifecycle,
              getReferencedRecordPlayerIds(normalizedPlayers, careerSeasonArchives),
            ),
            lastCareerPostseasonSeason: archive.season,
            pendingRetirementIntake: state.pendingRetirementIntake + lifecycle.retirements.length,
            lastCareerRetirements: lifecycle.retirements,
            careerRetirementHistory: [
              ...state.careerRetirementHistory,
              ...lifecycle.retirements,
            ].filter((record, index, records) => records.findIndex((candidate) => candidate.playerId === record.playerId && candidate.season === record.season) === index),
            careerStaff,
            careerRelationships,
            developerActivity: mergeDeveloperActivity(state.developerActivity, [ ...staffReviewActivities(reviewedCareerStaff, state.teams, careerSeasonArchives), ...internationalRetirementActivities(normalizedPlayers) ]),
          });
      },

      recordRelationshipEvent: (event) => set((state) => ({
        careerRelationships: applyCareerRelationshipEvent({
          ...state.careerRelationships,
          records: { ...documentedRelationships(state.players, state.careerStaff), ...state.careerRelationships.records },
        }, event),
      })),

      processMatchInjuries: (input) => {
        let result: InjuryProcessingResult = { created: [], worsened: [], recovered: [] };
        set((state) => {
          const injuryState: InjurySystemState = {
            activeInjuries: state.activeInjuries,
            injuryHistory: state.injuryHistory,
            processedInjuryMatchIds: state.processedInjuryMatchIds,
            processedInjuryDateKeys: state.processedInjuryDateKeys,
          };
          const processed = resolveMatchInjuries(injuryState, input);
          result = processed.result;
          return processed.state;
        });
        return result;
      },

      processBackgroundInjuries: (input) => {
        let result: InjuryProcessingResult = { created: [], worsened: [], recovered: [] };
        set((state) => {
          const injuryState: InjurySystemState = {
            activeInjuries: state.activeInjuries,
            injuryHistory: state.injuryHistory,
            processedInjuryMatchIds: state.processedInjuryMatchIds,
            processedInjuryDateKeys: state.processedInjuryDateKeys,
          };
          const squadPlayers = Object.values(state.teams).flatMap((team) => (
            team.squad
              .map((playerId) => state.players[playerId])
              .filter((player): player is Player => Boolean(player) && player.currentTeamId === team.id)
              .map((player) => ({ player, teamId: team.id }))
          ));
          const processed = resolveBackgroundInjuries(injuryState, { ...input, squadPlayers });
          result = processed.result;
          return processed.state;
        });
        return result;
      },

      reconcileInjuries: (date) => {
        let recovered: PlayerInjury[] = [];
        set((state) => {
          const injuryState: InjurySystemState = {
            activeInjuries: state.activeInjuries,
            injuryHistory: state.injuryHistory,
            processedInjuryMatchIds: state.processedInjuryMatchIds,
            processedInjuryDateKeys: state.processedInjuryDateKeys,
          };
          const reconciled = reconcileInjuryRecoveries(injuryState, date);
          recovered = reconciled.recovered;
          return reconciled.state;
        });
        return recovered;
      },

      signInjuryReplacement: (input) => {
        let signed = false;
        set((state) => {
          const injury = Object.values(state.activeInjuries).find((candidate) => candidate.id === input.injuryId);
          if (!injury || injury.teamId !== state.userTeamId) return state;
          const result = applyInjuryReplacementSigning({
            injury,
            replacementPlayerId: input.replacementPlayerId,
            date: input.date,
            season: state.currentSeason,
            seasonFinalDate: input.seasonFinalDate,
            teamFinalLeagueDate: input.teamFinalLeagueDate,
            players: state.players,
            teams: state.teams,
            activeInjuries: state.activeInjuries,
            records: state.injuryReplacementRecords,
            unsoldPlayerIds: getInjuryReplacementPoolIds(state.players, state.auction, state.currentSeason, state.availabilityPeriods),
          });
          if (!result) return state;
          signed = true;
          return {
            players: result.players,
            teams: result.teams,
            injuryReplacementRecords: result.records,
          };
        });
        return signed;
      },

      processAIInjuryReplacements: (input) => {
        const signedRecords: InjuryReplacementRecord[] = [];
        set((state) => {
          let players = state.players;
          let teams = state.teams;
          let records = state.injuryReplacementRecords;
          const injuries = Object.values(state.activeInjuries)
            .filter((injury) => injury.teamId !== state.userTeamId)
            .sort((left, right) => left.startedOn.localeCompare(right.startedOn) || left.id.localeCompare(right.id));
          injuries.forEach((injury) => {
            const team = teams[injury.teamId];
            const injuredPlayer = players[injury.playerId];
            if (!team || !injuredPlayer || replacementForInjury(records, injury.id)) return;
            const teamFinalLeagueDate = input.teamFinalLeagueDates[team.id];
            if (!injuryQualifiesForReplacement(injury, {
              date: input.date,
              season: state.currentSeason,
              seasonFinalDate: input.seasonFinalDate,
              teamFinalLeagueDate,
            })) return;
            const replacementPoolIds = getInjuryReplacementPoolIds(players, state.auction, state.currentSeason, state.availabilityPeriods);
            const candidates = eligibleInjuryReplacementCandidates({
              injury,
              players,
              unsoldPlayerIds: replacementPoolIds,
              records,
              season: state.currentSeason,
            }).filter((candidate) => {
              const availableSquad = team.squad.filter((playerId) => !state.activeInjuries[playerId]);
              if (availableSquad.length >= (team.maxSquadSize ?? worldRules().maxSquadSize)) return false;
              if (candidate.nationality !== "Overseas") return true;
              return availableSquad.filter((playerId) => players[playerId]?.nationality === "Overseas").length
                < (team.overseasPlayersMax ?? worldRules().maxOverseasInSquad);
            });
            const selected = candidates.sort((left, right) => (
              scoreInjuryReplacementCandidate({ candidate: right, injuredPlayer, team, players, activeInjuries: state.activeInjuries })
              - scoreInjuryReplacementCandidate({ candidate: left, injuredPlayer, team, players, activeInjuries: state.activeInjuries })
              || left.id.localeCompare(right.id)
            ))[0];
            if (!selected) return;
            const result = applyInjuryReplacementSigning({
              injury,
              replacementPlayerId: selected.id,
              date: input.date,
              season: state.currentSeason,
              seasonFinalDate: input.seasonFinalDate,
              teamFinalLeagueDate,
              players,
              teams,
              activeInjuries: state.activeInjuries,
              records,
              unsoldPlayerIds: replacementPoolIds,
            });
            if (!result) return;
            players = result.players;
            teams = result.teams;
            records = result.records;
            signedRecords.push(result.record);
          });
          if (signedRecords.length === 0) return state;
          return { players, teams, injuryReplacementRecords: records };
        });
        return signedRecords;
      },

      executeTrade: (input) => {
        let completed = false;
        set((state) => {
          const auctionType = input.auctionType ?? getAuctionTypeForSeason(state.currentSeason + 1);
          if (
            state.auction?.phase === "retention"
            || !isTradeWindowOpen(input.date, input.finalDate, state.currentSeason)
            || input.proposerTeamId === input.recipientTeamId
            || input.offeredPlayerIds.length < 1
            || input.offeredPlayerIds.length > 3
            || input.requestedPlayerIds.length < 1
            || input.requestedPlayerIds.length > 3
          ) return state;
          const proposer = state.teams[input.proposerTeamId];
          const recipient = state.teams[input.recipientTeamId];
          if (!proposer || !recipient) return state;
          const allIds = [...input.offeredPlayerIds, ...input.requestedPlayerIds];
          if (new Set(allIds).size !== allIds.length) return state;
          if (allIds.some((id) => !state.players[id])) return state;
          const retiredPlayerIds = getRetiredPlayerIds(state);
          if (allIds.some((id) => retiredPlayerIds.has(id))) return state;
          if (state.tradeRecords.some((record) => (
            record.source !== "opening"
            && record.season === state.currentSeason
            && [...record.outgoingPlayerIds, ...record.incomingPlayerIds].some((id) => allIds.includes(id))
          ))) return state;
          if (!input.offeredPlayerIds.every((id) => proposer.squad.includes(id))
            || !input.requestedPlayerIds.every((id) => recipient.squad.includes(id))) return state;
          if ([proposer, recipient].some(team => getClubLegendTradeLocks(
            team, state.players, state.clubFigureTierOverrides, state.clubFigureProgression,
          ).some(id => allIds.includes(id)))) return state;

          const offeredPlayers = input.offeredPlayerIds.map((id) => state.players[id]);
          const requestedPlayers = input.requestedPlayerIds.map((id) => state.players[id]);
          const projectedSquad = (team: Team, removeIds: string[], addIds: string[]) => [
            ...team.squad.filter((id) => !removeIds.includes(id)),
            ...addIds,
          ];
          const proposerSquad = projectedSquad(proposer, input.offeredPlayerIds, input.requestedPlayerIds);
          const recipientSquad = projectedSquad(recipient, input.requestedPlayerIds, input.offeredPlayerIds);
          if (auctionType === "mega") {
            const canCommit = (ids: string[], incoming: Player[]) => {
              const incomingIds = new Set(incoming.map((p) => p.id));
              const required = ids.map((id) => state.players[id]).filter((p): p is Player => Boolean(p) && (
                p.megaTradeRetentionSeason === state.currentSeason + 1 || (incomingIds.has(p.id) && Math.max(p.currentBatting, p.currentBowling) >= 86)
              ));
              const capped = required.filter((p) => p.isCapped || p.nationality === "Overseas").length;
              return required.length <= getMaxTotalRetentions() && capped <= getMaxCappedRetentions()
                && required.length - capped <= getMaxUncappedRetentions()
                && calculateTotalRetentionCost(required.map((p) => p.id), state.players) <= getTotalPurseLakhs();
            };
            if (!canCommit(proposerSquad, requestedPlayers) || !canCommit(recipientSquad, offeredPlayers)) return state;
          }
          const overseasCount = (ids: string[]) => ids.filter((id) => state.players[id]?.nationality !== "Indian").length;
          const tradeOverseasLimit = (team: Team) => Math.max(
            team.overseasPlayersMax ?? worldRules().maxOverseasInSquad,
            overseasCount(team.squad),
          );
          if (overseasCount(proposerSquad) > tradeOverseasLimit(proposer) || overseasCount(recipientSquad) > tradeOverseasLimit(recipient)) return state;

          const value = (team: Team, player: Player) => calculateTeamTradeValue({
            player,
            team,
            players: state.players,
            season: state.currentSeason,
            auctionType,
            currentInjured: Boolean(state.activeInjuries[player.id]),
          });
          const willingness = (team: Team, player: Player) => getTeamTradeWillingness({
            player,
            team,
            players: state.players,
            season: state.currentSeason,
            currentInjured: Boolean(state.activeInjuries[player.id]),
          });
          if (!tradeBlockCache || tradeBlockCache.players !== state.players || tradeBlockCache.teams !== state.teams || tradeBlockCache.archives !== state.careerSeasonArchives || tradeBlockCache.injuries !== state.activeInjuries || tradeBlockCache.trades !== state.tradeRecords || tradeBlockCache.season !== state.currentSeason || tradeBlockCache.finalDate !== input.finalDate) {
            const listed = getTradeablePlayers({
              players: state.players, teams: state.teams, season: state.currentSeason,
              seasonStats: Object.fromEntries(state.careerSeasonArchives.map((archive) => [archive.season, archive.playerStats])),
              excludedIds: new Set([...Object.keys(state.activeInjuries), ...state.tradeRecords.filter((record) => record.season === state.currentSeason && isTradeWindowOpen(record.date, input.finalDate, state.currentSeason)).flatMap((record) => [...record.outgoingPlayerIds, ...record.incomingPlayerIds])]),
            });
            const idsByTeam = new Map<string, Set<string>>();
            listed.filter((entry) => entry.kind === "club").forEach((entry) => { const ids = idsByTeam.get(entry.teamId) ?? new Set<string>(); ids.add(entry.playerId); idsByTeam.set(entry.teamId, ids); });
            tradeBlockCache = { players: state.players, teams: state.teams, archives: state.careerSeasonArchives, injuries: state.activeInjuries, trades: state.tradeRecords, season: state.currentSeason, finalDate: input.finalDate, idsByTeam };
          }
          const clubListedIds = tradeBlockCache.idsByTeam.get(recipient.id) ?? new Set<string>();
          const recipientOutgoingValue = calculateTradePackageValue(requestedPlayers.map((player) => requestedTradeValue(value(recipient, player), player.id, clubListedIds)));
          const recipientIncomingValue = calculateTradePackageValue(offeredPlayers.map((player) => value(recipient, player)));
          const recipientWillingness = requestedPlayers.reduce((best, player) => {
            const current = willingness(recipient, player);
            const ranks = { available: 0, open: 1, reluctant: 2, "highly-reluctant": 3 };
            return ranks[current] > ranks[best] ? current : best;
          }, "available" as ReturnType<typeof getTeamTradeWillingness>);
          // The user controls the proposer and may knowingly accept an uneven
          // return. Only the opposing AI club's valuation can reject the deal.
          if (!isTradeBalanced({
            offeredValue: recipientIncomingValue,
            requestedValue: recipientOutgoingValue,
            requestedWillingness: recipientWillingness,
            requestedPremium: getRequestedTradePremium(requestedPlayers),
          })) return state;

          const currentSalary = (player: Player) => getPlayerSeasonHistory(player.iplHistory, String(state.currentSeason))?.price ?? player.basePrice;
          const salaryFor = (player: Player) => Math.max(1, Math.round(input.salaries[player.id] ?? currentSalary(player)));
          if (auctionType === "mini" && requestedPlayers.some((player) => (
            salaryFor(player) < getTradeSalaryBand(player, state.currentSeason).minimum
            || salaryFor(player) > getTradeSalaryBand(player, state.currentSeason).maximum
            || !isLegalTradeSalary(salaryFor(player))
          ))) return state;
          const proposedProposerPurse = proposer.remainingPurse
            + offeredPlayers.reduce((sum, player) => sum + currentSalary(player), 0)
            - requestedPlayers.reduce((sum, player) => sum + salaryFor(player), 0);
          const proposedRecipientPurse = recipient.remainingPurse
            + requestedPlayers.reduce((sum, player) => sum + currentSalary(player), 0)
            - offeredPlayers.reduce((sum, player) => sum + salaryFor(player), 0);
          if (auctionType === "mini" && (proposedProposerPurse < -getMiniTradeOverdraftLakhs() || proposedRecipientPurse < -getMiniTradeOverdraftLakhs())) return state;

          const tradeId = `trade-${state.currentSeason}-${state.tradeRecords.length + 1}-${input.date}`;
          const nextPlayers = { ...state.players };
          const transfer = (player: Player, fromTeamId: string, toTeamId: string) => {
            const salary = salaryFor(player);
            const completedSeason = String(state.currentSeason);
            const protectedHistory = player.iplHistory.map((entry) => (
              String(entry.season) === completedSeason
                ? {
                    ...entry,
                    teamId: fromTeamId,
                    tradedFromTeamId: fromTeamId,
                    tradedToTeamId: toTeamId,
                    tradeId,
                  }
                : entry
            ));
            nextPlayers[player.id] = {
              ...player,
              currentTeamId: toTeamId,
              lastTradedSeason: state.currentSeason,
              lastTradedToTeamId: toTeamId,
              megaTradeRetentionSeason: auctionType === "mega" && Math.max(player.currentBatting, player.currentBowling) >= 86 ? state.currentSeason + 1 : undefined,
              basePrice: salary,
              isRetained: auctionType === "mega",
              retainedByTeamId: auctionType === "mega" ? toTeamId : null,
              // Preserve the club represented during the completed season.
              // The incoming club receives its own row when the next season begins.
              iplHistory: protectedHistory,
            };
          };
          offeredPlayers.forEach((player) => transfer(player, proposer.id, recipient.id));
          requestedPlayers.forEach((player) => transfer(player, recipient.id, proposer.id));
          const swapTeam = (team: Team, outgoing: string[], incoming: string[], newPurse: number): Team => ({
            ...team,
            squad: projectedSquad(team, outgoing, incoming),
            retainedPlayers: auctionType === "mega"
              ? projectedSquad(team, outgoing, incoming)
              : team.retainedPlayers.filter((id) => !outgoing.includes(id)),
            remainingPurse: newPurse,
            spentAmount: Math.max(0, team.totalPurse - newPurse),
            overseasPlayersCurrent: overseasCount(projectedSquad(team, outgoing, incoming)),
            captainContinuityId: outgoing.includes(team.captainContinuityId ?? "") ? null : team.captainContinuityId,
            viceCaptainContinuityId: outgoing.includes(team.viceCaptainContinuityId ?? "") ? null : team.viceCaptainContinuityId,
          });
          const offer: TradeOffer = {
            id: tradeId,
            season: state.currentSeason,
            date: input.date,
            proposerTeamId: proposer.id,
            recipientTeamId: recipient.id,
            offeredPlayerIds: [...input.offeredPlayerIds],
            requestedPlayerIds: [...input.requestedPlayerIds],
            status: "accepted",
            explanation: input.explanation,
          };
          const record = tradeRecordForOffer({ offer, date: input.date, salaries: Object.fromEntries(allIds.map((id) => [id, salaryFor(state.players[id])])), explanation: input.explanation });
          if (input.validateOnly) {
            completed = true;
            return state;
          }
          const tradeDeadline = input.stageNegotiation && input.finalDate
            ? getTradeWindowDates(input.finalDate, state.currentSeason).endsOn : undefined;
          if (tradeDeadline
            && input.date < tradeDeadline) {
            const closesOn = getTradeNegotiationCloseDate(input.date, tradeDeadline, `${state.saveId || state.fixtureSeed}:${proposer.id}:${requestedPlayers[0].id}`);
            completed = true;
            return { tradeNegotiations: [...(state.tradeNegotiations ?? []), {
              offer: record, closesOn, status: "pending",
            }] };
          }
          completed = true;
          return {
            players: nextPlayers,
            teams: {
              ...state.teams,
              [proposer.id]: swapTeam(proposer, input.offeredPlayerIds, input.requestedPlayerIds, proposedProposerPurse),
              [recipient.id]: swapTeam(recipient, input.requestedPlayerIds, input.offeredPlayerIds, proposedRecipientPurse),
            },
            tradeRecords: [...state.tradeRecords, record],
            tradeOffers: [...state.tradeOffers, offer],
          };
        });
        return completed;
      },

      setTradeNegotiationCooldown: (teamId, recoversOn) => set((state) => {
        const next = { ...state.tradeNegotiationCooldowns };
        if (recoversOn) next[teamId] = recoversOn;
        else delete next[teamId];
        return { tradeNegotiationCooldowns: next };
      }),
      setClubTradeLabel: (teamId, playerId, label) => set((state) => {
        if (!state.teams[teamId]?.squad.includes(playerId) || teamId !== state.userTeamId) return state;
        const labels = { ...(state.clubTradeLabels[teamId] ?? {}) };
        const limit = label === "untradeable" ? 5 : 3;
        if (label && labels[playerId] !== label && state.teams[teamId].squad.filter((id) => labels[id] === label).length >= limit) return state;
        if (label) labels[playerId] = label;
        else delete labels[playerId];
        return { clubTradeLabels: { ...state.clubTradeLabels, [teamId]: labels } };
      }),

      processAITrades: ({ date, finalDate, standingsTeamIds }) => {
        const snapshot = get();
        const pendingDeals = (snapshot.tradeNegotiations ?? []).filter(item => item.status === "pending" && item.offer.season === snapshot.currentSeason);
        const dueDeals = finalDate ? pendingDeals.filter(item => item.closesOn <= date) : [];
        for (const pending of dueDeals) {
          const offer = pending.offer;
          const completed = get().executeTrade({ proposerTeamId: offer.fromTeamId, recipientTeamId: offer.toTeamId,
            offeredPlayerIds: offer.outgoingPlayerIds, requestedPlayerIds: offer.incomingPlayerIds,
            salaries: offer.salaries, explanation: offer.explanation, date, finalDate });
          set(state => ({ tradeNegotiations: state.tradeNegotiations?.map(item => item === pending
            ? { ...item, status: completed ? "completed" : "collapsed", resolvedOn: date } : item) }));
        }
        if (dueDeals.length) {
          if (!snapshot.processedAITradeDateKeys.includes(date)) {
            set(state => ({ processedAITradeDateKeys: [...state.processedAITradeDateKeys, date] }));
          }
          return get().tradeRecords.slice(snapshot.tradeRecords.length);
        }
        if (!isAITradeDay(date, finalDate, snapshot.currentSeason, snapshot.saveId || snapshot.fixtureSeed) || snapshot.processedAITradeDateKeys.includes(date)) return [];
        set((state) => ({ processedAITradeDateKeys: [...state.processedAITradeDateKeys, date] }));
        const state = get();
        const auctionType = getAuctionTypeForSeason(state.currentSeason + 1);
        const family = (player: Player) => player.role === "Pace Bowler" ? "pace" : player.role === "Spin Bowler" ? "spin" : player.role === "WK-Batsman" ? "keeper" : player.role === "All-Rounder" ? "allrounder" : "bat";
        const strength = (player: Player) => Math.max(player.currentBatting ?? 0, player.currentBowling ?? 0);
        const tradeCount = (teamId: string) => [...state.tradeRecords, ...pendingDeals.map(item => item.offer)].filter((record) => record.source !== "opening" && record.season === state.currentSeason && (record.fromTeamId === teamId || record.toTeamId === teamId)).length;
        const rankOf = (teamId: string) => { const index = standingsTeamIds.indexOf(teamId); return index >= 0 ? index + 1 : 5; };
          const desiredRoleDepth: Record<string, number> = {
            bat: 5,
            pace: 3,
            spin: 2,
            keeper: 1,
            allrounder: 2,
          };
          const severeWeakness = (team: Team) => {
            const squad = team.squad.map((id) => state.players[id]).filter((p): p is Player => Boolean(p));
            const topAverage = squad.map(strength).sort((a, b) => b - a).slice(0, 11).reduce((sum, value) => sum + value, 0) / Math.max(1, Math.min(11, squad.length));
            return topAverage < 76 || Object.entries(desiredRoleDepth).some(([role, target]) => (
              squad.filter((player) => family(player) === role).length < target
            ));
          };
        const capFor = (team: Team) => { const rank = rankOf(team.id); if (rank <= 3) return 1; if (rank >= 9) return severeWeakness(team) ? 4 : 3; if (rank >= 7) return severeWeakness(team) ? 3 : 2; return severeWeakness(team) ? 2 : 1; };
        const hash = (value: string) => Array.from(value).reduce((total, char) => ((total * 31) + char.charCodeAt(0)) >>> 0, 2166136261);
        // Clubs are reluctant to move a player straight after acquiring them.
        // Keep a small, season-stable chance so exceptional deals remain possible.
        const negotiatingIds = new Set(pendingDeals.flatMap(({ offer }) => [...offer.incomingPlayerIds, ...offer.outgoingPlayerIds]));
        const legendIds = new Set(Object.values(state.teams).flatMap(team =>
          getClubLegendTradeLocks(team, state.players, state.clubFigureTierOverrides, state.clubFigureProgression)));
        const eligibleForAITrade = (player: Player) => !legendIds.has(player.id) && !negotiatingIds.has(player.id) && (player.lastTradedSeason !== state.currentSeason - 1
          || hash(`${state.saveId || state.fixtureSeed}:${state.currentSeason}:${player.id}:repeat-trade`) % 100 < 15);
        const teams = Object.values(state.teams).filter((team) => team.id !== state.userTeamId && tradeCount(team.id) < capFor(team));
        const ordered = teams.sort((a, b) => rankOf(b.id) - rankOf(a.id));
        // A club under captaincy pressure can seek an established leader when
        // its own squad has no credible successor. A rejected deal never changes leadership.
        const successionBlock = getTradeablePlayers({
          players: state.players, teams: state.teams, season: state.currentSeason,
          seasonStats: Object.fromEntries(state.careerSeasonArchives.map((archive) => [archive.season, archive.playerStats])),
          excludedIds: new Set([...Object.keys(state.activeInjuries), ...state.tradeRecords.filter((record) => record.season === state.currentSeason && isTradeWindowOpen(record.date, finalDate, state.currentSeason)).flatMap((record) => [...record.outgoingPlayerIds, ...record.incomingPlayerIds])]),
        }).filter((entry) => entry.kind === "player");
        for (const seeker of ordered) {
          if (auctionType === "mega" || seeker.captainReview?.season !== state.currentSeason || !seeker.captainReview.replace || captaincySuccessor(seeker, state.players, state.currentSeason)) continue;
          const targets = successionBlock.filter((entry) => entry.teamId !== seeker.id && entry.teamId !== state.userTeamId)
            .map((entry) => ({ entry, player: state.players[entry.playerId], team: state.teams[entry.teamId] }))
            .filter(({ player, team }) => player && team && eligibleForAITrade(player) && strength(player) >= 82 && (player.captaincy ?? 0) >= 75 && !player.isIplCaptaincyUnavailable && (player.iplCaptaincyUninterestedThroughSeason ?? 0) < state.currentSeason && team.captainContinuityId !== player.id && tradeCount(team.id) < capFor(team))
            .sort((a, b) => Number(b.entry.motive === "captaincy") - Number(a.entry.motive === "captaincy") || (b.player.captaincy ?? 0) - (a.player.captaincy ?? 0) || strength(b.player) - strength(a.player));
          if (targets.length) set((current) => ({ developerActivity: mergeDeveloperActivity(current.developerActivity, [{ id: `captain-targets:${state.currentSeason}:${seeker.id}`, date, season: state.currentSeason, category: "captaincy", title: `${seeker.shortName} sought a captaincy successor`, detail: `Trade targets considered: ${targets.map(({ player, entry }) => `${player.name}${entry.motive === "captaincy" ? " (seeking captaincy)" : " (seeking a move)"}`).join(", ")}. No trade is guaranteed.` }]) }));
          const outgoing = seeker.squad.map(id => state.players[id]).filter((p): p is Player => Boolean(p) && eligibleForAITrade(p) && p.id !== seeker.captainContinuityId && p.id !== seeker.viceCaptainContinuityId && !state.activeInjuries[p.id]).sort((a, b) => strength(b) - strength(a)).slice(0, 15);
          for (const { player, team } of targets) for (const offered of outgoing) {
            const incomingValue = calculateTeamTradeValue({ player, team: seeker, players: state.players, season: state.currentSeason, auctionType });
            const outgoingValue = calculateTeamTradeValue({ player: offered, team: seeker, players: state.players, season: state.currentSeason, auctionType });
            if (incomingValue < outgoingValue * 0.9) continue;
            const before = get().tradeRecords.length;
            const completed = get().executeTrade({ proposerTeamId: seeker.id, recipientTeamId: team.id, offeredPlayerIds: [offered.id], requestedPlayerIds: [player.id], salaries: { [player.id]: getTradeSalaryBand(player, state.currentSeason).demand }, date, finalDate, auctionType, explanation: `${seeker.shortName} traded for ${player.name} as a captaincy successor after consecutive disappointing seasons.` });
            if (completed) {
              set((current) => ({ teams: { ...current.teams, [seeker.id]: { ...current.teams[seeker.id], captainContinuityId: player.id, viceCaptainContinuityId: current.teams[seeker.id].viceCaptainContinuityId === player.id ? null : current.teams[seeker.id].viceCaptainContinuityId, captainReview: undefined, captainDismissal: { season: state.currentSeason + 1, playerId: seeker.captainReview!.captainId } } }, developerActivity: mergeDeveloperActivity(current.developerActivity, [{ id: `captain-trade:${seeker.id}:${state.currentSeason}:${player.id}`, date, season: state.currentSeason, category: "captaincy", title: `${player.name} appointed ${seeker.shortName} captain`, detail: `Traded in to replace ${state.players[seeker.captainReview!.captainId]?.name ?? "the previous captain"} after consecutive disappointing seasons.` }]) }));
              return get().tradeRecords.slice(before);
            }
          }
        }
        // Explore a star-for-star deal roughly every third season. Avoid the
        // pre-mega window: there is no sensible reason to pay a premium for a
        // player who may immediately enter the auction. Normal validation still
        // decides whether either roster, purse and the receiving club permit it.
        const recentStarTrade = Object.values(state.players).some((player) =>
          strength(player) >= 86 && (player.lastTradedSeason ?? 0) >= state.currentSeason - 2,
        );
        if (auctionType !== "mega" && !recentStarTrade) {
          const block = getTradeablePlayers({
            players: state.players, teams: state.teams, season: state.currentSeason,
            seasonStats: Object.fromEntries(state.careerSeasonArchives.map((archive) => [archive.season, archive.playerStats])),
            excludedIds: new Set([...Object.keys(state.activeInjuries), ...state.tradeRecords.filter((record) => record.season === state.currentSeason && isTradeWindowOpen(record.date, finalDate, state.currentSeason)).flatMap((record) => [...record.outgoingPlayerIds, ...record.incomingPlayerIds])]),
          }).filter((entry) => entry.rating >= 86);
          for (const entry of block) {
            const partner = ordered.find((team) => team.id === entry.teamId);
            const requested = state.players[entry.playerId];
            if (!partner || !requested || !eligibleForAITrade(requested) || requested.id === partner.captainContinuityId) continue;
            for (const seeker of ordered) {
              if (seeker.id === partner.id) continue;
              const options = seeker.squad.map((id) => state.players[id]).filter((player): player is Player => Boolean(player)
                && eligibleForAITrade(player) && strength(player) >= 82 && player.id !== seeker.captainContinuityId && player.id !== seeker.viceCaptainContinuityId
                && !state.activeInjuries[player.id] && strength(player) <= strength(requested) + 2)
                .sort((a, b) => strength(b) - strength(a));
              for (const offered of options) {
                const incoming = calculateTeamTradeValue({ player: requested, team: seeker, players: state.players, season: state.currentSeason, auctionType });
                const outgoing = calculateTeamTradeValue({ player: offered, team: seeker, players: state.players, season: state.currentSeason, auctionType });
                if (incoming < outgoing * 0.9) continue;
                const before = get().tradeRecords.length;
                const completed = get().executeTrade({ proposerTeamId: seeker.id, recipientTeamId: partner.id, offeredPlayerIds: [offered.id], requestedPlayerIds: [requested.id], salaries: { [requested.id]: getTradeSalaryBand(requested, state.currentSeason).demand }, date, finalDate, auctionType, stageNegotiation: true });
                if (completed) return get().tradeRecords.slice(before);
              }
            }
          }
        }
        for (const seeker of ordered) {
          if (rankOf(seeker.id) <= 3 && hash(`${date}:${seeker.id}`) % 100 >= 8) continue;
          const seekerPlayers = seeker.squad.map((id) => state.players[id]).filter((p): p is Player => Boolean(p));
          const roleCounts = new Map<string, number>();
          ["bat", "pace", "spin", "keeper", "allrounder"].forEach((role) => roleCounts.set(role, 0));
          seekerPlayers.forEach((p) => roleCounts.set(family(p), (roleCounts.get(family(p)) ?? 0) + 1));
          const roleStrength = (role: string) => seekerPlayers
            .filter((player) => family(player) === role)
            .map(strength)
            .sort((a, b) => b - a)[0] ?? 0;
          // Compare each role with the depth it actually needs. Previously the
          // raw smallest group nearly always selected wicketkeeper, even when
          // the club already had a perfectly adequate first-choice keeper.
          const need = Array.from(roleCounts.keys()).sort((left, right) => {
            const leftDeficit = Math.max(0, (desiredRoleDepth[left] ?? 1) - (roleCounts.get(left) ?? 0));
            const rightDeficit = Math.max(0, (desiredRoleDepth[right] ?? 1) - (roleCounts.get(right) ?? 0));
            return rightDeficit - leftDeficit || roleStrength(left) - roleStrength(right);
          })[0] ?? "pace";
          const surplusRole = Array.from(roleCounts.keys()).sort((left, right) => {
            const leftSurplus = (roleCounts.get(left) ?? 0) - (desiredRoleDepth[left] ?? 1);
            const rightSurplus = (roleCounts.get(right) ?? 0) - (desiredRoleDepth[right] ?? 1);
            return rightSurplus - leftSurplus || roleStrength(right) - roleStrength(left);
          })[0];
          const likelyStartingIds = new Set(seekerPlayers.slice().sort((a, b) => strength(b) - strength(a)).slice(0, 11).map((p) => p.id));
          const outgoing = seekerPlayers
            .filter((p) => eligibleForAITrade(p) && family(p) === surplusRole && p.id !== seeker.captainContinuityId && p.id !== seeker.viceCaptainContinuityId && strength(p) <= 84)
            .sort((a, b) => Number(likelyStartingIds.has(a.id)) - Number(likelyStartingIds.has(b.id)) || strength(a) - strength(b));
          for (const partner of ordered) {
            if (partner.id === seeker.id || tradeCount(partner.id) >= capFor(partner)) continue;
            const targets = partner.squad.map((id) => state.players[id]).filter((p): p is Player => Boolean(p) && eligibleForAITrade(p) && family(p) === need && p.id !== partner.captainContinuityId && p.id !== partner.viceCaptainContinuityId).sort((a, b) => strength(b) - strength(a));
            for (const offered of outgoing) for (const requested of targets) {
              const offeredRating = strength(offered);
              const requestedRating = strength(requested);
              // Solving a role shortage does not justify dumping a genuine
              // starter for a player who is not good enough to enter the XI.
              if (likelyStartingIds.has(offered.id) && requestedRating < offeredRating - 2) continue;
              if (offeredRating >= 80 && requestedRating < 78) continue;
              if (offeredRating - requestedRating > 4) continue;
              const seekerIncoming = calculateTeamTradeValue({ player: requested, team: seeker, players: state.players, season: state.currentSeason, auctionType, currentInjured: Boolean(state.activeInjuries[requested.id]) });
              const seekerOutgoing = calculateTeamTradeValue({ player: offered, team: seeker, players: state.players, season: state.currentSeason, auctionType, currentInjured: Boolean(state.activeInjuries[offered.id]) });
              const partnerIncoming = calculateTeamTradeValue({ player: offered, team: partner, players: state.players, season: state.currentSeason, auctionType, currentInjured: Boolean(state.activeInjuries[offered.id]) });
              const partnerOutgoing = calculateTeamTradeValue({ player: requested, team: partner, players: state.players, season: state.currentSeason, auctionType, currentInjured: Boolean(state.activeInjuries[requested.id]) });
              // The initiating club is actively solving a squad weakness, so
              // it may accept a small raw-value loss when the incoming role is
              // materially more useful. The selling club still applies its
              // full willingness premium to protect stars and core players.
              if (seekerIncoming < seekerOutgoing * 0.94) continue;
              if (!isTradeBalanced({ offeredValue: partnerIncoming, requestedValue: partnerOutgoing, requestedWillingness: getTeamTradeWillingness({ player: requested, team: partner, players: state.players, season: state.currentSeason, currentInjured: Boolean(state.activeInjuries[requested.id]) }), requestedPremium: getRequestedTradePremium([requested]) })) continue;
              const before = get().tradeRecords.length;
              const completed = get().executeTrade({ proposerTeamId: seeker.id, recipientTeamId: partner.id, offeredPlayerIds: [offered.id], requestedPlayerIds: [requested.id], salaries: { [requested.id]: getTradeSalaryBand(requested, state.currentSeason).demand }, date, finalDate, auctionType, stageNegotiation: true, explanation: `${seeker.shortName} sought more ${need === "bat" ? "batting" : need === "keeper" ? "wicketkeeping" : need} depth` });
              if (completed) return get().tradeRecords.slice(before);
            }
          }
        }

        // A one-for-one-only market almost never clears: the receiving club
        // correctly asks for a premium, while role-for-role players are often
        // close in value. For a genuine weakness, let a club offer two
        // expendable players for one better-fitting player. This remains a
        // low-frequency fallback and is passed through executeTrade, which
        // enforces the same overseas, purse and AI valuation checks as a
        // user-created deal.
        for (const seeker of ordered) {
          if (rankOf(seeker.id) <= 3 || tradeCount(seeker.id) >= capFor(seeker)) continue;
          const seekerPlayers = seeker.squad
            .map((id) => state.players[id])
            .filter((player): player is Player => Boolean(player));
          const roleCounts = new Map<string, number>(["bat", "pace", "spin", "keeper", "allrounder"].map((role) => [role, 0]));
          seekerPlayers.forEach((player) => roleCounts.set(family(player), (roleCounts.get(family(player)) ?? 0) + 1));
          const need = Array.from(roleCounts.keys()).sort((left, right) => {
            const leftDeficit = Math.max(0, (desiredRoleDepth[left] ?? 1) - (roleCounts.get(left) ?? 0));
            const rightDeficit = Math.max(0, (desiredRoleDepth[right] ?? 1) - (roleCounts.get(right) ?? 0));
            return rightDeficit - leftDeficit;
          })[0] ?? "pace";
          const likelyStartingIds = new Set(seekerPlayers.slice().sort((a, b) => strength(b) - strength(a)).slice(0, 11).map((player) => player.id));
          const outgoingPool = seekerPlayers
            .filter((player) => eligibleForAITrade(player) && !likelyStartingIds.has(player.id)
              && player.id !== seeker.captainContinuityId
              && player.id !== seeker.viceCaptainContinuityId
              && strength(player) <= 81)
            .sort((left, right) => strength(left) - strength(right))
            .slice(0, 8);
          if (outgoingPool.length < 2) continue;

          for (const partner of ordered) {
            if (partner.id === seeker.id || tradeCount(partner.id) >= capFor(partner)) continue;
            const targets = partner.squad
              .map((id) => state.players[id])
              .filter((player): player is Player => Boolean(player) && eligibleForAITrade(player)
                && family(player) === need
                && player.id !== partner.captainContinuityId
                && player.id !== partner.viceCaptainContinuityId
                && strength(player) <= 84)
              .sort((left, right) => strength(right) - strength(left))
              .slice(0, 8);
            for (const requested of targets) {
              const requestedForSeeker = calculateTeamTradeValue({ player: requested, team: seeker, players: state.players, season: state.currentSeason, auctionType, currentInjured: Boolean(state.activeInjuries[requested.id]) });
              const requestedForPartner = calculateTeamTradeValue({ player: requested, team: partner, players: state.players, season: state.currentSeason, auctionType, currentInjured: Boolean(state.activeInjuries[requested.id]) });
              for (let first = 0; first < outgoingPool.length; first += 1) for (let second = first + 1; second < outgoingPool.length; second += 1) {
                const offered = [outgoingPool[first], outgoingPool[second]];
                const offeredForSeeker = calculateTradePackageValue(offered.map((player) => calculateTeamTradeValue({ player, team: seeker, players: state.players, season: state.currentSeason, auctionType, currentInjured: Boolean(state.activeInjuries[player.id]) })));
                const offeredForPartner = calculateTradePackageValue(offered.map((player) => calculateTeamTradeValue({ player, team: partner, players: state.players, season: state.currentSeason, auctionType, currentInjured: Boolean(state.activeInjuries[player.id]) })));
                if (requestedForSeeker < offeredForSeeker * 0.82) continue;
                if (!isTradeBalanced({
                  offeredValue: offeredForPartner,
                  requestedValue: requestedForPartner,
                  requestedWillingness: getTeamTradeWillingness({ player: requested, team: partner, players: state.players, season: state.currentSeason, currentInjured: Boolean(state.activeInjuries[requested.id]) }),
                  requestedPremium: getRequestedTradePremium([requested]),
                })) continue;
                const before = get().tradeRecords.length;
                const completed = get().executeTrade({
                  proposerTeamId: seeker.id,
                  recipientTeamId: partner.id,
                  offeredPlayerIds: offered.map((player) => player.id),
                  requestedPlayerIds: [requested.id],
                  salaries: { [requested.id]: getTradeSalaryBand(requested, state.currentSeason).demand },
                  date,
                  finalDate,
                  auctionType,
                  explanation: `AI trade: ${seeker.shortName} used depth to address ${need}`,
                });
                if (completed) return get().tradeRecords.slice(before);
              }
            }
          }
        }
        return [];
      },

      processCompletedAuctionCareer: () => {
        let retirements: CareerRetirementRecord[] = [];
        set((state) => {
          const auction = state.auction;
          if (
            !auction
            || auction.phase !== "completed"
            || state.lastCareerAuctionProcessedSeason === auction.season
          ) return state;
          const lifecycle = processPostAuctionCareer({
            announcementDate: state.currentDate,
            players: state.players,
            teams: state.teams,
            auctionedPlayerIds: auction.allPlayerIds,
            season: auction.season,
            auctionType: auction.type,
            priorRetirementsThisSeason: state.careerRetirementHistory.filter(
              (record) => record.season === auction.season,
            ).length,
          });
          retirements = lifecycle.retirements;
          const careerStaff = convertRetiredPlayersToStaff({
            state: state.careerStaff,
            retiredPlayers: lifecycle.retiredPlayers,
            retirements: lifecycle.retirements,
            season: auction.season,
            seed: state.saveId || state.fixtureSeed,
          }).state;
          const retiredIds = new Set(retirements.map((record) => record.playerId));
          const stokesJoinsKkr = auction.season === INITIAL_ACTIVE_SEASON && auction.type === "mini" &&
            auction.saleHistory.some(sale => sale.playerId === "ben-stokes" && sale.teamId === "KKR") &&
            lifecycle.teams.KKR?.squad.includes("ben-stokes") && !!lifecycle.players["ben-stokes"];
          return {
            players: stokesJoinsKkr ? {
              ...lifecycle.players,
              "ben-stokes": { ...lifecycle.players["ben-stokes"], isOpener: true },
              ...(lifecycle.players["sunil-narine"]?.currentTeamId === "KKR" ? {
                "sunil-narine": { ...lifecycle.players["sunil-narine"], onlyOpensOrBenched: false, hasBattedAt7: true },
              } : {}),
            } : lifecycle.players,
            teams: stokesJoinsKkr && !lifecycle.teams.KKR.captainContinuityId
              ? { ...lifecycle.teams, KKR: { ...lifecycle.teams.KKR, captainContinuityId: "ben-stokes" } }
              : lifecycle.teams,
            auction: {
              ...auction,
              allPlayerIds: auction.allPlayerIds.filter((id) => !retiredIds.has(id)),
              soldPlayerIds: auction.soldPlayerIds.filter((id) => !retiredIds.has(id)),
              unsoldPlayerIds: auction.unsoldPlayerIds.filter((id) => !retiredIds.has(id)),
              sets: auction.sets.map((set) => ({
                ...set,
                playerIds: set.playerIds.filter((id) => !retiredIds.has(id)),
              })),
            },
            activeInjuries: withoutRetiredInjuries(state.activeInjuries, retiredIds),
            injuryHistory: withoutRetiredInjuryHistory(state.injuryHistory, retiredIds),
            auctionTargets: removeResolvedAuctionTargets(state.auctionTargets, retiredIds),
            auctionTargetPriorities: removeResolvedAuctionTargets(state.auctionTargetPriorities, retiredIds),
            retiredPlayerSnapshots: appendHistoricalRetirees(
              state.retiredPlayerSnapshots,
              lifecycle,
              getReferencedRecordPlayerIds(state.players, state.careerSeasonArchives),
            ),
            lastCareerAuctionProcessedSeason: auction.season,
            pendingRetirementIntake: state.pendingRetirementIntake + retirements.length,
            lastCareerRetirements: retirements,
            careerStaff,
          };
        });
        return retirements;
      },

      saveMinorRecordArchive: (season, records) => set((state) => (
        (state.minorRecordArchive?.throughSeason ?? 0) > season ? state : {
          minorRecordArchive: createMinorRecordArchive(season, records),
        }
      )),
      setCareerFastForwardTarget: (targetDate) => set({ careerFastForwardTargetDate: targetDate }),

      completeOffseasonAutomatically: async () => {
        const initial = get();
        if (initial.auction?.phase !== "retention") return false;
        const userTeam = initial.teams[initial.userTeamId];
        const officialOpening = userTeam && hasOfficialOpeningRetentions(userTeam, initial.currentSeason);
        if (!officialOpening) initial.autoRetainPlayers();
        get().confirmRetentions();
        // Retention validation can reject a stale/corrupted selection without
        // changing the auction phase. Retry once from the freshly updated
        // store state, then stop safely instead of entering an auction with
        // no committed retention lists.
        if (!officialOpening && get().auction?.phase === "retention") {
          get().autoRetainPlayers();
          get().confirmRetentions();
        }
        if (get().auction?.phase === "retention") return false;
        get().startAuction();
        for (let pass = 0; pass < 6; pass += 1) {
          const state = get();
          if (state.auction?.phase === "completed") return true;
          if (state.auction?.phase !== "live") return false;
          await state.skipAllAuction();
          const afterSkip = get();
          if (afterSkip.auction?.phase === "completed") return true;
          if (afterSkip.acceleratedPlanningState === "nominating") {
            afterSkip.confirmUserAcceleratedTargets([]);
          }
          if (get().acceleratedPlanningState === "results") {
            get().startAcceleratedAuctionFromPlanning();
          }
        }
        return get().auction?.phase === "completed";
      },

      resetGame: () => {
        set({
          saveId: "",
          playerMigrationVersion: undefined,
          saveCreatedAt: "",
          editorUsed: false,
          editorFirstUsedAt: null,
          fixtureSeed: "",
          currentDate: "2026-11-15",
          currentSeason: INITIAL_ACTIVE_SEASON,
          auctionCycle: 1,
          players: {},
          teams: {},
          userTeamId: "",
          auction: null,
          isSetupComplete: false,
          isPaused: false,
          speed: 1,
          skipSetSummary: null,
          auctionTargets: {},
          auctionTargetPriorities: {},
          playerShortlist: [],
          playerOverrides: {},
          frozenPlayerAttributes: {},
          staffOverrides: {},
          frozenStaffAttributes: {},
          worldRules: setActiveWorldRules(DEFAULT_WORLD_RULES),
          acceleratedPlanningState: null,
          userAcceleratedTargets: [],
          aiAcceleratedTargets: {},
          aiAcceleratedBackups: {},
          clubFigureTierOverrides: {},
          clubFigureProgression: {},
          offseasonStats: null,
          careerT20ProcessedOffseasonKeys: [],
          simulatedLeagueHistory: [],
          lastRolledOverSeason: null,
          careerSeasonArchives: [],
          minorRecordArchive: null,
          careerRelationships: emptyCareerRelationshipState(),
          careerIplProcessedMatchKeys: [],
          careerT20ProcessedMatchKeys: [],
          careerIplTrackingSeason: null,
          careerFastForwardTargetDate: null,
          homePitchSelections: createDefaultHomePitchSelections(),
          homeBoundaryDimensions: createDefaultHomeBoundaryDimensions(),
          boundaryPresetsByTeam: {},
          homeOutfieldSettings: createDefaultHomeOutfieldSettings(),
          outfieldProjectsByTeam: {},
          customPitchesByTeam: {},
          pitchProjectsByTeam: {},
          pitchPreparations: {},
          activeInjuries: {},
          injuryHistory: [],
          processedInjuryMatchIds: [],
          processedInjuryDateKeys: [],
          injuryReplacementRecords: [],
          tradeRecords: [],
          tradeNegotiations: [],
          tradeOffers: [],
          tradeNegotiationCooldowns: {},
          clubTradeLabels: {},
          developerActivity: [],
          availabilityPeriods: IPL_AVAILABILITY,
          reviewedAvailabilitySeason: INITIAL_ACTIVE_SEASON,
          processedAITradeDateKeys: [],
          auctionMarketProfile: null,
          retiredPlayerSnapshots: {},
          lastCareerPostseasonSeason: null,
          lastCareerAgedSeason: null,
          lastCareerAuctionProcessedSeason: null,
          pendingRetirementIntake: 0,
          lastCareerRetirements: [],
          careerRetirementHistory: [],
          lastCareerGeneratedPlayerIds: [],
          scoutingAssignments: [],
          scoutingReports: [],
          scoutingNetworks: {},
          careerStaff: emptyCareerStaffState(),
          delegateStaffToCeo: false,
        });
      },
    });
    },
    {
      name: "ipl-simulator-save-v5",
      skipHydration: true,
      storage: gameStatePersistStorage,
      partialize: (state) => ({
        saveId: state.saveId,
        saveCreatedAt: state.saveCreatedAt,
        rosterRevision: state.rosterRevision,
        playerMigrationVersion: state.playerMigrationVersion,
        editorUsed: state.editorUsed,
        editorFirstUsedAt: state.editorFirstUsedAt,
        fixtureSeed: state.fixtureSeed,
        currentDate: state.currentDate,
        currentSeason: state.currentSeason,
        availabilityPeriods: state.availabilityPeriods,
        reviewedAvailabilitySeason: state.reviewedAvailabilitySeason,
        auctionCycle: state.auctionCycle,
        players: state.players,
        teams: state.teams,
        userTeamId: state.userTeamId,
        // Persistence runs JSON.stringify synchronously before its IndexedDB
        // write is queued. Compact legacy automatic bid trails at this
        // boundary so any state update remains cheap enough to paint.
        auction: compactAuctionBidHistory(state.auction),
        isSetupComplete: state.isSetupComplete,
        isPaused: state.isPaused,
        speed: state.speed,
        auctionTargets: state.auctionTargets,
        auctionTargetPriorities: state.auctionTargetPriorities,
        playerShortlist: state.playerShortlist,
        playerOverrides: state.playerOverrides,
        frozenPlayerAttributes: state.frozenPlayerAttributes,
        staffOverrides: state.staffOverrides,
        frozenStaffAttributes: state.frozenStaffAttributes,
        worldRules: state.worldRules,
        clubFigureTierOverrides: state.clubFigureTierOverrides,
        clubFigureProgression: state.clubFigureProgression,
        offseasonStats: state.offseasonStats,
        careerT20ProcessedOffseasonKeys: state.careerT20ProcessedOffseasonKeys,
        simulatedLeagueHistory: state.simulatedLeagueHistory,
        lastRolledOverSeason: state.lastRolledOverSeason,
        careerSeasonArchives: state.careerSeasonArchives,
        minorRecordArchive: state.minorRecordArchive,
        careerRelationships: state.careerRelationships,
        careerIplProcessedMatchKeys: state.careerIplProcessedMatchKeys,
        careerT20ProcessedMatchKeys: state.careerT20ProcessedMatchKeys,
        careerIplTrackingSeason: state.careerIplTrackingSeason,
        careerFastForwardTargetDate: state.careerFastForwardTargetDate,
        homePitchSelections: state.homePitchSelections,
        homeBoundaryDimensions: state.homeBoundaryDimensions,
        boundaryPresetsByTeam: state.boundaryPresetsByTeam,
        homeOutfieldSettings: state.homeOutfieldSettings,
        outfieldProjectsByTeam: state.outfieldProjectsByTeam,
        customPitchesByTeam: state.customPitchesByTeam,
        pitchProjectsByTeam: state.pitchProjectsByTeam,
        pitchPreparations: state.pitchPreparations,
        activeInjuries: state.activeInjuries,
        injuryHistory: state.injuryHistory,
        processedInjuryMatchIds: state.processedInjuryMatchIds,
        processedInjuryDateKeys: state.processedInjuryDateKeys,
        injuryReplacementRecords: state.injuryReplacementRecords,
        tradeRecords: state.tradeRecords,
        tradeNegotiations: state.tradeNegotiations,
        tradeOffers: state.tradeOffers,
        tradeNegotiationCooldowns: state.tradeNegotiationCooldowns,
        clubTradeLabels: state.clubTradeLabels,
        developerActivity: state.developerActivity,
        processedAITradeDateKeys: state.processedAITradeDateKeys,
        auctionMarketProfile: state.auctionMarketProfile,
        retiredPlayerSnapshots: state.retiredPlayerSnapshots,
        lastCareerPostseasonSeason: state.lastCareerPostseasonSeason,
        lastCareerAgedSeason: state.lastCareerAgedSeason,
        lastCareerAuctionProcessedSeason: state.lastCareerAuctionProcessedSeason,
        pendingRetirementIntake: state.pendingRetirementIntake,
        careerRetirementHistory: state.careerRetirementHistory,
        scoutingAssignments: state.scoutingAssignments,
        scoutingReports: state.scoutingReports,
        scoutingNetworks: state.scoutingNetworks,
        careerStaff: state.careerStaff,
        delegateStaffToCeo: state.delegateStaffToCeo,
      }),
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Partial<Store>;
        const persistedCurrentSeason = p.currentSeason ?? current.currentSeason;
        const migratedCurrentSeason = persistedCurrentSeason === 2026
          ? INITIAL_ACTIVE_SEASON
          : persistedCurrentSeason;
        const migratedAuction = p.auction
          ? {
              ...p.auction,
              season: p.auction.season === 2026 ? INITIAL_ACTIVE_SEASON : p.auction.season,
            }
          : p.auction;
        const migratedFixtureSeed = p.fixtureSeed || p.saveId || current.fixtureSeed;
        const mergedWorldRules = setActiveWorldRules(p.worldRules);
        const migratedTeams = p.teams
          ? Object.fromEntries(Object.entries(p.teams).map(([id, team]) => [
              id,
              {
                ...team,
                minSquadSize: mergedWorldRules.minSquadSize,
                maxSquadSize: mergedWorldRules.maxSquadSize,
                overseasPlayersMax: mergedWorldRules.maxOverseasInSquad,
                softSquadTarget: id === p.userTeamId ? 24 : (team.softSquadTarget ?? pickSoftSquadTarget(p.saveId || migratedFixtureSeed, migratedCurrentSeason, id)),
              },
            ]))
          : current.teams;
        // New or refreshed rosters take the full compatibility pass once.
        const migratedPlayers = p.playerMigrationVersion === 1 && p.players
          ? Object.fromEntries(Object.entries(p.players).map(([id, player]) =>
            [id, withDevelopmentProfile(player, migratedCurrentSeason - 1)]))
          : initializeCareerPlayers(
          p.players ? { ...p.players } : current.players,
          migratedCurrentSeason - 1,
        );
        // Careers that completed the opening auction before the KKR role
        // update need the same positional data as newly completed auctions.
        const openingStokes = migratedCurrentSeason === INITIAL_ACTIVE_SEASON &&
          migratedAuction?.season === INITIAL_ACTIVE_SEASON &&
          migratedAuction.phase === "completed" &&
          migratedAuction.saleHistory?.some(sale => sale.playerId === "ben-stokes" && sale.teamId === "KKR") &&
          migratedTeams.KKR?.squad.includes("ben-stokes") &&
          migratedPlayers["ben-stokes"]?.currentTeamId === "KKR";
        if (openingStokes) {
          const stokes = migratedPlayers["ben-stokes"];
          migratedPlayers["ben-stokes"] = {
            ...stokes,
            isOpener: p.playerOverrides?.[stokes.id]?.isOpener ?? true,
          };
          const narine = migratedPlayers["sunil-narine"];
          if (narine?.currentTeamId === "KKR" && migratedTeams.KKR.squad.includes(narine.id)) {
            migratedPlayers[narine.id] = {
              ...narine,
              onlyOpensOrBenched: p.playerOverrides?.[narine.id]?.onlyOpensOrBenched ?? false,
              hasBattedAt7: p.playerOverrides?.[narine.id]?.hasBattedAt7 ?? true,
            };
          }
          if (!migratedTeams.KKR.captainContinuityId) {
            migratedTeams.KKR = { ...migratedTeams.KKR, captainContinuityId: stokes.id };
          }
        }
        const ghazanfar = migratedPlayers["allah-ghazanfar"];
        if (ghazanfar && migratedCurrentSeason === INITIAL_ACTIVE_SEASON &&
            p.playerOverrides?.[ghazanfar.id]?.potentialBowling === undefined &&
            p.frozenPlayerAttributes?.[ghazanfar.id]?.potentialBowling === undefined) {
          const corrected = correctOpeningPotential(ghazanfar);
          migratedPlayers[ghazanfar.id] = corrected;
          if (corrected !== ghazanfar && migratedAuction?.currentPlayer?.id === ghazanfar.id) {
            migratedAuction.currentPlayer = corrected;
          }
        }
        const willJacks = migratedPlayers["will-jacks"];
        if (willJacks) {
          const corrected = correctWillJacksOpeningRole(willJacks);
          const positionOverride = p.playerOverrides?.[willJacks.id];
          migratedPlayers[willJacks.id] = {
            ...corrected,
            isOpener: positionOverride?.isOpener ?? corrected.isOpener,
            onlyOpensOrBenched: positionOverride?.onlyOpensOrBenched ?? corrected.onlyOpensOrBenched,
          };
        }
        const narine = migratedPlayers["sunil-narine"];
        if (narine && p.playerOverrides?.[narine.id]?.hasBattedAt3 === undefined) {
          migratedPlayers[narine.id] = correctNarineBattingPosition(narine);
        }
        for (const id of ["naman-dhir", "mitchell-santner"]) {
          const player = migratedPlayers[id];
          if (player && p.playerOverrides?.[id]?.hasBattedAt7 === undefined) {
            migratedPlayers[id] = correctNumberSevenBattingPosition(player);
          }
        }
        const careerRetirementHistory = (p.careerRetirementHistory ?? p.lastCareerRetirements ?? []).map((record) =>
          record.playerId.startsWith("regen-") ? { ...record, name: normalizeRegenName(record.name) } : record,
        );
        const retiredPlayerSnapshots = Object.fromEntries(Object.entries(p.retiredPlayerSnapshots ?? {})
          .filter(([id, player]) => !isRemovedPlayingProfile(id, player.name)).map(([id, player]) => [
          id,
          id.startsWith("regen-") ? {
            ...player, name: normalizeRegenName(player.name),
          } : correctBenStokesIplHistory(correctIplCareerStats(player)),
        ]));
        const persistedRetiredPlayerIds = new Set<string>([
          ...REMOVED_PLAYING_PROFILE_IDS,
          ...Object.values(migratedPlayers).filter(player => isRemovedPlayingProfile(player.id, player.name)).map(player => player.id),
          ...Object.values(p.retiredPlayerSnapshots ?? {}).filter(player => isRemovedPlayingProfile(player.id, player.name)).map(player => player.id),
          ...careerRetirementHistory.map((record) => record.playerId),
          ...Object.keys(retiredPlayerSnapshots),
        ]);
        persistedRetiredPlayerIds.forEach((playerId) => delete migratedPlayers[playerId]);
        Object.entries(migratedPlayers).forEach(([id, player]) => {
          const corrected = correctBenStokesIplHistory(correctIplCareerStats(player));
          if (!player.isCapped && (player.internationalDebutDate || (player.t20iStats?.matches ?? 0) > 0)) {
            migratedPlayers[id] = { ...corrected, isCapped: true };
          } else {
            migratedPlayers[id] = corrected;
          }
        });
        // Older saves could have charged the high bidder before the RTM finished.
        const pendingRtm = migratedAuction?.rtm;
        const pendingPlayer = migratedAuction?.currentPlayer;
        if (migratedAuction?.phase === "live" && pendingRtm && pendingPlayer
          && migratedAuction.soldPlayerIds.includes(pendingPlayer.id)
          && !migratedAuction.saleHistory?.some(sale => sale.playerId === pendingPlayer.id)) {
          const winner = migratedTeams[pendingRtm.winnerTeamId];
          const player = migratedPlayers[pendingPlayer.id];
          if (winner?.squad.includes(pendingPlayer.id) && player?.currentTeamId === winner.id) {
            const restoredWinner = {
              ...winner,
              squad: winner.squad.filter(id => id !== player.id),
              remainingPurse: winner.remainingPurse + pendingRtm.baseAmount,
              spentAmount: winner.spentAmount - pendingRtm.baseAmount,
              overseasPlayersCurrent: winner.overseasPlayersCurrent - Number(player.nationality === "Overseas"),
            };
            migratedTeams[winner.id] = restoredWinner;
            migratedPlayers[player.id] = {
              ...player,
              currentTeamId: null,
              iplHistory: player.iplHistory.filter(entry =>
                Number(entry.season) !== migratedAuction.season || entry.teamId !== winner.id || entry.price !== pendingRtm.baseAmount),
            };
            migratedAuction.soldPlayerIds = migratedAuction.soldPlayerIds.filter(id => id !== player.id);
            migratedAuction.teamPurses = {
              ...migratedAuction.teamPurses,
              [winner.id]: { remaining: restoredWinner.remainingPurse, squadCount: restoredWinner.squad.length },
            };
          }
        }
        const cleanedTeams = Object.fromEntries(Object.entries(migratedTeams).map(([id, team]) => {
          const retainedPlayers = team.retainedPlayers.filter((playerId) => Boolean(migratedPlayers[playerId]));
          const retentionPurse = migratedAuction?.phase === "retention"
            && hasOfficialOpeningRetentions(team, migratedCurrentSeason)
            && retainedPlayers.length !== team.retainedPlayers.length
            ? validateMiniAuctionRetentions({ team, keptIds: retainedPlayers, players: migratedPlayers, season: migratedCurrentSeason })
            : undefined;
          return [id, {
            ...team,
            squad: team.squad.filter((playerId) => Boolean(migratedPlayers[playerId])),
            retainedPlayers,
            ...(retentionPurse ? {
              remainingPurse: retentionPurse.remainingPurse,
              spentAmount: retentionPurse.totalSalary + getMiniRetentionDeduction(team, migratedCurrentSeason),
            } : {}),
            captainContinuityId: team.captainContinuityId && migratedPlayers[team.captainContinuityId]
              ? team.captainContinuityId
              : null,
            viceCaptainContinuityId: team.viceCaptainContinuityId && migratedPlayers[team.viceCaptainContinuityId]
              ? team.viceCaptainContinuityId
              : null,
          }];
        }));
        Object.entries(migratedPlayers).forEach(([id, player]) => {
          if (player.name !== "Riyan Parag") return;
          migratedPlayers[id] = {
            ...player,
            isCoreBatter: true,
            isFinisher: false,
          };
        });
        const persistedAuctionSeason = String(migratedAuction?.season ?? migratedCurrentSeason);
        let reviewedAvailabilitySeason = p.reviewedAvailabilitySeason ?? INITIAL_ACTIVE_SEASON;
        let availabilityPeriods = [
          ...IPL_AVAILABILITY,
          ...(p.availabilityPeriods ?? []).filter(period => !IPL_AVAILABILITY.some(fixed => fixed.id === period.id)),
        ];
        if (migratedAuction?.phase === "retention" && reviewedAvailabilitySeason < migratedCurrentSeason) {
          const generated = generateSeasonAvailability({
            season: migratedCurrentSeason, seed: p.saveId || migratedFixtureSeed, players: migratedPlayers,
            activeInjuries: p.activeInjuries ?? {}, injuryHistory: p.injuryHistory ?? [],
            performance: normalizeCareerSeasonPerformance(p.careerSeasonArchives?.find(archive => archive.season === migratedCurrentSeason - 1)?.playerStats),
            international: internationalProgrammePreview(migratedCurrentSeason),
          });
          availabilityPeriods = [...availabilityPeriods, ...generated];
          reviewedAvailabilitySeason = migratedCurrentSeason;
        }
        availabilityPeriods = reviewSeasonAvailability(availabilityPeriods, migratedCurrentSeason,
          p.currentDate ?? "", p.activeInjuries ?? {}, p.injuryHistory ?? [], undefined, migratedPlayers);
        const isPendingAuctionRemoval = (id: string) => persistedRetiredPlayerIds.has(id) || (
          migratedAuction?.phase === "live" && !migratedAuction.soldPlayerIds.includes(id)
          && isIplAuctionWithdrawn(id, migratedAuction.season, availabilityPeriods)
        );
        const dropCurrentLot = Boolean(migratedAuction?.currentPlayer && isPendingAuctionRemoval(migratedAuction.currentPlayer.id));
        const sanitizedAuction = migratedAuction
          ? {
              ...migratedAuction,
              allPlayerIds: migratedAuction.allPlayerIds.filter((id) => !isPendingAuctionRemoval(id)),
              soldPlayerIds: migratedAuction.soldPlayerIds.filter((id) => !persistedRetiredPlayerIds.has(id)),
              unsoldPlayerIds: migratedAuction.unsoldPlayerIds.filter((id) => !isPendingAuctionRemoval(id)),
              sets: migratedAuction.sets.map((set) => {
                const playerIds = set.playerIds.filter((id) => !isPendingAuctionRemoval(id));
                const currentIndex = set.playerIds.slice(0, set.currentIndex).filter((id) => !isPendingAuctionRemoval(id)).length;
                return { ...set, playerIds, currentIndex, isCompleted: currentIndex >= playerIds.length };
              }),
              saleHistory: migratedAuction.saleHistory.filter((sale) => !persistedRetiredPlayerIds.has(sale.playerId)),
              currentPlayer: dropCurrentLot
                ? null
                : migratedAuction.currentPlayer,
              ...(dropCurrentLot
                ? { currentBid: 0, currentHighBidderTeamId: null, biddingHistory: [], rtm: null }
                : {}),
            }
          : migratedAuction;
        const persistedFinalSales = new Map<string, NonNullable<typeof p.auction>["saleHistory"][number]>();
        (sanitizedAuction?.saleHistory ?? []).forEach((sale) => persistedFinalSales.set(sale.playerId, sale));
        persistedFinalSales.forEach((sale, playerId) => {
          const player = migratedPlayers[playerId];
          if (!player) return;
          migratedPlayers[playerId] = {
            ...player,
            iplHistory: upsertPlayerIplHistory(player.iplHistory, {
              teamId: sale.teamId,
              season: persistedAuctionSeason,
              price: sale.price,
              isRtm: wasPlayerAcquiredViaRtm(sale),
            }),
          };
        });
        const customPitchesByTeam = normalizeCustomPitches(p.customPitchesByTeam);
        const pitchProjectsByTeam = normalizePitchProjects(p.pitchProjectsByTeam);
        const auctionMarketProfile = normalizeAuctionMarketProfile(
          p.auctionMarketProfile,
          Object.values(migratedPlayers),
        );
        // Preserve posted prices, including those in older live auctions.
        const marketPlayers = applyAuctionMarketRatings(
          migratedPlayers,
          auctionMarketProfile,
          sanitizedAuction?.season === INITIAL_ACTIVE_SEASON,
        );
        const expectedRetentionAuctionType = sanitizedAuction?.phase === "retention"
          ? getAuctionTypeForSeason(sanitizedAuction.season)
          : sanitizedAuction?.type;
        let cyclePlayers: Record<string, Player> = marketPlayers;
        let cycleTeams: Record<string, Team> = cleanedTeams;
        // Repair every persisted mini-retention cycle, not only saves whose
        // auction type needed migration. Older builds could persist the full
        // squad as retained before releasing illegal keeps one player at a
        // time; those saves then failed validation forever after reloading.
        if (
          sanitizedAuction?.phase === "retention"
          && expectedRetentionAuctionType === "mini"
          && !Object.values(cleanedTeams).some(team => hasOfficialOpeningRetentions(team, sanitizedAuction.season))
        ) {
          const repairedCycle = repairMiniAuctionRetentionState({
            teams: cleanedTeams,
            players: marketPlayers,
            season: sanitizedAuction.season,
          });
          cyclePlayers = repairedCycle.players;
          cycleTeams = repairedCycle.teams;
        }
        const cycleAuction = sanitizedAuction && expectedRetentionAuctionType
          ? { ...sanitizedAuction, type: expectedRetentionAuctionType }
          : sanitizedAuction;
        const injuryReplacementRecords = recoverInjuryReplacementRecords({
          players: cyclePlayers,
          injuries: [
            ...Object.values(p.activeInjuries ?? {}),
            ...(p.injuryHistory ?? []),
          ],
          records: p.injuryReplacementRecords ?? [],
        });
        const repairedLeagueHistory = removeRelabelledLeagueHistoryCopies(p.simulatedLeagueHistory ?? []);
        const survivingSeasonArchives = (p.careerSeasonArchives ?? []).filter(
          (archive) => !repairedLeagueHistory.removedSeasons.has(archive.season),
        );
        // The detailed fixture dates are authoritative. In affected saves the
        // archive key and summary year are +1, but every match still carries
        // its real calendar year, allowing the whole later chain to be fixed.
        const actualSeasonByStoredSeason = new Map<number, number>();
        survivingSeasonArchives.forEach((archive) => {
          actualSeasonByStoredSeason.set(archive.season, archivedFixtureSeason(archive) ?? archive.season);
        });
        const repairedArchiveBySeason = new Map<number, (typeof survivingSeasonArchives)[number]>();
        survivingSeasonArchives.forEach((archive) => {
          const season = actualSeasonByStoredSeason.get(archive.season) ?? archive.season;
          repairedArchiveBySeason.set(season, { ...archive, season });
        });
        const repairedSeasonArchives = Array.from(repairedArchiveBySeason.values())
          .sort((left, right) => right.season - left.season);
        const repairedHistoryBySeason = new Map<number, LeagueHistorySeason>();
        repairedLeagueHistory.records.forEach((record) => {
          const season = actualSeasonByStoredSeason.get(record.season) ?? record.season;
          repairedHistoryBySeason.set(season, { ...record, season });
        });
        const repairedLeagueHistoryRecords = Array.from(repairedHistoryBySeason.values())
          .sort((left, right) => right.season - left.season);
        const repairedLastPostseasonSeason = p.lastCareerPostseasonSeason == null
          ? null
          : actualSeasonByStoredSeason.get(p.lastCareerPostseasonSeason)
            ?? (repairedLeagueHistory.removedSeasons.has(p.lastCareerPostseasonSeason)
              ? p.lastCareerPostseasonSeason - 1
              : p.lastCareerPostseasonSeason);
        const previousSeasonArchive = repairedSeasonArchives.find((archive) => archive.season === migratedCurrentSeason - 1);
        const migratedOffseasonStats = p.offseasonStats?.generatorVersion === 4 ? p.offseasonStats : (previousSeasonArchive
          ? generateOffseasonStats({
              players: cyclePlayers,
              performance: normalizeCareerSeasonPerformance(previousSeasonArchive.playerStats),
              completedSeason: previousSeasonArchive.season,
              seed: p.saveId || migratedFixtureSeed,
              injuredPlayerIds: new Set(Object.keys(p.activeInjuries ?? {})),
            }).period
          : null);
        const persistedOffseasonKeys = p.careerT20ProcessedOffseasonKeys ?? [];
        const migratedOffseasonKey = migratedOffseasonStats ? offseasonPeriodKey(migratedOffseasonStats) : null;
        const migratedCyclePlayers = migratedOffseasonStats && migratedOffseasonKey && !persistedOffseasonKeys.includes(migratedOffseasonKey)
          ? applyOffseasonStatsToCareer(cyclePlayers, migratedOffseasonStats)
          : cyclePlayers;
        return {
          ...current,
          ...p,
          ...normalizeEditorUsage(p),
          playerMigrationVersion: 1,
          currentSeason: migratedCurrentSeason,
          fixtureSeed: migratedFixtureSeed,
          auction: cycleAuction ?? null,
          teams: cycleTeams,
          players: pinFrozenPlayerAttributes(migratedCyclePlayers, p.frozenPlayerAttributes ?? {}),
          auctionTargets: removeResolvedAuctionTargets(p.auctionTargets ?? {}, [
            ...Array.from(persistedRetiredPlayerIds),
            ...Object.keys(p.auctionTargets ?? {}).filter(id => isIplAuctionWithdrawn(id, migratedAuction?.season ?? migratedCurrentSeason, availabilityPeriods)),
          ]),
          auctionTargetPriorities: removeResolvedAuctionTargets(p.auctionTargetPriorities ?? {}, persistedRetiredPlayerIds),
          playerShortlist: Array.from(new Set(p.playerShortlist ?? [])).filter((playerId) => Boolean(migratedCyclePlayers[playerId])),
          playerOverrides: p.playerOverrides ?? {},
          frozenPlayerAttributes: p.frozenPlayerAttributes ?? {},
          staffOverrides: p.staffOverrides ?? {},
          frozenStaffAttributes: p.frozenStaffAttributes ?? {},
          worldRules: mergedWorldRules,
          clubFigureTierOverrides: p.clubFigureTierOverrides ?? {},
          clubFigureProgression: p.clubFigureProgression ?? {},
          offseasonStats: migratedOffseasonStats,
          careerT20ProcessedOffseasonKeys: migratedOffseasonKey
            ? Array.from(new Set([...persistedOffseasonKeys, migratedOffseasonKey]))
            : persistedOffseasonKeys,
          simulatedLeagueHistory: repairedLeagueHistoryRecords,
          lastRolledOverSeason: p.lastRolledOverSeason ?? null,
          careerSeasonArchives: repairedSeasonArchives,
          minorRecordArchive: p.minorRecordArchive ?? null,
          careerRelationships: restoreFranchiseRelationshipRatings(
            restoreDomesticRelationshipRatings(p.careerRelationships ?? emptyCareerRelationshipState(), migratedCyclePlayers),
            migratedCyclePlayers,
          ),
          careerIplProcessedMatchKeys: p.careerIplProcessedMatchKeys ?? [],
          careerT20ProcessedMatchKeys: p.careerT20ProcessedMatchKeys ?? [],
          careerIplTrackingSeason: p.careerIplTrackingSeason ?? null,
          careerFastForwardTargetDate: p.careerFastForwardTargetDate ?? null,
          availabilityPeriods,
          reviewedAvailabilitySeason,
          activeInjuries: Object.fromEntries(Object.entries(p.activeInjuries ?? {}).map(([id, injury]) => [id, normalizeShoulderInjury(injury as PlayerInjury)])),
          injuryHistory: (p.injuryHistory ?? []).map(normalizeShoulderInjury),
          processedInjuryMatchIds: p.processedInjuryMatchIds ?? [],
          processedInjuryDateKeys: p.processedInjuryDateKeys ?? [],
          injuryReplacementRecords,
          tradeRecords: recoverHistoricalTrades(p.tradeRecords ?? [], { ...retiredPlayerSnapshots, ...migratedPlayers }, migratedCurrentSeason),
          tradeNegotiations: p.tradeNegotiations ?? [],
          tradeOffers: p.tradeOffers ?? [],
          tradeNegotiationCooldowns: p.tradeNegotiationCooldowns ?? {},
          clubTradeLabels: p.clubTradeLabels ?? {},
          developerActivity: (p.developerActivity ?? []).map(restoreInternationalActivityName),
          processedAITradeDateKeys: p.processedAITradeDateKeys ?? [],
          auctionMarketProfile,
          retiredPlayerSnapshots,
          lastCareerPostseasonSeason: repairedLastPostseasonSeason,
          lastCareerAgedSeason: p.lastCareerAgedSeason ?? null,
          lastCareerAuctionProcessedSeason: p.lastCareerAuctionProcessedSeason ?? null,
          pendingRetirementIntake: p.pendingRetirementIntake ?? 0,
          lastCareerRetirements: [],
          careerRetirementHistory,
          lastCareerGeneratedPlayerIds: [],
          scoutingAssignments: (p.scoutingAssignments ?? []).filter((assignment) => assignment.regionId !== "pakistan"),
          scoutingReports: (p.scoutingReports ?? []).filter((report) => report.regionId !== "pakistan"),
          scoutingNetworks: Object.fromEntries(
            Object.entries(p.scoutingNetworks ?? {}).filter(([regionId]) => regionId !== "pakistan"),
          ),
          careerStaff: reconcileNationalStaffEligibility(normalizeCareerStaffState(p.careerStaff), migratedCurrentSeason, p.currentDate ?? current.currentDate),
          delegateStaffToCeo: p.delegateStaffToCeo ?? false,
          homePitchSelections: normalizeHomePitchSelections(
            p.homePitchSelections,
            getAdditionalHomePitchIds(customPitchesByTeam),
          ),
          homeBoundaryDimensions: normalizeHomeBoundaryDimensions(
            p.homeBoundaryDimensions
              ?? (p as Partial<Store> & { homeBoundaryLengths?: unknown }).homeBoundaryLengths,
          ),
          boundaryPresetsByTeam: normalizeBoundaryPresetsByTeam(p.boundaryPresetsByTeam),
          homeOutfieldSettings: normalizeHomeOutfieldSettings(p.homeOutfieldSettings),
          outfieldProjectsByTeam: normalizeOutfieldProjectsByTeam(p.outfieldProjectsByTeam),
          customPitchesByTeam,
          pitchProjectsByTeam,
          pitchPreparations: p.pitchPreparations ?? {},
        };
      },
    }
  )
);

// ---------------------------------------------------------------------------
// Settle the final auction outcome after any RTM decisions.
// ---------------------------------------------------------------------------

function settleAuctionSale(playerId: string, teamId: string, price: number, isRtm = false) {
  const state = useGameStore.getState();
  const { auction } = state;
  const team = state.teams[teamId];
  const player = state.players[playerId] ?? auction?.currentPlayer;
  if (auction?.phase !== "live" || auction.currentPlayer?.id !== playerId || !player || !team
    || auction.soldPlayerIds.includes(playerId) || price > team.remainingPurse) return;

  const buyer = {
    ...team,
    squad: [...team.squad, playerId],
    remainingPurse: team.remainingPurse - price,
    spentAmount: team.spentAmount + price,
    overseasPlayersCurrent: team.overseasPlayersCurrent + Number(player.nationality === "Overseas"),
    rtmCardsUsed: team.rtmCardsUsed + Number(isRtm),
  };
  const soldFlash = { playerId, teamId, amount: price };
  useGameStore.setState({
    teams: { ...state.teams, [teamId]: buyer },
    players: {
      ...state.players,
      [playerId]: {
        ...player,
        currentTeamId: teamId,
        iplHistory: upsertPlayerIplHistory(player.iplHistory, { teamId, season: String(auction.season), price, isRtm }),
      },
    },
    auctionTargets: removeResolvedAuctionTargets(state.auctionTargets, [playerId]),
    auctionTargetPriorities: removeResolvedAuctionTargets(state.auctionTargetPriorities, [playerId]),
    auction: {
      ...auction,
      rtm: null,
      soldFlash,
      soldPlayerIds: [...auction.soldPlayerIds, playerId],
      teamPurses: { ...auction.teamPurses, [teamId]: { remaining: buyer.remainingPurse, squadCount: buyer.squad.length } },
      saleHistory: [...(auction.saleHistory ?? []), { playerId, teamId, price, lot: auction.currentLotIndex, bids: auction.biddingHistory }],
    },
  });
  setTimeout(() => {
    const liveAuction = useGameStore.getState().auction;
    if (liveAuction?.soldFlash === soldFlash && liveAuction.currentPlayer?.id === playerId) advanceToNextLot();
  }, 2200);
}

function rtmBudget(team: Team) {
  return team.remainingPurse - Math.max(0, team.minSquadSize - team.squad.length - 1) * 50;
}

function getAiRtmCounter(baseAmount: number, valuation: number, purse: number): number {
  if (valuation <= baseAmount * 1.05) return baseAmount;
  const target = Math.min(valuation, Math.round(baseAmount * 1.25));
  let counter = baseAmount;
  while (counter < target) {
    const next = getNextBidAmount(counter);
    if (next > Math.min(purse, target)) break;
    counter = next;
  }
  return counter;
}

/** Only uncalled lots from the active pass are genuine alternatives. */
function remainingLots(auction: AuctionState, playerId: string, sold = auction.soldPlayerIds, passed = auction.unsoldPlayerIds) {
  const done = new Set([...sold, ...passed, playerId]);
  if (!auction.sets?.length) return (auction.allPlayerIds ?? []).filter(id => !done.has(id));
  return auction.sets.flatMap(set => set.isCompleted ? [] :
    set.playerIds.slice(set.currentIndex).filter(id => !done.has(id)));
}

function getRtmBidderValuation(auction: AuctionState, team: Team, players: Record<string, Player>): number {
  const player = auction.currentPlayer;
  if (!player) return 0;
  return getLotValuation(player.id, team, player, players, {
    remainingPlayerIds: remainingLots(auction, player.id),
    soldPlayerIds: auction.soldPlayerIds,
    currentLotIndex: auction.currentLotIndex,
    totalLots: auction.allPlayerIds.length,
    isAcceleratedPhase: auction.isAcceleratedPhase,
    auctionType: auction.type,
    season: String(auction.season), recruitment: auction.recruitment,
    unsold: auction.unsoldPlayerIds,
  });
}

function liveBidContext(auction: NonNullable<GameState["auction"]>, playerId: string): AuctionContext {
  const totalLots = auction.sets?.reduce((sum, s) => sum + s.playerIds.length, 0) || auction.allPlayerIds?.length || 1;
  return {
    remainingPlayerIds: remainingLots(auction, playerId),
    soldPlayerIds: auction.soldPlayerIds,
    currentLotIndex: auction.currentLotIndex,
    totalLots,
    isAcceleratedPhase: auction.isAcceleratedPhase,
    auctionType: auction.type,
    season: String(auction.season), recruitment: auction.recruitment,
    unsold: auction.unsoldPlayerIds,
  };
}

/**
 * Fast-forward the AI bidding for the current lot synchronously.
 * Called when the user presses PASS — runs all remaining AI bids instantly,
 * then hands off to hammerFall so the player sells (or goes unsold) normally.
 */
function simulateRemainingBids(player: Player) {
  // Guard: if hammer already fired for this lot, don't re-simulate
  if (_hammerLotId === player.id) return;

  const state = useGameStore.getState();
  const { auction, teams, players: allPlayers, userTeamId } = state;
  if (!auction || auction.rtm || auction.soldFlash || auction.unsoldFlash || auction.currentPlayer?.id !== player.id) return;

  const lotId = player.id;
  let currentBid = auction.currentBid;
  let highBidderTeamId = auction.currentHighBidderTeamId;
  let biddingHistory = [...auction.biddingHistory];

  const ctx = liveBidContext(auction, player.id);

  let iterations = 0;
  const MAX_ITER = 300;

  while (iterations < MAX_ITER) {
    iterations++;
    const nextBid = highBidderTeamId ? getNextBidAmount(currentBid) : currentBid;

    const interested = Object.values(teams).filter(t => {
      if (t.id === userTeamId) return false;           // user decides for themselves
      if (t.id === highBidderTeamId) return false;     // can't outbid yourself
      return canAIBidAtAmount(t, player, nextBid, lotId, allPlayers, ctx);
    });

    if (interested.length === 0) break;

    const bidder = pickBiddingTeam(interested, player, lotId, allPlayers, ctx, nextBid);
    if (!bidder) break;

    currentBid = nextBid;
    highBidderTeamId = bidder.id;
    biddingHistory = [{ teamId: bidder.id, amount: nextBid, timestamp: Date.now() }, ...biddingHistory];
  }

  // Commit the simulated result to the store, then trigger hammer
  useGameStore.setState(s => ({
    auction: s.auction
      ? { ...s.auction, currentBid, currentHighBidderTeamId: highBidderTeamId, biddingHistory }
      : null,
  }));

  hammerFall();
}

function hammerFall() {
  const state = useGameStore.getState();
  const { auction, teams, players, userTeamId } = state;
  if (!auction || !auction.currentPlayer) return;

  const player = auction.currentPlayer;

  if (auction.phase !== "live" || auction.rtm || auction.soldFlash || auction.unsoldFlash) return;
  // Older saves could clear the animation without advancing the resolved lot.
  if (auction.soldPlayerIds.includes(player.id) || auction.unsoldPlayerIds.includes(player.id)) {
    advanceToNextLot();
    return;
  }

  // Idempotency: prevent double-hammer from timer race + rapid PASS clicks
  if (_hammerLotId === player.id) return;
  cancelPendingBid();
  _hammerLotId = player.id;

  const highBidder = auction.currentHighBidderTeamId;

  if (!highBidder) {
    settleUnsoldAuctionLot(auction, player.id);
    return;
  }

  const winningTeam = teams[highBidder];
  const playerAlreadyContracted = Object.values(teams).some((team) =>
    team.squad.includes(player.id),
  );
  if (
    !winningTeam
    || playerAlreadyContracted
    || winningTeam.remainingPurse < auction.currentBid
    || winningTeam.squad.length >= (winningTeam.maxSquadSize ?? worldRules().maxSquadSize)
  ) {
    // Bid eligibility is normally enough, but the hammer is asynchronous. A
    // final invariant check prevents stale bids or duplicate lots from taking
    // a squad beyond its registered maximum.
    if (playerAlreadyContracted) advanceToNextLot();
    else settleUnsoldAuctionLot(auction, player.id);
    return;
  }

  // The high bid stays provisional until the RTM decision is final.
  const soldAmount = auction.currentBid;
  const rtmTeamId = findRTMEligibleTeam(player, teams, highBidder, soldAmount, auction.season, players);
  if (!rtmTeamId) {
    settleAuctionSale(player.id, highBidder, soldAmount);
    return;
  }

  const rtmTeam = teams[rtmTeamId];
  const isUserOriginal = rtmTeamId === userTeamId;
  const loyaltyBonus = 1 + (rtmTeam.dna.loyalty ?? 50) / 100 * 0.25;
  const originalValuation = isUserOriginal ? 0 : getRtmBidderValuation(auction, rtmTeam, players) * loyaltyBonus;
  if (isUserOriginal || (highBidder === userTeamId && originalValuation > soldAmount)) {
    useGameStore.setState({
      auction: {
        ...auction,
        rtm: {
          phase: isUserOriginal ? "offer" : "winner_counter",
          originalTeamId: rtmTeamId,
          winnerTeamId: highBidder,
          baseAmount: soldAmount,
          raisedAmount: 0,
          timerSeconds: 15,
        },
      },
    });
    return;
  }

  if (originalValuation <= soldAmount) {
    settleAuctionSale(player.id, highBidder, soldAmount);
    return;
  }

  const counter = getAiRtmCounter(soldAmount, getRtmBidderValuation(auction, winningTeam, players), rtmBudget(winningTeam));
  const originalMatches = counter === soldAmount || (originalValuation >= counter && rtmTeam.remainingPurse >= counter);
  settleAuctionSale(player.id, originalMatches ? rtmTeamId : highBidder, counter, originalMatches);
}

function settleUnsoldAuctionLot(auction: AuctionState, playerId: string) {
  const unsoldFlash = { playerId };
  useGameStore.setState({
    auction: {
      ...auction,
      currentHighBidderTeamId: null,
      unsoldPlayerIds: [...auction.unsoldPlayerIds, playerId],
      unsoldFlash,
      timerSeconds: 0,
    },
  });
  setTimeout(() => {
    if (useGameStore.getState().auction?.unsoldFlash === unsoldFlash) advanceToNextLot();
  }, 2200);
}

// Live play and an empty accelerated nomination round use the same ledger.
function finishLiveAuction(auction: AuctionState) {
  const state = useGameStore.getState();
  const teams = Object.fromEntries(Object.entries(state.teams).map(([id, team]) => [id, { ...team }]));
  const players = { ...state.players };
  const settlement = {
    allPlayerIds: auction.allPlayerIds,
    soldPlayerIds: [...auction.soldPlayerIds],
    unsoldPlayerIds: [...auction.unsoldPlayerIds],
    saleHistory: [...auction.saleHistory],
  };
  ensureMinimumSquadSizes(teams, players, settlement);
  const teamPurses = Object.fromEntries(Object.values(teams).map(t =>
    [t.id, { remaining: t.remainingPurse, squadCount: t.squad.length }]));
  cancelPendingBid();
  useGameStore.setState({
    teams, players, isPaused: false, acceleratedPlanningState: null,
    auctionTargets: {}, auctionTargetPriorities: {},
    auction: {
      ...auction, ...settlement, teamPurses, phase: "completed", currentPlayer: null,
      soldFlash: null, unsoldFlash: null, rtm: null,
    },
  });
  useGameStore.getState().processCompletedAuctionCareer();
}

function advanceToNextLot() {
  const state = useGameStore.getState();
  const { auction, players } = state;
  if (!auction || auction.phase === "completed" || state.acceleratedPlanningState) return;
  _hammerLotId = null;

  const clearedLot = { soldFlash: null, unsoldFlash: null, rtm: null };

  // Advance current set index
  const newSets = auction.sets.map((set, si) => {
    if (si === auction.currentSetIndex) {
      const newIndex = set.currentIndex + 1;
      return {
        ...set,
        currentIndex: newIndex,
        isCompleted: newIndex >= set.playerIds.length,
      };
    }
    return set;
  });

  // Find next lot
  const next = pickNextLot(newSets);

  if (!next) {
    if (!auction.isAcceleratedPhase && auction.unsoldPlayerIds.length) {
      useGameStore.setState({
        auction: { ...auction, ...clearedLot, sets: newSets, currentPlayer: null },
        acceleratedPlanningState: 'nominating',
        userAcceleratedTargets: [],
        aiAcceleratedTargets: {},
        isPaused: true,
      });
      return;
    }

    finishLiveAuction({ ...auction, sets: newSets });
    return;
  }

  const currentSet = newSets[next.setIndex];
  const playerId = currentSet.playerIds[next.playerIndex];
  const player = players[playerId];

  useGameStore.setState((s) => ({
    auction: s.auction
      ? {
          ...s.auction,
          ...clearedLot,
          sets: newSets,
          currentSetIndex: next.setIndex,
          currentLotIndex: s.auction.currentLotIndex + 1,
          currentPlayer: player,
          currentBid: player.basePrice,
          currentHighBidderTeamId: null,
          biddingHistory: [],
          timerSeconds: 10,
        }
      : null,
  }));

  // Reset per-lot AI valuation cache so each player gets fresh valuations
  resetLotCache();

  // Schedule first AI bid round
  scheduleAIBids(player);
}

/**
 * AI bidding — one team bids per round, then schedules the next round.
 * This prevents the previous cascade where all 9 teams fired simultaneously
 * and re-fired each other, causing bids to shoot to ₹49Cr in seconds.
 *
 * Flow:
 *   1. Wait a realistic delay (based on current bid size)
 *   2. Find all AI teams that still want to bid (under their cached valuation)
 *   3. Pick one team (weighted by remaining headroom)
 *   4. That team bids once
 *   5. Schedule the next round — stops naturally when no team wants to bid
 */
function cancelPendingBid() {
  if (_aiBidsTimeoutId) clearTimeout(_aiBidsTimeoutId);
  _aiBidsTimeoutId = null;
}

function scheduleAIBids(player: Player) {
  cancelPendingBid();

  const state = useGameStore.getState();
  const { auction } = state;
  if (!auction?.currentPlayer) return;

  const delay = nextAIBidDelay(auction.currentBid);
  const lotId = player.id; // stable ID for the valuation cache
  const speed = state.speed;
  const speedAdjustedDelay = delay / speed;

  _aiBidsTimeoutId = setTimeout(() => {
    _aiBidsTimeoutId = null;
    const s = useGameStore.getState();
    const { auction: a, teams, players: allPlayers, userTeamId } = s;

    // Guard: lot must still be the same player and auction active
    if (!a || !a.currentPlayer || a.currentPlayer.id !== player.id) return;
    if (a.phase !== "live") return;
    if (a.rtm || a.soldFlash || a.unsoldFlash) return;

    if (s.isPaused) {
      scheduleAIBids(player);
      return;
    }

    const hasBids = !!a.currentHighBidderTeamId;
    const nextBid = hasBids ? getNextBidAmount(a.currentBid) : a.currentBid;

    const ctx = liveBidContext(a, player.id);

    // Collect AI teams that both CAN and WANT to bid
    const interested = Object.values(teams).filter((t) => {
      if (t.id === userTeamId) return false;
      if (t.id === a.currentHighBidderTeamId) return false; // already highest bidder
      return canAIBidAtAmount(t, player, nextBid, lotId, allPlayers, ctx);
    });

    if (interested.length === 0) return; // nobody wants to bid — let timer run

    // Pick ONE team to bid this round
    const biddingTeam = pickBiddingTeam(interested, player, lotId, allPlayers, ctx, nextBid);
    if (!biddingTeam) return;

    useGameStore.getState().placeBid(biddingTeam.id, nextBid);

    // Schedule next round — the chain continues until no one bids
    scheduleAIBids(player);
  }, speedAdjustedDelay);
}

// ---------------------------------------------------------------------------
// Hammer idempotency guard — prevents the same lot from being hammered twice
// (race between timer fire + PASS click, or rapid PASS double-click)
// ---------------------------------------------------------------------------
let _hammerLotId: string | null = null;
let _aiBidsTimeoutId: NodeJS.Timeout | null = null;


function ensureMinimumSquadSizes(
  teams: Record<string, Team>,
  players: Record<string, Player>,
  ledger?: Pick<AuctionState, "allPlayerIds" | "soldPlayerIds" | "unsoldPlayerIds" | "saleHistory">
) {
  Object.values(teams).forEach((team) => {
    team.squad = Array.from(new Set(team.squad));
    team.overseasPlayersCurrent = team.squad.reduce(
      (count, playerId) =>
        count + Number(players[playerId]?.nationality === "Overseas"),
      0,
    );
  });
  const userTeamId = useGameStore.getState().userTeamId;
  const season = Number(getActiveSeasonYear());
  const isWK = (p: Player) => !!(p.isWicketkeeper || p.isPartTimeWk || p.role === "WK-Batsman");
  const isSpinBowlingPlayer = (p: Player) => p.role === "Spin Bowler" || /spin|orthodox/i.test(p.bowlingStyle ?? "");
  const getMinSize = (t: Team) => (t.minSquadSize ?? worldRules().minSquadSize);

  const getBowlersCount = (t: Team) => t.squad.map(id => players[id]).filter(p => p && (p.role === "Pace Bowler" || p.role === "Spin Bowler")).length;
  const getKeepersCount = (t: Team) => t.squad.map(id => players[id]).filter(p => p && isWK(p)).length;
  const getSpinnersCount = (t: Team) => t.squad.map(id => players[id]).filter(p => p && p.role === "Spin Bowler").length;
  const getQualitySpinOptionsCount = (t: Team) => t.squad.map(id => players[id]).filter(p => p && isSpinBowlingPlayer(p) && getAuctionBowlingRating(p) > 74).length;
  const getIndianBowlersCount = (t: Team) => t.squad.map(id => players[id]).filter(p => p && p.nationality === "Indian" && (p.role === "Pace Bowler" || p.role === "Spin Bowler")).length;
  const battingNeeds = (t: Team) => domesticBattingNeeds(t.squad.map(id => players[id]).filter(Boolean));
  const shortTeams = Object.values(teams).filter(t => t.squad.length < getMinSize(t));
  if (shortTeams.length === 0) return;

  const takenPlayerIds = new Set<string>();
  Object.values(teams).forEach(t => t.squad.forEach(id => takenPlayerIds.add(id)));

  const pool = Object.values(players).filter(
    p => !p.isRetained && (!ledger || ledger.allPlayerIds.includes(p.id))
      && !takenPlayerIds.has(p.id)
      && p.currentTeamId === null
      && !isIplAuctionWithdrawn(p.id, season, useGameStore.getState().availabilityPeriods)
      && isPlayerAuctionEligible(p)
  );

  for (const team of shortTeams) {
    while (
      team.squad.length < (team.maxSquadSize ?? worldRules().maxSquadSize) &&
      team.squad.length < getMinSize(team) &&
      pool.length > 0
    ) {
      const needsBowler = getBowlersCount(team) < 5;
      const needsKeeper = getKeepersCount(team) < 2;
      const needsSpinner = getSpinnersCount(team) < 2;
      const needsQualitySpinOption = getQualitySpinOptionsCount(team) < 2;
      const needsIndianBowler = getIndianBowlersCount(team) < 4;
      const needs = battingNeeds(team);
      const squad = team.squad.map(id => players[id]).filter(Boolean);
      const overseasKeepers = squad.filter(p => p.nationality === "Overseas" && isWK(p)).length;
      const hasPrimaryKeeper = squad.some(isFullTimeKeeper);
      const overseasCount = squad.filter(p => p.nationality === "Overseas").length;
      const minimum = team.minSquadSize ?? worldRules().minSquadSize;
      const budget = team.remainingPurse - Math.max(0, minimum - squad.length - 1) * 30;
      let bestIndex = -1;
      let bestScore = -Infinity;
      for (let index = 0; index < pool.length; index++) {
        const p = pool[index];
        const price = p.basePrice ?? 30;
        if (p.nationality === "Overseas" && (!readyForAuction(p) || overseasCount >= (team.overseasPlayersMax ?? worldRules().maxOverseasInSquad)
          || (isWK(p) && overseasKeepers >= 3))) continue;
        const affordable = price <= budget;
        if (!affordable) continue;
        const domesticPriority = team.id === userTeamId ? 0 : domesticBattingPriority(p, needs);
        const isBowler = p.role === "Spin Bowler" || p.role === "Pace Bowler";
        const fillsBatting = team.id !== userTeamId && needs.specialists > 0 && isIndianSpecialistBatter(p);
        const needScore = Number(fillsBatting) + domesticPriority
          + Number(needsKeeper && isWK(p)) + Number(!hasPrimaryKeeper && isFullTimeKeeper(p))
          + Number(needsIndianBowler && isBowler && p.nationality === "Indian")
          + Number(needsBowler && isBowler) + Number(needsSpinner && p.role === "Spin Bowler")
          + Number(needsQualitySpinOption && isSpinBowlingPlayer(p) && getAuctionBowlingRating(p) > 74);
        if (!needScore && squad.length >= getMinSize(team)) continue;
        const quality = fillsBatting || domesticPriority ? p.currentBatting : getAuctionRating(p);
        const score = affordable ? needScore * 1000 + quality - price / 1000 : -10000 - price;
        if (score > bestScore) {
          bestIndex = index;
          bestScore = score;
        }
      }
      const candidate = bestIndex >= 0 ? pool.splice(bestIndex, 1)[0] : null;

      if (!candidate) {
        // No candidate could be found, break to prevent infinite loop
        break;
      }

      const cost = candidate.basePrice ?? 30;
      if (team.squad.length >= minimum && team.remainingPurse < cost) {
        // If they already have 18 players, they can't buy any more if they can't afford them!
        break;
      }

      team.squad.push(candidate.id);
      if (candidate.nationality === "Overseas") team.overseasPlayersCurrent++;
      const actualCost = cost;
      if (ledger) {
        ledger.soldPlayerIds.push(candidate.id);
        const index = ledger.unsoldPlayerIds.indexOf(candidate.id);
        if (index >= 0) ledger.unsoldPlayerIds.splice(index, 1);
        ledger.saleHistory.push({ playerId: candidate.id, teamId: team.id, price: cost,
          lot: (ledger.saleHistory.at(-1)?.lot ?? 0) + 1, bids: [] });
      }
      team.remainingPurse = Math.max(0, team.remainingPurse - actualCost);
      team.spentAmount += actualCost;

      players[candidate.id] = {
        ...candidate,
        currentTeamId: team.id,
        iplHistory: [
          { teamId: team.id, season: getActiveSeasonYear(), price: cost },
          ...(candidate.iplHistory ?? []).filter(h => h.season !== getActiveSeasonYear())
        ]
      };
    }
  }
}

export { hammerFall, advanceToNextLot, scheduleAIBids, ensureMinimumSquadSizes };
let startupHydration: Promise<void> | undefined;
export function ensureCareerHydrated(): Promise<void> {
  if (useGameStore.persist.hasHydrated()) return Promise.resolve();
  if (!startupHydration) {
    startupHydration = Promise.resolve(useGameStore.persist.rehydrate()).finally(() => { startupHydration = undefined; });
  }
  return startupHydration;
}
if (typeof window !== "undefined") void ensureCareerHydrated().catch(() => {});
export type { }; // keep module boundary

if (typeof globalThis !== "undefined") {
  (globalThis as any).__getGameStoreState = useGameStore.getState;
}
