export interface IplRetirement {
  announcedOn: string;
  formerTeamId?: string;
  reason: "international-focus" | "workload" | "personal";
}

export interface T20IRetirement {
  effectiveOn?: string;
  season?: number;
  reason: "age" | "selection" | "historical" | "legacy";
  source: "simulated" | "historical" | "legacy";
}
export type Nationality = "Indian" | "Overseas";
export type Role = "Batsman" | "WK-Batsman" | "All-Rounder" | "Pace Bowler" | "Spin Bowler";
export type BattingStyle = "Right-hand" | "Left-hand";
export type BowlingType = "Spinner" | "Pacer";
export type Potential = "Established" | "Promising" | "World Class" | "Wonderkid";
export type AuctionType = "mini" | "mega";
export type AuctionPhase = "pre-auction" | "retention" | "live" | "completed";
export type AIPersonality = "Conservative" | "Aggressive" | "Balanced";
export type FanBase = "Small" | "Medium" | "Large" | "Massive";

export interface BattingStats {
  matches: number;
  innings: number;
  runs: number;
  average: number;
  strikeRate: number;
  fifties: number;
  hundreds: number;
  /** Persisted denominators used to keep simulated-career rates exact. */
  balls?: number;
  dismissals?: number;
}

export interface BowlingStats {
  matches: number;
  wickets: number;
  economy: number;
  average: number;
  bestFigures: string;
  /** Persisted denominators used to keep simulated-career rates exact. */
  balls?: number;
  runsConceded?: number;
}

export interface CareerStats {
  batting: BattingStats;
  bowling: BowlingStats;
}

export interface IPLStats {
  matches: number;
  runs: number;
  battingAverage: number;
  strikeRate: number;
  bowlingInnings: number;
  bowlingAverage: number;
  wickets: number;
  innings?: number;
  notOuts?: number;
  ballsFaced?: number;
  highScore?: number;
  fifties?: number;
  hundreds?: number;
  fours?: number;
  sixes?: number;
  bowlingBalls?: number;
  runsConceded?: number;
  economy?: number;
  bestBowlingWickets?: number;
  bestBowlingRuns?: number;
  bestBowlingFigures?: string;
  fourWickets?: number;
  fiveWickets?: number;
  catches?: number;
  stumpings?: number;
  runOuts?: number;
  /** Persisted denominators used to keep simulated-career rates exact. */
  battingBalls?: number;
  battingDismissals?: number;
  bowlingRunsConceded?: number;
}

export interface T20IStats {
  matches: number;
  battingInnings: number;
  notOuts: number;
  runs: number;
  ballsFaced: number;
  highScore: number;
  highScoreNotOut: boolean;
  fifties: number;
  hundreds: number;
  fours: number;
  sixes: number;
  bowlingInnings: number;
  bowlingBalls: number;
  bowlingMaidens: number;
  runsConceded: number;
  wickets: number;
  bestBowlingWickets: number;
  bestBowlingRuns: number;
  bestBowlingFigures?: string;
  fourWickets: number;
  fiveWickets: number;
  catches: number;
  stumpings: number;
  runOuts: number;
}

export interface IPLHistoryEntry {
  purseLakhs?: number;
  teamId: string;
  season: string;
  price: number;
  isRtm?: boolean;
  tradedFromTeamId?: string;
  tradedToTeamId?: string;
  tradeId?: string;
  /** Signed from the season's unsold pool after a season-ending injury. */
  isInjuryReplacement?: boolean;
  replacedPlayerId?: string;
  replacementInjuryId?: string;
  /** Compact season output retained for player profiles after fixtures roll over. */
  seasonStats?: {
    matches: number;
    runs: number;
    balls: number;
    wickets: number;
    runsConceded: number;
    oversBowled: number;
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
  };
}

export interface PlayerCareerRatingHistoryEntry {
  season: number;
  batting: number;
  bowling: number;
  potentialBatting: number;
  potentialBowling: number;
  captaincy?: number;
  reputation?: number;
  fieldingRating?: number;
  wicketkeepingRating?: number;
  injuryProneness?: number;
  battingConsistency?: number;
  bowlingConsistency?: number;
  /** Run prevention rating; database players temporarily use professionalism. */
  bowlingEconomyControl?: number;
  pressureRating?: number;
  bigMatchRating?: number;
}

export interface PlayerDevelopmentResult {
  abilityChange: number;
  potentialChange: number;
  opportunityGrowth: number;
  performanceGrowth: number;
  formAndInactivityLoss: number;
  agingLoss: number;
  potentialGrowth: number;
  potentialLoss: number;
  atAbilityCeiling: boolean;
  /** Role-adjusted score and the standard for the player's CA that season. */
  performance?: number;
  expectation?: number;
  sampleConfidence?: number;
}

export interface DevelopmentSeasonEvidence {
  season: number;
  batting: { score: number; confidence: number };
  bowling: { score: number; confidence: number };
}

export interface PlayerCareerState {
  /** Stable physical ageing profile. Independent of injury susceptibility. */
  longevity?: number;
  /** At most two prior reviews for next year's form assessment. */
  developmentEvidence?: DevelopmentSeasonEvidence[];
  faceRecipe?: import("../logic/regenFace").FaceRecipe;
  origin: "database" | "generated";
  generatedSeason?: number;
  /** Version of the secondary-attribute generator/migration applied to this regen. */
  secondaryAttributesGenerationVersion?: number;
  /** Version of the role-aware batting and bowling phase generator. */
  phaseRatingsGenerationVersion?: number;
  /** Prevents a regen with no idol from being rerolled on every save load. */
  idolGenerationVersion?: number;
  unsoldAuctionStreak: number;
  belowAuctionStandardSeasons: number;
  lastRetirementEvaluationSeason?: number;
  consecutiveLowUsageSeasons: number;
  /** Fractional long-term pressure from limited match opportunities. */
  lowUsagePressure?: number;
  lastDevelopmentSeason?: number;
  latestDevelopment?: {
    season: number;
    batting: PlayerDevelopmentResult;
    bowling: PlayerDevelopmentResult;
  };
  lastAgedSeason?: number;
  initialPotentialBatting: number;
  initialPotentialBowling: number;
  battingDevelopmentBank: number;
  bowlingDevelopmentBank: number;
  potentialBattingBank: number;
  potentialBowlingBank: number;
  captaincyDevelopmentBank: number;
  captaincyDevelopmentVersion?: number;
  captaincyAptitude?: number;
  /** Season appearances counted once at development; other career totals overlap. */
  captaincyMatchesPlayed?: number;
  captaincyMatchesLed?: number;
  captaincyViceMatches?: number;
  reputationDevelopmentBank: number;
  wicketkeepingDevelopmentBank?: number;
  fieldingDevelopmentBank?: number;
  battingConsistencyDevelopmentBank?: number;
  bowlingConsistencyDevelopmentBank?: number;
  bowlingEconomyControlDevelopmentBank?: number;
  injuryPronenessDevelopmentBank?: number;
  pressureDevelopmentBank?: number;
  bigMatchDevelopmentBank?: number;
  unrealizedPotentialBattingLoss: number;
  unrealizedPotentialBowlingLoss: number;
  consecutivePoorBattingSeasons?: number;
  consecutivePoorBowlingSeasons?: number;
  consecutiveExcellentBattingSeasons?: number;
  consecutiveExcellentBowlingSeasons?: number;
  consecutivePoorReputationSeasons: number;
  eliteReputationSeasons: number;
  majorReputationAchievements: number;
  lastSeasonMatches: number;
  lastSeasonRuns: number;
  lastSeasonWickets: number;
  lastSeasonMatchesCaptained: number;
  lastSeasonMatchesViceCaptained: number;
  lastSeasonReputationPoints: number;
  ratingHistory: PlayerCareerRatingHistoryEntry[];
}

export interface Player {
  id: string;
  name: string;
  age: number;
  nationality: Nationality;
  /** Specific cricket nation. `nationality` remains the IPL Indian/overseas eligibility flag. */
  country?: string;
  /** Domestic state or regional cricket origin, where known. */
  state?: string;
  /** Player date of birth (YYYY-MM-DD), where known. */
  dateOfBirth?: string;
  role: Role;
  battingStyle: BattingStyle;
  bowlingStyle: BowlingType | null;
  bowlingHand: "Right-hand" | "Left-hand" | null;
  /** Supabase players.leadership, independent of the captaincy rating. */
  preferredShirtNumber?: number;
  secondaryShirtNumber?: number;
  careerStats: CareerStats;
  iplStats: IPLStats;
  iplHistory: IPLHistoryEntry[];
  /** Current contract loaded for the opening mini auction; kept separate from historical season prices. */
  openingContractPrice?: number;
  /** Career season in which openingContractPrice applies. */
  openingContractSeason?: number;
  basePrice: number;
  /** Asking price is fixed from registration through all recalls and reloads. */
  registrationSeason?: number;
  isCapped: boolean;
  /** First season in which this player became internationally capped in the career save. */
  internationalDebutSeason?: number;
  /** Nation represented when the player first became capped. */
  internationalDebutCountry?: string;
  /** Season in which the player earned a national call-up, before making a debut. */
  internationalCallUpSeason?: number;
  /** Match date of the player's first international appearance. Capped status begins when that match is completed. */
  internationalDebutDate?: string;
  /** Player has retired from T20 internationals but may remain active in franchise cricket. */
  isT20IRetired?: boolean;
  isIplRetired?: boolean;
  iplRetirement?: IplRetirement;
  t20iRetirement?: T20IRetirement;
  isRetained: boolean;
  retainedByTeamId: string | null;
  currentTeamId: string | null;
  /** Most recent completed-season trade, used to protect an incoming player at the immediately following mini auction. */
  lastTradedSeason?: number;
  lastTradedToTeamId?: string;
  /** A pre-mega superstar acquisition must be retained for this season. */
  megaTradeRetentionSeason?: number;
  potential: Potential;
  currentBatting: number;
  potentialBatting: number;
  currentBowling: number;
  potentialBowling: number;
  /** Percentile-normalized auction values. Career rules always use the raw ratings above. */
  auctionRating?: number;
  auctionBattingRating?: number;
  auctionBowlingRating?: number;
  auctionPotentialRating?: number;
  careerState?: PlayerCareerState;
  faceRecipe?: PlayerCareerState["faceRecipe"] | null;
  /** Fixed inspiration assigned when a generated player enters the career. */
  idol?: { playerId: string; name: string; rating: number; reason: string };
  /** Shared state youth cohort for generated players; assigned once at generation. */
  youthPathwayId?: string;
  reputation?: number;
  captaincy?: number;
  isIplCaptaincyUnavailable?: boolean;
  iplCaptaincyUninterestedThroughSeason?: number;
  /** Absolute mini-auction release override; defeats every retention protection. */
  setForRelease?: boolean;
  battingAggression?: number;
  isWicketkeeper?: boolean;
  isPartTimeWk?: boolean;
  isOpener?: boolean;
  isFinisher?: boolean;
  /** Whether the database marks this player as suitable for tactical batting promotion. */
  canFloat?: boolean;
  isCoreBatter?: boolean;
  hasBattedAt3?: boolean;
  hasBattedAt4?: boolean;
  hasBattedAt5?: boolean;
  hasBattedAt6?: boolean;
  hasBattedAt7?: boolean;
  onlyOpensOrBenched?: boolean;
  powerplayBatting?: number;
  middleOversBatting?: number;
  deathBatting?: number;
  powerplayBowling?: number;
  middleOversBowling?: number;
  deathBowling?: number;
  stamina?: number;
  consistency?: number;
  battingConsistency?: number;
  bowlingConsistency?: number;
  /** Run prevention rating; database players temporarily use professionalism. */
  bowlingEconomyControl?: number;
  bigMatchRating?: number;
  pressureRating?: number;
  aggression?: number;
  fieldingRating?: number;
  wicketkeepingRating?: number;
  injuryProneness?: number;
  paceRating?: number;
  spinRating?: number;
  bowlingUsage?: BowlingUsage;
  iplTitleSeasons?: number[];
  iplRunnerUpSeasons?: number[];
  iplOrangeCapSeasons?: number[];
  iplPurpleCapSeasons?: number[];
  iplMvpSeasons?: number[];
  iplEmergingPlayerSeasons?: number[];
  paceSpeedBand?: PaceSpeedBand;
  spinStyle?: SpinStyle;
  t20iStats?: T20IStats;
}

export type PaceSpeedBand = "express" | "fast" | "fast_medium" | "medium";
export type SpinStyle = "off_spin" | "leg_spin" | "left_arm_orthodox" | "left_arm_wrist_spin" | "mystery_spin";
export type BowlingUsage = "frontline" | "regular" | "part_time" | "emergency" | "does_not_bowl";

// Segment focus — from teamLogic.csv: how strongly a franchise targets each
// nationality × role segment (all fields 0–100, ~30 = avoids, ~95 = obsessed)
export interface SegmentFocus {
  overseasPacers: number;
  indianPacers: number;
  overseasSpinners: number;
  indianSpinners: number;
  overseasAllRounders: number;
  indianAllRounders: number;
  overseasBatters: number;
  indianBatters: number;
}

// Franchise auction DNA — controls AI bidding behaviour (all fields 0–100)
export interface FranchiseDNA {
  loyalty: number;             // tendency to target ex-players
  prefYoungsters: number;      // preference for young high-potential players
  experienceFocus: number;     // preference for capped/experienced veterans
  bigNamesPref: number;        // preference for elite star-rated players
  looksForDepth: number;       // willingness to buy depth beyond starting XI
  alrValue: number;            // how highly all-rounders are valued
  batValue: number;            // how highly batters/WK-batters are valued
  bowlValue: number;           // how highly bowlers are valued
  commitmentToTargets: number; // how far a team pushes beyond their base valuation
  segmentFocus?: SegmentFocus; // nationality × role targeting (teamLogic.csv)
}

export interface Team {
  missedRecruitmentTargets?: { season: number; ids: string[] };
  /** Fixed purse charge carried into the official opening mini auction. */
  openingRetentionDeduction?: number;
  id: string;
  name: string;
  shortName: string;
  primaryColor: string;
  secondaryColor: string;
  textColor?: string;
  homeGround: string;
  city: string;
  totalPurse: number;
  spentAmount: number;
  remainingPurse: number;
  squad: string[];
  retainedPlayers: string[];
  captainContinuityId?: string | null;
  viceCaptainContinuityId?: string | null;
  captainReview?: { season: number; captainId: string; poorSeasons: number; pressure: number; replace: boolean; reason: string };
  captainDismissal?: { season: number; playerId: string };
  rtmCardsUsed: number;
  rtmCardsTotal: number;
  maxSquadSize: number;
  minSquadSize: number;
  softSquadTarget?: number; // hidden AI planning target; not a hard squad rule
  overseasPlayersCurrent: number;
  overseasPlayersMax: number;
  fanBase: FanBase;
  prestige: number;
  aiPersonality: AIPersonality;
  dna: FranchiseDNA;
}

export interface BidEntry {
  teamId: string;
  amount: number;
  timestamp: number;
}

export interface AuctionSet {
  id: string;
  name: string;
  playerIds: string[];
  currentIndex: number;
  isCompleted: boolean;
}

// RTM flow — set whenever user interaction is required (AI-vs-AI resolves silently)
export interface RtmFlow {
  phase: "offer" | "winner_counter" | "original_match";
  originalTeamId: string;   // team with RTM right
  winnerTeamId: string;     // team that won the initial bid
  baseAmount: number;       // hammer price
  raisedAmount: number;     // counter bid (non-zero from winner_counter phase onwards)
  timerSeconds: number;
}

export interface AuctionState {
  recruitment?: import("../logic/auctionRecruitment").Boards;
  type: AuctionType;
  season: number;
  phase: AuctionPhase;
  allPlayerIds: string[];
  soldPlayerIds: string[];
  unsoldPlayerIds: string[];
  currentLotIndex: number;
  currentPlayer: Player | null;
  currentBid: number;
  currentHighBidderTeamId: string | null;
  biddingHistory: BidEntry[];
  timerSeconds: number;
  sets: AuctionSet[];
  currentSetIndex: number;
  teamPurses: Record<string, { remaining: number; squadCount: number }>;
  isAcceleratedPhase: boolean;
  acceleratedPass?: number;
  rtm: RtmFlow | null;
  soldFlash: { playerId: string; teamId: string; amount: number } | null;
  unsoldFlash: { playerId: string } | null;
  saleHistory: Array<{ playerId: string; teamId: string; price: number; lot: number; bids: BidEntry[] }>;
}

export type TradeWillingness = "available" | "open" | "reluctant" | "highly-reluctant";

export interface TradeRecord {
  source?: "opening";
  id: string;
  season: number;
  date: string;
  fromTeamId: string;
  toTeamId: string;
  outgoingPlayerIds: string[];
  incomingPlayerIds: string[];
  salaries: Record<string, number>;
  explanation?: string;
}

export interface TradeOffer {
  id: string;
  season: number;
  date: string;
  proposerTeamId: string;
  recipientTeamId: string;
  offeredPlayerIds: string[];
  requestedPlayerIds: string[];
  status: "pending" | "accepted" | "rejected" | "countered" | "expired";
  explanation?: string;
  counterOfferIds?: string[];
}

export interface SkipSetResultItem {
  player: Player;
  status: "sold" | "unsold";
  teamId?: string;
  price?: number;
  usedRtm?: boolean;
  targetMissReason?: string;
  targetRemainsActive?: boolean;
}

export interface SkipSetSummary {
  setIndex: number;
  setName: string;
  results: SkipSetResultItem[];
}

export type AuctionTargetPriority = "high" | "medium" | "low";

export interface GameState {
  saveId: string;
  saveCreatedAt: string;
  fixtureSeed: string;
  currentDate: string;
  currentSeason: number;
  auctionCycle: number;
  players: Record<string, Player>;
  teams: Record<string, Team>;
  userTeamId: string;
  auction: AuctionState | null;
  isSetupComplete: boolean;
}
