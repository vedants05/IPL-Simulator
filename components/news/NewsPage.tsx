"use client";
import { formatLongDisplayDate, formatLongDatesInText as formatNewsDates } from "@/lib/logic/displayDate";
import { cacheByOutlet, compactArticle, readArticleCache, reusePublication, usesPublicationCopy, visibleNewsPins } from "@/lib/logic/newsEditionCache";
import { buildCareerFeatures } from "@/lib/logic/careerNewsFeatures";
import { buildFixtureReport, buildPerformanceReport } from "@/lib/logic/matchNewsReports";
import { improveNewsSubheading, isSignificantIplCareer, retirementNewsSubheading } from "@/lib/logic/newsSubheading";
import { buildRetirementFeature } from "@/lib/logic/retirementNewsFeature";
import { getTournamentNewsArchive, isNewsAnalysisTag, isNewestStory, isTournamentArchiveArticle, newsArticleMentionsClub } from "@/lib/logic/newsArticlePolicy";


import { PublicationPhoto } from "@/components/shared/PublicationPhoto";
import { matchPhotoEvents, type PhotoEvent } from "@/lib/logic/publicationPhoto";
import { useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import OffseasonStatsDashboard from "@/components/news/OffseasonStatsDashboard";

const MatchScorecardModal = dynamic(
  () => import("@/components/match/MatchScorecardModal"),
  { ssr: false }
);
import { 
  Newspaper, 
  TrendingUp, 
  Calendar, 
  User, 
  ArrowUpRight, 
  Sliders, 
  Layout, 
  List, 
  Grid, 
  Award, 
  Clock, 
  BookOpen, 
  ChevronRight,
  Shield,
  Star,
  Pin
} from "lucide-react";
import type { CareerRetirementRecord, HistoricalPlayerSnapshot } from "@/lib/logic/careerLifecycle";
import type { Player, Team } from "@/lib/types";
import { newsTemplates } from "@/lib/data/newsTemplates";
import type { ArticleTemplate } from "@/lib/data/newsTemplates";
import type { UnifiedMatchRecord } from "@/components/match/MatchScorecardModal";
import { getSeasonDates, useGameStore } from "@/lib/store/gameStore";
import { getLeagueSeasonStartDate } from "@/lib/logic/leagueSchedule";
import type { OffseasonPlayerStats, OffseasonStatsPeriod } from "@/lib/logic/offseasonStats";
import { getSeasonScheduleAnnouncementDate } from "@/lib/logic/careerCalendar";
import { HISTORICAL_LEAGUE_HISTORY, LEAGUE_HISTORY_TEAMS } from "@/lib/data/leagueHistory";
import { buildPreseasonNews, preseasonPublicationDates } from "@/lib/logic/preseasonNews";
import { addNewsDays, getNewsArticleExpiry, NEWS_ARTICLE_CACHE_PREFIX, NEWS_REPEAT_COOLDOWN_DAYS, newsArticleCacheKey, newsWindowEnd, isNewsPublished, isNewsActive, isNewsBreaking, compareNewsArticles } from "@/lib/logic/newsArticlePolicy";
import { buildStaffNewsArticles } from "@/lib/logic/staffNewsArticles";
import { buildAvailabilityNews } from "@/lib/logic/availabilityNews";
import { buildNegotiationNews, buildTradeNews, buildTradeSpeculation } from "@/lib/logic/tradeNews";
import { getTradeWindowDates, isTradeWindowOpen } from "@/lib/logic/tradeEngine";
import { getRecordedAuctionBuys } from "@/lib/logic/auctionNews";
import { getPlayerSeasonHistory } from "@/lib/logic/playerHistory";
import { buildInternationalRetirementNews } from '@/lib/logic/internationalRetirementNews';
import { buildIplRetirementNews } from '@/lib/logic/iplRetirementNews';
import { selectTeamOfSeason } from "@/lib/logic/teamOfSeason";
import type { ClubFigureProgression } from "@/lib/data/clubFigures";
import { getClubLegendTradeLocks } from "@/lib/data/clubFigures";
import type { InternationalCareerState } from "@/lib/logic/international";

interface NewsFixture {
  id: string;
  matchNumber: number;
  teamA: string;
  teamB: string;
  played: boolean;
  winner?: string;
  date?: string;
  scoreA?: { runs: number; wickets: number; overs: number };
  scoreB?: { runs: number; wickets: number; overs: number };
  stage?: string;
}

interface NewsPageProps {
  userTeamId: string;
  players: Record<string, Player>;
  teams: Record<string, Team>;
  playerStats: Record<string, {
    teamId: string;
    runs: number;
    balls: number;
    wickets: number;
    runsConceded: number;
    oversBowled: number;
    matches?: number;
    dismissals?: number;
    fours?: number;
    sixes?: number;
    dotBalls?: number;
    catches?: number;
    stumpings?: number;
    runOuts?: number;
    maidens?: number;
    battingPerformanceBonus?: number;
    bowlingPerformanceBonus?: number;
  }>;
  standings: Array<{
    teamId: string;
    teamName: string;
    shortName: string;
    played: number;
    won: number;
    lost: number;
    noResults: number;
    points: number;
    nrr: number;
  }>;
  retirements: CareerRetirementRecord[];
  retirementHistory: CareerRetirementRecord[];
  retiredPlayerSnapshots?: Record<string, HistoricalPlayerSnapshot>;
  currentSeason: number;
  fixtures?: UnifiedMatchRecord[];
  currentDate?: string;
  seasonFinalDate?: string;
  clubFigureProgression?: ClubFigureProgression;
  onViewAllFixtures?: () => void;
  onOpenPlayer?: (playerId: string) => void;
  internationalCareer?: InternationalCareerState | null;
  initialLayout?: NewsLayout;
}

type NewsLineupPair = { battingFirst?: string; bowlingFirst?: string };
const EMPTY_FIXTURES: UnifiedMatchRecord[] = [];
const EMPTY_RETIRED: Record<string, HistoricalPlayerSnapshot> = {};
const EMPTY_PROGRESSION: ClubFigureProgression = {};

const MIN_NEWEST_STORIES = 4;

export interface NewsArticle {
  editorialRevision?: number;
  forecastPlayerIds?: string[];
  id: string;
  title: string;
  subheading: string;
  content: string;
  sections?: {
    heading?: string;
    text: string;
    kind?: "package" | "watch";
    lineup?: { rows: NewsLineupPair[]; impact: NewsLineupPair };
  }[];
  category: "user_team" | "team_summaries" | "player_news" | "tournament_league" | "transfers_auctions";
  tag?: string;
  timestamp: string;
  publishedAt?: string;
  publicationOrder?: number;
  expiresAt?: string;
  playerId?: string;
  teamId?: string;
  associatedEntityIds?: { playerId?: string; teamId?: string };
  photo?: PhotoEvent;
  imageMockupPrompt?: string;
  imagePlaceholder?: string;
  author: string;
  readTime: string;
  brand?: "cricinfo" | "cricbuzz" | "newsletter";
  isBreaking?: boolean;
  priority?: number;
}

const newsArticleIdentity = (article: Pick<NewsArticle, "id" | "publishedAt" | "associatedEntityIds" | "teamId" | "playerId">) => [
  article.id,
  article.publishedAt || "undated",
  article.associatedEntityIds?.teamId || article.associatedEntityIds?.playerId || article.teamId || article.playerId || "general",
].join(":");

const cricketWriters = {
  cricinfo: ["Sidharth Monga", "Osman Samiuddin", "Sambit Bal", "Sharda Ugra", "Jarrod Kimber", "George Dobell", "Firdose Moonda", "Andrew Miller"],
  cricbuzz: ["Bharat Sundaresan", "Harsha Bhogle", "Vijay Tagore", "Prakash Govindasreenivasan", "Telford Vice", "R Kaushik"],
  newsletter: ["Gideon Haigh", "Lawrence Booth", "Melinda Farrell", "Alison Mitchell", "Michael Atherton", "Jonathan Agnew", "Nasser Hussain", "Ian Bishop"],
};

// Apply at display time so archived and pinned copies share a byline.
function simulatedByline(article: NewsArticle) {
  const writers = cricketWriters[article.brand ?? "newsletter"];
  let hash = 2166136261;
  for (const char of newsArticleIdentity(article)) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
  return `Simulated byline · ${writers[(hash >>> 0) % writers.length]}`;
}

function withEditorialPreview(article: NewsArticle, retirees: NonNullable<NewsPageProps["retiredPlayerSnapshots"]>): NewsArticle {
  // Structured stories already have a summary written by their own generator.
  if (article.sections?.length) return article;
  const isIplRetirement = article.id.startsWith("art-retire-") || /^retire_|^player_retirement$/.test(String((article as Partial<ArticleTemplate>).triggerType));
  const playerId = article.associatedEntityIds?.playerId ?? article.playerId;
  const retired = isIplRetirement && playerId ? retirees[playerId] : undefined;
  const subheading = retired ? retirementNewsSubheading({
    name: retired.name,
    matches: retired.iplStats?.matches ?? 0,
    runs: retired.iplStats?.runs ?? 0,
    wickets: retired.iplStats?.wickets ?? 0,
    seasons: new Set(retired.iplHistory?.filter(row => row.teamId !== "UNSOLD").map(row => row.season)).size,
    bowler: retired.role === "Pace Bowler" || retired.role === "Spin Bowler",
  }) : improveNewsSubheading(article);
  return subheading === article.subheading ? article : { ...article, subheading };
}

type NewsLayout = "cricinfo" | "cricbuzz" | "newsletter";
type NewsTab = "all" | NewsArticle["category"];
type NewsSection = "news" | "stats";

const CATEGORY_LABELS: Record<NewsTab, string> = {
  all: "Newest Stories",
  user_team: "User team focus",
  team_summaries: "Team summaries",
  player_news: "Player news & profiles",
  tournament_league: "Tournament & league",
  transfers_auctions: "Transfer & auction news",
};

export default function NewsPage({ 
  userTeamId,
  players, 
  teams, 
  playerStats, 
  standings, 
  retirements, 
  retirementHistory, 
  retiredPlayerSnapshots = EMPTY_RETIRED,
  currentSeason,
  fixtures = EMPTY_FIXTURES,
  currentDate = "",
  seasonFinalDate,
  clubFigureProgression = EMPTY_PROGRESSION,
  onViewAllFixtures,
  onOpenPlayer,
  internationalCareer,
  initialLayout = "cricinfo",
}: NewsPageProps) {
  const saveId = useGameStore((state) => state.saveId);
  const availabilityPeriods = useGameStore((state) => state.availabilityPeriods);
  const tradeRecords = useGameStore((state) => state.tradeRecords);
  const tradeNegotiations = useGameStore((state) => state.tradeNegotiations);
  const clubFigureTierOverrides = useGameStore((state) => state.clubFigureTierOverrides);
  const careerSeasonArchives = useGameStore((state) => state.careerSeasonArchives);
  const careerStaff = useGameStore((state) => state.careerStaff);
  const simulatedLeagueHistory = useGameStore((state) => state.simulatedLeagueHistory);
  const activeInjuries = useGameStore((state) => state.activeInjuries);
  const auction = useGameStore((state) => state.auction);
  const offseasonStatsPeriod = useGameStore((state) => state.offseasonStats);
  const [layout, setLayout] = useState<NewsLayout>(initialLayout);
  const [section, setSection] = useState<NewsSection>("news");
  const [activeTab, setActiveTab] = useState<NewsTab>("all");
  const [selectedArticleId, setSelectedArticleId] = useState<string | null>(null);
  const [activeScorecard, setActiveScorecard] = useState<any | null>(null);
  const [pinnedArticleIds, setPinnedArticleIds] = useState<string[]>([]);
  const [pinnedSnapshots, setPinnedSnapshots] = useState<NewsArticle[]>([]);
  const [loadedPinKey, setLoadedPinKey] = useState("");
  const pinStorageKey = `ipl-news-pins-v1-${saveId || "unsaved"}`;
  const pinSnapshotKey = `ipl-news-pinned-stories-v2-${saveId || "unsaved"}`;

  const combinedOffseasonPeriod = useMemo<OffseasonStatsPeriod | null>(() => {
    if (section !== "stats") return null;
    if (!internationalCareer) return offseasonStatsPeriod;
    const domesticPlayers = Object.fromEntries(Object.entries(offseasonStatsPeriod?.players ?? {}).filter(([, row]) => !row.competitionLevel.includes("International")));
    const internationalPlayers: Record<string, OffseasonPlayerStats> = {};
    Object.entries(internationalCareer.seasonStats).forEach(([profileId, stats]) => {
      const profile = internationalCareer.profiles[profileId];
      if (!profile) return;
      const playerId = profile.fullPlayerId ?? profileId;
      internationalPlayers[playerId] = {
        playerId,
        playerName: profile.name,
        nationality: profile.countryId === "IND" ? "Indian" : "Overseas",
        country: profile.countryId,
        teamId: profile.fullPlayerId ? players[profile.fullPlayerId]?.currentTeamId ?? null : null,
        competitionLevel: "International",
        selectionStatus: `${profile.countryId} international`,
        matches: stats.matches,
        innings: stats.innings,
        runs: stats.runs,
        balls: stats.balls,
        notOuts: stats.notOuts,
        highestScore: stats.highestScore,
        bowlingInnings: stats.bowlingInnings,
        bowlingBalls: stats.bowlingBalls,
        runsConceded: stats.runsConceded,
        wickets: stats.wickets,
        bestBowlingWickets: stats.bestBowlingWickets,
        bestBowlingRuns: stats.bestBowlingRuns,
      };
    });
    return {
      generatorVersion: offseasonStatsPeriod?.generatorVersion ?? 1,
      fromSeason: offseasonStatsPeriod?.fromSeason ?? Math.max(0, currentSeason - 1),
      toSeason: offseasonStatsPeriod?.toSeason ?? currentSeason,
      generatedAt: offseasonStatsPeriod?.generatedAt ?? `${currentSeason}-01-01`,
      players: { ...domesticPlayers, ...internationalPlayers },
    };
  }, [section, currentSeason, internationalCareer, offseasonStatsPeriod, players]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const stored = JSON.parse(window.localStorage.getItem(pinStorageKey) || "[]");
      const snapshots = JSON.parse(window.localStorage.getItem(pinSnapshotKey) || "[]");
      const valid: NewsArticle[] = Array.isArray(snapshots) ? snapshots.filter((item) => item && typeof item.id === "string" && typeof item.title === "string" && (typeof item.publishedAt === "string" || item.id.startsWith("archive:honours:"))).slice(0, 3) : [];
      // Recover old ID-only pins before switching to independent saved copies.
      const legacyIds = Array.isArray(stored) ? stored.filter((item): item is string => typeof item === "string").slice(0, 3) : [];
      for (let index = 0; index < window.localStorage.length && legacyIds.some(id => !valid.some(a => newsArticleIdentity(a) === id)) && valid.length < 3; index += 1) {
        const key = window.localStorage.key(index);
        if (!key?.startsWith("ipl-news-article-cache-v") || !key.includes(`-${saveId || "unsaved"}-`)) continue;
        try {
          const cached = readArticleCache(window.localStorage.getItem(key));
          if (!Array.isArray(cached)) continue;
          for (const article of cached) {
            if (valid.length >= 3) break;
            if (article && typeof article.id === "string" && typeof article.title === "string" && typeof article.publishedAt === "string"
              && legacyIds.includes(newsArticleIdentity(article))
              && !valid.some((item) => newsArticleIdentity(item) === newsArticleIdentity(article))) valid.push(article);
          }
        } catch { /* A corrupt old cache must not prevent restoring other pins. */ }
      }
      setPinnedSnapshots(valid);
      setPinnedArticleIds(Array.from(new Set([...valid.map(newsArticleIdentity), ...(Array.isArray(stored) ? stored.filter((item): item is string => typeof item === "string") : [])])).slice(0, 3));
    } catch {
      setPinnedArticleIds([]);
      setPinnedSnapshots([]);
    }
    setLoadedPinKey(pinSnapshotKey);
  }, [pinStorageKey, pinSnapshotKey, saveId]);

  useEffect(() => {
    if (typeof window === "undefined" || !saveId) return;
    const prefix = `${NEWS_ARTICLE_CACHE_PREFIX}${saveId}-`;
    const activeKey = newsArticleCacheKey(saveId, currentSeason);
    const staleKeys: string[] = [];
    for (let index = 0; index < window.localStorage.length; index += 1) {
      const key = window.localStorage.key(index);
      if (key?.startsWith(prefix) && key !== activeKey) staleKeys.push(key);
    }
    staleKeys.forEach((key) => window.localStorage.removeItem(key));
  }, [currentSeason, saveId]);

  const toggleArticlePin = (article: NewsArticle) => {
    const identity = newsArticleIdentity(article);
    if (pinnedArticleIds.includes(identity)) {
      setPinnedArticleIds((current) => current.filter((item) => item !== identity));
      setPinnedSnapshots((current) => current.filter((item) => newsArticleIdentity(item) !== identity));
    } else if (pinnedArticleIds.length < 3) {
      setPinnedArticleIds((current) => [...current, identity]);
      setPinnedSnapshots((current) => [...current, article]);
    }
  };

  const userTeam = teams[userTeamId];
  const resolveCaptainName = (teamId: string | undefined) => {
    if (!teamId) return "the captain";
    const team = teams[teamId];
    const continuityCaptain = team?.captainContinuityId ? players[team.captainContinuityId] : undefined;
    if (continuityCaptain) return continuityCaptain.name;
    // A captaincy rating is not the same as the selected captain. Never
    // substitute a highly rated player from the squad and risk attributing a
    // quote to the wrong person.
    return "N/A";
  };

  // The visible retirement cohort spans the completed season and the new
  // season's retention/auction retirement intake. Never invent retirees from
  // the active player pool.
  const finalRetirees = useMemo(() => {
    const list = Array.from(new Map(
      [
        ...retirementHistory.filter((record) => record.season === currentSeason || record.season === currentSeason - 1),
        ...retirements,
      ].map((record) => [record.playerId, record]),
    ).values());

    // Sort by reputation (descending), falling back to rating
    return [...list].sort((a, b) => {
      const repA = players[a.playerId]?.reputation ?? a.rating ?? 0;
      const repB = players[b.playerId]?.reputation ?? b.rating ?? 0;
      return repB - repA;
    });
  }, [retirementHistory, retirements, currentSeason, players]);

  const getPlayerSalary = (p: Player) => {
    const sale = auction?.season === currentSeason ? [...auction.saleHistory].reverse().find(entry => entry.playerId === p.id) : undefined;
    return sale?.price ?? getPlayerSeasonHistory(p.iplHistory, String(currentSeason))?.price ?? p.basePrice ?? 200;
  };

  // Find top performers overall (needed in both articles and render shell)
  const { topScorer, topWicketTaker } = useMemo(() => {
    const scorers = Object.entries(playerStats)
      .map(([id, stats]) => ({ player: players[id], stats }))
      .filter((item) => item.player)
      .sort((a, b) => b.stats.runs - a.stats.runs);
      
    const wicketTakers = Object.entries(playerStats)
      .map(([id, stats]) => ({ player: players[id], stats }))
      .filter((item) => item.player)
      .sort((a, b) => b.stats.wickets - a.stats.wickets);
      
    return {
      topScorer: scorers[0],
      topWicketTaker: wicketTakers[0]
    };
  }, [players, playerStats]);

  // Check if all fixtures have been completed to determine if season concluded
  const isSeasonConcluded = useMemo(() => {
    if (!fixtures || fixtures.length === 0) return false;
    return fixtures.every(f => f.played);
  }, [fixtures]);

  // Calculate MVP leader
  const mvpCandidate = useMemo(() => {
    if (!playerStats || Object.keys(playerStats).length === 0) return null;
    const sorted = Object.entries(playerStats)
      .map(([id, stats]) => {
        const player = players[id];
        const s = stats as any;
        const mvpPoints = Math.round(
          (s.runs || 0) * 1 + 
          (s.wickets || 0) * 20 + 
          (s.catches || 0) * 2.5 + 
          (s.sixes || 0) * 2.5 + 
          (s.dotBalls || 0) * 1
        );
        return { player, stats: s, mvpPoints };
      })
      .filter(x => x.player)
      .sort((a, b) => b.mvpPoints - a.mvpPoints);
    return sorted[0] || null;
  }, [playerStats, players]);

  // Calculate Emerging Player candidate
  const emergingCandidate = useMemo(() => {
    if (!playerStats || Object.keys(playerStats).length === 0) return null;
    const sorted = Object.entries(playerStats)
      .map(([id, stats]) => {
        const player = players[id];
        if (!player) return null;
        const isEligible = player.age <= 25 && !player.isCapped;
        const s = stats as any;
        const mvpPoints = Math.round(
          (s.runs || 0) * 1 + 
          (s.wickets || 0) * 20 + 
          (s.catches || 0) * 2.5 + 
          (s.sixes || 0) * 2.5 + 
          (s.dotBalls || 0) * 1
        );
        return { player, stats: s, mvpPoints, isEligible };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null && x.isEligible)
      .sort((a, b) => b.mvpPoints - a.mvpPoints);
    return sorted[0] || null;
  }, [playerStats, players]);

  const preseasonAuctionDate = getSeasonDates(currentSeason).auctionDate;
  const preseasonOpener = useMemo(() => fixtures.reduce<string>((earliest, fixture) =>
    fixture.date && (!earliest || fixture.date < earliest) ? fixture.date : earliest, "")
    || getLeagueSeasonStartDate(currentSeason), [fixtures, currentSeason]);
  const preseasonStart = preseasonPublicationDates(preseasonOpener, preseasonAuctionDate, 1)[0];
  const preseasonActive = Boolean(preseasonStart && currentDate >= preseasonStart
    && currentDate <= addNewsDays(preseasonOpener, 14));
  const getPreseasonEdition = useMemo(() => cacheByOutlet(layout => {
    if (!preseasonActive) return [];
    const previousSeason = simulatedLeagueHistory.find(entry => entry.season === currentSeason - 1)
      ?? HISTORICAL_LEAGUE_HISTORY.find(entry => entry.season === currentSeason - 1);
    return buildPreseasonNews({
      season: currentSeason, day: preseasonOpener, opener: preseasonOpener, auctionDate: preseasonAuctionDate,
      userTeamId, players, teams, auction, previousTable: previousSeason?.standings,
      previousChampion: previousSeason?.championTeamId, previousRunnerUp: previousSeason?.runnerUpTeamId,
      previousAwards: previousSeason, previousPlayerStats: careerSeasonArchives.find(archive => archive.season === currentSeason - 1)?.playerStats,
      fixtures, availability: availabilityPeriods,
      injuries: activeInjuries, staff: careerStaff, trades: tradeRecords, brand: layout,
    });
  }), [preseasonActive, preseasonOpener, preseasonAuctionDate, currentSeason, simulatedLeagueHistory, userTeamId,
    players, teams, auction, careerSeasonArchives, fixtures, availabilityPeriods, activeInjuries, careerStaff, tradeRecords]);

  const matchStories = useMemo(() => {
    const stories: NewsArticle[] = [];
    // Build match news from every completed fixture, not merely whichever
    // user match happened to be latest when the News page was opened.
    const chronologicalFixtures = [...fixtures]
      .filter((fixture) => fixture.played && fixture.date && fixture.date <= currentDate)
      .sort((left, right) => String(left.date).localeCompare(String(right.date)) || left.matchNumber - right.matchNumber);
    const runningPlayerTotals = new Map<string, { runs: number; wickets: number }>();
    const matchExpiry = (_teamId: string, publishedAt: string, days: number) => newsWindowEnd(publishedAt, days);
    chronologicalFixtures.forEach((fixture) => {
      const publishedAt = String(fixture.date);
      const teamA = teams[fixture.teamA];
      const teamB = teams[fixture.teamB];
      const winner = fixture.winner ? teams[fixture.winner] : null;
      const loserId = fixture.winner === fixture.teamA ? fixture.teamB : fixture.teamA;
      const loser = teams[loserId];
      const scoreA = fixture.scoreA;
      const scoreB = fixture.scoreB;
      const runMargin = scoreA && scoreB ? Math.abs(scoreA.runs - scoreB.runs) : Number.POSITIVE_INFINITY;
      const winnerWickets = fixture.winner === fixture.teamA ? scoreA?.wickets : scoreB?.wickets;
      const wicketMargin = typeof winnerWickets === "number" ? 10 - winnerWickets : Number.POSITIVE_INFINITY;
      const stageLabel = String(fixture.stage || "").replaceAll("_", " ");
      const isUserMatch = fixture.teamA === userTeamId || fixture.teamB === userTeamId;
      const isNewsworthyLeagueMatch = Boolean(fixture.stage) || runMargin <= 10 || wicketMargin <= 2;
      const resultPhrase = fixture.winner
        ? `${winner?.name ?? fixture.winner} defeated ${loser?.name || loserId}`
        : `${teamA?.name || fixture.teamA} and ${teamB?.name || fixture.teamB} could not be separated`;
      const scoreLine = scoreA && scoreB
        ? `${teamA?.shortName || fixture.teamA} ${scoreA.runs}/${scoreA.wickets} · ${teamB?.shortName || fixture.teamB} ${scoreB.runs}/${scoreB.wickets}.`
        : "Full innings totals are unavailable.";
      const reportContext = { simulation: fixture.simulation, fixture, matchNumber: fixture.matchNumber, stage: stageLabel,
        result: fixture.archivedResultText || resultPhrase, scoreLine, teams };
      if (isUserMatch || isNewsworthyLeagueMatch) {
        const focusTeamId = isUserMatch ? userTeamId : fixture.winner || fixture.teamA;
        const article: NewsArticle = {
          id: `match-report:${currentSeason}:${fixture.id}`,
          ...buildFixtureReport(reportContext, fixture.winner),
          photo: fixture.simulation && matchPhotoEvents(fixture.simulation, players, fixture.teamA, fixture.teamB).get("award"),
          category: isUserMatch ? "user_team" : "tournament_league",
          tag: stageLabel || "Match Report",
          timestamp: formatNewsDates(publishedAt),
          publishedAt,
          publicationOrder: fixture.matchNumber,
          expiresAt: matchExpiry(focusTeamId, publishedAt, 4),
          teamId: focusTeamId,
          associatedEntityIds: { teamId: focusTeamId },
          author: "IPL Match Desk",
          readTime: "2 min read",
          isBreaking: Boolean(fixture.stage),
          priority: fixture.stage ? 85 : isNewsworthyLeagueMatch ? 65 : 30,
        };
        stories.push(article);
      }

      const battingRows = [
        ...(fixture.simulation?.innings.find(innings => innings.battingTeamId === fixture.teamA)?.batting ?? fixture.scorecard?.inningsA?.batting ?? []).map(row => ({ ...row, teamId: fixture.teamA })),
        ...(fixture.simulation?.innings.find(innings => innings.battingTeamId === fixture.teamB)?.batting ?? fixture.scorecard?.inningsB?.batting ?? []).map(row => ({ ...row, teamId: fixture.teamB })),
      ];
      const bowlingRows = [
        ...(fixture.simulation?.innings.find(innings => innings.battingTeamId === fixture.teamA)?.bowling ?? fixture.scorecard?.inningsA?.bowling ?? []).map(row => ({ ...row, teamId: fixture.teamB })),
        ...(fixture.simulation?.innings.find(innings => innings.battingTeamId === fixture.teamB)?.bowling ?? fixture.scorecard?.inningsB?.bowling ?? []).map(row => ({ ...row, teamId: fixture.teamA })),
      ];
      const performanceByPlayer = new Map<string, { playerId: string; teamId: string; runs: number; balls: number; wickets: number; conceded: number; score: number }>();
      battingRows.forEach((row: any) => {
        if (!row.id) return;
        const entry = performanceByPlayer.get(row.id) || { playerId: row.id, teamId: row.teamId, runs: 0, balls: 0, wickets: 0, conceded: 0, score: 0 };
        entry.runs += row.runs || 0;
        entry.balls += row.balls || 0;
        performanceByPlayer.set(row.id, entry);
      });
      bowlingRows.forEach((row: any) => {
        if (!row.id) return;
        const entry = performanceByPlayer.get(row.id) || { playerId: row.id, teamId: row.teamId, runs: 0, balls: 0, wickets: 0, conceded: 0, score: 0 };
        entry.wickets += row.wickets || 0;
        entry.conceded += row.runsConceded || 0;
        performanceByPlayer.set(row.id, entry);
      });
      const exceptional = Array.from(performanceByPlayer.values())
        .map((entry) => ({ ...entry, score: entry.runs + entry.wickets * 28 }))
        .filter((entry) => entry.runs >= 100 || entry.wickets >= 5 || (entry.runs >= 50 && entry.wickets >= 3))
        .sort((left, right) => right.score - left.score || left.playerId.localeCompare(right.playerId))
        .slice(0, 3);
      exceptional.forEach((entry, rank) => {
        const player = players[entry.playerId];
        if (!player) return;
        const article: NewsArticle = {
          id: `match-performance:${currentSeason}:${fixture.id}:${entry.playerId}`,
          ...buildPerformanceReport(reportContext, player.name, entry, fixture.winner === entry.teamId),
          category: entry.teamId === userTeamId ? "user_team" : "player_news",
          tag: rank === 0 ? "Performance of the Match" : "Match Performance",
          timestamp: formatNewsDates(publishedAt), publishedAt,
          expiresAt: matchExpiry(entry.teamId, publishedAt, 7),
          photo: { playerId: entry.playerId, teamId: entry.teamId, homeId: fixture.teamA,
            opponentId: fixture.teamA === entry.teamId ? fixture.teamB : fixture.teamA,
            kind: entry.wickets >= 5 || (entry.runs < 100 && entry.wickets * 28 > entry.runs) ? "bowling" : "batting",
            runs: entry.runs, wickets: entry.wickets },
          playerId: entry.playerId, associatedEntityIds: { playerId: entry.playerId },
          author: "IPL Performance Desk", readTime: "2 min read", isBreaking: rank === 0,
        };
        stories.push(article);
      });

      const crossedMilestones: Array<{ playerId: string; teamId: string; label: string; value: number; score: number }> = [];
      performanceByPlayer.forEach((entry) => {
        const prior = runningPlayerTotals.get(entry.playerId) || { runs: 0, wickets: 0 };
        const next = { runs: prior.runs + entry.runs, wickets: prior.wickets + entry.wickets };
        if (prior.runs < 500 && next.runs >= 500) crossedMilestones.push({ playerId: entry.playerId, teamId: entry.teamId, label: "500 season runs", value: next.runs, score: 500 });
        if (prior.wickets < 20 && next.wickets >= 20) crossedMilestones.push({ playerId: entry.playerId, teamId: entry.teamId, label: "20 season wickets", value: next.wickets, score: 600 });
        runningPlayerTotals.set(entry.playerId, next);
      });
      crossedMilestones.sort((left, right) => right.score - left.score || left.playerId.localeCompare(right.playerId)).slice(0, 2).forEach((milestone) => {
        const player = players[milestone.playerId];
        if (!player) return;
        const article: NewsArticle = {
          id: `season-milestone:${currentSeason}:${fixture.id}:${milestone.playerId}:${milestone.label}`,
          title: `${player.name} reaches ${milestone.label}`,
          subheading: `${teams[milestone.teamId]?.name ?? milestone.teamId} faced ${teams[milestone.teamId === fixture.teamA ? fixture.teamB : fixture.teamA]?.name ?? (milestone.teamId === fixture.teamA ? fixture.teamB : fixture.teamA)} as ${player.name} took their season tally to ${milestone.value} ${milestone.label.endsWith("wickets") ? "wickets" : "runs"}.`,
          content: `${player.name} has reached ${milestone.label}, with the achievement recorded at ${milestone.value} after the latest completed match.`,
          category: milestone.teamId === userTeamId ? "user_team" : "player_news",
          tag: "Season Milestone", timestamp: formatNewsDates(publishedAt), publishedAt,
          expiresAt: matchExpiry(milestone.teamId, publishedAt, 10),
          photo: { playerId: milestone.playerId, teamId: milestone.teamId, homeId: fixture.teamA,
            kind: milestone.label.endsWith("wickets") ? "bowling" : "batting" },
          playerId: milestone.playerId, associatedEntityIds: { playerId: milestone.playerId },
          author: "IPL Statistics Desk", readTime: "2 min read", isBreaking: true,
        };
        stories.push(article);
      });
    });
    return stories;
  }, [fixtures, currentDate, currentSeason, players, teams, userTeamId]);

  const getEdition = useMemo(() => cacheByOutlet(layout => {
    const userTeamName = userTeam?.name || "User Team";
    const userTeamShort = userTeam?.shortName || "USER";

    const dates = getSeasonDates(currentSeason);
    const auctionDateKey = dates.auctionDate;
    const seasonStartDateKey = getLeagueSeasonStartDate(currentSeason);

    const getDaysBeforeDate = (dateKey: string, days: number): string => {
      if (!dateKey) return "";
      const parts = dateKey.split("-");
      const d = new Date(parseInt(parts[0]), parseInt(parts[1]) - 1, parseInt(parts[2]) - days);
      const pad = (n: number) => String(n).padStart(2, "0");
      return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    };
    const disappearLimitDateKey = getDaysBeforeDate(seasonStartDateKey, 7); // 7 days before season starts
    const fixtureAnnouncementDateKey = getDaysBeforeDate(seasonStartDateKey, 21);

    const formatDate = (dateKey: string) => {
      return formatNewsDates(dateKey || `${currentSeason}-04-03`);
    };

    const formattedCurrentDate = formatDate(currentDate);
    const formattedPostAuctionDate = (() => {
      if (!auctionDateKey) return formatNewsDates(`${currentSeason - 1}-12-16`);
      const parts = auctionDateKey.split("-");
      const d = new Date(parseInt(parts[0]), parseInt(parts[1]) - 1, parseInt(parts[2]) + 1);
      return formatLongDisplayDate(d);
    })();

    const getPlayerMatches = (playerId: string) => {
      return fixtures.filter(f => f.played && (
        (f.scorecard?.inningsA?.batting || []).some((b: any) => b.id === playerId) ||
        (f.scorecard?.inningsA?.bowling || []).some((b: any) => b.id === playerId) ||
        (f.scorecard?.inningsB?.batting || []).some((b: any) => b.id === playerId) ||
        (f.scorecard?.inningsB?.bowling || []).some((b: any) => b.id === playerId)
      )).length;
    };

    const getPlayerInnings = (playerId: string) => {
      return fixtures.filter(f => f.played && (
        (f.scorecard?.inningsA?.batting || []).some((b: any) => b.id === playerId) ||
        (f.scorecard?.inningsB?.batting || []).some((b: any) => b.id === playerId)
      )).length;
    };

    // The valuation audit must follow a player who has actually entered the XI;
    // an unsampled marquee signing should not receive a performance verdict.
    const recordedBuys = getRecordedAuctionBuys(auction, currentSeason, players);
    const saleByPlayer = new Map(recordedBuys.map(({ player, sale }) => [player.id, sale]));
    const valuationTopBuy = recordedBuys[0]?.player;
    const valuationTopBuyAppearances = valuationTopBuy ? getPlayerMatches(valuationTopBuy.id) : 0;
    const valuationTopBuyMeaningfulGames = valuationTopBuy
      ? fixtures.filter((fixture) => {
        if (!fixture.played) return false;
        const battingEntry = [...(fixture.scorecard?.inningsA?.batting || []), ...(fixture.scorecard?.inningsB?.batting || [])]
          .find((entry) => entry.id === valuationTopBuy.id);
        const bowlingEntry = [...(fixture.scorecard?.inningsA?.bowling || []), ...(fixture.scorecard?.inningsB?.bowling || [])]
          .find((entry) => entry.id === valuationTopBuy.id);
        return Boolean((battingEntry?.balls || 0) > 0 || (bowlingEntry?.overs || 0) > 0 || (bowlingEntry?.wickets || 0) > 0);
      }).length
      : 0;
    
    // Calculate season completion metrics to control article frequency
    const playedFixtures = (fixtures || []).filter((f) => f.played);
    const totalFixturesCount = (fixtures || []).length;
    const completedPercent = totalFixturesCount > 0 ? (playedFixtures.length / totalFixturesCount) * 100 : 0;
    
    // Find user team's recent matches
    const userFixtures = (fixtures || [])
      .filter((f) => f.played && (f.teamA === userTeamId || f.teamB === userTeamId))
      .sort((a, b) => b.matchNumber - a.matchNumber);
      
    const lastMatch = userFixtures[0];
    
    // Retired players are removed from `players`; retain a lightweight record
    // snapshot so their announcement can be generated immediately.
    const retiredPlayerCandidates = finalRetirees.map((record) => {
      const snapshot = retiredPlayerSnapshots[record.playerId];
      return {
        record,
        player: players[record.playerId] || ({
        id: record.playerId,
        name: record.name,
        age: record.age,
        role: record.role,
        nationality: record.nationality,
        currentBatting: snapshot?.currentBatting ?? record.rating,
        currentBowling: snapshot?.currentBowling ?? record.rating,
        potentialBatting: snapshot?.potentialBatting ?? snapshot?.currentBatting ?? record.rating,
        potentialBowling: snapshot?.potentialBowling ?? snapshot?.currentBowling ?? record.rating,
        isOpener: snapshot?.isOpener ?? record.role === "Batsman",
        hasBattedAt3: snapshot?.hasBattedAt3 ?? record.role === "Batsman",
        hasBattedAt4: snapshot?.hasBattedAt4 ?? record.role === "All-Rounder",
        hasBattedAt5: snapshot?.hasBattedAt5 ?? record.role === "All-Rounder",
        hasBattedAt6: snapshot?.hasBattedAt6 ?? record.role === "All-Rounder",
        hasBattedAt7: snapshot?.hasBattedAt7 ?? record.role === "All-Rounder",
        isFinisher: snapshot?.isFinisher ?? record.role === "All-Rounder",
        isWicketkeeper: snapshot?.isWicketkeeper ?? record.role === "WK-Batsman",
        iplHistory: snapshot?.iplHistory || [],
        iplStats: snapshot?.iplStats || { matches: 0, runs: 0, wickets: 0 },
        careerStats: snapshot?.careerStats,
        } as unknown as Player),
      };
    });

    const careerSeasonCount = (player: Player | null | undefined) => {
      const history = player?.iplHistory || [];
      const careerMatches = Math.max(0, player?.iplStats?.matches || 0);
      if (careerMatches === 0) return 0;
      // Initial database histories contain one row for every IPL year, using
      // UNSOLD as a placeholder. Only a real franchise entry can represent a
      // career season; once season stats exist, it must also contain a match.
      const validSeasons = history
        .filter((entry) => entry.teamId && entry.teamId !== "UNSOLD"
          && (!entry.seasonStats || entry.seasonStats.matches > 0))
        .map((entry) => Number(entry.season))
        .filter((season) => Number.isInteger(season) && season >= 2008 && season <= currentSeason);
      return Math.min(careerMatches, new Set(validSeasons).size);
    };

    const primaryCareerTeamId = (player: Player | null | undefined): string | undefined => {
      const seasonsByTeam = new Map<string, Set<string>>();
      (player?.iplHistory || []).forEach((entry) => {
        if (!entry.teamId || entry.teamId === "UNSOLD") return;
        if (entry.seasonStats && entry.seasonStats.matches <= 0) return;
        const seasons = seasonsByTeam.get(entry.teamId) || new Set<string>();
        seasons.add(String(entry.season));
        seasonsByTeam.set(entry.teamId, seasons);
      });
      // History is stored newest-first, so insertion order also provides the
      // required most-recent-team tie-breaker.
      return Array.from(seasonsByTeam.entries())
        .sort((left, right) => right[1].size - left[1].size)[0]?.[0];
    };

    const primaryCareerTeamShort = (player: Player | null | undefined): string => {
      const teamId = primaryCareerTeamId(player);
      return (teamId && (teams[teamId]?.shortName || LEAGUE_HISTORY_TEAMS[teamId]?.shortName || teamId)) || "IPL";
    };

    const retirementBand = (record: CareerRetirementRecord) => {
      const candidate = retiredPlayerCandidates.find(({ record: item }) => item.playerId === record.playerId)?.player;
      const seasons = careerSeasonCount(candidate);
      const matches = candidate?.iplStats?.matches || 0;
      const runs = candidate?.iplStats?.runs || 0;
      const wickets = candidate?.iplStats?.wickets || 0;
      if (record.age < 30) return "young";
      if (record.age <= 33) return "ok";
      if (record.age <= 35) return "good";
      if (seasons >= 10 && matches >= 150 && (runs >= 4000 || wickets >= 150)) return "legend";
      return "vet_normal";
    };

    const findRetiree = (band: string, roleCheck: (p: Player) => boolean) =>
      retiredPlayerCandidates.find(({ player, record }) => retirementBand(record) === band && roleCheck(player))?.player;
    const findYoungRetiree = (roleCheck: (p: Player) => boolean) => findRetiree("young", roleCheck);

    /* const findOkRetireeLegacy = (roleCheck: (p: Player) => boolean) => {
      return retiredPlayerCandidates.find(({ player, record }) => {
        if (!roleCheck(player)) return false;
        if (!players[record.playerId]) return player.age >= 30 && player.age <= 33;
        const p = player;
        const seasons = p.iplHistory?.length || 0;
        const matches = p.iplStats?.matches || 0;
        const runs = p.iplStats?.runs || 0;
        const wickets = p.iplStats?.wickets || 0;
        return p.age >= 30 && p.age <= 33 && seasons >= 5 && seasons <= 7 && matches >= 40 && matches < 100 && runs >= 750 && runs < 2000 && wickets < 90 && roleCheck(p);
      })?.player;
    }; */
    const findOkRetiree = (roleCheck: (p: Player) => boolean) => findRetiree("ok", roleCheck);

    /* const findGoodRetireeLegacy = (roleCheck: (p: Player) => boolean) => {
      return retiredPlayerCandidates.find(({ player, record }) => {
        if (!roleCheck(player)) return false;
        if (!players[record.playerId]) return player.age >= 34 && player.age <= 35;
        const p = player;
        const seasons = p.iplHistory?.length || 0;
        const matches = p.iplStats?.matches || 0;
        const runs = p.iplStats?.runs || 0;
        const wickets = p.iplStats?.wickets || 0;
        return p.age >= 34 && p.age <= 35 && seasons >= 8 && seasons <= 10 && matches >= 100 && matches <= 149 && runs >= 2000 && runs < 4000 && roleCheck(p);
      })?.player;
    }; */
    const findGoodRetiree = (roleCheck: (p: Player) => boolean) => findRetiree("good", roleCheck);

    /* const findNormalVetRetireeLegacy = (roleCheck: (p: Player) => boolean) => {
      return retiredPlayerCandidates.find(({ player, record }) => {
        if (!roleCheck(player)) return false;
        if (!players[record.playerId]) return player.age >= 35 && player.age < 40;
        const p = player;
        const seasons = p.iplHistory?.length || 0;
        const matches = p.iplStats?.matches || 0;
        const runs = p.iplStats?.runs || 0;
        const wickets = p.iplStats?.wickets || 0;
        return p.age >= 35 && seasons >= 8 && matches >= 100 && matches < 150 && runs >= 2000 && runs < 4000 && wickets < 150 && roleCheck(p);
      })?.player;
    }; */
    const findNormalVetRetiree = (roleCheck: (p: Player) => boolean) => findRetiree("vet_normal", roleCheck);

    /* const findLegendRetireeLegacy = (roleCheck: (p: Player) => boolean) => {
      return retiredPlayerCandidates.find(({ player, record }) => {
        if (!roleCheck(player)) return false;
        if (!players[record.playerId]) return player.age >= 40;
        const p = player;
        const seasons = p.iplHistory?.length || 0;
        const matches = p.iplStats?.matches || 0;
        const runs = p.iplStats?.runs || 0;
        const wickets = p.iplStats?.wickets || 0;
        return p.age >= 35 && seasons >= 10 && matches >= 150 && (runs >= 4000 || wickets >= 150) && roleCheck(p);
      })?.player;
    }; */
    const findLegendRetiree = (roleCheck: (p: Player) => boolean) => findRetiree("legend", roleCheck);

    // Pre-calculate if the last user match was a thrilling win
    let isLastMatchThrillingWin = false;
    if (lastMatch && lastMatch.winner === userTeamId && lastMatch.scoreA && lastMatch.scoreB) {
      const sim = lastMatch.simulation;
      const isWinnerA = lastMatch.winner === lastMatch.teamA;
      let wonByRuns = false;
      let marginVal = 0;
      if (lastMatch.winner === sim?.battingFirstTeamId) {
        wonByRuns = true;
        marginVal = Math.abs(lastMatch.scoreA.runs - lastMatch.scoreB.runs);
      } else {
        marginVal = 10 - (isWinnerA ? lastMatch.scoreA.wickets : lastMatch.scoreB.wickets); // wickets remaining
      }
      
      isLastMatchThrillingWin = (wonByRuns && marginVal <= 15) || (!wonByRuns && marginVal <= 3);
    }

    // Pre-calculate if the last user match was a heavy defeat
    let isLastMatchHeavyDefeat = false;
    if (lastMatch && lastMatch.winner !== userTeamId && lastMatch.scoreA && lastMatch.scoreB) {
      const sim = lastMatch.simulation;
      if (lastMatch.winner === sim?.battingFirstTeamId) {
        const marginVal = Math.abs(lastMatch.scoreA.runs - lastMatch.scoreB.runs);
        isLastMatchHeavyDefeat = marginVal >= 50;
      } else {
        const oppWicketsLost = lastMatch.winner === lastMatch.teamA ? lastMatch.scoreA.wickets : lastMatch.scoreB.wickets;
        const wicketsRemaining = 10 - oppWicketsLost;
        isLastMatchHeavyDefeat = wicketsRemaining >= 7;
      }
    }

    // Pre-calculate if the last user match was a heartbreak loss
    let isLastMatchHeartbreakLoss = false;
    if (lastMatch && lastMatch.winner !== userTeamId && lastMatch.scoreA && lastMatch.scoreB) {
      const sim = lastMatch.simulation;
      const isWinnerA = lastMatch.winner === lastMatch.teamA;
      let wonByRuns = false;
      let marginVal = 0;
      if (lastMatch.winner === sim?.battingFirstTeamId) {
        wonByRuns = true;
        marginVal = Math.abs(lastMatch.scoreA.runs - lastMatch.scoreB.runs);
      } else {
        marginVal = 10 - (isWinnerA ? lastMatch.scoreA.wickets : lastMatch.scoreB.wickets); // wickets remaining
      }
      
      const chasingInningsIndex = lastMatch.winner === sim?.innings[0]?.battingTeamId ? 1 : 0;
      const chasingLegalBalls = sim?.innings[chasingInningsIndex]?.legalBalls || 0;
      
      // A heartbreak article is reserved for genuinely close finishes. A chase
      // completed with seven or more wickets in hand is a heavy defeat, even if
      // it happened late in the innings.
      isLastMatchHeartbreakLoss = !isLastMatchHeavyDefeat && (
        (wonByRuns && marginVal <= 15)
        || (!wonByRuns && marginVal <= 3 && chasingLegalBalls >= 108)
      );
    }

    // Calculate active winning streaks for all franchises
    const teamWinsStreaks: Record<string, number> = {};
    Object.keys(teams).forEach(id => {
      teamWinsStreaks[id] = 0;
    });
    const playedFixturesChronological = [...(fixtures || [])]
      .filter(f => f.played)
      .sort((a, b) => a.matchNumber - b.matchNumber);
    playedFixturesChronological.forEach(f => {
      if (!f.winner) return;
      const loser = f.winner === f.teamA ? f.teamB : f.teamA;
      teamWinsStreaks[f.winner] += 1;
      teamWinsStreaks[loser] = 0;
    });

    const surgingTeamEntry = Object.entries(teamWinsStreaks)
      .filter(([_, wins]) => wins >= 3)
      .sort((a, b) => b[1] - a[1])[0];
    const surgingTeamId = surgingTeamEntry ? surgingTeamEntry[0] : null;
    const surgingTeamWins = surgingTeamEntry ? surgingTeamEntry[1] : 0;

    // Calculate active losing streaks for all franchises
    const teamLossesStreaks: Record<string, number> = {};
    Object.keys(teams).forEach(id => {
      teamLossesStreaks[id] = 0;
    });
    playedFixturesChronological.forEach(f => {
      if (!f.winner) return;
      const loser = f.winner === f.teamA ? f.teamB : f.teamA;
      teamLossesStreaks[loser] += 1;
      teamLossesStreaks[f.winner] = 0;
    });

    const strugglingTeamEntry = Object.entries(teamLossesStreaks)
      .filter(([_, losses]) => losses >= 3)
      .sort((a, b) => b[1] - a[1])[0];
    const strugglingTeamId = strugglingTeamEntry ? strugglingTeamEntry[0] : null;
    const strugglingTeamLosses = strugglingTeamEntry ? strugglingTeamEntry[1] : 0;

    // Post-Auction Retention calculations
    let indianOnlyRetainedTeam: Team | null = null;
    let youngsterRetainedTeam: Team | null = null;
    let youngsterRetainedPlayer: Player | null = null;
    let strongestRetainedTeam: Team | null = null;
    let strongestRetainedRating: number = 0;

    Object.values(teams).forEach(t => {
      const retainedList = (t.retainedPlayers || []).map(id => players[id]).filter((p): p is Player => p !== undefined && p.isRetained);
      if (retainedList.length > 0) {
        // Indian-only
        const allIndians = retainedList.every(p => p.nationality === "Indian");
        if (allIndians && !indianOnlyRetainedTeam) {
          indianOnlyRetainedTeam = t;
        }

        // Youngster
        const youngster = retainedList.find(p => p.age < 23 && Math.max(p.potentialBatting, p.potentialBowling) > 85);
        if (youngster && !youngsterRetainedTeam) {
          youngsterRetainedTeam = t;
          youngsterRetainedPlayer = youngster;
        }

        // Strongest Core
        if (retainedList.length >= 3) {
          const avgRating = retainedList.reduce((acc, p) => acc + Math.max(p.currentBatting, p.currentBowling), 0) / retainedList.length;
          if (avgRating > strongestRetainedRating) {
            strongestRetainedRating = avgRating;
            strongestRetainedTeam = t;
          }
        }
      }
    });

    // Top 3 Buys calculations and paragraph construction
    const nonRetainedPurchased = recordedBuys.map(({ player }) => player);
    const top3Buys = nonRetainedPurchased.slice(0, 3);

    // User Team Roster Analysis
    const userSquad = (teams[userTeamId]?.squad || []).map(id => players[id]).filter((p): p is Player => p !== undefined);
    
    let userSquadOverviewCricinfo = "";
    let userSquadOverviewCricbuzz = "";
    let userSquadOverviewNewsletter = "";

    if (userSquad.length > 0) {
      // 1. Core indicators
      const highestRated = [...userSquad].sort((a, b) => Math.max(b.currentBatting, b.currentBowling) - Math.max(a.currentBatting, a.currentBowling))[0];
      const highestExp = [...userSquad].sort((a, b) => (b.iplStats?.matches || 0) - (a.iplStats?.matches || 0))[0];
      const highestPot = userSquad.filter(p => p.age < 24).sort((a, b) => Math.max(b.potentialBatting, b.potentialBowling) - Math.max(a.potentialBatting, a.potentialBowling))[0] || highestRated;

      // 2. Department averages based on top starting players
      const openers = [...userSquad].filter(p => p.isOpener || p.hasBattedAt3).sort((a, b) => Math.max(b.currentBatting, b.currentBowling) - Math.max(a.currentBatting, a.currentBowling));
      const middleOrder = [...userSquad].filter(p => p.isCoreBatter || (!p.isOpener && !p.isFinisher && p.role === "Batsman")).sort((a, b) => Math.max(b.currentBatting, b.currentBowling) - Math.max(a.currentBatting, a.currentBowling));
      const pacers = [...userSquad].filter(p => p.role === "Pace Bowler").sort((a, b) => Math.max(b.currentBatting, b.currentBowling) - Math.max(a.currentBatting, a.currentBowling));
      const spinners = [...userSquad].filter(p => p.role === "Spin Bowler").sort((a, b) => Math.max(b.currentBatting, b.currentBowling) - Math.max(a.currentBatting, a.currentBowling));
      const finishers = [...userSquad].filter(p => p.isFinisher || (p.role === "All-Rounder" && p.currentBatting > 75)).sort((a, b) => Math.max(b.currentBatting, b.currentBowling) - Math.max(a.currentBatting, a.currentBowling));

      const getTopAvgRating = (list: Player[], limit: number) => {
        if (list.length === 0) return { avg: 0, players: [] as Player[] };
        const subList = list.slice(0, limit);
        const avg = subList.reduce((acc, p) => acc + Math.max(p.currentBatting, p.currentBowling), 0) / subList.length;
        return { avg, players: subList };
      };

      const openersScore = getTopAvgRating(openers, 2);
      const middleScore = getTopAvgRating(middleOrder, 3);
      const pacersScore = getTopAvgRating(pacers, 3);
      const spinnersScore = getTopAvgRating(spinners, 2);
      const finishersScore = getTopAvgRating(finishers, 2);

      const deptScores = [
        { name: "Top-Order Batting", score: openersScore, desc: "opening partnership and top-order strategy" },
        { name: "Middle-Order Anchor", score: middleScore, desc: "crucial middle-overs batting stability" },
        { name: "Pace Bowling Attack", score: pacersScore, desc: "seam attack and death-overs department" },
        { name: "Spin Bowling Control", score: spinnersScore, desc: "spin attack and middle-overs choke department" },
        { name: "Lower-Order Finishers", score: finishersScore, desc: "finishing depth and lower-order execution" },
      ].filter(d => d.score.avg > 0);

      // Sort departments to find strongest and weakest
      const sortedDepts = [...deptScores].sort((a, b) => b.score.avg - a.score.avg);
      const strongestDept = sortedDepts[0] || { name: "Squad Depth", score: { avg: 80, players: [] as Player[] }, desc: "overall depth" };
      const weakestDept = sortedDepts[sortedDepts.length - 1] || { name: "Squad Reserves", score: { avg: 75, players: [] as Player[] }, desc: "bench strength" };

      const strongestPlayersNames = strongestDept.score.players.map(p => p.name).join(", ");
      const weakestPlayersNames = weakestDept.score.players.map(p => p.name).join(", ");

      const teamName = teams[userTeamId]?.name || "the franchise";
      const teamShort = teams[userTeamId]?.shortName || "the team";

      // 3. Format detailed strings
      userSquadOverviewCricinfo = `An analytical dive into the post-auction assembly of ${teamName} reveals a highly ambitious squad construct, though one that carries clear tactical disparities between its departments.\n\nFirst-class analysts point to the ${strongestDept.name} as the definitive crowning jewel of this roster, sporting a superb average rating of ${strongestDept.score.avg.toFixed(1)} among its starting options. Driven by elite performers like ${strongestPlayersNames}, this segment represents a top-tier asset. Opposing captains will find it incredibly difficult to disrupt this department's tactical execution, making it the primary win-condition for ${teamShort} during the tournament.\n\nConversely, the ${weakestDept.name} has emerged as a glaring tactical vulnerability, registering a modest starting average rating of ${weakestDept.score.avg.toFixed(1)}. Spearheaded by ${weakestPlayersNames || "backup resources"}, this group lacks the raw penetration and high-end depth needed to reliably match up against top-tier opposition. Opponents will undoubtedly target this specific aspect of ${teamShort}'s game, placing immense pressure on the captain to mask this weakness through smart field configurations and matchups.\n\nMarquee Core Breakdown:\n*   The Experience Anchor: ${highestExp.name} brings an invaluable veteran presence to the locker room, boasting ${highestExp.iplStats?.matches || 0} career matches. His leadership will be paramount in guiding the squad through high-pressure situations.\n*   The Rating Leader: ${highestRated.name} stands tall as the team's premium asset, carrying a supreme current rating of ${Math.max(highestRated.currentBatting, highestRated.currentBowling)}. His individual consistency will shape the team's playoff credentials.\n*   The Next-Gen Blueprint: Under-24 sensation ${highestPot.name} (Potential: ${Math.max(highestPot.potentialBatting, highestPot.potentialBowling)}) provides a major high-upside prospect. His growth curve throughout the season could elevate this team's ceiling from competitive outsiders to legitimate championship contenders.\n\nUltimately, ${teamShort} possesses the superstar power required to beat any opponent on their day, but navigating the long season will require their coaching staff to protect their vulnerable ${weakestDept.desc} while maximizing the impact of their premium starting assets.`;

      userSquadOverviewCricbuzz = `How does ${teamShort}'s brand-new roster look after a chaotic auction? We've got you covered with a complete tactical recon!\n\nLet's start with the good news: the biggest strength of this roster is undoubtedly their ${strongestDept.name}! Led by the explosive class of ${strongestPlayersNames}, this starting unit averages a stellar ${strongestDept.score.avg.toFixed(1)} rating. Expect this department to dominate and give opposing teams some serious nightmares.\n\nBut it's not all smooth sailing. The major worry is the ${weakestDept.name}, which is currently averaging a modest ${weakestDept.score.avg.toFixed(1)} among starting options. With ${weakestPlayersNames || "limited starting depth"} carrying the weight, this unit will need to exceed expectations to avoid becoming a massive target for opposition gameplans. The coaching staff has their work cut out for them to plug this leak!\n\nKey Roster Pillars:\n*   🌟 The Superstar: ${highestRated.name} is the highest-rated player at ${Math.max(highestRated.currentBatting, highestRated.currentBowling)} current rating. He is the heartbeat of this team.\n*   🧠 The Veteran: ${highestExp.name} brings the wisdom of ${highestExp.iplStats?.matches || 0} tournament appearances. His experience under the pump is worth its weight in gold.\n*   🚀 The Wonderkid: ${highestPot.name} is the designated youth star of this campaign (Potential: ${Math.max(highestPot.potentialBatting, highestPot.potentialBowling)}). Keep a close eye on his development!\n\nIf the management can manage their weaknesses and let their superstars run riot, ${teamShort} could easily be booking a ticket to the playoffs. Buckle up, fans!`;

      userSquadOverviewNewsletter = `AUCTION DEBRIEF FOR ${teamShort}! 📝\n\nThe hammer has fallen, training camps are starting, and we have graded your squad's new-look roster! Here is the tactical breakdown:\n\n🔥 Biggest Strength: ${strongestDept.name}\n*   Starting Avg: ${strongestDept.score.avg.toFixed(1)}\n*   Key Starters: ${strongestPlayersNames}\n*   Verdict: This department is loaded with championship-quality weapons. It will be the team's engine room all season long!\n\n⚠️ Vulnerable Department: ${weakestDept.name}\n*   Starting Avg: ${weakestDept.score.avg.toFixed(1)}\n*   Key Starters: ${weakestPlayersNames || "Reserves"}\n*   Verdict: Lacks elite depth. Opponents will try to attack this area, so the captain must deploy clever defensive plans to prevent a collapse!\n\n💎 Marquee Pillars:\n*   👑 Squad Leader: ${highestRated.name} (Rating: ${Math.max(highestRated.currentBatting, highestRated.currentBowling)})\n*   📊 Veteran General: ${highestExp.name} (${highestExp.iplStats?.matches || 0} Matches)\n*   ⚡ Future Superstar: ${highestPot.name} (Potential: ${Math.max(highestPot.potentialBatting, highestPot.potentialBowling)})\n\nGrade: Solid, but success hinges on squad balance. Drop a comment with your predicted starting XI! 👇`;
    }

    const getPartnershipFitText = (p: Player) => {
      if (!p.currentTeamId) return "";
      const teamObj = teams[p.currentTeamId];
      if (!teamObj) return "";
      const teamSquad = (teamObj.squad || []).filter(id => id !== p.id).map(id => players[id]).filter((x): x is Player => x !== undefined);
      const isGoodPartner = (x: Player) => Math.max(x.currentBatting, x.currentBowling) >= 82;
      
      // Separate batters into specific roles: Opener, Finisher, and Core/Middle-Order
      const isOpenerRole = (player: Player) => Boolean(player.isOpener || player.hasBattedAt3);
      const isFinisherRole = (player: Player) => Boolean(player.isFinisher);
      const isCoreBatterRole = (player: Player) => Boolean(player.isCoreBatter || (!player.isOpener && !player.isFinisher && player.role === "Batsman"));

      if (isOpenerRole(p)) {
        const otherOpener = teamSquad.find(x => isOpenerRole(x) && isGoodPartner(x));
        if (otherOpener) {
          return `He is set to form a destructive opening partnership alongside ${otherOpener.name}, giving opposing bowlers plenty of headaches early on.`;
        } else {
          return `He will be expected to anchor the top order and establish early powerplay dominance as the team's primary anchor.`;
        }
      } else if (isFinisherRole(p)) {
        const otherFinisher = teamSquad.find(x => isFinisherRole(x) && isGoodPartner(x));
        if (otherFinisher) {
          return `He joins forces with ${otherFinisher.name} to form a lethal lower-order finishing pair, providing explosive acceleration at the death.`;
        } else {
          return `His explosive power will be heavily relied upon to close out tight matches and anchor the death-overs acceleration.`;
        }
      } else if (isCoreBatterRole(p)) {
        const otherCore = teamSquad.find(x => isCoreBatterRole(x) && isGoodPartner(x));
        if (otherCore) {
          return `He is set to stabilize the middle order alongside ${otherCore.name}, anchoring the team during the crucial middle overs.`;
        } else {
          return `He will take up the key responsibility of stabilizing the middle order and anchoring the innings under pressure.`;
        }
      } else if (p.role === "Spin Bowler") {
        const otherSpinner = teamSquad.find(x => x.role === "Spin Bowler" && isGoodPartner(x));
        if (otherSpinner) {
          return `His spin capabilities will pair excellently with ${otherSpinner.name} to choke the run rate and create tandem pressure in the middle overs.`;
        } else {
          return `As the premier spin option, he will carry the burden of control and breakthroughs in the middle overs.`;
        }
      } else if (p.role === "Pace Bowler") {
        const otherPacer = teamSquad.find(x => x.role === "Pace Bowler" && isGoodPartner(x));
        if (otherPacer) {
          return `He joins forces with ${otherPacer.name} to spearhead a highly dangerous new-ball bowling partnership capable of early breakthroughs.`;
        } else {
          return `He will lead the seam attack, bringing crucial death-overs execution and early new-ball wickets.`;
        }
      } else if (p.role === "WK-Batsman" || p.isWicketkeeper) {
        return `His acquisition secures the primary wicketkeeping glovework and adds elite, multi-utility depth to the middle-order batting lineup.`;
      } else if (p.role === "All-Rounder") {
        const otherAR = teamSquad.find(x => x.role === "All-Rounder" && isGoodPartner(x));
        if (otherAR) {
          return `Alongside ${otherAR.name}, he gives the captain immense tactical flexibility with multiple bowling and batting combinations.`;
        } else {
          return `His all-round capabilities will balance the lower-middle order, offering key overs and late acceleration.`;
        }
      }
      return "He brings high-impact capability and squad balance to his new team.";
    };

    let cricinfoTop3Text = "";
    let cricbuzzTop3Text = "";
    let newsletterTop3Text = "";

    top3Buys.forEach((p, idx) => {
      const priceStr = (getPlayerSalary(p) / 100).toFixed(2) + " Cr";
      const buyer = saleByPlayer.get(p.id)?.teamId;
      const teamName = teams[buyer ?? ""]?.name || "their franchise";
      const teamShort = teams[buyer ?? ""]?.shortName || "their team";
      const fitText = getPartnershipFitText(p);
      
      const runs = p.iplStats?.runs || 0;
      const wickets = p.iplStats?.wickets || 0;
      const matches = p.iplStats?.matches || 0;
      
      const isBowler = p.role === "Pace Bowler" || p.role === "Spin Bowler";
      const statsStr = isBowler 
        ? `taking ${wickets} wickets in ${matches} matches at an economy of ${(p.iplStats?.bowlingRunsConceded && p.iplStats?.bowlingBalls ? (p.iplStats.bowlingRunsConceded / (p.iplStats.bowlingBalls / 6)) : 0).toFixed(2)}`
        : `scoring ${runs} runs in ${matches} matches at an average of ${(runs && matches ? (runs / matches) : 0).toFixed(1)}`;

      const prefix = idx === 0 ? "" : "\n\n";
      cricinfoTop3Text += `${prefix}${idx + 1}. ${p.name} (${priceStr} to ${teamName})\nAs a premier ${p.role.toLowerCase()}, ${p.name} brings ${matches} matches of experience, ${statsStr}. ${fitText}`;
      cricbuzzTop3Text += `${prefix}${p.name} (${priceStr}) joins ${teamShort}! Racking up ${isBowler ? wickets + " wickets" : runs + " runs"} in his career, he is a massive addition. ${fitText}`;
      newsletterTop3Text += `${prefix}🚨 ${p.name} (${priceStr} to ${teamShort}): ${isBowler ? wickets + " Wickets" : runs + " Runs"} in ${matches} games. ${fitText}`;
    });

    // Filter templates to show generic articles or templates matching the current layout brand
    const filteredTemplates = newsTemplates.filter((t) => !t.brand || t.brand === layout);
    const totalMatchesPerTeam = standings.length > 0
      ? Math.max(14, Math.round(fixtures.length / standings.length))
      : 14;
    const playoffQualificationSettled = standings.length >= 4 && standings.slice(4).every((standing) => {
      const remaining = Math.max(0, totalMatchesPerTeam - standing.played);
      return standing.points + remaining * 2 < standings[3].points;
    });
    const playoffHasStarted = fixtures.some((fixture) => Boolean(fixture.stage) && fixture.played);
    const finalResultFixture = fixtures.find((fixture) => {
      const stage = String(fixture.stage || "").toLowerCase().replace(/[\s_-]/g, "");
      const label = String(fixture.label || "").toLowerCase();
      return (stage === "final" || (!stage && (label === "final" || label === "ipl final" || fixture.matchNumber === 74))) && fixture.played && fixture.winner;
    });
    const finalHasBeenPlayed = Boolean(finalResultFixture);
    const matchArticleTriggers = new Set<ArticleTemplate["triggerType"]>([
      "user_win", "user_loss", "user_thrilling_win", "user_heavy_defeat", "user_heartbreak_loss",
      "user_playoff_match", "player_century", "player_fivefer", "player_season_benchmark", "player_rookie_spotlight"
    ]);
    // Retirement coverage is represented by the role-specific retire_* triggers
    // as well as the legacy player_retirement trigger. Keep all of them alive
    // through the season so a retirement announcement is not filtered out as
    // stale post-season coverage.
    const isRetirementArticleTrigger = (triggerType: unknown) =>
      triggerType === "player_retirement" || String(triggerType || "").startsWith("retire_");
    const teamFormArticleTriggers = new Set<ArticleTemplate["triggerType"]>([
      "franchise_form_surge", "franchise_extended_surge", "franchise_freefall", "franchise_severe_freefall",
      "early_pace_setter", "early_slow_starter", "early_table_shakeup", "early_warning_signs", "early_points_table",
      "early_form_tracker", "playoff_nrr_maze", "playoff_permutations", "playoff_squeaky_bum", "playoff_must_win",
      "playoff_nrr_calc", "playoff_top4_battle", "elimination_threshold", "elimination_brink", "top2_q1_premium", "top2_spot_battle"
    ]);
    const repeatingArticleTriggers = new Set<ArticleTemplate["triggerType"]>([
      "league_standing", "mid_season", "player_milestone", "player_season_benchmark", "player_century", "player_fivefer",
      "player_rookie_spotlight", "auction_review", ...Array.from(teamFormArticleTriggers)
    ]);
    const playoffScenarioTrigger = (triggerType: unknown) => triggerType === "league_standing"
      || String(triggerType || "").startsWith("playoff_")
      || String(triggerType || "").startsWith("elimination_");
    const addDays = addNewsDays;
    const retirementRelease = (template: ArticleTemplate): { date: string; season: number } => {
      const record = finalRetirees.find((item) => item.playerId === template.retirementTargetId);
      const season = record?.season ?? currentSeason;
      // Old saves have no announcement date. Anchor them to the relevant career
      // phase rather than making the first visit to News their publication date.
      const phaseDates = getSeasonDates(season);
      const fallback = record?.reason === "persistent-unsold" || record?.reason === "below-auction-standard"
        ? phaseDates.auctionDate : phaseDates.retentionDate;
      return { date: record?.announcedOn || fallback, season };
    };
    const articlePublicationDate = (template: ArticleTemplate) => {
      if (matchArticleTriggers.has(template.triggerType)) return lastMatch?.date || currentDate;
      if (template.triggerType === "auction_review" && valuationTopBuy) {
        const meaningfulDates = fixtures
          .filter((fixture) => fixture.played && fixture.date)
          .filter((fixture) => {
            const battingEntry = [...(fixture.scorecard?.inningsA?.batting || []), ...(fixture.scorecard?.inningsB?.batting || [])]
              .find((entry: any) => entry.id === valuationTopBuy.id);
            const bowlingEntry = [...(fixture.scorecard?.inningsA?.bowling || []), ...(fixture.scorecard?.inningsB?.bowling || [])]
              .find((entry: any) => entry.id === valuationTopBuy.id);
            return Boolean((battingEntry?.balls || 0) > 0 || (bowlingEntry?.overs || 0) > 0 || (bowlingEntry?.wickets || 0) > 0);
          })
          .sort((a, b) => String(a.date).localeCompare(String(b.date)));
        return meaningfulDates[1]?.date || meaningfulDates[0]?.date || currentDate;
      }
      if (isRetirementArticleTrigger(template.triggerType)) return retirementRelease(template).date;
      if (template.triggerType === "post_auction_summary") return auctionDateKey || currentDate;
      if (template.triggerType.startsWith("post_auction_retained_")) return dates.retentionDate || currentDate;
      if (template.triggerType.startsWith("post_auction_")) {
        const hash = Array.from(template.id).reduce((sum, character) => sum + character.charCodeAt(0), 0);
        return auctionDateKey ? addDays(auctionDateKey, 1 + (hash % 3)) : currentDate;
      }
      if (template.triggerType === "pre_season_fixtures_announced") return fixtureAnnouncementDateKey || currentDate;
      if (template.triggerType === "post_season") {
        if (template.requiresFinalResult || template.requiresFinalRunnerUp) return finalResultFixture?.date || currentDate;
        if (template.requiresLeaguePhaseComplete) {
          const latestLeagueFixture = [...fixtures]
            .filter((fixture) => !fixture.stage && fixture.played)
            .sort((a, b) => (b.matchNumber || 0) - (a.matchNumber || 0))[0];
          return latestLeagueFixture?.date || currentDate;
        }
        if (template.requiresNonUserPlayoffSummary) {
          const summaryFixture = [...fixtures]
            .filter((fixture) => fixture.played && isPlayoffStageFixture(fixture, template.playoffSummaryStage))
            .sort((a, b) => (b.matchNumber || 0) - (a.matchNumber || 0))[0];
          return summaryFixture?.date || currentDate;
        }
        if (template.requiresPlayoffPreview) {
          const latestLeagueFixture = [...fixtures]
            .filter((fixture) => !fixture.stage && fixture.played)
            .sort((a, b) => (b.matchNumber || 0) - (a.matchNumber || 0))[0];
          return latestLeagueFixture?.date || currentDate;
        }
        const relevantFixture = [...fixtures].filter((fixture) => fixture.played && (fixture.stage || fixture.matchNumber >= 71)).sort((a, b) => (b.matchNumber || 0) - (a.matchNumber || 0))[0];
        return relevantFixture?.date || currentDate;
      }
      if (teamFormArticleTriggers.has(template.triggerType)
        || template.triggerType === "league_standing"
        || template.triggerType === "mid_season"
        || template.triggerType === "player_milestone"
        || template.triggerType === "player_season_benchmark"
        || template.triggerType === "player_century"
        || template.triggerType === "player_fivefer"
        || template.triggerType === "player_rookie_spotlight") {
        const focusTeamId = template.triggerType.includes("surge") ? surgingTeamId
          : template.triggerType.includes("freefall") ? strugglingTeamId : undefined;
        const eventDate = playedFixtures
          .filter((fixture) => !focusTeamId || fixture.teamA === focusTeamId || fixture.teamB === focusTeamId)
          .map((fixture) => fixture.date || "").filter(Boolean).sort().at(-1);
        return eventDate || currentDate;
      }
      return lastMatch?.date || currentDate;
    };
    const articleDurationDays = (template: ArticleTemplate) => {
      if (template.requiresNonUserPlayoffSummary) return 1;
      if (template.isBreaking || template.requiresFinalPreview || template.requiresFinalResult) return 7;
      if (template.triggerType === "player_season_benchmark" || template.triggerType === "player_milestone") return 10;
      if (template.triggerType === "player_century" || template.triggerType === "player_fivefer"
        || template.triggerType === "player_rookie_spotlight" || template.triggerType === "rookie_spotlight_newsletter") return 7;
      if (matchArticleTriggers.has(template.triggerType)) return 4;
      if (teamFormArticleTriggers.has(template.triggerType)) return 7;
      return 5;
    };
    const articleCacheKey = newsArticleCacheKey(saveId, currentSeason);
    const articleMatchesLayout = (article: NewsArticle) => !article.brand || article.brand === layout;

    const isPlayoffStageFixture = (fixture: any, stage?: ArticleTemplate["playoffSummaryStage"]) => {
      const rawStage = String(fixture.stage || "").toLowerCase().replace(/[\s_-]/g, "");
      const label = String(fixture.label || "").toLowerCase().replace(/[\s_-]/g, "");
      const resolvedStage = rawStage.includes("qualifier1") || label.includes("qualifier1") || fixture.matchNumber === 71
        ? "qualifier1"
        : rawStage.includes("qualifier2") || label.includes("qualifier2") || fixture.matchNumber === 73
          ? "qualifier2"
          : rawStage.includes("eliminator") || label.includes("eliminator") || fixture.matchNumber === 72
            ? "eliminator"
            : undefined;
      return Boolean(resolvedStage && (!stage || resolvedStage === stage));
    };

    const platformTemplates = [...filteredTemplates].sort((a, b) => Number(b.brand === layout) - Number(a.brand === layout));
    const lastMatchSimulation = lastMatch?.simulation;
    const userInningsIndex = lastMatchSimulation?.innings[0]?.battingTeamId === userTeamId ? 0 : 1;
    const isUserChasing = userInningsIndex === 1;
    const chasingInningsIndex = userInningsIndex === 0 ? 1 : 0;
    const chasingLegalBalls = lastMatchSimulation?.innings[chasingInningsIndex]?.legalBalls || 0;
    const isLastBallMatch = chasingLegalBalls === 120;
    // Match-result variants must be made eligible before one template is chosen
    // per trigger. Deduplicating first can discard the chasing/defending variant
    // that actually describes the result.
    const eligiblePlatformTemplates = platformTemplates.filter((template) => {
      if (!matchArticleTriggers.has(template.triggerType)) return true;
      if (template.chaseOrDefend === "chasing" && !isUserChasing) return false;
      if (template.chaseOrDefend === "defending" && isUserChasing) return false;
      if (template.requiresLastBall && !isLastBallMatch) return false;
      return true;
    });
    const seenMatchTriggerTypes = new Set<ArticleTemplate["triggerType"]>();
    const selectedTemplates = eligiblePlatformTemplates.filter((template) => {
      if (!matchArticleTriggers.has(template.triggerType)) return true;
      if (seenMatchTriggerTypes.has(template.triggerType)) return false;
      seenMatchTriggerTypes.add(template.triggerType);
      return true;
    });
    const selectedMatchSpecialist = lastMatch?.winner === userTeamId
      ? "user_thrilling_win"
      : lastMatch && isLastMatchHeavyDefeat
        ? "user_heavy_defeat"
        : lastMatch && isLastMatchHeartbreakLoss
          ? "user_heartbreak_loss"
          : null;
    const dedupedTemplates = selectedTemplates.filter((template) => {
      if (template.triggerType === "user_thrilling_win" || template.triggerType === "user_heavy_defeat" || template.triggerType === "user_heartbreak_loss") {
        return template.triggerType === selectedMatchSpecialist;
      }
      return true;
    });

    const retirementRoleMatches = (triggerType: ArticleTemplate["triggerType"], record: CareerRetirementRecord) => {
      if (triggerType === "player_retirement") return true;
      const candidate = retiredPlayerCandidates.find(({ record: item }) => item.playerId === record.playerId)?.player;
      if (!candidate || (candidate.iplStats?.matches || 0) <= 10) return false;
      const band = retirementBand(record);
      const ageMatches = triggerType.startsWith("retire_young_")
        ? band === "young"
        : triggerType.startsWith("retire_ok_")
          ? band === "ok"
          : triggerType.startsWith("retire_good_")
            ? band === "good"
            : triggerType.startsWith("retire_vet_normal_")
              ? band === "vet_normal"
              : triggerType.startsWith("retire_legend_")
                ? band === "legend"
                : true;
      if (!ageMatches) return false;
      const player = retiredPlayerCandidates.find(({ record: item }) => item.playerId === record.playerId)?.player;
      if (!player) return false;
      const isKeeper = player.role === "WK-Batsman" || String(player.role).toLowerCase().includes("keeper") || Boolean(player.isWicketkeeper);
      const allRounderBowlingLed = player.role === "All-Rounder" && (
        player.currentBowling > player.currentBatting
        || (player.currentBowling === player.currentBatting
          && (player.iplStats?.wickets || 0) * 25 > (player.iplStats?.runs || 0))
      );
      const isBowler = !isKeeper && (player.role === "Pace Bowler" || player.role === "Spin Bowler"
        || allRounderBowlingLed);
      const isTopOrder = !isKeeper && !isBowler && Boolean(player.isOpener || player.hasBattedAt3);
      const isMiddleOrder = !isKeeper && !isBowler && !isTopOrder;
      const suffix = String(triggerType).split("_").pop();
      if (suffix === "keeper") return isKeeper;
      if (suffix === "bowler") return isBowler;
      if (suffix === "toporder") return isTopOrder;
      if (suffix === "middle") return isMiddleOrder;
      return false;
    };
    // Publish exactly one retirement story per player. Later audited templates
    // beat legacy duplicates, while low-appearance careers use dedicated copy.
    // Match coverage is produced from the complete fixture ledger below. Do
    // not also generate the legacy latest-user-match templates.
    const nonRetirementTemplates = dedupedTemplates.filter((template) => (
      !isRetirementArticleTrigger(template.triggerType) && (!matchArticleTriggers.has(template.triggerType) || isNewsAnalysisTag(template.tag))
    ));
    const retirementTemplates = dedupedTemplates.filter((template) => isRetirementArticleTrigger(template.triggerType));
    const retirementCohorts = Array.from(finalRetirees.reduce((groups, record) => {
      const cohort = groups.get(record.season) || [];
      cohort.push(record);
      groups.set(record.season, cohort);
      return groups;
    }, new Map<number, CareerRetirementRecord[]>()).entries()).map(([season, records]) => {
      const ranked = [...records].sort((left, right) => {
        const leftPlayer = retiredPlayerCandidates.find(({ record }) => record.playerId === left.playerId)?.player;
        const rightPlayer = retiredPlayerCandidates.find(({ record }) => record.playerId === right.playerId)?.player;
        const leftRuns = leftPlayer?.iplStats?.runs || 0;
        const rightRuns = rightPlayer?.iplStats?.runs || 0;
        const leftWickets = leftPlayer?.iplStats?.wickets || 0;
        const rightWickets = rightPlayer?.iplStats?.wickets || 0;
        // Twenty-five career runs and one career wicket carry similar weight,
        // while max() ensures elite specialist batters and bowlers both lead.
        const leftImpact = Math.max(leftRuns / 25, leftWickets);
        const rightImpact = Math.max(rightRuns / 25, rightWickets);
        return rightImpact - leftImpact
          || (rightRuns + rightWickets * 25) - (leftRuns + leftWickets * 25)
          || (right.rating || 0) - (left.rating || 0);
      });
      const headline = ranked.filter(record => isSignificantIplCareer(
        retiredPlayerCandidates.find(candidate => candidate.record.playerId === record.playerId)?.player.iplStats,
      )).slice(0, 5);
      const covered = new Set(headline.map(record => record.playerId));
      return { season, headline, additional: ranked.filter(record => !covered.has(record.playerId)) };
    });
    const headlineRetirees = retirementCohorts.flatMap((cohort) => cohort.headline);
    const headlineRetireeIds = new Set(headlineRetirees.map((record) => record.playerId));
    const expandedRetirementTemplates = headlineRetirees.flatMap((record) => {
      const player = retiredPlayerCandidates.find(({ record: item }) => item.playerId === record.playerId)?.player;
      const matches = player?.iplStats?.matches || 0;
      const matchBand = matches === 0 ? "none" : matches <= 10 ? "cameo" : undefined;
      const matching = retirementTemplates.filter((template) => {
        if (matchBand) return template.retirementMatchBand === matchBand;
        return !template.retirementMatchBand
          && template.triggerType !== "player_retirement"
          && retirementRoleMatches(template.triggerType, record);
      });
      const template = matching.at(-1);
      return template ? [{ ...template, id: `${template.id}-${record.playerId}`, retirementTargetId: record.playerId }] : [];
    });
    const expandedTemplates = [...nonRetirementTemplates, ...expandedRetirementTemplates];

    let articleCache: NewsArticle[] = [];
    try {
      const stored = readArticleCache(window.localStorage.getItem(articleCacheKey));
      if (Array.isArray(stored)) articleCache = stored;
    } catch { /* Regenerate when the cache is unavailable. */ }
    // Reuse the visible edition of stories whose prose depends on changing squads or standings.
    // Match reports can be reconstructed from their scorecards.
    const printed = new Map(articleCache.filter(a => usesPublicationCopy(a.id)).map(a => [a.id, a]));
    const publicationCopy = (article: NewsArticle) => reusePublication(printed.get(article.id), article);
    const preseasonPrefix = `preseason:${currentSeason}:${layout}:`;
    const savedPreseason = articleCache.filter(article => article.id.startsWith(preseasonPrefix));
    const freshArticles = expandedTemplates.map((template) => {
      const sim = lastMatch?.simulation;

      // Surging team outside top 4 gating
      if (template.requiresOutsideTopFour) {
        if (!surgingTeamId) return null;
        const surgingPos = standings.findIndex(s => s.teamId === surgingTeamId) + 1;
        const totalPlayed = standings.find(s => s.teamId === surgingTeamId)?.played || 0;
        if (surgingPos > 4 || totalPlayed <= surgingTeamWins) return null;
      }

      // Resolve target player for player-specific templates
      let targetPlayer: any = null;
      let targetPlayerStats: any = null;
      let targetPlayerMatchStats: any = null;
      
      const lastMatchBatting = lastMatch ? [
        ...(lastMatch.scorecard?.inningsA?.batting || []).map(b => ({ ...b, teamId: lastMatch.teamA })),
        ...(lastMatch.scorecard?.inningsB?.batting || []).map(b => ({ ...b, teamId: lastMatch.teamB }))
      ] : [];

      const lastMatchBowling = lastMatch ? [
        ...(lastMatch.scorecard?.inningsA?.bowling || []).map(b => ({ ...b, teamId: lastMatch.teamB })),
        ...(lastMatch.scorecard?.inningsB?.bowling || []).map(b => ({ ...b, teamId: lastMatch.teamA }))
      ] : [];

      let centuryPlayerDetected = false;
      let fiveferPlayerDetected = false;
      let benchmarkPlayerDetected = false;
      let rookiePlayerDetected = false;
      let retirementPlayerDetected = false;
      let bargainStealPlayerDetected = false;
      let bargainStealNewsletterDetected = false;
      let bigMoneyGoodDetected = false;
      let bigMoneyPoorDetected = false;
      let youngGunDetected = false;

      if (template.triggerType === "player_century") {
        const p = lastMatchBatting.find(b => (b.runs || 0) >= 100);
        if (p) {
          if (!p.id) return null;
          const notOut = Boolean(p.notOut);
          const sr = p.balls ? (p.runs || 0) / p.balls * 100 : 0;
          
          const inInningsA = (lastMatch?.scorecard?.inningsA?.batting || []).some((b: any) => b.id === p.id);
          const playerInningsIndex = inInningsA ? 0 : 1;
          const isChaseInnings = playerInningsIndex === 1;
          const wasWinningTeam = lastMatch?.winner === (inInningsA ? lastMatch?.teamA : lastMatch?.teamB);
          const isSuccessfulChase = isChaseInnings && wasWinningTeam;

          const allScorersSorted = Object.keys(playerStats)
            .map(id => ({ id, runs: playerStats[id].runs || 0 }))
            .sort((a, b) => b.runs - a.runs);
          const orangeCapRank = allScorersSorted.findIndex(x => x.id === p.id) + 1;

          if (template.requiresOut && notOut) return null;
          if (template.requiresNotOut && !notOut) return null;
          if (template.requiresWinningTeam && !wasWinningTeam) return null;
          if (template.requiresStrikeRate180 && sr < 180) return null;
          if (template.requiresSuccessfulChase && !isSuccessfulChase) return null;
          if (template.requiresOrangeCapTop3 && orangeCapRank > 3) return null;

          targetPlayer = players[p.id];
          targetPlayerStats = playerStats[p.id];
          targetPlayerMatchStats = p;
          centuryPlayerDetected = true;
        } else {
          return null;
        }
      } else if (template.triggerType === "player_fivefer") {
        const p = lastMatchBowling.find(b => (b.wickets || 0) >= 5);
        if (p) {
          if (!p.id) return null;
          let deathWickets = 0;
          let deathRunsConceded = 0;
          const bowlerId = p.id;
          sim?.innings.forEach(inn => {
            const deathOvers = inn.oversDetail.filter(o => o.number >= 16);
            deathOvers.forEach(ov => {
              ov.deliveries.forEach(del => {
                if (del.bowlerId === bowlerId) {
                  if (del.wicket) deathWickets++;
                  deathRunsConceded += del.totalRuns;
                }
              });
            });
          });

          let isCloseWin = false;
          if (lastMatch?.winner && lastMatch.scoreA && lastMatch.scoreB) {
            const isWinnerA = lastMatch.winner === lastMatch.teamA;
            const sim = lastMatch.simulation;
            if (lastMatch.winner === sim?.battingFirstTeamId) {
              isCloseWin = Math.abs(lastMatch.scoreA.runs - lastMatch.scoreB.runs) <= 15;
            } else {
              const wkts = isWinnerA ? lastMatch.scoreA.wickets : lastMatch.scoreB.wickets;
              isCloseWin = (10 - wkts) <= 3;
            }
          }

          const allBowlersSorted = Object.keys(playerStats)
            .map(id => ({ id, wickets: playerStats[id].wickets || 0 }))
            .sort((a, b) => b.wickets - a.wickets);
          const purpleCapRank = allBowlersSorted.findIndex(x => x.id === p.id) + 1;

          if (template.requiresDeathWickets3 && deathWickets < 3) return null;
          if (template.requiresCloseWin && !isCloseWin) return null;
          if (template.requiresPurpleCap1 && purpleCapRank !== 1) return null;

          targetPlayer = players[p.id];
          targetPlayerStats = playerStats[p.id];
          targetPlayerMatchStats = p;
          fiveferPlayerDetected = true;
        } else {
          return null;
        }
      } else if (template.triggerType === "player_season_benchmark") {
        if (template.requiresRunsBenchmark500) {
          const p = lastMatchBatting.find(b => {
            if (!b.id) return false;
            const currentRuns = playerStats[b.id]?.runs || 0;
            const prevRuns = currentRuns - (b.runs || 0);
            return currentRuns >= 500 && prevRuns < 500;
          });
          if (p) {
            if (!p.id) return null;
            targetPlayer = players[p.id];
            targetPlayerStats = playerStats[p.id];
            targetPlayerMatchStats = p;
            benchmarkPlayerDetected = true;
          } else {
            return null;
          }
        } else if (template.requiresWicketsBenchmark20) {
          const p = lastMatchBowling.find(b => {
            if (!b.id) return false;
            const currentWkts = playerStats[b.id]?.wickets || 0;
            const prevWkts = currentWkts - (b.wickets || 0);
            return currentWkts >= 20 && prevWkts < 20;
          });
          if (p) {
            if (!p.id) return null;
            targetPlayer = players[p.id];
            targetPlayerStats = playerStats[p.id];
            targetPlayerMatchStats = p;
            benchmarkPlayerDetected = true;
          } else {
            return null;
          }
        } else {
          return null;
        }
      } else if (template.triggerType === "player_rookie_spotlight") {
        const potmRookie = (sim?.playerOfTheMatchId && players[sim.playerOfTheMatchId]?.age && (players[sim.playerOfTheMatchId].age || 0) < 25) 
          ? players[sim.playerOfTheMatchId] 
          : null;

        const performanceRookie = lastMatchBatting.map(b => b.id).concat(lastMatchBowling.map(b => b.id)).filter((id): id is string => Boolean(id)).map(id => players[id]).filter(p => p && p.age && p.age < 25).find(p => {
          const stats = playerStats[p.id];
          const matchRuns = lastMatchBatting.find(b => b.id === p.id)?.runs || 0;
          const matchWickets = lastMatchBowling.find(b => b.id === p.id)?.wickets || 0;
          return getPlayerMatches(p.id) >= 3 && (matchRuns >= 50 || matchWickets >= 3);
        });

        const rookiePlayer = potmRookie || performanceRookie;
        if (rookiePlayer) {
          targetPlayer = rookiePlayer;
          targetPlayerStats = playerStats[rookiePlayer.id];
          targetPlayerMatchStats = lastMatchBatting.find(b => b.id === rookiePlayer.id) || lastMatchBowling.find(b => b.id === rookiePlayer.id);
          rookiePlayerDetected = true;
        } else {
          return null;
        }
      } else if (template.triggerType === "player_retirement") {
        const retiree = finalRetirees.find(r => r.season === currentSeason) || lastMatchBatting.filter((b): b is typeof b & { id: string } => Boolean(b.id)).map(b => players[b.id]).find(p => p && p.age && p.age >= 35 && completedPercent === 100);
        if (retiree) {
          const rId = "playerId" in retiree ? retiree.playerId : retiree.id;
          targetPlayer = players[rId] || retiree;
          targetPlayerStats = playerStats[rId];
          retirementPlayerDetected = true;
        } else {
          if (finalRetirees.length > 0) {
            const firstRetiree = finalRetirees[0];
            targetPlayer = players[firstRetiree.playerId] || firstRetiree;
            targetPlayerStats = playerStats[firstRetiree.playerId];
            retirementPlayerDetected = true;
          } else {
            return null;
          }
        }
      } else if (template.triggerType === "retire_young_toporder") {
        const check = (p: Player) => Boolean(p.isOpener || p.hasBattedAt3);
        const p = findYoungRetiree(check);
        if (p) {
          targetPlayer = p;
          targetPlayerStats = playerStats[p.id];
        } else {
          return null;
        }
      } else if (template.triggerType === "retire_young_middle") {
        const check = (p: Player) => Boolean(p.hasBattedAt4 || p.hasBattedAt5 || p.hasBattedAt6 || p.hasBattedAt7 || p.isFinisher);
        const p = findYoungRetiree(check);
        if (p) {
          targetPlayer = p;
          targetPlayerStats = playerStats[p.id];
        } else {
          return null;
        }
      } else if (template.triggerType === "retire_young_keeper") {
        const check = (p: Player) => p.role === "WK-Batsman" || String(p.role).toLowerCase().includes("keeper") || Boolean(p.isWicketkeeper);
        const p = findYoungRetiree(check);
        if (p) {
          targetPlayer = p;
          targetPlayerStats = playerStats[p.id];
        } else {
          return null;
        }
      } else if (template.triggerType === "retire_young_bowler") {
        const check = (p: Player) => p.role === "Pace Bowler" || p.role === "Spin Bowler" || (p.role === "All-Rounder" && p.currentBowling > p.currentBatting);
        const p = findYoungRetiree(check);
        if (p) {
          targetPlayer = p;
          targetPlayerStats = playerStats[p.id];
        } else {
          return null;
        }
      } else if (template.triggerType === "retire_ok_toporder") {
        const check = (p: Player) => Boolean(p.isOpener || p.hasBattedAt3);
        const p = findOkRetiree(check);
        if (p) {
          targetPlayer = p;
          targetPlayerStats = playerStats[p.id];
        } else {
          return null;
        }
      } else if (template.triggerType === "retire_ok_middle") {
        const check = (p: Player) => Boolean(p.hasBattedAt4 || p.hasBattedAt5 || p.hasBattedAt6 || p.hasBattedAt7 || p.isFinisher);
        const p = findOkRetiree(check);
        if (p) {
          targetPlayer = p;
          targetPlayerStats = playerStats[p.id];
        } else {
          return null;
        }
      } else if (template.triggerType === "retire_ok_keeper") {
        const check = (p: Player) => p.role === "WK-Batsman" || String(p.role).toLowerCase().includes("keeper") || Boolean(p.isWicketkeeper);
        const p = findOkRetiree(check);
        if (p) {
          targetPlayer = p;
          targetPlayerStats = playerStats[p.id];
        } else {
          return null;
        }
      } else if (template.triggerType === "retire_ok_bowler") {
        const check = (p: Player) => p.role === "Pace Bowler" || p.role === "Spin Bowler" || (p.role === "All-Rounder" && p.currentBowling > p.currentBatting);
        const p = findOkRetiree(check);
        if (p) {
          targetPlayer = p;
          targetPlayerStats = playerStats[p.id];
        } else {
          return null;
        }
      } else if (template.triggerType === "retire_good_toporder") {
        const check = (p: Player) => Boolean(p.isOpener || p.hasBattedAt3);
        const p = findGoodRetiree(check);
        if (p) {
          targetPlayer = p;
          targetPlayerStats = playerStats[p.id];
        } else {
          return null;
        }
      } else if (template.triggerType === "retire_good_middle") {
        const check = (p: Player) => Boolean(p.hasBattedAt4 || p.hasBattedAt5 || p.hasBattedAt6 || p.hasBattedAt7 || p.isFinisher);
        const p = findGoodRetiree(check);
        if (p) {
          targetPlayer = p;
          targetPlayerStats = playerStats[p.id];
        } else {
          return null;
        }
      } else if (template.triggerType === "retire_good_keeper") {
        const check = (p: Player) => p.role === "WK-Batsman" || String(p.role).toLowerCase().includes("keeper") || Boolean(p.isWicketkeeper);
        const p = findGoodRetiree(check);
        if (p) {
          targetPlayer = p;
          targetPlayerStats = playerStats[p.id];
        } else {
          return null;
        }
      } else if (template.triggerType === "retire_good_bowler") {
        const check = (p: Player) => p.role === "Pace Bowler" || p.role === "Spin Bowler" || (p.role === "All-Rounder" && p.currentBowling > p.currentBatting);
        const p = findGoodRetiree(check);
        if (p) {
          targetPlayer = p;
          targetPlayerStats = playerStats[p.id];
        } else {
          return null;
        }
      } else if (template.triggerType === "retire_vet_normal_toporder") {
        const check = (p: Player) => Boolean(p.isOpener || p.hasBattedAt3);
        const p = findNormalVetRetiree(check);
        if (p) {
          targetPlayer = p;
          targetPlayerStats = playerStats[p.id];
        } else {
          return null;
        }
      } else if (template.triggerType === "retire_vet_normal_middle") {
        const check = (p: Player) => Boolean(p.hasBattedAt4 || p.hasBattedAt5 || p.hasBattedAt6 || p.hasBattedAt7 || p.isFinisher);
        const p = findNormalVetRetiree(check);
        if (p) {
          targetPlayer = p;
          targetPlayerStats = playerStats[p.id];
        } else {
          return null;
        }
      } else if (template.triggerType === "retire_vet_normal_keeper") {
        const check = (p: Player) => p.role === "WK-Batsman" || String(p.role).toLowerCase().includes("keeper") || Boolean(p.isWicketkeeper);
        const p = findNormalVetRetiree(check);
        if (p) {
          targetPlayer = p;
          targetPlayerStats = playerStats[p.id];
        } else {
          return null;
        }
      } else if (template.triggerType === "retire_vet_normal_bowler") {
        const check = (p: Player) => p.role === "Pace Bowler" || p.role === "Spin Bowler" || (p.role === "All-Rounder" && p.currentBowling > p.currentBatting);
        const p = findNormalVetRetiree(check);
        if (p) {
          targetPlayer = p;
          targetPlayerStats = playerStats[p.id];
        } else {
          return null;
        }
      } else if (template.triggerType === "retire_legend_toporder") {
        const check = (p: Player) => Boolean(p.isOpener || p.hasBattedAt3);
        const p = findLegendRetiree(check);
        if (p) {
          targetPlayer = p;
          targetPlayerStats = playerStats[p.id];
        } else {
          return null;
        }
      } else if (template.triggerType === "retire_legend_middle") {
        const check = (p: Player) => Boolean(p.hasBattedAt4 || p.hasBattedAt5 || p.hasBattedAt6 || p.hasBattedAt7 || p.isFinisher);
        const p = findLegendRetiree(check);
        if (p) {
          targetPlayer = p;
          targetPlayerStats = playerStats[p.id];
        } else {
          return null;
        }
      } else if (template.triggerType === "retire_legend_keeper") {
        const check = (p: Player) => p.role === "WK-Batsman" || String(p.role).toLowerCase().includes("keeper") || Boolean(p.isWicketkeeper);
        const p = findLegendRetiree(check);
        if (p) {
          targetPlayer = p;
          targetPlayerStats = playerStats[p.id];
        } else {
          return null;
        }
      } else if (template.triggerType === "retire_legend_bowler") {
        const check = (p: Player) => p.role === "Pace Bowler" || p.role === "Spin Bowler" || (p.role === "All-Rounder" && p.currentBowling > p.currentBatting);
        const p = findLegendRetiree(check);
        if (p) {
          targetPlayer = p;
          targetPlayerStats = playerStats[p.id];
        } else {
          return null;
        }
      } else if (template.triggerType === "post_auction_retained_indians_only") {
        if (!indianOnlyRetainedTeam) {
          return null;
        }
      } else if (template.triggerType === "post_auction_retained_youngster") {
        if (youngsterRetainedTeam && youngsterRetainedPlayer) {
          targetPlayer = youngsterRetainedPlayer;
        } else {
          return null;
        }
      } else if (template.triggerType === "post_auction_retained_strongest_core") {
        if (!strongestRetainedTeam) {
          return null;
        }
      } else if (template.triggerType === "post_auction_three_biggest_buys") {
        if (top3Buys.length < 3) {
          return null;
        }
      } else if (template.triggerType === "post_auction_user_team_summary") {
        const userSquad = (teams[userTeamId]?.squad || []).map(id => players[id]).filter((p): p is Player => p !== undefined);
        if (userSquad.length === 0) {
          return null;
        }
      } else if (template.triggerType === "auction_bargain_cricbuzz") {
        const potmId = sim?.playerOfTheMatchId;
        const potmPlayer = potmId ? players[potmId] : null;
        const potmPrice = potmPlayer ? getPlayerSalary(potmPlayer) : 0;
        const potmBatStats = potmId ? lastMatchBatting.find(b => b.id === potmId) : null;
        const potmBowlStats = potmId ? lastMatchBowling.find(b => b.id === potmId) : null;
        const potmRuns = potmBatStats?.runs || 0;
        const potmWickets = potmBowlStats?.wickets || 0;
        
        if (completedPercent < 35 && potmPrice <= 200 && potmId && (potmRuns >= 35 || potmWickets >= 3)) {
          targetPlayer = potmPlayer;
          targetPlayerStats = playerStats[potmId];
          targetPlayerMatchStats = potmBatStats || potmBowlStats;
          bargainStealPlayerDetected = true;
        } else {
          return null;
        }
      } else if (template.triggerType === "auction_bargain_newsletter") {
        const bargainPlayer = lastMatchBatting.map(b => b.id).concat(lastMatchBowling.map(b => b.id)).map(id => id ? players[id] : null).filter((p): p is NonNullable<typeof p> => p != null && getPlayerSalary(p) <= 200).find(p => {
          const bat = lastMatchBatting.find(b => b.id === p.id);
          const bowl = lastMatchBowling.find(b => b.id === p.id);
          const runs = bat?.runs || 0;
          const balls = bat?.balls || 1;
          const sr = (runs / balls) * 100;
          const wickets = bowl?.wickets || 0;
          const econ = bowl ? ((bowl.runsConceded || 0) / (bowl.overs || 1)) : 99;
          return (runs >= 40 && sr >= 140) || (wickets >= 3 && econ <= 8.0);
        });
        if (completedPercent < 35 && bargainPlayer && bargainPlayer.id) {
          targetPlayer = bargainPlayer;
          targetPlayerStats = playerStats[bargainPlayer.id];
          targetPlayerMatchStats = lastMatchBatting.find(b => b.id === bargainPlayer.id) || lastMatchBowling.find(b => b.id === bargainPlayer.id);
          bargainStealNewsletterDetected = true;
        } else {
          return null;
        }
      } else if (template.triggerType === "auction_bigmoney_good") {
        const bmPlayer = lastMatchBatting.map(b => b.id).concat(lastMatchBowling.map(b => b.id)).map(id => id ? players[id] : null).filter((p): p is NonNullable<typeof p> => p != null && getPlayerSalary(p) >= 1000).find(p => {
          const runs = lastMatchBatting.find(b => b.id === p.id)?.runs || 0;
          const wickets = lastMatchBowling.find(b => b.id === p.id)?.wickets || 0;
          return runs >= 40 || wickets >= 2;
        });
        if (completedPercent < 35 && bmPlayer && bmPlayer.id) {
          targetPlayer = bmPlayer;
          targetPlayerStats = playerStats[bmPlayer.id];
          targetPlayerMatchStats = lastMatchBatting.find(b => b.id === bmPlayer.id) || lastMatchBowling.find(b => b.id === bmPlayer.id);
          bigMoneyGoodDetected = true;
        } else {
          return null;
        }
      } else if (template.triggerType === "auction_bigmoney_poor") {
        const bmPoorPlayer = Object.keys(playerStats).map(id => players[id]).filter((p): p is NonNullable<typeof p> => p != null && getPlayerSalary(p) >= 1000).find(p => {
          const stats = playerStats[p.id];
          const matches = getPlayerMatches(p.id);
          const runs = stats?.runs || 0;
          const innings = getPlayerInnings(p.id) || matches || 1;
          const battingAvg = runs / innings;
          const wickets = stats?.wickets || 0;
          const runsConceded = stats?.runsConceded || 0;
          const bowlingAvg = wickets > 0 ? (runsConceded / wickets) : (runsConceded > 0 ? 99 : 0);
          
          const isPoorBat = battingAvg < 20.0 && runs > 0;
          const isPoorBowl = bowlingAvg > 35.0 && wickets > 0;
          return matches >= 3 && (isPoorBat || isPoorBowl);
        });
        if (completedPercent < 35 && bmPoorPlayer && bmPoorPlayer.id) {
          targetPlayer = bmPoorPlayer;
          targetPlayerStats = playerStats[bmPoorPlayer.id];
          bigMoneyPoorDetected = true;
        } else {
          return null;
        }
      } else if (template.triggerType === "rookie_spotlight_newsletter") {
        const ygPlayer = lastMatchBatting.map(b => b.id).concat(lastMatchBowling.map(b => b.id)).map(id => id ? players[id] : null).filter((p): p is NonNullable<typeof p> => p !== null && p.age < 25).find(p => {
          const stats = playerStats[p.id];
          if (!stats || getPlayerMatches(p.id) < 3) return false;
          const bat = lastMatchBatting.find(b => b.id === p.id);
          const bowl = lastMatchBowling.find(b => b.id === p.id);
          const runs = bat?.runs || 0;
          const balls = bat?.balls || 1;
          const sr = (runs / balls) * 100;
          const wickets = bowl?.wickets || 0;
          const econ = bowl ? ((bowl.runsConceded || 0) / (bowl.overs || 1)) : 99;
          return (runs >= 35 && sr >= 130) || (wickets >= 2 && econ <= 7.5);
        });
        if (ygPlayer && ygPlayer.id) {
          targetPlayer = ygPlayer;
          targetPlayerStats = playerStats[ygPlayer.id];
          targetPlayerMatchStats = lastMatchBatting.find(b => b.id === ygPlayer.id) || lastMatchBowling.find(b => b.id === ygPlayer.id);
          youngGunDetected = true;
        } else {
          return null;
        }
      }

      if (isRetirementArticleTrigger(template.triggerType) && template.retirementTargetId) {
        const forcedRetiree = retiredPlayerCandidates.find(({ record }) => record.playerId === template.retirementTargetId)?.player;
        if (forcedRetiree) {
          targetPlayer = forcedRetiree;
          targetPlayerStats = playerStats[forcedRetiree.id];
          retirementPlayerDetected = true;
        }
      }

      // 1. Check if the trigger condition is met
      const isAuctionCompleted = auction?.season === currentSeason && auction.phase === "completed";
      let isTriggered = false;
      const lastMatchOpponentId = lastMatch ? (lastMatch.teamA === userTeamId ? lastMatch.teamB : lastMatch.teamA) : null;
      const lastMatchOpponent = lastMatchOpponentId ? teams[lastMatchOpponentId] : null;
      
      const isWinnerA = lastMatch?.winner === lastMatch?.teamA;
      let wonByRuns = false;
      let marginVal = 0;
      if (lastMatch?.winner && lastMatch.scoreA && lastMatch.scoreB) {
        if (lastMatch.winner === sim?.battingFirstTeamId) {
          wonByRuns = true;
          marginVal = Math.abs(lastMatch.scoreA.runs - lastMatch.scoreB.runs);
        } else {
          marginVal = 10 - (isWinnerA ? lastMatch.scoreA.wickets : lastMatch.scoreB.wickets);
        }
      }

      switch (template.triggerType) {
        case "user_win":
          if (template.requiresUserPlayoffMatch) {
            isTriggered = Boolean(lastMatch && lastMatch.winner === userTeamId && Boolean(lastMatch.stage));
          } else {
            isTriggered = Boolean(lastMatch && lastMatch.winner === userTeamId && !isLastMatchThrillingWin);
          }
          break;
        case "user_thrilling_win":
          isTriggered = isLastMatchThrillingWin;
          break;
        case "user_loss":
          isTriggered = Boolean(lastMatch && lastMatch.winner !== userTeamId && !isLastMatchHeavyDefeat && !isLastMatchHeartbreakLoss);
          break;
        case "user_heavy_defeat":
          isTriggered = isLastMatchHeavyDefeat;
          break;
        case "user_heartbreak_loss":
          isTriggered = isLastMatchHeartbreakLoss;
          break;
        case "user_playoff_match":
          isTriggered = Boolean(lastMatch && Boolean(lastMatch.stage) && (lastMatch.teamA === userTeamId || lastMatch.teamB === userTeamId));
          break;
        case "user_default":
          isTriggered = userFixtures.length > 0;
          break;
        case "mid_season":
          isTriggered = (completedPercent >= 35 && completedPercent <= 65) || completedPercent === 100;
          break;
        case "post_season":
          if (template.requiresLeaguePhaseComplete) {
            const leagueFixtures = fixtures.filter((fixture) => !fixture.stage && fixture.matchNumber <= 70);
            isTriggered = leagueFixtures.length > 0 && leagueFixtures.every((fixture) => fixture.played);
          } else if (template.requiresFinalResult || template.requiresFinalRunnerUp) {
            isTriggered = finalHasBeenPlayed;
          } else if (template.requiresFinalPreview) {
            const finalFixture = fixtures.find((fixture) => {
              const stage = String(fixture.stage || "").toLowerCase().replace(/[\s_-]/g, "");
              const label = String(fixture.label || "").toLowerCase();
              return (stage === "final" || label.includes("final") || fixture.matchNumber === 74) && !fixture.played;
            });
            const qualifier1Played = fixtures.some((fixture) => isPlayoffStageFixture(fixture, "qualifier1") && fixture.played);
            const qualifier2Played = fixtures.some((fixture) => isPlayoffStageFixture(fixture, "qualifier2") && fixture.played);
            isTriggered = Boolean(finalFixture && qualifier1Played && qualifier2Played);
          } else if (template.requiresNonUserPlayoffSummary) {
            isTriggered = fixtures.some((fixture) => isPlayoffStageFixture(fixture, template.playoffSummaryStage)
              && fixture.played
              && fixture.teamA !== userTeamId
              && fixture.teamB !== userTeamId);
          } else if (template.requiresPlayoffPreview) {
            const leagueFixturesComplete = fixtures.some((fixture) => !fixture.stage && fixture.matchNumber <= 70)
              && fixtures.filter((fixture) => !fixture.stage && fixture.matchNumber <= 70).every((fixture) => fixture.played);
            const playoffsNotStarted = fixtures.some((fixture) => Boolean(fixture.stage) && !fixture.played);
            isTriggered = leagueFixturesComplete && playoffsNotStarted;
          } else {
            isTriggered = completedPercent === 100;
          }
          break;
        case "player_retirement":
          isTriggered = retirementPlayerDetected;
          break;
        case "player_century":
          isTriggered = centuryPlayerDetected;
          break;
        case "player_fivefer":
          isTriggered = fiveferPlayerDetected;
          break;
        case "player_season_benchmark":
          isTriggered = benchmarkPlayerDetected;
          break;
        case "player_rookie_spotlight":
          isTriggered = rookiePlayerDetected;
          break;
        case "player_milestone":
          {
            const allTeamsHaveSample = standings.length >= 8 && standings.every((standing) => standing.played >= 4);
            const topBatterStrikeRate = topScorer && topScorer.stats.balls > 0
              ? (topScorer.stats.runs / topScorer.stats.balls) * 100
              : 0;
            const topBatterHasForm = Boolean(
              topScorer
              && getPlayerMatches(topScorer.player.id) >= 4
              && topScorer.stats.runs >= 200
              && topBatterStrikeRate >= 130,
            );
            isTriggered = allTeamsHaveSample && topBatterHasForm;
          }
          break;
        case "league_standing":
          // Do not publish a league-wide playoff picture from the first handful
          // of results. Every franchise must have a meaningful sample first.
          isTriggered = standings.length >= 8
            && standings.every((standing) => standing.played >= 2)
            && playedFixtures.length >= standings.length * 2
            && completedPercent < 100
            && !playoffQualificationSettled;
          break;
        case "retire_young_toporder":
          isTriggered = findYoungRetiree((p) => Boolean(p.isOpener || p.hasBattedAt3)) !== undefined;
          break;
        case "retire_young_middle":
          isTriggered = findYoungRetiree((p) => Boolean(p.hasBattedAt4 || p.hasBattedAt5 || p.hasBattedAt6 || p.hasBattedAt7 || p.isFinisher)) !== undefined;
          break;
        case "retire_young_keeper":
          isTriggered = findYoungRetiree((p) => p.role === "WK-Batsman" || String(p.role).toLowerCase().includes("keeper") || Boolean(p.isWicketkeeper)) !== undefined;
          break;
        case "retire_young_bowler":
          isTriggered = findYoungRetiree((p) => p.role === "Pace Bowler" || p.role === "Spin Bowler" || (p.role === "All-Rounder" && p.currentBowling > p.currentBatting)) !== undefined;
          break;
        case "retire_ok_toporder":
          isTriggered = findOkRetiree((p) => Boolean(p.isOpener || p.hasBattedAt3)) !== undefined;
          break;
        case "retire_ok_middle":
          isTriggered = findOkRetiree((p) => Boolean(p.hasBattedAt4 || p.hasBattedAt5 || p.hasBattedAt6 || p.hasBattedAt7 || p.isFinisher)) !== undefined;
          break;
        case "retire_ok_keeper":
          isTriggered = findOkRetiree((p) => p.role === "WK-Batsman" || String(p.role).toLowerCase().includes("keeper") || Boolean(p.isWicketkeeper)) !== undefined;
          break;
        case "retire_ok_bowler":
          isTriggered = findOkRetiree((p) => p.role === "Pace Bowler" || p.role === "Spin Bowler" || (p.role === "All-Rounder" && p.currentBowling > p.currentBatting)) !== undefined;
          break;
        case "retire_good_toporder":
          isTriggered = findGoodRetiree((p) => Boolean(p.isOpener || p.hasBattedAt3)) !== undefined;
          break;
        case "retire_good_middle":
          isTriggered = findGoodRetiree((p) => Boolean(p.hasBattedAt4 || p.hasBattedAt5 || p.hasBattedAt6 || p.hasBattedAt7 || p.isFinisher)) !== undefined;
          break;
        case "retire_good_keeper":
          isTriggered = findGoodRetiree((p) => p.role === "WK-Batsman" || String(p.role).toLowerCase().includes("keeper") || Boolean(p.isWicketkeeper)) !== undefined;
          break;
        case "retire_good_bowler":
          isTriggered = findGoodRetiree((p) => p.role === "Pace Bowler" || p.role === "Spin Bowler" || (p.role === "All-Rounder" && p.currentBowling > p.currentBatting)) !== undefined;
          break;
        case "retire_vet_normal_toporder":
          isTriggered = findNormalVetRetiree((p) => Boolean(p.isOpener || p.hasBattedAt3)) !== undefined;
          break;
        case "retire_vet_normal_middle":
          isTriggered = findNormalVetRetiree((p) => Boolean(p.hasBattedAt4 || p.hasBattedAt5 || p.hasBattedAt6 || p.hasBattedAt7 || p.isFinisher)) !== undefined;
          break;
        case "retire_vet_normal_keeper":
          isTriggered = findNormalVetRetiree((p) => p.role === "WK-Batsman" || String(p.role).toLowerCase().includes("keeper") || Boolean(p.isWicketkeeper)) !== undefined;
          break;
        case "retire_vet_normal_bowler":
          isTriggered = findNormalVetRetiree((p) => p.role === "Pace Bowler" || p.role === "Spin Bowler" || (p.role === "All-Rounder" && p.currentBowling > p.currentBatting)) !== undefined;
          break;
        case "retire_legend_toporder":
          isTriggered = findLegendRetiree((p) => Boolean(p.isOpener || p.hasBattedAt3)) !== undefined;
          break;
        case "retire_legend_middle":
          isTriggered = findLegendRetiree((p) => Boolean(p.hasBattedAt4 || p.hasBattedAt5 || p.hasBattedAt6 || p.hasBattedAt7 || p.isFinisher)) !== undefined;
          break;
        case "retire_legend_keeper":
          isTriggered = findLegendRetiree((p) => p.role === "WK-Batsman" || String(p.role).toLowerCase().includes("keeper") || Boolean(p.isWicketkeeper)) !== undefined;
          break;
        case "retire_legend_bowler":
          isTriggered = findLegendRetiree((p) => p.role === "Pace Bowler" || p.role === "Spin Bowler" || (p.role === "All-Rounder" && p.currentBowling > p.currentBatting)) !== undefined;
          break;
        case "auction_bargain_cricbuzz":
          isTriggered = bargainStealPlayerDetected;
          break;
        case "auction_bargain_newsletter":
          isTriggered = bargainStealNewsletterDetected;
          break;
        case "auction_bigmoney_good":
          isTriggered = bigMoneyGoodDetected;
          break;
        case "auction_bigmoney_poor":
          isTriggered = bigMoneyPoorDetected;
          break;
        case "rookie_spotlight_newsletter":
          isTriggered = youngGunDetected;
          break;
        case "franchise_freefall_crisis": {
          const strugglingTeamPPWickets = (() => {
            if (!lastMatch || !strugglingTeamId) return 0;
            const simInn = lastMatch.simulation?.innings;
            if (!simInn) return 0;
            const batInn = simInn.find((inn: any) => inn.battingTeamId === strugglingTeamId);
            if (!batInn) return 0;
            const ppOvers = batInn.oversDetail.slice(0, 6);
            return ppOvers.reduce((sum: number, ov: any) => sum + ov.wickets, 0);
          })();
          const strugglingTeamPlayed = strugglingTeamId
            ? standings.find((standing) => standing.teamId === strugglingTeamId)?.played || 0
            : 0;
          isTriggered = Boolean(
            strugglingTeamId
            && strugglingTeamPlayed >= 3
            && strugglingTeamLosses >= 3
            && strugglingTeamLosses < 6
            && strugglingTeamPPWickets >= 2,
          );
          break;
        }
        case "mid_season_mvp": {
          const topTeamHasTop3OrangeOrPurple = (() => {
            const topTeamIdVal = standings[0]?.teamId;
            if (!topTeamIdVal) return false;
            const top3Scorers = Object.entries(playerStats)
              .map(([id, s]) => ({ id, runs: s.runs || 0 }))
              .sort((a, b) => b.runs - a.runs)
              .slice(0, 3);
            const top3Bowlers = Object.entries(playerStats)
              .map(([id, s]) => ({ id, wickets: s.wickets || 0 }))
              .sort((a, b) => b.wickets - a.wickets)
              .slice(0, 3);
            const hasBatter = top3Scorers.some(x => players[x.id]?.currentTeamId === topTeamIdVal);
            const hasBowler = top3Bowlers.some(x => players[x.id]?.currentTeamId === topTeamIdVal);
            return hasBatter || hasBowler;
          })();
          isTriggered = completedPercent >= 35 && completedPercent <= 65 && topTeamHasTop3OrangeOrPurple;
          break;
        }
        case "early_pace_setter":
          // A pace-setting story needs a real league sample, not six matches.
          isTriggered = playedFixtures.length >= 15
            && completedPercent < 50
            && standings.length >= 8
            && standings.every((standing) => standing.played >= 1);
          break;
        case "early_slow_starter":
          isTriggered = playedFixtures.length >= 15
            && completedPercent < 50
            && standings.length >= 8
            && standings.every((standing) => standing.played >= 2);
          break;
        case "early_table_shakeup":
          isTriggered = playedFixtures.length >= 15
            && completedPercent < 50
            && standings.length >= 8
            && standings.every((standing) => standing.played >= 2);
          break;
        case "early_warning_signs": {
          const hasStrugglingTeam = standings.length >= 9 && standings.slice(-2).some(s => s.lost >= 2);
          isTriggered = playedFixtures.length >= 15
            && completedPercent < 50
            && standings.length >= 8
            && standings.every((standing) => standing.played >= 2)
            && hasStrugglingTeam;
          break;
        }
        case "early_points_table":
          isTriggered = playedFixtures.length >= 15
            && completedPercent < 50
            && standings.length >= 8
            && standings.every((standing) => standing.played >= 2);
          break;
        case "early_form_tracker":
          isTriggered = playedFixtures.length >= 15
            && completedPercent < 50
            && standings.length >= 8
            && standings.every((standing) => standing.played >= 2);
          break;
        case "playoff_nrr_maze":
          isTriggered = completedPercent >= 70 && completedPercent < 100 && !playoffQualificationSettled && standings.length >= 5 && standings[3].points === standings[4].points;
          break;
        case "playoff_permutations":
          isTriggered = completedPercent >= 70 && completedPercent < 100 && !playoffQualificationSettled && standings.length >= 3 && standings[0].points - standings[2].points <= 2;
          break;
        case "playoff_squeaky_bum":
          isTriggered = completedPercent >= 70 && completedPercent < 100 && !playoffQualificationSettled && standings.length >= 6 && standings[3].points - standings[5].points <= 2;
          break;
        case "playoff_must_win":
          isTriggered = completedPercent >= 70 && completedPercent < 100 && !playoffQualificationSettled;
          break;
        case "playoff_nrr_calc":
          isTriggered = completedPercent >= 70 && completedPercent < 100 && !playoffQualificationSettled && standings.length >= 5 && standings[3].points === standings[4].points;
          break;
        case "playoff_top4_battle":
          isTriggered = completedPercent >= 70 && completedPercent < 100 && !playoffQualificationSettled;
          break;
        case "elimination_threshold": {
          const totalMatchesPerTeam = fixtures.length > 0 
            ? fixtures.filter(f => f.teamA === userTeamId || f.teamB === userTeamId).length 
            : 14;
          isTriggered = !playoffQualificationSettled && standings.some(s => s.points + (totalMatchesPerTeam - s.played) * 2 < (standings[3]?.points || 0));
          break;
        }
        case "elimination_brink": {
          const totalMatchesPerTeam = fixtures.length > 0 
            ? fixtures.filter(f => f.teamA === userTeamId || f.teamB === userTeamId).length 
            : 14;
          isTriggered = !playoffQualificationSettled && standings.some(s => s.points + (totalMatchesPerTeam - s.played) * 2 === (standings[3]?.points || 0) && s.played < totalMatchesPerTeam);
          break;
        }
        case "top2_q1_premium":
          isTriggered = completedPercent >= 80 && completedPercent < 100 && standings.length >= 3 && standings[0].points - standings[2].points <= 2;
          break;
        case "top2_spot_battle":
          isTriggered = completedPercent >= 80 && completedPercent < 100 && standings.length >= 2 && standings[0].points === standings[1].points;
          break;
        case "auction_review":
          isTriggered = playedFixtures.length >= 3
            && completedPercent < 35
            && valuationTopBuyAppearances >= 2
            && valuationTopBuyMeaningfulGames >= 2;
          break;
        case "post_auction_summary":
          isTriggered = playedFixtures.length === 0 && isAuctionCompleted && top3Buys.length > 0 && currentDate >= auctionDateKey && currentDate < disappearLimitDateKey;
          break;
        case "post_auction_retained_indians_only":
          isTriggered = playedFixtures.length === 0 && indianOnlyRetainedTeam !== null && currentDate >= dates.retentionDate && currentDate < disappearLimitDateKey;
          break;
        case "post_auction_retained_youngster":
          isTriggered = playedFixtures.length === 0 && youngsterRetainedTeam !== null && youngsterRetainedPlayer !== null && currentDate >= dates.retentionDate && currentDate < disappearLimitDateKey;
          break;
        case "post_auction_retained_strongest_core":
          isTriggered = playedFixtures.length === 0 && strongestRetainedTeam !== null && currentDate >= dates.retentionDate && currentDate < disappearLimitDateKey;
          break;
        case "post_auction_three_biggest_buys":
          isTriggered = playedFixtures.length === 0 && isAuctionCompleted && top3Buys.length >= 3 && currentDate >= auctionDateKey && currentDate < disappearLimitDateKey;
          break;
        case "post_auction_user_team_summary":
          isTriggered = playedFixtures.length === 0 && isAuctionCompleted && (teams[userTeamId]?.squad?.length || 0) > 0 && currentDate >= auctionDateKey && currentDate < disappearLimitDateKey;
          break;
        case "pre_season_fixtures_announced":
          // The schedule story appears once fixtures are available, from the official
          // announcement window (three weeks before the opener) until the season begins.
          isTriggered = fixtures.length > 0
            && playedFixtures.length === 0
            && currentDate >= fixtureAnnouncementDateKey
            && currentDate < seasonStartDateKey;
          break;
        case "franchise_form_surge":
          isTriggered = Boolean(surgingTeamId && surgingTeamWins >= 3 && surgingTeamWins < 6);
          break;
        case "franchise_extended_surge":
          isTriggered = Boolean(surgingTeamId && surgingTeamWins >= 6);
          break;
        case "franchise_freefall":
          isTriggered = Boolean(
            strugglingTeamId
            && (standings.find((standing) => standing.teamId === strugglingTeamId)?.played || 0) >= 3
            && playedFixtures.length >= 15
            && strugglingTeamLosses >= 3
            && strugglingTeamLosses < 6,
          );
          break;
        case "franchise_severe_freefall":
          isTriggered = Boolean(
            strugglingTeamId
            && (standings.find((standing) => standing.teamId === strugglingTeamId)?.played || 0) >= 6
            && playedFixtures.length >= 15
            && strugglingTeamLosses >= 6,
          );
          break;
      default:
          isTriggered = true;
      }

      // Completed league seasons should show dedicated post-season coverage,
      // not stale form, milestone or standings stories.
      if (completedPercent >= 100
        && template.triggerType !== "post_season"
        && !isRetirementArticleTrigger(template.triggerType)
        && !matchArticleTriggers.has(template.triggerType)) {
        isTriggered = false;
      }
      if (playoffHasStarted && (template.triggerType === "league_standing"
        || playoffScenarioTrigger(template.triggerType)
        || template.triggerType === "top2_q1_premium"
        || template.triggerType === "top2_spot_battle")) {
        isTriggered = false;
      }
      
      if (!isTriggered) return null;
      
      // 2. Perform token replacements
      let title = template.title;
      let subheading = template.subheading;
      let content = template.content;
      
      // Extract exact scorecard stats from lastMatch if available
      const battingA = lastMatch?.scorecard?.inningsA?.batting || [];
      const battingB = lastMatch?.scorecard?.inningsB?.batting || [];
      const bowlingA = lastMatch?.scorecard?.inningsA?.bowling || [];
      const bowlingB = lastMatch?.scorecard?.inningsB?.bowling || [];
      
      const isUserTeamA = lastMatch?.teamA === userTeamId;
      const userBatting = isUserTeamA ? battingA : battingB;
      const oppBatting = isUserTeamA ? battingB : battingA;
      const userBowling = isUserTeamA ? bowlingB : bowlingA;
      
      // Exact match top scorers/bowlers
      const allMatchBatting = [...battingA, ...battingB];
      const allMatchBowling = [...bowlingA, ...bowlingB];
      const matchTopScorer = userBatting.length > 0
        ? [...userBatting].sort((a, b) => (b.runs || 0) - (a.runs || 0))[0]
        : null;
        
      const matchTopBowler = userBowling.length > 0
        ? [...userBowling].sort((a, b) => (b.wickets || 0) - (a.wickets || 0) || (a.runsConceded || 0) - (b.runsConceded || 0))[0]
        : null;
        
      // Boundaries count conceded by user team bowlers (opponent fours + sixes)
      const oppFours = oppBatting.reduce((sum: number, b: any) => sum + (b.fours || 0), 0);
      const oppSixes = oppBatting.reduce((sum: number, b: any) => sum + (b.sixes || 0), 0);
      const bowlingBoundaryCount = oppFours + oppSixes;

      const venue = sim?.conditions?.stadiumName || "Eden Gardens";
      
      // Exact win margin format
      let winMargin = "a tight margin";
      if (lastMatch?.winner && lastMatch.scoreA && lastMatch.scoreB) {
        if (lastMatch.winner === sim?.battingFirstTeamId) {
          winMargin = `${marginVal} runs`;
        } else {
          winMargin = `${marginVal} wickets`;
        }
      }

      // Calculate exact powerplay runs (overs 0-5) in the first innings
      const firstInningsOvers = sim?.innings[0]?.oversDetail || [];
      const powerplayRuns = firstInningsOvers.slice(0, 6).reduce((sum: number, ov: any) => sum + ov.runs, 0);

      // Calculate struggling team's powerplay score in current match (if they played)
      let ppRunsVal = powerplayRuns;
      let ppWktsVal = 2; // Default fallback for crisis template
      if (strugglingTeamId && lastMatch && (lastMatch.teamA === strugglingTeamId || lastMatch.teamB === strugglingTeamId)) {
        const simInn = lastMatch.simulation?.innings;
        if (simInn) {
          const batInn = simInn.find((inn: any) => inn.battingTeamId === strugglingTeamId);
          if (batInn) {
            const ppOvers = batInn.oversDetail.slice(0, 6);
            ppRunsVal = ppOvers.reduce((sum: number, ov: any) => sum + ov.runs, 0);
            ppWktsVal = ppOvers.reduce((sum: number, ov: any) => sum + ov.wickets, 0);
          }
        }
      }

      // Calculate exact last 3 overs runs for user team's batting innings
      const userOversDetail = sim?.innings[userInningsIndex]?.oversDetail || [];
      const last3OversRuns = userOversDetail.slice(-3).reduce((sum: number, ov: any) => sum + ov.runs, 0);

      // Key Bowler Over (the over with the most wickets, or low economy)
      const winnerInningsIndex = lastMatch?.winner === sim?.innings[0]?.battingTeamId ? 1 : 0;
      const winnerBowlingOvers = sim?.innings[winnerInningsIndex]?.oversDetail || [];
      const bestOver = [...winnerBowlingOvers].sort((a, b) => b.wickets - a.wickets || a.runs - b.runs)[0];
      const keyBowlerOver = bestOver ? `${bestOver.number}th` : "N/A";

      // Opponent batting collapse detection (e.g. 3 wickets in a phase)
      const oppInningsIndex = userInningsIndex === 0 ? 1 : 0;
      const oppFow = sim?.innings[oppInningsIndex]?.fallOfWickets || [];
      let collapseWickets = 3;
      let collapseRuns = 15;
      if (oppFow.length >= 3) {
        let minDiff = 999;
        for (let i = 0; i <= oppFow.length - 3; i++) {
          const diff = oppFow[i + 2].score - oppFow[i].score;
          if (diff < minDiff) {
            minDiff = diff;
          }
        }
        collapseRuns = minDiff === 999 ? 15 : minDiff;
      }
      const keyPhaseOvers = "10-15";

      // Player of the match details
      const potmName = sim?.playerOfTheMatchName || matchTopScorer?.name || "Team Performance";
      let potmPerformance = "a solid team effort";
      if (sim?.playerOfTheMatchId) {
        const potmBatStats = [...battingA, ...battingB].find(b => b.id === sim.playerOfTheMatchId);
        const potmBowlStats = [...bowlingA, ...bowlingB].find(b => b.id === sim.playerOfTheMatchId);
        if (potmBatStats && (potmBatStats.runs || 0) > 0) {
          potmPerformance = `${potmBatStats.runs} runs off ${potmBatStats.balls} balls`;
        } else if (potmBowlStats) {
          potmPerformance = `${potmBowlStats.wickets} wickets for ${potmBowlStats.runsConceded} runs`;
        }
      }

      // Thrilling Win specific scorecard extractions
      const oppBattingCard = sim?.innings[oppInningsIndex]?.batting || [];
      const oppTopScorer = [...oppBattingCard].sort((a, b) => (b.runs || 0) - (a.runs || 0))[0];
      const opponentKeyBatter = oppTopScorer?.name || "Opponent Batter";
      const opponentKeyBatterRuns = String(oppTopScorer?.runs || 0);
      const opponentKeyBatterBalls = String(oppTopScorer?.balls || 0);

      // The second innings is always the chase. Using the opponent-relative
      // index here caused close-loss stories to read the first innings as the
      // final over, producing impossible required/scored combinations.
      const chasingInnings = sim?.innings[1];
      const chasingOvers = chasingInnings?.oversDetail || [];
      const lastOverDetail = chasingOvers.length > 0 ? chasingOvers[chasingOvers.length - 1] : null;
      const userDeathBowler = lastOverDetail?.bowlerName || matchTopBowler?.name || "Death Bowler";
      const userDeathBowlerAction = "held their lengths under pressure";
      const lastOverConcededRuns = lastOverDetail ? lastOverDetail.runs : 6;
      const lastOverWickets = lastOverDetail ? lastOverDetail.wickets : 1;
      const userMatchRuns = lastMatch ? (lastMatch.teamA === userTeamId ? lastMatch.scoreA?.runs || 0 : lastMatch.scoreB?.runs || 0) : 0;
      const opponentMatchRuns = lastMatch ? (lastMatch.teamA === userTeamId ? lastMatch.scoreB?.runs || 0 : lastMatch.scoreA?.runs || 0) : 0;
      const chaseTarget = sim?.innings[0] ? sim.innings[0].runs + 1 : opponentMatchRuns + 1;
      const chaseRunsBeforeFinalOver = chasingInnings && lastOverDetail
        ? Math.max(0, chasingInnings.runs - lastOverDetail.runs)
        : 0;
      const lastOverRequiredRuns = lastOverDetail
        ? Math.max(0, chaseTarget - chaseRunsBeforeFinalOver)
        : 0;

      const chasingLegalBalls = sim?.innings[oppInningsIndex]?.legalBalls || 0;
      const ballsRemaining = Math.max(0, 120 - chasingLegalBalls);
      
      const oppInningsOvers = sim?.innings[oppInningsIndex]?.oversDetail || [];
      const over19 = oppInningsOvers.find(o => o.number === 19);
      const penultimateOverRuns = over19 ? over19.runs : 14;

      const last3ChaseOvers = chasingOvers.slice(-3);
      const last3ChaseRuns = last3ChaseOvers.reduce((sum: number, ov: any) => sum + ov.runs, 0);
      const last3OversRequiredRuns = chasingInnings
        ? Math.max(0, chaseTarget - Math.max(0, chasingInnings.runs - last3ChaseRuns))
        : 0;

      const matchUserFinisher = [...userBatting]
        .filter((b, idx) => idx >= 4 && b.notOut)
        .sort((a, b) => (b.runs || 0) - (a.runs || 0))[0] || matchTopScorer;
      const userFinisherName = matchUserFinisher?.name || "Finisher";
      const userFinisherRuns = String(matchUserFinisher?.runs || 0);
      const userFinisherBalls = String(matchUserFinisher?.balls || 0);
      const userFinisherSixesCount = String(matchUserFinisher?.sixes || 0);

      const winningBallDelivery = lastOverDetail ? `over ${lastOverDetail.number}.${lastOverDetail.deliveries.length}` : "the last ball";

      const oppCatchDismissal = oppBattingCard.find(b => b.dismissal?.includes("c "));
      const fielderName = oppCatchDismissal ? oppCatchDismissal.dismissal.split("c ")[1]?.split(" b")[0] || "fielder" : "the fielder";
      const winningRunsHit = (matchUserFinisher?.sixes || 0) > 0 ? "a six" : "a boundary";

      // Heavy Defeat specific scorecard calculations
      const userBattedFirst = sim?.battingFirstTeamId === userTeamId;
      const userChoiceOption = userBattedFirst ? "bat first" : "bowl first";

      const userOversDetailInnings = sim?.innings[userInningsIndex]?.oversDetail || [];
      const userPowerplayRuns = userOversDetailInnings.slice(0, 6).reduce((sum: number, ov: any) => sum + ov.runs, 0);
      const userPowerplayWickets = userOversDetailInnings.slice(0, 6).reduce((sum: number, ov: any) => sum + ov.wickets, 0) || 2;

      // Legacy scorecards are keyed by fixture side (A/B), not simulation
      // innings order. Select the bowling card for the side the user batted in;
      // that card contains the opposition bowlers.
      const oppBowling = lastMatch?.teamA === userTeamId ? bowlingA : bowlingB;
      const oppTopBowler = oppBowling.length > 0
        ? [...oppBowling].sort((a, b) => (b.wickets || 0) - (a.wickets || 0) || (a.runsConceded || 0) - (b.runsConceded || 0))[0]
        : null;
      const oppStarBowler = oppTopBowler?.name || "Opposition Bowler";
      const oppStarBowlerWickets = String(oppTopBowler?.wickets || 0);
      const oppStarBowlerRuns = String(oppTopBowler?.runsConceded || 0);

      const opponentOversFaced = String(sim?.innings[oppInningsIndex]?.overs || 19.1);
      const opponentFinalOverNumber = String(lastOverDetail?.number ?? Math.floor(Number(opponentOversFaced) || 19));

      const userMiddleOvers = userOversDetailInnings.slice(6, 15);
      const userMiddleOversRuns = userMiddleOvers.reduce((sum: number, ov: any) => sum + ov.runs, 0);
      const userMiddleOversWickets = userMiddleOvers.reduce((sum: number, ov: any) => sum + ov.wickets, 0);

      const oppInningsObj = sim?.innings[oppInningsIndex];
      const userExtrasConceded = String(oppInningsObj?.extras?.total || 7);

      const userFow = sim?.innings[userInningsIndex]?.fallOfWickets || [];
      const userEarlyCollapseRuns = userFow.length >= 3 ? String(userFow[2].score) : "24";

      const oppOversDetail = sim?.innings[oppInningsIndex]?.oversDetail || [];
      const oppPowerplayRuns = oppOversDetail.slice(0, 6).reduce((sum: number, ov: any) => sum + ov.runs, 0);

      const dryOversRange = "8-13";
      
      const captainId = teams[userTeamId]?.captainContinuityId;
      const userCaptainName = resolveCaptainName(userTeamId);

      // Heartbreak specific scorecard extractions
      const oppMiddleOver = oppOversDetail.find(o => o.number === 15);
      const oppMiddleOversScore = oppMiddleOver 
        ? `${oppMiddleOver.scoreAfter}/${oppMiddleOver.wicketsAfter}` 
        : "105/3";

      const oppLastOverBoundaries = lastOverDetail?.deliveries?.filter((d: any) => d.runs === 4 || d.runs === 6).length || 1;
      const oppLast3OversRuns = oppOversDetail.slice(-3).reduce((sum: number, ov: any) => sum + ov.runs, 0);

      const oppFinisher = [...oppBattingCard]
        .filter((b, idx) => idx >= 4 && b.notOut)
        .sort((a, b) => (b.runs || 0) - (a.runs || 0))[0] || oppTopScorer;
      const oppFinisherName = oppFinisher?.name || "Finisher";
      const oppFinisherRuns = String(oppFinisher?.runs || 0);
      const oppFinisherBalls = String(oppFinisher?.balls || 0);

      const oppBowlerName = lastOverDetail?.bowlerName || oppStarBowler || "Opponent Bowler";

      const userInningsOversDetail = sim?.innings[userInningsIndex]?.oversDetail || [];
      const userOver19 = userInningsOversDetail.find(o => o.number === 19);
      const penultimateOverConceded = userOver19 ? userOver19.runs : 8;

      const userLastOver = userInningsOversDetail[userInningsOversDetail.length - 1];
      const userLastOverRuns = userLastOver ? userLastOver.runs : 6;

      const dotBallDeficit = "4";
      const userBatterName = matchUserFinisher?.name || matchTopScorer?.name || "Batter";
      const finalPreviewFixture = fixtures.find((fixture) => {
        const stage = String(fixture.stage || "").toLowerCase().replace(/[\s_-]/g, "");
        const label = String(fixture.label || "").toLowerCase();
        return (stage === "final" || label.includes("final") || fixture.matchNumber === 74) && !fixture.played;
      });
      const finalFixtureForPreview = finalPreviewFixture || finalResultFixture;
      const finalistAName = finalFixtureForPreview ? (teams[finalFixtureForPreview.teamA]?.name || "Finalist A") : "Finalist A";
      const finalistBName = finalFixtureForPreview ? (teams[finalFixtureForPreview.teamB]?.name || "Finalist B") : "Finalist B";
      const finalVenue = finalFixtureForPreview?.simulation?.conditions?.stadiumName || "the final venue";
      const finalWinnerId = finalResultFixture?.winner;
      const finalLoserId = finalResultFixture && finalWinnerId
        ? (finalResultFixture.teamA === finalWinnerId ? finalResultFixture.teamB : finalResultFixture.teamA)
        : undefined;
      const finalWinnerName = finalWinnerId ? (teams[finalWinnerId]?.name || "The champions") : "The champions";
      const finalLoserName = finalLoserId ? (teams[finalLoserId]?.name || "The runners-up") : "The runners-up";
      const finalWinnerScore = finalResultFixture && finalWinnerId
        ? (finalResultFixture.teamA === finalWinnerId ? finalResultFixture.scoreA : finalResultFixture.scoreB)
        : undefined;
      const finalLoserScore = finalResultFixture && finalLoserId
        ? (finalResultFixture.teamA === finalLoserId ? finalResultFixture.scoreA : finalResultFixture.scoreB)
        : undefined;
      const getFinalistPreviewStats = (teamId?: string) => {
        const table = standings.find((standing) => standing.teamId === teamId);
        const squadStats = Object.values(playerStats).filter((stat: any) => stat.teamId === teamId);
        const leadingBatter: any = [...squadStats].sort((a: any, b: any) => (b.runs || 0) - (a.runs || 0))[0];
        const leadingBowler: any = [...squadStats].sort((a: any, b: any) => (b.wickets || 0) - (a.wickets || 0))[0];
        const totalRuns = squadStats.reduce((sum: number, stat: any) => sum + (stat.runs || 0), 0);
        const totalBalls = squadStats.reduce((sum: number, stat: any) => sum + (stat.balls || 0), 0);
        const totalFours = squadStats.reduce((sum: number, stat: any) => sum + (stat.fours || 0), 0);
        const totalSixes = squadStats.reduce((sum: number, stat: any) => sum + (stat.sixes || 0), 0);
        const totalBowlingRuns = squadStats.reduce((sum: number, stat: any) => sum + (stat.runsConceded || 0), 0);
        const totalBowlingOvers = squadStats.reduce((sum: number, stat: any) => sum + (stat.oversBowled || 0), 0);
        const teamName = teams[teamId || ""]?.shortName || "TEAM";
        return {
          record: `${table?.won || 0}-${table?.lost || 0}`,
          points: String(table?.points || 0),
          nrr: `${(table?.nrr || 0) >= 0 ? "+" : ""}${(table?.nrr || 0).toFixed(3)}`,
          runs: String(leadingBatter?.runs || 0),
          batter: leadingBatter?.playerName || leadingBatter?.name || players[leadingBatter?.playerId || ""]?.name || `${teamName}'s leading batter`,
          wickets: String(leadingBowler?.wickets || 0),
          bowler: leadingBowler?.playerName || leadingBowler?.name || players[leadingBowler?.playerId || ""]?.name || `${teamName}'s leading bowler`,
          fours: String(totalFours),
          sixes: String(totalSixes),
          boundaries: String(totalFours + totalSixes),
          strikeRate: totalBalls > 0 ? ((totalRuns / totalBalls) * 100).toFixed(1) : "0.0",
          economy: totalBowlingOvers > 0 ? (totalBowlingRuns / totalBowlingOvers).toFixed(2) : "0.00"
        };
      };
      const finalistAStats = getFinalistPreviewStats(finalPreviewFixture?.teamA);
      const finalistBStats = getFinalistPreviewStats(finalPreviewFixture?.teamB);
      const playoffSummaryFixture = [...fixtures]
        .filter((fixture) => isPlayoffStageFixture(fixture, template.playoffSummaryStage) && fixture.played && fixture.teamA !== userTeamId && fixture.teamB !== userTeamId)
        .sort((a, b) => (a.matchNumber || 0) - (b.matchNumber || 0))
        .at(-1);
      const playoffWinnerId = playoffSummaryFixture?.winner;
      const playoffLoserId = playoffSummaryFixture && playoffWinnerId
        ? (playoffSummaryFixture.teamA === playoffWinnerId ? playoffSummaryFixture.teamB : playoffSummaryFixture.teamA)
        : undefined;
      const playoffStageLabel = template.playoffSummaryStage === "qualifier1" ? "Qualifier 1"
        : template.playoffSummaryStage === "qualifier2" ? "Qualifier 2" : "Eliminator";
      const playoffWinnerScore = playoffSummaryFixture && playoffWinnerId
        ? (playoffSummaryFixture.teamA === playoffWinnerId ? playoffSummaryFixture.scoreA : playoffSummaryFixture.scoreB)
        : undefined;
      const playoffLoserScore = playoffSummaryFixture && playoffLoserId
        ? (playoffSummaryFixture.teamA === playoffLoserId ? playoffSummaryFixture.scoreA : playoffSummaryFixture.scoreB)
        : undefined;
      const playoffWinnerCard = playoffSummaryFixture && playoffWinnerId
        ? (playoffSummaryFixture.teamA === playoffWinnerId ? playoffSummaryFixture.scorecard?.inningsA : playoffSummaryFixture.scorecard?.inningsB)
        : undefined;
      const playoffTopPerformer = playoffWinnerCard
        ? [...(playoffWinnerCard.batting || []), ...(playoffWinnerCard.bowling || [])].sort((a: any, b: any) => (b.runs || b.wickets || 0) - (a.runs || a.wickets || 0))[0]
        : undefined;
      const playoffTopPerformerBatting = playoffWinnerCard?.batting?.find((entry: any) => entry.id === playoffTopPerformer?.id);
      const playoffTopPerformerBowling = playoffWinnerCard?.bowling?.find((entry: any) => entry.id === playoffTopPerformer?.id);
      const playoffTopPerformerContribution = (() => {
        const name = playoffTopPerformer?.name || "The player of the match";
        const runs = Number(playoffTopPerformerBatting?.runs || 0);
        const balls = Number(playoffTopPerformerBatting?.balls || 0);
        const wickets = Number(playoffTopPerformerBowling?.wickets || 0);
        const conceded = Number(playoffTopPerformerBowling?.runsConceded || 0);
        const overs = Number(playoffTopPerformerBowling?.overs || 0);
        const variation = (playoffSummaryFixture?.matchNumber || 0) % 5;
        const battingDescriptions = [
          `${name} was named player of the match after driving the chase with ${runs} from ${balls} balls, giving ${teams[playoffWinnerId || ""]?.shortName || "the winners"} control when it mattered most.`,
          `${name} earned the player-of-the-match award for a composed ${runs}-run innings from ${balls} balls that set the platform for victory.`,
          `${name}'s ${runs} off ${balls} supplied the decisive batting weight, turning a tense playoff equation into a winning total.`,
          `${name} was the standout with ${runs} runs from ${balls} deliveries, combining scoring pressure with the key contribution of the innings.`,
          `${name} took charge of the winning innings, making ${runs} from ${balls} balls and ensuring the opposition never gained control.`
        ];
        const bowlingDescriptions = [
          `${name} was named player of the match after ripping through the opposition with ${wickets} wicket${wickets === 1 ? "" : "s"} for ${conceded} runs in ${overs} over${overs === 1 ? "" : "s"}.`,
          `${name}'s spell of ${wickets} for ${conceded} from ${overs} overs changed the shape of the knockout match and earned the player-of-the-match award.`,
          `${name} supplied the decisive breakthroughs, taking ${wickets} wicket${wickets === 1 ? "" : "s"} while conceding ${conceded} runs in ${overs} overs.`,
          `${name} kept the pressure relentless with ${wickets} wickets for ${conceded}, disrupting the opposition's best scoring phases.`,
          `${name} led the defensive effort, returning ${wickets} for ${conceded} in ${overs} overs and closing down the opponent's route to victory.`
        ];
        const allRoundDescriptions = [
          `${name} was named player of the match after contributing ${runs} from ${balls} balls and taking ${wickets} wicket${wickets === 1 ? "" : "s"} for ${conceded} runs, influencing both innings.`,
          `${name} produced a genuine all-round match-winning display: ${runs} runs from ${balls} balls followed by ${wickets} wicket${wickets === 1 ? "" : "s"} for ${conceded}.`,
          `${name} shaped the result in both disciplines, adding ${runs} off ${balls} and then striking ${wickets} time${wickets === 1 ? "" : "s"} for ${conceded} runs.`,
          `${name}'s two-pronged contribution—${runs} runs and ${wickets} wicket${wickets === 1 ? "" : "s"}—made the difference in a tightly contested playoff.`,
          `${name} delivered wherever the team needed it, scoring ${runs} from ${balls} balls and returning ${wickets} for ${conceded} with the ball.`
        ];
        if (runs > 0 && wickets > 0) return allRoundDescriptions[variation];
        if (runs > 0) return battingDescriptions[variation];
        if (wickets > 0) return bowlingDescriptions[variation];
        const winnerName = playoffWinnerId ? (teams[playoffWinnerId]?.name || "their team's") : "their team's";
        return `${name} was named player of the match for the decisive contribution that turned the knockout contest in ${winnerName} favour.`;
      })();
      const firstInnings = sim?.innings[0];
      const secondInnings = sim?.innings[1];
      const firstInningsTeamId = firstInnings?.battingTeamId || lastMatch?.teamA;
      const secondInningsTeamId = secondInnings?.battingTeamId || (firstInningsTeamId === lastMatch?.teamA ? lastMatch?.teamB : lastMatch?.teamA);
      const firstInningsBattingCard = firstInnings?.batting || [];
      const firstInningsPowerplayScorer = [...firstInningsBattingCard]
        .sort((a: any, b: any) => (b.runs || 0) - (a.runs || 0))[0]?.name || "the opening batters";
      const firstInningsTeamName = teams[firstInningsTeamId || ""]?.name || "the first innings side";
      const secondInningsTeamName = teams[secondInningsTeamId || ""]?.name || "the chasing side";
      const firstInningsScore = String(firstInnings?.runs ?? 0);
      const secondInningsScore = String(secondInnings?.runs ?? 0);
      const userPlayoffStageLabel = lastMatch?.stage
        ? String(lastMatch.stage).toLowerCase().includes("qualifier1") ? "Qualifier 1"
          : String(lastMatch.stage).toLowerCase().includes("qualifier2") ? "Qualifier 2"
            : String(lastMatch.stage).toLowerCase().includes("eliminator") ? "Eliminator" : "Playoff"
        : "Playoff";
      const userWonPlayoff = lastMatch?.winner === userTeamId;
      const userPlayoffMarginValue = userWonPlayoff
        ? (lastMatch?.teamA === userTeamId ? (lastMatch?.scoreA?.wickets || 0) : (lastMatch?.scoreB?.wickets || 0)) < 5
          ? Math.abs((lastMatch?.scoreA?.runs || 0) - (lastMatch?.scoreB?.runs || 0))
          : 0
        : Math.abs((lastMatch?.scoreA?.runs || 0) - (lastMatch?.scoreB?.runs || 0));
      const userPlayoffIsBig = userPlayoffMarginValue >= 40
        || (userWonPlayoff && (lastMatch?.teamA === userTeamId ? (lastMatch?.scoreB?.wickets || 0) : (lastMatch?.scoreA?.wickets || 0)) <= 3);
      const userPlayoffResultLabel = `${userPlayoffIsBig ? "Big" : "Small"} ${userWonPlayoff ? "win" : "loss"}`;
      const playoffOutcomeNarrative = userWonPlayoff
        ? userPlayoffStageLabel === "Qualifier 1"
          ? "The win sends them straight into the final."
          : userPlayoffStageLabel === "Qualifier 2"
            ? "The victory books their place in the final."
            : "The result keeps their title campaign alive and sends them into Qualifier 2."
        : userPlayoffStageLabel === "Qualifier 1"
          ? "They miss the direct route to the final but still have a second chance in Qualifier 2."
          : "The defeat ends their playoff campaign and their chance to reach the final.";
      const userPlayoffHeadline = userWonPlayoff
        ? userPlayoffStageLabel === "Qualifier 1"
          ? `${userTeamName} secure a direct route to the final in Qualifier 1`
          : userPlayoffStageLabel === "Qualifier 2"
            ? `${userTeamName} win Qualifier 2 to reach the final`
            : `${userTeamName} survive the Eliminator and keep their campaign alive`
        : userPlayoffStageLabel === "Qualifier 1"
          ? `${userTeamName} miss direct final route but live to fight another day`
          : userPlayoffIsBig
            ? `${userTeamName} are outclassed as their ${userPlayoffStageLabel} run ends`
            : `${userTeamName} fall short in a tense ${userPlayoffStageLabel} finish`;
      const userPlayoffLead = userWonPlayoff
          ? `${userTeamName} delivered when the knockout pressure peaked, overcoming ${lastMatchOpponent?.name || "the opposition"} in the ${userPlayoffStageLabel} with a composed performance under pressure.`
        : userPlayoffIsBig
          ? `${userTeamName} endured a one-sided ${userPlayoffStageLabel}, with ${lastMatchOpponent?.name || "the opposition"} dictating the contest from the opening exchanges.`
          : `${userTeamName} were beaten by ${lastMatchOpponent?.name || "the opposition"} in a closely contested ${userPlayoffStageLabel} where the decisive moments went against them.`;

      const tokens: Record<string, string> = {
        "{userTeamName}": userTeamName,
        "{userTeamShort}": userTeamShort,
        "{opponentName}": lastMatchOpponent?.name || "Opposition",
        "{opponentShort}": lastMatchOpponent?.shortName || "OPP",
        "{userRuns}": lastMatch ? String(lastMatch.teamA === userTeamId ? lastMatch.scoreA?.runs || 0 : lastMatch.scoreB?.runs || 0) : "0",
        "{userWickets}": lastMatch ? String(lastMatch.teamA === userTeamId ? lastMatch.scoreA?.wickets || 0 : lastMatch.scoreB?.wickets || 0) : "0",
        "{opponentRuns}": lastMatch ? String(lastMatch.teamA === userTeamId ? lastMatch.scoreB?.runs || 0 : lastMatch.scoreA?.runs || 0) : "0",
        "{opponentWickets}": lastMatch ? String(lastMatch.teamA === userTeamId ? lastMatch.scoreB?.wickets || 0 : lastMatch.scoreA?.wickets || 0) : "0",
        "{userPlayoffStageLabel}": userPlayoffStageLabel,
        "{userPlayoffResultLabel}": userPlayoffResultLabel,
        "{playoffOutcomeNarrative}": playoffOutcomeNarrative,
        "{userPlayoffHeadline}": userPlayoffHeadline,
        "{userPlayoffLead}": userPlayoffLead,
        
        "{leaderName}": standings[0]?.teamName || "Leader",
        "{leaderShort}": standings[0]?.shortName || "LDR",
        "{leaderPoints}": standings[0] ? String(standings[0].points) : "0",
        "{leaderNrr}": standings[0] ? `${standings[0].nrr >= 0 ? "+" : ""}${standings[0].nrr.toFixed(3)}` : "0.000",
        "{userNrr}": (() => {
          const userStanding = standings.find((standing) => standing.teamId === userTeamId);
          return userStanding ? `${userStanding.nrr >= 0 ? "+" : ""}${userStanding.nrr.toFixed(3)}` : "0.000";
        })(),
        "{nrrNarrative}": (() => {
          const userStanding = standings.find((standing) => standing.teamId === userTeamId);
          const nrr = userStanding?.nrr ?? 0;
          const formatted = `${nrr >= 0 ? "+" : ""}${nrr.toFixed(3)}`;
          return nrr < 0
            ? `The win is an important recovery step, although ${userTeamName}'s NRR remains negative at ${formatted}; further results and winning margins are needed to repair the table position.`
            : `${userTeamName} improve their NRR to ${formatted}, giving them a valuable cushion as the table develops.`;
        })(),
        
        "{footerName}": standings[standings.length - 1]?.teamName || "Bottom Team",
        "{footerShort}": standings[standings.length - 1]?.shortName || "BTM",
        "{footerPoints}": standings[standings.length - 1] ? String(standings[standings.length - 1].points) : "0",
        "{footerNrr}": standings[standings.length - 1] ? `${standings[standings.length - 1].nrr >= 0 ? "+" : ""}${standings[standings.length - 1].nrr.toFixed(3)}` : "0.000",

        "{venue}": venue,
        "{winMargin}": winMargin,
        "{powerplayRuns}": String(ppRunsVal),
        "{powerplayWickets}": String(ppWktsVal),
        "{last3OversRuns}": String(last3OversRuns),
        "{keyBowlerOver}": keyBowlerOver,
        "{keyPhaseOvers}": keyPhaseOvers,
        "{collapseWickets}": String(collapseWickets),
        "{collapseRuns}": String(collapseRuns),
        "{bowlingBoundaryCount}": String(bowlingBoundaryCount),
        "{potmName}": potmName,
        "{potmPerformance}": potmPerformance,
        "{starPlayerName}": potmName,

        "{opponentKeyBatter}": opponentKeyBatter,
        "{opponentKeyBatterRuns}": opponentKeyBatterRuns,
        "{opponentKeyBatterBalls}": opponentKeyBatterBalls,
        "{userDeathBowler}": userDeathBowler,
        "{userDeathBowlerAction}": userDeathBowlerAction,
        "{lastOverConcededRuns}": String(lastOverConcededRuns),
        "{lastOverWickets}": String(lastOverWickets),
        "{lastOverRequiredRuns}": String(lastOverRequiredRuns),
        "{ballsRemaining}": String(ballsRemaining),
        "{wicketsRemaining}": String(marginVal),
        "{penultimateOverRuns}": String(penultimateOverRuns),
        "{last3OversRequiredRuns}": String(last3OversRequiredRuns),
        "{userFinisherName}": userFinisherName,
        "{userFinisherRuns}": userFinisherRuns,
        "{userFinisherBalls}": userFinisherBalls,
        "{userFinisherSixesCount}": userFinisherSixesCount,
        "{winningBallDelivery}": winningBallDelivery,
        "{fielderName}": fielderName,
        "{winningRunsHit}": winningRunsHit,
        "{userHeroName}": potmName,

        "{userChoiceOption}": userChoiceOption,
        "{userPowerplayRuns}": String(userPowerplayRuns),
        "{userPowerplayWickets}": String(userPowerplayWickets),
        "{oppStarBowler}": oppStarBowler,
        "{oppStarBowlerWickets}": oppStarBowlerWickets,
        "{oppStarBowlerRuns}": oppStarBowlerRuns,
        "{opponentOversFaced}": opponentOversFaced,
        "{opponentFinalOverNumber}": opponentFinalOverNumber,
        "{userMiddleOversRuns}": String(userMiddleOversRuns),
        "{userMiddleOversWickets}": String(userMiddleOversWickets),
        "{userExtrasConceded}": userExtrasConceded,
        "{oppTopScorerName}": opponentKeyBatter,
        "{oppTopScorerRuns}": opponentKeyBatterRuns,
        "{oppTopScorerBalls}": opponentKeyBatterBalls,
        "{userEarlyCollapseRuns}": userEarlyCollapseRuns,
        "{oppPowerplayRuns}": String(oppPowerplayRuns),
        "{dryOversRange}": dryOversRange,
        "{userCaptainName}": userCaptainName,

        "{opponent.middleOversScore}": oppMiddleOversScore,
        "{opponent.lastOverBoundaries}": String(oppLastOverBoundaries),
        "{opponent.last3OversRuns}": String(oppLast3OversRuns),
        "{opponent.bowlerName}": oppBowlerName,
        "{opponent.finisherName}": oppFinisherName,
        "{opponent.finisherRuns}": oppFinisherRuns,
        "{opponent.finisherBalls}": oppFinisherBalls,
        "{penultimateOverConceded}": String(penultimateOverConceded),
        "{userLastOverRuns}": String(userLastOverRuns),
        "{user.lastOverRuns}": String(userLastOverRuns),
        "{dotBallDeficit}": dotBallDeficit,
        "{userBatterName}": userBatterName,
        "{playoffStageLabel}": playoffStageLabel || "Playoff match",
        "{playoffWinnerName}": teams[playoffWinnerId || ""]?.name || "The winners",
        "{playoffLoserName}": teams[playoffLoserId || ""]?.name || "The opposition",
        "{playoffVenue}": playoffSummaryFixture?.simulation?.conditions?.stadiumName || "the playoff venue",
        "{playoffWinnerScore}": playoffWinnerScore ? `${playoffWinnerScore.runs}/${playoffWinnerScore.wickets}` : "the winning score",
        "{playoffLoserScore}": playoffLoserScore ? `${playoffLoserScore.runs}/${playoffLoserScore.wickets}` : "the losing score",
        "{playoffTopPerformerName}": playoffTopPerformer?.name || "the match-winning unit",
        "{playoffTopPerformerContribution}": playoffTopPerformerContribution,
        "{finalistAName}": finalistAName,
        "{finalistBName}": finalistBName,
        "{finalVenue}": finalVenue,
        "{finalWinnerName}": finalWinnerName,
        "{finalLoserName}": finalLoserName,
        "{finalWinnerScore}": finalWinnerScore ? `${finalWinnerScore.runs}/${finalWinnerScore.wickets}` : "the winning score",
        "{finalLoserScore}": finalLoserScore ? `${finalLoserScore.runs}/${finalLoserScore.wickets}` : "the losing score",
        "{finalistARecord}": finalistAStats.record,
        "{finalistBRecord}": finalistBStats.record,
        "{finalistAPoints}": finalistAStats.points,
        "{finalistBPoints}": finalistBStats.points,
        "{finalistANrr}": finalistAStats.nrr,
        "{finalistBNrr}": finalistBStats.nrr,
        "{finalistABatter}": finalistAStats.batter,
        "{finalistBBatter}": finalistBStats.batter,
        "{finalistARuns}": finalistAStats.runs,
        "{finalistBRuns}": finalistBStats.runs,
        "{finalistABowler}": finalistAStats.bowler,
        "{finalistBBowler}": finalistBStats.bowler,
        "{finalistAWickets}": finalistAStats.wickets,
        "{finalistBWickets}": finalistBStats.wickets,
        "{finalistAFours}": finalistAStats.fours,
        "{finalistBFours}": finalistBStats.fours,
        "{finalistASixes}": finalistAStats.sixes,
        "{finalistBSixes}": finalistBStats.sixes,
        "{finalistABoundaries}": finalistAStats.boundaries,
        "{finalistBBoundaries}": finalistBStats.boundaries,
        "{finalistAStrikeRate}": finalistAStats.strikeRate,
        "{finalistBStrikeRate}": finalistBStats.strikeRate,
        "{finalistAEconomy}": finalistAStats.economy,
        "{finalistBEconomy}": finalistBStats.economy,
        "{firstInningsTeamName}": firstInningsTeamName,
        "{firstInningsPowerplayScorer}": firstInningsPowerplayScorer,
        "{firstInningsScore}": firstInningsScore,
        "{chasingTeamName}": secondInningsTeamName,
        "{chasingTeamScore}": secondInningsScore,
      };

      // Section 2: team_summaries: Mid-Season Report Card variables
      const topStandingsEntry = standings[0];
      const topTeamName = topStandingsEntry?.teamName || "Leaders";
      const topTeamShort = topStandingsEntry?.shortName || "LDR";
      const topTeamPoints = String(topStandingsEntry?.points || 0);
      const topTeamNrr = topStandingsEntry ? `${topStandingsEntry.nrr >= 0 ? "+" : ""}${topStandingsEntry.nrr.toFixed(3)}` : "0.000";
      const topTeamWins = String(topStandingsEntry?.won || 0);
      const topTeamMatchesPlayed = String(topStandingsEntry?.played || 0);
      const topTeamLeadingBatter = (teams[topStandingsEntry?.teamId || ""]?.squad || [])
        .map((id) => ({ player: players[id], stats: playerStats[id] }))
        .filter((entry) => entry.player && entry.stats)
        .sort((a, b) => (b.stats?.runs || 0) - (a.stats?.runs || 0))[0];
      const topTeamLeadingBatterName = topTeamLeadingBatter?.player?.name || "their leading batter";
      const topTeamLeadingBatterRuns = String(topTeamLeadingBatter?.stats?.runs || 0);

      const bottomStandingsEntry = standings[standings.length - 1];
      const bottomTeamName = bottomStandingsEntry?.teamName || "Laggards";
      const bottomTeamShort = bottomStandingsEntry?.shortName || "LAG";
      const bottomTeamPoints = String(bottomStandingsEntry?.points || 0);
      const bottomTeamWins = String(bottomStandingsEntry?.won || 0);
      const bottomTeamMatchesPlayed = String(bottomStandingsEntry?.played || 0);

      const secondStandingsEntry = standings[1] || topStandingsEntry;
      const secondTeamShort = secondStandingsEntry?.shortName || "SEC";

      const surpriseStandingsEntry = standings[2] || topStandingsEntry;
      const surpriseTeamName = surpriseStandingsEntry?.teamName || "Surprise Team";
      const surpriseTeamShort = surpriseStandingsEntry?.shortName || "SUR";
      const surpriseTeamPoints = String(surpriseStandingsEntry?.points || 0);
      const surpriseTeamTablePosition = "3rd";

      const goliathStandingsEntry = standings[standings.length - 2] || bottomStandingsEntry;
      const strugglingGoliathName = goliathStandingsEntry?.teamName || "Goliath";
      const strugglingGoliathShort = goliathStandingsEntry?.shortName || "GOL";
      const strugglingGoliathWins = String(goliathStandingsEntry?.won || 0);
      const strugglingGoliathCaptainName = resolveCaptainName(goliathStandingsEntry?.teamId);

      const p3 = standings[2]?.points || 0;
      const p7 = standings[6]?.points || 0;
      const middleTablePointsDifference = String(Math.abs(p3 - p7));
      const playoffCutoffPoints = standings[3]?.points ?? 0;
      const playoffContenders = standings.slice(4).filter((standing) => {
        const scheduledGames = fixtures.filter((fixture) => fixture.teamA === standing.teamId || fixture.teamB === standing.teamId).length;
        const maximumPoints = standing.points + Math.max(0, scheduledGames - standing.played) * 2;
        return maximumPoints >= playoffCutoffPoints;
      });

      const orangeCapPlayerName = topScorer?.player?.name || "Orange Cap Leader";
      const orangeCapRuns = String(topScorer?.stats?.runs || 0);
      const purpleCapPlayerName = topWicketTaker?.player?.name || "Purple Cap Leader";
      const purpleCapWickets = String(topWicketTaker?.stats?.wickets || 0);

      const seasonRemainingMatches = String(totalFixturesCount - playedFixtures.length);
      // Use one canonical points-table ordering for every article. This keeps
      // displayed positions consistent between surge and freefall stories,
      // including NRR tie-breaks.
      const rankedStandings = [...standings].sort((a, b) =>
        (b.points || 0) - (a.points || 0) || (Number(b.nrr) || 0) - (Number(a.nrr) || 0)
      );

      // Section 2: team_summaries: Franchise Form Surge variables
      const surgingTeam = surgingTeamId ? teams[surgingTeamId] : null;
      const surgingTeamName = surgingTeam?.name || "Surging Team";
      const surgingTeamShort = surgingTeam?.shortName || "SRG";
      const teamConsecutiveWins = String(surgingTeamWins);
      const surgingRankIndex = surgingTeamId ? rankedStandings.findIndex(s => s.teamId === surgingTeamId) : -1;
      const surgingPos = surgingRankIndex >= 0 ? surgingRankIndex + 1 : 4;
      const teamCurrentPosition = String(surgingPos);

      // Find top scorer and top bowler in the surging team's squad
      const surgingSquad = surgingTeam?.squad || [];
      const squadPlayers = surgingSquad
        .map(id => ({ player: players[id], stats: playerStats[id] }))
        .filter(x => x.player && x.stats);

      const hotPlayerVal = squadPlayers.sort((a, b) => (b.stats?.runs || 0) - (a.stats?.runs || 0))[0]?.player;
      const hotPlayerName = hotPlayerVal?.name || "Star Batter";
      let hotPlayerStreakRuns = "0";
      let hotPlayerStreakStrikeRate = "N/A";

      const keyBowlerVal = squadPlayers.sort((a, b) => (b.stats?.wickets || 0) - (a.stats?.wickets || 0))[0]?.player;
      const keyBowlerName = keyBowlerVal?.name || "Star Bowler";
      const keyBowlerAction = "controlling the attack";
      const bowlerStreakWickets = keyBowlerVal ? String(keyBowlerVal ? (keyBowlerVal && playerStats[keyBowlerVal.id]?.wickets || 0) : 0) : "0";

      const surgingTeamCaptainName = resolveCaptainName(surgingTeamId || undefined);

      // Build the standout's contribution from the exact fixtures in the
      // active winning streak. Never invent a second skill (for example,
      // wickets for a batter who took none).
      const surgingStreakFixtures = surgingTeamId
        ? playedFixturesChronological.filter((fixture) => fixture.teamA === surgingTeamId || fixture.teamB === surgingTeamId)
            .filter((fixture) => fixture.winner === surgingTeamId)
            .slice(-surgingTeamWins)
        : [];
      const streakPlayerTotals = new Map<string, { name: string; runs: number; balls: number; wickets: number }>();
      let streakPowerplayRuns = 0;
      let streakPowerplayWickets = 0;
      let streakDeathDots = 0;
      let streakDeathBalls = 0;
      surgingStreakFixtures.forEach((fixture) => {
        const batting = fixture.teamA === surgingTeamId
          ? (fixture.scorecard?.inningsA?.batting || [])
          : (fixture.scorecard?.inningsB?.batting || []);
        const bowling = fixture.teamA === surgingTeamId
          ? (fixture.scorecard?.inningsB?.bowling || [])
          : (fixture.scorecard?.inningsA?.bowling || []);
        batting.forEach((entry: any) => {
          const current = streakPlayerTotals.get(entry.id) || { name: entry.name, runs: 0, balls: 0, wickets: 0 };
          current.runs += Number(entry.runs) || 0;
          current.balls += Number(entry.balls) || 0;
          streakPlayerTotals.set(entry.id, current);
        });
        bowling.forEach((entry: any) => {
          const current = streakPlayerTotals.get(entry.id) || { name: entry.name, runs: 0, balls: 0, wickets: 0 };
          current.wickets += Number(entry.wickets) || 0;
          streakPlayerTotals.set(entry.id, current);
        });
        const battingInnings = fixture.teamA === surgingTeamId ? fixture.simulation?.innings?.find((i: any) => i.battingTeamId === surgingTeamId) : fixture.simulation?.innings?.find((i: any) => i.battingTeamId === surgingTeamId);
        // Use the first six overs by their position, rather than relying on
        // whether a simulator version labels the opening over 0 or 1.
        battingInnings?.oversDetail?.slice(0, 6).forEach((over: any) => {
          streakPowerplayRuns += Number(over.runs) || 0;
          streakPowerplayWickets += Number(over.wickets) || 0;
        });
        const bowlingInnings = fixture.simulation?.innings?.find((i: any) => i.bowlingTeamId === surgingTeamId);
        bowlingInnings?.oversDetail?.forEach((over: any) => {
          if (over.number >= 16) over.deliveries?.forEach((delivery: any) => { streakDeathBalls += delivery.isLegal ? 1 : 0; streakDeathDots += delivery.isLegal && (delivery.totalRuns || 0) === 0 ? 1 : 0; });
        });
      });
      const streakStandout = Array.from(streakPlayerTotals.values())
        .sort((a, b) => b.runs - a.runs || b.wickets - a.wickets)[0];
      const streakStandoutName = streakStandout?.name || hotPlayerName;
      const streakStandoutParts = [
        streakStandout && streakStandout.runs > 0 ? `${streakStandout.runs} runs` : "",
        streakStandout && streakStandout.wickets > 0 ? `${streakStandout.wickets} wickets` : "",
      ].filter(Boolean);
      const streakStandoutStats = streakStandoutParts.join(" & ") || "no recorded contribution";
      hotPlayerStreakRuns = String(streakStandout?.runs || 0);
      hotPlayerStreakStrikeRate = streakStandout && streakStandout.balls > 0 ? ((streakStandout.runs / streakStandout.balls) * 100).toFixed(1) : "N/A";
      const streakPowerplayRunRate = surgingStreakFixtures.length > 0 ? (streakPowerplayRuns / (surgingStreakFixtures.length * 6)).toFixed(1) : "N/A";
      const streakPowerplayWicketRate = surgingStreakFixtures.length > 0 ? (streakPowerplayWickets / surgingStreakFixtures.length).toFixed(1) : "N/A";
      const streakDeathDotPercentage = streakDeathBalls > 0 ? ((streakDeathDots / streakDeathBalls) * 100).toFixed(1) : "N/A";

      // Do not invent tactical run-rate splits when ball-by-ball evidence is
      // unavailable. Templates requiring these values remain unpublished.
      const surgingTeamOldRunRate = "N/A";
      const surgingTeamNewRunRate = "N/A";

      // Section 2: team_summaries: Franchise Freefall variables
      const strugglingTeam = strugglingTeamId ? teams[strugglingTeamId] : null;
      const strugglingTeamName = strugglingTeam?.name || "Struggling Team";
      const strugglingTeamShort = strugglingTeam?.shortName || "STRG";
      const teamConsecutiveLosses = String(strugglingTeamLosses);
      const strugglingRankIndex = strugglingTeamId ? rankedStandings.findIndex(s => s.teamId === strugglingTeamId) : -1;
      const strugglingPos = strugglingRankIndex >= 0 ? strugglingRankIndex + 1 : 10;
      const strugglingTeamCurrentPosition = String(strugglingPos);

      // Find top scorer in struggling squad
      const strugglingSquad = strugglingTeam?.squad || [];
      const strugglingSquadPlayers = strugglingSquad
        .map(id => ({ player: players[id], stats: playerStats[id] }))
        .filter(x => x.player && x.player.currentTeamId === strugglingTeamId && x.stats);
      const strugglingHotPlayer = strugglingSquadPlayers.sort((a, b) => (b.stats?.runs || 0) - (a.stats?.runs || 0))[0]?.player;
      
      const strugglingTeamCaptainName = resolveCaptainName(strugglingTeamId || undefined);

      const strugglingMiddleOrderPlayer = (strugglingTeam?.squad || [])
        .map((id) => players[id])
        .filter((player): player is Player => Boolean(player))
        .filter((player) => player.currentTeamId === strugglingTeamId)
        .filter((player) => Boolean(player.hasBattedAt4 || player.hasBattedAt5 || player.hasBattedAt6 || player.hasBattedAt7 || player.isFinisher) && (playerStats[player.id]?.runs || 0) > 0)
        .sort((a, b) => (playerStats[b.id]?.runs || 0) - (playerStats[a.id]?.runs || 0))[0];
      const strugglingTopScorer = strugglingMiddleOrderPlayer;
      const strugglingLossFixtures: typeof fixtures = [];
      if (strugglingTeamId) {
        for (let index = playedFixturesChronological.length - 1; index >= 0; index -= 1) {
          const fixture = playedFixturesChronological[index];
          const loserId = fixture.winner === fixture.teamA ? fixture.teamB : fixture.teamA;
          if (loserId !== strugglingTeamId) continue;
          strugglingLossFixtures.unshift(fixture);
          if (strugglingLossFixtures.length >= strugglingTeamLosses) break;
        }
      }
      const latestStrugglingLoss = strugglingLossFixtures[strugglingLossFixtures.length - 1];
      const latestStrugglingBatting = latestStrugglingLoss
        ? (latestStrugglingLoss.teamA === strugglingTeamId
          ? (latestStrugglingLoss.scorecard?.inningsA?.batting || [])
          : (latestStrugglingLoss.scorecard?.inningsB?.batting || []))
        : [];
      const latestStrugglingTopScorer = [...latestStrugglingBatting]
        .sort((a: any, b: any) => (b.runs || 0) - (a.runs || 0))[0];
      const strugglingLatestTopScorerName = latestStrugglingTopScorer?.name || strugglingHotPlayer?.name || "the top scorer";
      const strugglingLatestTopScorerRuns = String(latestStrugglingTopScorer?.runs || 0);
      const strugglingMatchMiddleOrderPlayer = [...latestStrugglingBatting]
        .filter((entry: any) => entry.battingPosition >= 4
          && entry.battingPosition <= 7
          && (entry.runs || 0) > 0
          && Boolean(entry.id)
          && (strugglingTeam?.squad || []).includes(entry.id)
          && players[entry.id]?.currentTeamId === strugglingTeamId)
        .sort((a: any, b: any) => (b.runs || 0) - (a.runs || 0))[0];
      const strugglingMatchMiddleOrderName = strugglingMatchMiddleOrderPlayer?.name || strugglingMiddleOrderPlayer?.name || "the middle order";
      const strugglingPowerplaySamples = strugglingLossFixtures.map((fixture) => {
        const simulationInnings = fixture.simulation?.innings.find((innings) => innings.battingTeamId === strugglingTeamId)
          || fixture.simulation?.innings[fixture.teamA === strugglingTeamId ? 0 : 1];
        const powerplayOvers = simulationInnings?.oversDetail.slice(0, 6) || [];
        return {
          runs: powerplayOvers.reduce((sum, over) => sum + over.runs, 0),
          wickets: powerplayOvers.reduce((sum, over) => sum + over.wickets, 0),
        };
      }).filter((sample) => sample.runs > 0 || sample.wickets > 0);
      const strugglingPowerplayRuns = strugglingPowerplaySamples.length > 0
        ? (strugglingPowerplaySamples.reduce((sum, sample) => sum + sample.runs, 0) / strugglingPowerplaySamples.length / 6).toFixed(1)
        : "N/A";
      const strugglingPowerplayWickets = strugglingPowerplaySamples.length > 0
        ? (strugglingPowerplaySamples.reduce((sum, sample) => sum + sample.wickets, 0) / strugglingPowerplaySamples.length).toFixed(1)
        : "N/A";
      const latestStrugglingPowerplayScore = (() => {
        const innings = latestStrugglingLoss?.simulation?.innings.find((entry) => entry.battingTeamId === strugglingTeamId)
          || latestStrugglingLoss?.simulation?.innings[latestStrugglingLoss?.teamA === strugglingTeamId ? 0 : 1];
        if (!innings) return "N/A";
        const overs = innings.oversDetail.slice(0, 6);
        const runs = overs.reduce((sum, over) => sum + over.runs, 0);
        const wickets = overs.reduce((sum, over) => sum + over.wickets, 0);
        return `${runs}/${wickets}`;
      })();
      const strugglingCollapseSamples = strugglingLossFixtures.map((fixture) => {
        const innings = fixture.simulation?.innings.find((entry) => entry.battingTeamId === strugglingTeamId)
          || fixture.simulation?.innings[fixture.teamA === strugglingTeamId ? 0 : 1];
        const middleWickets = (innings?.fallOfWickets || []).filter((fall) => fall.legalBall >= 36 && fall.legalBall <= 90);
        if (middleWickets.length < 2) return null;
        const window = middleWickets.slice(-3);
        return { runs: Math.max(0, window[window.length - 1].score - window[0].score), wickets: window.length };
      }).filter((sample): sample is { runs: number; wickets: number } => Boolean(sample));
      const strugglingCollapseRuns = strugglingCollapseSamples.length > 0
        ? (strugglingCollapseSamples.reduce((sum, sample) => sum + sample.runs, 0) / strugglingCollapseSamples.length).toFixed(0)
        : "N/A";
      const strugglingCollapseWickets = strugglingCollapseSamples.length > 0
        ? (strugglingCollapseSamples.reduce((sum, sample) => sum + sample.wickets, 0) / strugglingCollapseSamples.length).toFixed(1)
        : "N/A";

      // Fixture announcement analysis: teamA is the scheduled home side in the
      // generated schedule, so this gives the announcement article real opening,
      // travel and long-stretch details instead of generic copy.
      const userSeasonFixtures = [...(fixtures || [])]
        .filter((fixture) => fixture.teamA === userTeamId || fixture.teamB === userTeamId)
        .sort((a, b) => (a.matchNumber || 0) - (b.matchNumber || 0));
      const fixtureLocation = (fixture: NewsFixture) => fixture.teamA === userTeamId ? "home" : "away";
      const openingFixture = userSeasonFixtures[0];
      const openingLocation = openingFixture ? fixtureLocation(openingFixture) : "home";
      const openingOpponent = openingFixture
        ? teams[openingFixture.teamA === userTeamId ? openingFixture.teamB : openingFixture.teamA]?.name || "the opening opponent"
        : "the opening opponent";
      const openingDate = openingFixture?.date ? formatDate(openingFixture.date) : "the opening matchday";
      let longestHome = { length: 0, start: 0, end: 0 };
      let longestAway = { length: 0, start: 0, end: 0 };
      let runType: "home" | "away" | null = null;
      let runStart = 0;
      userSeasonFixtures.forEach((fixture, index) => {
        const location = fixtureLocation(fixture);
        if (location !== runType) {
          if (runType) {
            const run = { length: index - runStart, start: runStart + 1, end: index };
            if (runType === "home" && run.length > longestHome.length) longestHome = run;
            if (runType === "away" && run.length > longestAway.length) longestAway = run;
          }
          runType = location;
          runStart = index;
        }
        if (index === userSeasonFixtures.length - 1 && runType) {
          const run = { length: index - runStart + 1, start: runStart + 1, end: index + 1 };
          if (runType === "home" && run.length > longestHome.length) longestHome = run;
          if (runType === "away" && run.length > longestAway.length) longestAway = run;
        }
      });
      const fixtureStretchText = (run: { length: number; start: number; end: number }, label: string) => (
        run.length >= 2 ? `${run.length} consecutive ${label} fixtures (Matches ${run.start}-${run.end})` : `no extended ${label} run`
      );
      const fixtureOverviewBase = userSeasonFixtures.length > 0
        ? `${userTeamShort} begin the season ${openingLocation} against ${openingOpponent} on ${openingDate}. The schedule contains ${userSeasonFixtures.length} league fixtures, including ${fixtureStretchText(longestHome, "home")} and ${fixtureStretchText(longestAway, "away")}.`
        : "The fixture list is available, but the user team's opening opponent and venue sequence are still being finalised.";
      const userFixturesOverviewCricinfo = `${fixtureOverviewBase} The opening phase will shape the campaign: ${openingLocation === "home" ? "home advantage gives them an early platform, but the travel burden arrives later" : "they begin on the road, testing their squad depth before home fixtures arrive"}. Analysts will watch how the long stretches affect rotation and tactical selection.`;
      const userFixturesOverviewCricbuzz = `SCHEDULE CHECK: ${fixtureOverviewBase} Watch the ${longestAway.length >= 2 ? `${longestAway.length}-match away trip` : "away assignments"} and the ${longestHome.length >= 2 ? `${longestHome.length}-game home stretch` : "home run"} closely — those blocks could define the points haul.`;
      const userFixturesOverviewNewsletter = `FIXTURE MAP\n\n• Starts: ${openingLocation.toUpperCase()} vs ${openingOpponent} (${openingDate})\n• Home stretch: ${fixtureStretchText(longestHome, "home")}\n• Away stretch: ${fixtureStretchText(longestAway, "away")}\n\nThe opening venue and longest travel block should guide squad rotation and early-season planning.`;

      const extraTokens: Record<string, string> = {
        "{seasonMatchesPlayed}": String(playedFixtures.length),
        "{seasonTotalMatches}": String(totalFixturesCount),
        "{seasonCompletionPercentage}": completedPercent.toFixed(0),
        "{seasonRemainingMatches}": seasonRemainingMatches,
        "{cricinfoTop3Buys}": cricinfoTop3Text,
        "{cricbuzzTop3Buys}": cricbuzzTop3Text,
        "{newsletterTop3Buys}": newsletterTop3Text,
        "{userFixturesOverviewCricinfo}": userFixturesOverviewCricinfo,
        "{userFixturesOverviewCricbuzz}": userFixturesOverviewCricbuzz,
        "{userFixturesOverviewNewsletter}": userFixturesOverviewNewsletter,
        "{userSquadOverviewCricinfo}": userSquadOverviewCricinfo,
        "{userSquadOverviewCricbuzz}": userSquadOverviewCricbuzz,
        "{userSquadOverviewNewsletter}": userSquadOverviewNewsletter,
        "{topTeamName}": topTeamName,
        "{topTeamShort}": topTeamShort,
        "{topTeamPoints}": topTeamPoints,
        "{topTeamNrr}": topTeamNrr,
        "{topTeamWins}": topTeamWins,
        "{topTeamMatchesPlayed}": topTeamMatchesPlayed,
        "{topTeamLeadingBatterName}": topTeamLeadingBatterName,
        "{topTeamLeadingBatterRuns}": topTeamLeadingBatterRuns,
        "{bottomTeamName}": bottomTeamName,
        "{bottomTeamShort}": bottomTeamShort,
        "{bottomTeamPoints}": bottomTeamPoints,
        "{bottomTeamWins}": bottomTeamWins,
        "{bottomTeamMatchesPlayed}": bottomTeamMatchesPlayed,
        "{secondTeamShort}": secondTeamShort,
        "{topTeamMiddleOversRunRate}": "N/A",
        "{bottomTeamPowerplayConcededRuns}": "N/A",
        "{topTeamBallsPerBoundary}": "N/A",
        "{secondTeamDeathEconomy}": "N/A",
        "{bottomTeamDotBallPercentage}": "N/A",
        "{surpriseTeamName}": surpriseTeamName,
        "{surpriseTeamShort}": surpriseTeamShort,
        "{surpriseTeamPoints}": surpriseTeamPoints,
        "{surpriseTeamTablePosition}": surpriseTeamTablePosition,
        "{strugglingGoliathName}": strugglingGoliathName,
        "{strugglingGoliathShort}": strugglingGoliathShort,
        "{strugglingGoliathWins}": strugglingGoliathWins,
        "{strugglingGoliathCaptainName}": strugglingGoliathCaptainName,
        "{middleTablePointsDifference}": middleTablePointsDifference,
        "{orangeCapPlayerName}": orangeCapPlayerName,
        "{orangeCapRuns}": orangeCapRuns,
        "{purpleCapPlayerName}": purpleCapPlayerName,
        "{purpleCapWickets}": purpleCapWickets,

        "{qualifier1Short}": standings[0]?.shortName || "Q1",
        "{qualifier2Short}": standings[1]?.shortName || "Q2",
        "{qualifier3Short}": standings[2]?.shortName || "Q3",
        "{qualifier4Short}": standings[3]?.shortName || "Q4",
        "{qualifier4Name}": standings[3]?.teamName || "Qualifier 4",
        "{qualifiersPowerplayRunRate}": "N/A",
        "{nonQualifiersPowerplayRunRate}": "N/A",
        "{bottomTeamDeathEconomy}": "N/A",
        "{bottomTeam1Short}": standings[standings.length - 2]?.shortName || "B1",
        "{bottomTeam1Name}": standings[standings.length - 2]?.teamName || "Bottom Team 1",
        "{bottomTeam1Position}": String(standings.length - 1),
        "{bottomTeam1MiddleOrderAverage}": "N/A",
        "{bottomTeam2Short}": standings[standings.length - 1]?.shortName || "B2",
        "{bottomTeam2Name}": standings[standings.length - 1]?.teamName || "Bottom Team 2",
        "{bottomTeam2ExtrasCount}": "N/A",
        "{leagueSpinWicketsPercentage}": "N/A",
        "{strugglingGoliathPosition}": "N/A",
        "{retainedTeamName}": indianOnlyRetainedTeam?.name || youngsterRetainedTeam?.name || strongestRetainedTeam?.name || "Retaining Team",
        "{retainedTeamShort}": indianOnlyRetainedTeam?.shortName || youngsterRetainedTeam?.shortName || strongestRetainedTeam?.shortName || "RET",
        "{retainedPlayerCount}": String(indianOnlyRetainedTeam?.retainedPlayers?.length || 0),
        "{youngsterName}": youngsterRetainedPlayer?.name || "Young Star",
        "{youngsterAge}": youngsterRetainedPlayer ? String(youngsterRetainedPlayer.age) : "N/A",
        "{youngsterPotential}": youngsterRetainedPlayer ? String(Math.max(youngsterRetainedPlayer.potentialBatting, youngsterRetainedPlayer.potentialBowling)) : "N/A",
        "{retainedCoreRating}": strongestRetainedRating > 0 ? strongestRetainedRating.toFixed(1) : "N/A",

        "{surgingTeamName}": surgingTeamName,
        "{surgingTeamShort}": surgingTeamShort,
        "{teamConsecutiveWins}": teamConsecutiveWins,
        "{teamCurrentPosition}": teamCurrentPosition,
        "{strugglingTeamCurrentPosition}": strugglingTeamCurrentPosition,
        "{strugglingLatestTopScorerName}": strugglingLatestTopScorerName,
        "{strugglingLatestTopScorerRuns}": strugglingLatestTopScorerRuns,
        "{surgingTeamStreakPowerplayRuns}": streakPowerplayRunRate,
        "{surgingTeamStreakPowerplayWickets}": streakPowerplayWicketRate,
        "{hotPlayerName}": hotPlayerName,
        "{hotPlayerStreakRuns}": hotPlayerStreakRuns,
        "{hotPlayerStreakStrikeRate}": hotPlayerStreakStrikeRate,
        "{surgingTeamStreakDotBallPercentage}": streakDeathDotPercentage,
        "{keyPlayerName}": streakStandoutName,
        "{keyPlayerBattingPosition}": "N/A",
        "{keyBowlerName}": keyBowlerName,
        "{surgingTeamOldRunRate}": surgingTeamOldRunRate,
        "{surgingTeamNewRunRate}": surgingTeamNewRunRate,
        "{starPlayerName}": strugglingMatchMiddleOrderName,
        "{starPlayerStreakRuns}": hotPlayerStreakRuns,
        "{bowlerStreakWickets}": bowlerStreakWickets,
        "{surgingTeamCaptainName}": surgingTeamCaptainName === "Captain" ? "The captain" : surgingTeamCaptainName,
        "{keyBowlerAction}": keyBowlerAction,
        "{heroPlayerName}": hotPlayerName,
        "{keyPlayerStreakStats}": streakStandoutStats,

        "{teamPoints}": String(standings.find(s => s.teamId === surgingTeamId)?.points || 0),
        "{surgingTeamStreakDeathEconomy}": "N/A",
        "{surgingTeamStreakRunsPerOver}": "N/A",
        "{starPlayerStreakAverage}": "N/A",
        "{starPlayerStreakFiftyCount}": "N/A",
        "{surgingTeamStreakSixesCount}": "N/A",
        "{keyPlayerStreakWickets}": streakStandout ? String(streakStandout.wickets) : "0",
        "{bowler.streakWickets}": bowlerStreakWickets,
        "{bowler.name}": keyBowlerName,
        "{keyPlayer.streakWickets}": streakStandout ? String(streakStandout.wickets) : "0",
        "{keyPlayer.streakRuns}": hotPlayerStreakRuns,
        "{keyPlayer.name}": hotPlayerName,

        "{strugglingTeamName}": strugglingTeamName,
        "{strugglingTeamShort}": strugglingTeamShort,
        "{teamConsecutiveLosses}": teamConsecutiveLosses,
        "{strugglingTeamStreakPowerplayWickets}": strugglingPowerplayWickets,
        "{strugglingTeamStreakPowerplayRunRate}": strugglingPowerplayRuns,
        "{starPlayer.name}": strugglingMatchMiddleOrderName,
        "{starPlayer.streakRuns}": hotPlayerStreakRuns,
        "{starPlayer.streakAverage}": "N/A",
        "{strugglingTeamStreakCollapseRuns}": strugglingCollapseRuns,
        "{strugglingTeamStreakCollapseWickets}": strugglingCollapseWickets,
        "{coach.name}": "the coaching staff",
        "{coachName}": "the coaching staff",
        "{strugglingTeamStreakDeathEconomy}": "N/A",
        "{strugglingTeamDotBallPercentage}": "N/A",
        "{strugglingTeamRecentPowerplayRuns}": strugglingPowerplayRuns,
        "{strugglingTeamRecentPowerplayScore}": latestStrugglingPowerplayScore,
        "{captain.name}": strugglingTeamCaptainName,
        "{strugglingTeamCaptainName}": strugglingTeamCaptainName,
        "{strugglingTeamLast3OversConceded}": "N/A",
        "{strugglingTeamTotalRuns}": latestStrugglingLoss ? String(latestStrugglingLoss.teamA === strugglingTeamId ? latestStrugglingLoss.scoreA?.runs || 0 : latestStrugglingLoss.scoreB?.runs || 0) : "0",
        "{topScorer.name}": strugglingHotPlayer?.name || "Star Player",
        "{topScorer.runs}": String(strugglingHotPlayer ? (playerStats[strugglingHotPlayer.id]?.runs || 0) : 0),
      };

      // Section 4: tournament_league additional tokens
      const topTeamObj = standings[0];
      const secondTeamObj = standings[1] || topTeamObj;
      const thirdTeamObj = standings[2] || topTeamObj;
      const fourthTeamObj = standings[3] || topTeamObj;
      const fifthTeamObj = standings[4] || topTeamObj;
      const sixthTeamObj = standings[5] || topTeamObj;
      const bottomTeamObj = standings[standings.length - 1];

      // Topic 1
      extraTokens["{topTeamBoundaryRate}"] = "N/A";
      extraTokens["{secondTeamName}"] = secondTeamObj?.teamName || "Second Team";
      extraTokens["{secondTeamPoints}"] = String(secondTeamObj?.points || 0);
      extraTokens["{chasingTeamShort}"] = secondTeamObj?.shortName || "SEC";
      
      // Struggling team for early season (bottom 2 teams)
      const earlyStrugglingTeam = standings[standings.length - 1] || topTeamObj;
      const earlyStrugglingTeamId = earlyStrugglingTeam?.teamId;
      const earlyTeamLeagueFixtures = earlyStrugglingTeamId
        ? (fixtures || []).filter((fixture) => (
          (fixture.teamA === earlyStrugglingTeamId || fixture.teamB === earlyStrugglingTeamId)
          && !["qualifier1", "eliminator", "qualifier2", "final"].includes(String(fixture.stage || "").toLowerCase())
        ))
        : [];
      const earlyTeamPlayedFixtures = earlyTeamLeagueFixtures.filter((fixture) => fixture.played);
      const earlyTeamRemainingGames = Math.max(0, earlyTeamLeagueFixtures.length - earlyTeamPlayedFixtures.length);
      const openingStandValues = earlyTeamPlayedFixtures
        .map((fixture) => {
          // This metric describes what the struggling team's bowling unit
          // allowed, so use the opponent's opening partnership—not its own.
          const innings = fixture.simulation?.innings?.find((entry: any) => entry.battingTeamId !== earlyStrugglingTeamId);
          const openingPartnership = innings?.partnerships?.[0];
          return typeof openingPartnership?.runs === "number" ? openingPartnership.runs : null;
        })
        .filter((value): value is number => value !== null);
      const averageOpeningStand = openingStandValues.length > 0
        ? (openingStandValues.reduce((sum, value) => sum + value, 0) / openingStandValues.length).toFixed(1)
        : "N/A";
      extraTokens["{strugglingTeamName}"] = earlyStrugglingTeam?.teamName || "Struggling Team";
      extraTokens["{strugglingTeamShort}"] = earlyStrugglingTeam?.shortName || "STRG";
      const earlyTeamRankIndex = earlyStrugglingTeamId ? rankedStandings.findIndex((standing) => standing.teamId === earlyStrugglingTeamId) : -1;
      extraTokens["{strugglingTeamPosition}"] = String(earlyTeamRankIndex >= 0 ? earlyTeamRankIndex + 1 : standings.length);
      extraTokens["{strugglingTeamPoints}"] = String(earlyStrugglingTeam?.points || 0);
      const earlyPowerplaySamples = earlyTeamPlayedFixtures.map((fixture) => {
        const innings = fixture.simulation?.innings?.find((entry) => entry.battingTeamId === earlyStrugglingTeamId);
        const overs = innings?.oversDetail?.slice(0, 6) || [];
        return overs.length > 0 ? { runs: overs.reduce((sum, over) => sum + over.runs, 0), overs: overs.length } : null;
      }).filter((sample): sample is { runs: number; overs: number } => Boolean(sample));
      const earlyPowerplayOvers = earlyPowerplaySamples.reduce((sum, sample) => sum + sample.overs, 0);
      extraTokens["{strugglingTeamPowerplayRunRate}"] = earlyPowerplayOvers > 0
        ? (earlyPowerplaySamples.reduce((sum, sample) => sum + sample.runs, 0) / earlyPowerplayOvers).toFixed(1)
        : "N/A";
      extraTokens["{strugglingTeamAvgOpenerStand}"] = averageOpeningStand;
      extraTokens["{earlyStrugglingTeamRemainingGames}"] = String(earlyTeamRemainingGames);
      extraTokens["{strugglingTeamLosses}"] = String(earlyStrugglingTeam?.lost || 0);
      extraTokens["{strugglingTeamCaptainName}"] = (() => {
        return resolveCaptainName(earlyStrugglingTeam?.teamId);
      })();

      // Use the leaders' configured home ground, not the last simulated match's
      // stadium (which can belong to a completely different franchise).
      extraTokens["{topTeamHomeVenue}"] = teams[topTeamObj?.teamId || ""]?.homeGround || "their home ground";
      
      // Top team's star batter and bowler
      const topTeamSquad = teams[topTeamObj?.teamId || ""]?.squad || [];
      const topTeamPlayers = topTeamSquad.map(id => ({ player: players[id], stats: playerStats[id] })).filter(x => x.player && x.stats);
      const topTeamStarBatter = topTeamPlayers.sort((a, b) => (b.stats?.runs || 0) - (a.stats?.runs || 0))[0]?.player;
      const topTeamStarBowler = topTeamPlayers.sort((a, b) => (b.stats?.wickets || 0) - (a.stats?.wickets || 0))[0]?.player;
      extraTokens["{starBatterName}"] = topTeamStarBatter?.name || "Star Batter";
      extraTokens["{starBowlerName}"] = topTeamStarBowler?.name || "Star Bowler";
      const topTeamBoundaryTotals = playedFixtures.reduce((totals, fixture) => {
        if (fixture.teamA !== topTeamObj?.teamId && fixture.teamB !== topTeamObj?.teamId) return totals;
        const battingCard = fixture.teamA === topTeamObj?.teamId
          ? (fixture.scorecard?.inningsA?.batting || [])
          : (fixture.scorecard?.inningsB?.batting || []);
        battingCard.forEach((entry: any) => {
          totals.fours += Number(entry.fours) || 0;
          totals.sixes += Number(entry.sixes) || 0;
        });
        return totals;
      }, { fours: 0, sixes: 0 });
      const topTeamFours = topTeamBoundaryTotals.fours;
      const topTeamSixes = topTeamBoundaryTotals.sixes;
      extraTokens["{topTeamFours}"] = String(topTeamFours);
      extraTokens["{topTeamSixes}"] = String(topTeamSixes);
      const topTeamDeliveries = playedFixtures.flatMap((fixture) => fixture.simulation?.innings || [])
        .filter((innings) => innings.battingTeamId === topTeamObj?.teamId)
        .flatMap((innings) => innings.oversDetail || [])
        .flatMap((over) => over.deliveries || [])
        .filter((delivery) => delivery.isLegal);
      const topTeamDots = topTeamDeliveries.filter((delivery) => (delivery.totalRuns || 0) === 0).length;
      extraTokens["{topTeamDotBallPercentage}"] = topTeamDeliveries.length > 0
        ? ((topTeamDots / topTeamDeliveries.length) * 100).toFixed(1)
        : "N/A";

      // Topic 2
      const middleTeam1 = fourthTeamObj;
      const middleTeam2 = fifthTeamObj;
      extraTokens["{middleTeam1Short}"] = middleTeam1?.shortName || "MID1";
      extraTokens["{middleTeam2Short}"] = middleTeam2?.shortName || "MID2";
      extraTokens["{middleTeam1Name}"] = middleTeam1?.teamName || "Middle Team 1";
      extraTokens["{middleTeam2Name}"] = middleTeam2?.teamName || "Middle Team 2";
      extraTokens["{middleTeam1Points}"] = String(middleTeam1?.points || 0);
      extraTokens["{middleTeam2Points}"] = String(middleTeam2?.points || 0);
      extraTokens["{middleTeam1Nrr}"] = middleTeam1 ? `${middleTeam1.nrr >= 0 ? "+" : ""}${middleTeam1.nrr.toFixed(3)}` : "0.000";
      extraTokens["{middleTeam2Nrr}"] = middleTeam2 ? `${middleTeam2.nrr >= 0 ? "+" : ""}${middleTeam2.nrr.toFixed(3)}` : "0.000";

      const nrrOpponent = standings.find(s => s.teamId !== middleTeam2?.teamId && s.teamId !== middleTeam1?.teamId) || topTeamObj;
      extraTokens["{nrrOpponentShort}"] = nrrOpponent?.shortName || "OPP";
      extraTokens["{nrrChaseOvers}"] = "N/A";
      extraTokens["{nrrDefendRuns}"] = "N/A";
      extraTokens["{nrrSwingDifference}"] = "N/A";

      extraTokens["{topTeam1Short}"] = topTeamObj?.shortName || "T1";
      extraTokens["{topTeam2Short}"] = secondTeamObj?.shortName || "T2";
      extraTokens["{topTeam3Short}"] = thirdTeamObj?.shortName || "T3";
      extraTokens["{topTeam1Name}"] = topTeamObj?.teamName || "Top Team 1";
      extraTokens["{topTeam2Name}"] = secondTeamObj?.teamName || "Top Team 2";
      extraTokens["{topTeam3Name}"] = thirdTeamObj?.teamName || "Top Team 3";
      extraTokens["{topTeam1Points}"] = String(topTeamObj?.points || 0);
      extraTokens["{topTeam2Points}"] = String(secondTeamObj?.points || 0);
      extraTokens["{topTeam3Points}"] = String(thirdTeamObj?.points || 0);
      extraTokens["{topTeam1Nrr}"] = topTeamObj ? `${topTeamObj.nrr >= 0 ? "+" : ""}${topTeamObj.nrr.toFixed(3)}` : "0.000";

      extraTokens["{rank4TeamName}"] = fourthTeamObj?.teamName || "Fourth Team";
      extraTokens["{rank5TeamName}"] = fifthTeamObj?.teamName || "Fifth Team";
      extraTokens["{rank6TeamName}"] = sixthTeamObj?.teamName || "Sixth Team";
      extraTokens["{rank4TeamShort}"] = fourthTeamObj?.shortName || "R4";
      extraTokens["{rank5TeamShort}"] = fifthTeamObj?.shortName || "R5";
      extraTokens["{rank6TeamShort}"] = sixthTeamObj?.shortName || "R6";
      extraTokens["{rank4TeamPoints}"] = String(fourthTeamObj?.points || 0);
      extraTokens["{rank5TeamPoints}"] = String(fifthTeamObj?.points || 0);
      extraTokens["{rank6TeamPoints}"] = String(sixthTeamObj?.points || 0);

      const contenderTeam = fifthTeamObj;
      extraTokens["{contenderTeamShort}"] = contenderTeam?.shortName || "CON";
      extraTokens["{contenderTeamName}"] = contenderTeam?.teamName || "Contender Team";
      extraTokens["{contenderTeamMustWinGames}"] = "N/A";
      extraTokens["{contenderTeamCaptainName}"] = (() => {
        return resolveCaptainName(contenderTeam?.teamId);
      })();
      extraTokens["{rivalTeamShort}"] = fourthTeamObj?.shortName || "RIV";
      
      extraTokens["{teamAShort}"] = fourthTeamObj?.shortName || "TA";
      extraTokens["{teamBShort}"] = fifthTeamObj?.shortName || "TB";
      extraTokens["{teamAName}"] = fourthTeamObj?.teamName || "Team A";
      extraTokens["{teamBName}"] = fifthTeamObj?.teamName || "Team B";
      extraTokens["{teamAPoints}"] = String(fourthTeamObj?.points || 0);

      // Topic 3
      const totalMatchesPerTeam = fixtures.length > 0
        ? fixtures.filter(f => f.teamA === userTeamId || f.teamB === userTeamId).length
        : 0;

      const eliminatedTeamObj = standings.find(s => s.points + (totalMatchesPerTeam - s.played) * 2 < (fourthTeamObj?.points || 0)) || bottomTeamObj;
      extraTokens["{eliminatedTeamShort}"] = eliminatedTeamObj?.shortName || "ELIM";
      extraTokens["{eliminatedTeamName}"] = eliminatedTeamObj?.teamName || "Eliminated Team";
      extraTokens["{triggerMatchWinnerTeam}"] = secondTeamObj?.teamName || "Winner Team";
      extraTokens["{eliminatedTeamMaxPossiblePoints}"] = String((eliminatedTeamObj?.points || 0) + (totalMatchesPerTeam - (eliminatedTeamObj?.played || 0)) * 2);
      extraTokens["{eliminatedTeamRemainingGames}"] = String(totalMatchesPerTeam - (eliminatedTeamObj?.played || 0));
      extraTokens["{eliminatedTeamDefendingConcededRuns}"] = "N/A";
      extraTokens["{eliminatedTeamWins}"] = String(eliminatedTeamObj?.won || 0);
      extraTokens["{eliminatedTeamLosses}"] = String(eliminatedTeamObj?.lost || 0);
      extraTokens["{eliminatedTeamCaptainName}"] = (() => {
        return resolveCaptainName(eliminatedTeamObj?.teamId);
      })();

      const onTheBrinkTeamObj = standings.find(s => s.points + (totalMatchesPerTeam - s.played) * 2 === (fourthTeamObj?.points || 0) && s.played < totalMatchesPerTeam);
      extraTokens["{strugglingOpponentShort}"] = fourthTeamObj?.shortName || "OPP";
      const brinkRemainingGames = Math.max(0, totalMatchesPerTeam - (onTheBrinkTeamObj?.played || 0));
      extraTokens["{strugglingTeamRemainingGames}"] = String(brinkRemainingGames);
      extraTokens["{strugglingTeamMaxPossiblePoints}"] = String((onTheBrinkTeamObj?.points || 0) + brinkRemainingGames * 2);
      extraTokens["{strugglingTeamNrr}"] = onTheBrinkTeamObj ? `${onTheBrinkTeamObj.nrr >= 0 ? "+" : ""}${onTheBrinkTeamObj.nrr.toFixed(3)}` : "N/A";

      // Topic 4
      extraTokens["{pointDiffValue}"] = String(Math.abs((topTeamObj?.points || 0) - (thirdTeamObj?.points || 0)));
      extraTokens["{qualifier1ConversionRate}"] = "N/A";
      extraTokens["{rank1TeamShort}"] = topTeamObj?.shortName || "R1";
      extraTokens["{rank2TeamShort}"] = secondTeamObj?.shortName || "R2";
      extraTokens["{rank3TeamShort}"] = thirdTeamObj?.shortName || "R3";
      extraTokens["{rank1TeamName}"] = topTeamObj?.teamName || "Rank 1 Team";
      extraTokens["{rank2TeamName}"] = secondTeamObj?.teamName || "Rank 2 Team";
      extraTokens["{rank3TeamName}"] = thirdTeamObj?.teamName || "Rank 3 Team";
      extraTokens["{rank1TeamPoints}"] = String(topTeamObj?.points || 0);
      extraTokens["{rank2TeamPoints}"] = String(secondTeamObj?.points || 0);
      extraTokens["{rank3TeamPoints}"] = String(thirdTeamObj?.points || 0);


      const allScorersSorted = Object.keys(playerStats)
        .map(id => ({ id, runs: playerStats[id].runs || 0 }))
        .sort((a, b) => b.runs - a.runs);
      const orangeCapRank = targetPlayer ? allScorersSorted.findIndex(x => x.id === targetPlayer.id) + 1 : 1;

      const allBowlersSorted = Object.keys(playerStats)
        .map(id => ({ id, wickets: playerStats[id].wickets || 0 }))
        .sort((a, b) => b.wickets - a.wickets);
      const purpleCapRank = targetPlayer ? allBowlersSorted.findIndex(x => x.id === targetPlayer.id) + 1 : 1;

      // Build the bargain article's performance line from the selected player's
      // own scorecard rows only. Never borrow the match's top bowler figures.
      const targetBatterMatch = targetPlayer ? lastMatchBatting.find((b) => b.id === targetPlayer.id) : undefined;
      const targetBowlerMatch = targetPlayer ? lastMatchBowling.find((b) => b.id === targetPlayer.id) : undefined;
      const targetPerformanceParts: string[] = [];
      if (targetBatterMatch && (targetBatterMatch.balls || 0) > 0) {
        targetPerformanceParts.push(`${targetBatterMatch.runs || 0} runs off ${targetBatterMatch.balls || 0} balls`);
      }
      if (targetBowlerMatch && ((targetBowlerMatch.overs || 0) > 0 || (targetBowlerMatch.wickets || 0) > 0)) {
        targetPerformanceParts.push(`${targetBowlerMatch.wickets || 0} wickets for ${targetBowlerMatch.runsConceded || 0} runs`);
      }
      const playerPerformanceSummary = targetPerformanceParts.length > 0
        ? targetPerformanceParts.join(" and ")
        : "did not record a batting or bowling appearance";
      const escapedTargetBowlerName = targetPlayer?.name?.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const dismissedBatterForBenchmark = targetPlayer && escapedTargetBowlerName
        ? [...(lastMatch?.scorecard?.inningsA?.batting || []), ...(lastMatch?.scorecard?.inningsB?.batting || [])]
          .find((entry: any) => typeof entry.dismissal === "string" && new RegExp(`\\bb ${escapedTargetBowlerName}(?:$|[ ,])`, "i").test(entry.dismissal))
        : undefined;
      const seasonRuns = targetPlayerStats?.runs || 0;
      const seasonBalls = targetPlayerStats?.balls || 0;
      const seasonWickets = targetPlayerStats?.wickets || 0;
      const seasonOvers = targetPlayerStats?.oversBowled || 0;
      const targetSeasonBattingRows = targetPlayer
        ? fixtures.filter((fixture) => fixture.played)
          .flatMap((fixture) => [...(fixture.scorecard?.inningsA?.batting || []), ...(fixture.scorecard?.inningsB?.batting || [])])
          .filter((entry) => entry.id === targetPlayer.id && ((entry.balls || 0) > 0 || (entry.runs || 0) > 0))
        : [];
      const targetSeasonBowlingRows = targetPlayer
        ? fixtures.filter((fixture) => fixture.played)
          .flatMap((fixture) => [...(fixture.scorecard?.inningsA?.bowling || []), ...(fixture.scorecard?.inningsB?.bowling || [])])
          .filter((entry) => entry.id === targetPlayer.id && ((entry.overs || 0) > 0 || (entry.wickets || 0) > 0))
        : [];
      const benchmarkBowlingOvers = targetSeasonBowlingRows.reduce((sum, entry) => sum + (Number(entry.overs) || 0), 0);
      const benchmarkBowlingRuns = targetSeasonBowlingRows.reduce((sum, entry) => sum + (Number(entry.runsConceded) || 0), 0);
      const benchmarkBowlingWickets = targetSeasonBowlingRows.reduce((sum, entry) => sum + (Number(entry.wickets) || 0), 0);
      const benchmarkEconomy = benchmarkBowlingOvers > 0 ? (benchmarkBowlingRuns / benchmarkBowlingOvers).toFixed(2) : "N/A";
      const benchmarkStrikeRate = benchmarkBowlingWickets > 0 && benchmarkBowlingOvers > 0
        ? ((benchmarkBowlingOvers * 6) / benchmarkBowlingWickets).toFixed(1)
        : "N/A";
      const targetSeasonFifties = targetSeasonBattingRows.filter((entry) => (entry.runs || 0) >= 50 && (entry.runs || 0) < 100).length;
      const targetSeasonCenturies = targetSeasonBattingRows.filter((entry) => (entry.runs || 0) >= 100).length;
      const targetPhaseStats = { powerplayRuns: 0, powerplayBalls: 0, deathRuns: 0, deathBalls: 0, dotBalls: 0, powerplayWickets: 0 };
      fixtures.filter((fixture) => fixture.played).forEach((fixture) => {
        fixture.simulation?.innings?.forEach((innings: any) => {
          const battingRows = innings.batting || [];
          const isBatting = battingRows.some((entry: any) => entry.id === targetPlayer?.id);
          if (isBatting) {
            innings.oversDetail?.forEach((over: any) => over.deliveries?.forEach((delivery: any) => {
              if (delivery.strikerId !== targetPlayer?.id) return;
              const phase = over.number < 6 ? "powerplay" : over.number >= 16 ? "death" : "middle";
              if (phase === "powerplay") { targetPhaseStats.powerplayRuns += delivery.runsOffBat || 0; if (delivery.isLegal) targetPhaseStats.powerplayBalls += 1; }
              if (phase === "death") { targetPhaseStats.deathRuns += delivery.runsOffBat || 0; if (delivery.isLegal) targetPhaseStats.deathBalls += 1; }
              if ((delivery.runsOffBat || 0) === 0 && (delivery.totalRuns || 0) === 0) targetPhaseStats.dotBalls += 1;
            }));
          }
          const bowlingRows = innings.bowling || [];
          const isBowling = bowlingRows.some((entry: any) => entry.id === targetPlayer?.id);
          if (isBowling) {
            innings.oversDetail?.filter((over: any) => over.bowlerId === targetPlayer?.id && over.number < 6)
              .forEach((over: any) => { targetPhaseStats.powerplayWickets += over.wickets || 0; });
          }
        });
      });
      const targetTeamSeasonRuns = targetPlayer?.teamId
        ? fixtures.filter((fixture) => fixture.played).reduce((sum, fixture) => {
          const score = fixture.teamA === targetPlayer.teamId ? fixture.scoreA?.runs : fixture.teamB === targetPlayer.teamId ? fixture.scoreB?.runs : 0;
          return sum + (score || 0);
        }, 0)
        : 0;
      const runContribution = targetTeamSeasonRuns > 0 ? ((seasonRuns / targetTeamSeasonRuns) * 100).toFixed(1) : "N/A";
      const targetSeasonDismissals = targetSeasonBattingRows.filter((entry) => Boolean(entry.dismissal) && !entry.notOut).length;
      const seasonBattingAverage = targetSeasonBattingRows.length > 0
        ? (seasonRuns / Math.max(1, targetSeasonDismissals)).toFixed(1)
        : "N/A";
      const seasonStrikeRate = seasonBalls > 0 ? ((seasonRuns / seasonBalls) * 100).toFixed(1) : "N/A";
      const seasonEconomy = seasonOvers > 0 ? ((targetPlayerStats?.runsConceded || 0) / seasonOvers).toFixed(2) : "N/A";
      const playerMultiWicketGames = targetPlayer
        ? fixtures.filter((fixture) => {
          if (!fixture.played) return false;
          const bowling = [...(fixture.scorecard?.inningsA?.bowling || []), ...(fixture.scorecard?.inningsB?.bowling || [])]
            .find((entry) => entry.id === targetPlayer.id);
          return (bowling?.wickets || 0) >= 2;
        }).length
        : 0;
      const bowlerCountTo20 = Object.values(playerStats).filter((stats) => (stats.wickets || 0) >= 20).length;
      const ordinal = (value: number) => {
        const mod100 = value % 100;
        if (mod100 >= 11 && mod100 <= 13) return `${value}th`;
        return value % 10 === 1 ? `${value}st` : value % 10 === 2 ? `${value}nd` : value % 10 === 3 ? `${value}rd` : `${value}th`;
      };
      const seasonPerformanceParts: string[] = [];
      const isBowlingRole = targetPlayer?.role === "Pace Bowler" || targetPlayer?.role === "Spin Bowler";
      const isAllRounder = targetPlayer?.role === "All-Rounder";
      const hasBattingContribution = seasonBalls > 0 || seasonRuns > 0;
      const hasBowlingContribution = seasonOvers > 0 || seasonWickets > 0;
      if (!isBowlingRole && hasBattingContribution) {
        seasonPerformanceParts.push(`${seasonRuns} runs at an average of ${seasonBattingAverage} and strike rate ${seasonStrikeRate}`);
      }
      if ((isBowlingRole || isAllRounder) && hasBowlingContribution) {
        seasonPerformanceParts.push(`${seasonWickets} wickets at an economy of ${seasonEconomy}`);
      }
      const playerSeasonPerformanceSummary = seasonPerformanceParts.length > 0
        ? seasonPerformanceParts.join("; ")
        : "no recorded batting or bowling contribution yet";

      const playerExtraTokens: Record<string, string> = {
        "{playerName}": targetPlayer?.name || "Player Name",
        "{playerCareerAverage}": Number(targetPlayer?.iplStats?.battingAverage || 0).toFixed(1),
        "{playerCareerStrikeRate}": Number(targetPlayer?.iplStats?.strikeRate || 0).toFixed(1),
        // A corrupted/stale history array must not claim more seasons than a
        // player could have physically completed by their retirement age.
        "{playerCareerSeasons}": String(Math.min(
          careerSeasonCount(targetPlayer),
          Math.max(1, (targetPlayer?.age || 18) - 17),
        )),
        "{playerCareerEconomy}": (() => {
          const stats = targetPlayer?.iplStats;
          if (!stats) return "N/A";
          const balls = stats.bowlingBalls || 0;
          const runs = stats.bowlingRunsConceded || 0;
          return balls > 0 ? ((runs / balls) * 6).toFixed(1) : "N/A";
        })(),
        "{playerCareerBowlingStrikeRate}": (() => {
          const stats = targetPlayer?.iplStats;
          if (!stats) return "N/A";
          const balls = stats.bowlingBalls || 0;
          const wickets = stats.wickets || 0;
          return wickets > 0 ? (balls / wickets).toFixed(1) : "N/A";
        })(),
        "{playerAuctionPrice}": targetPlayer ? (getPlayerSalary(targetPlayer) / 100).toFixed(1) : "0.0",
        "{playerSeasonBattingAverage}": seasonBattingAverage,
        "{playerRuns}": String(targetPlayerMatchStats?.runs || 0),
        "{matchPlayerRuns}": String(targetPlayerMatchStats?.runs || 0),
        "{playerBalls}": String(targetPlayerMatchStats?.balls || 0),
        "{playerTeamShort}": isRetirementArticleTrigger(template.triggerType)
          ? primaryCareerTeamShort(targetPlayer)
          : targetPlayerStats?.teamId
            ? (teams[targetPlayerStats.teamId]?.shortName || "TEAM")
            : targetPlayer
              ? (teams[targetPlayer.teamId]?.shortName || "TEAM")
              : "TEAM",
        "{playerTeamRuns}": String(lastMatch ? (targetPlayerMatchStats?.teamId === lastMatch.teamA ? lastMatch.scoreA?.runs || 0 : lastMatch.scoreB?.runs || 0) : 0),
        "{playerBoundaryPercentage}": seasonRuns > 0 ? (((targetSeasonBattingRows.reduce((sum, entry) => sum + (entry.fours || 0) * 4 + (entry.sixes || 0) * 6, 0) / seasonRuns) * 100).toFixed(1)) : "N/A",
        "{playerDotBallCount}": String(targetPhaseStats.dotBalls),
        "{playerBallsToCentury}": "N/A",
        "{milestoneBowlerName}": lastMatchBowling[0]?.name || "Bowler",
        "{playerMidWicketRuns}": "N/A",
        "{partnershipRuns}": "N/A",
        "{partnerName}": lastMatchBatting.find(b => b.id !== targetPlayer?.id)?.name || "a batting partner",
        "{playerSeasonRuns}": String(targetPlayerStats?.runs || 0),
        "{playerSeasonAverage}": seasonBattingAverage,
        "{playerTeamCollapseScore}": "N/A",
        "{playerPowerplaySR}": targetPhaseStats.powerplayBalls > 0 ? ((targetPhaseStats.powerplayRuns / targetPhaseStats.powerplayBalls) * 100).toFixed(1) : "N/A",
        "{playerDeathSR}": targetPhaseStats.deathBalls > 0 ? ((targetPhaseStats.deathRuns / targetPhaseStats.deathBalls) * 100).toFixed(1) : "N/A",
        "{playerFinalOverRuns}": "N/A",
        "{playerTeamWickets}": String(lastMatch ? (targetPlayerMatchStats?.teamId === lastMatch.teamA ? lastMatch.scoreA?.wickets || 0 : lastMatch.scoreB?.wickets || 0) : 0),
        "{playerOrangeCapRank}": String(orangeCapRank),
        "{playerPurpleCapRank}": String(purpleCapRank),
        "{playerTotalSeasonRuns}": String(targetPlayerStats?.runs || 0),
        "{playerFours}": String(targetPlayerMatchStats?.fours || 0),
        "{playerSixes}": String(targetPlayerMatchStats?.sixes || 0),
        "{matchTargetRuns}": String(lastMatch ? (targetPlayerMatchStats?.teamId === lastMatch.teamA ? (lastMatch.scoreB?.runs || 0) + 1 : (lastMatch.scoreA?.runs || 0) + 1) : 0),
        "{matchLast3OversRequired}": "N/A",
        "{playerWickets}": String(targetPlayerMatchStats?.wickets || 0),
        "{playerRunsConceded}": String(targetPlayerMatchStats?.runsConceded || 0),
        "{playerPerformanceSummary}": playerPerformanceSummary,
        "{playerSeasonPerformanceSummary}": playerSeasonPerformanceSummary,
        "{playerDegreesOfSeam}": "N/A",
        "{playerPowerplayWickets}": String(targetPhaseStats.powerplayWickets),
        "{playerDotBalls}": String(targetPhaseStats.dotBalls),
        "{playerEconomyRate}": targetPlayerMatchStats?.overs ? (targetPlayerMatchStats.runsConceded / targetPlayerMatchStats.overs).toFixed(2) : "N/A",
        "{playerDeathWickets}": "N/A",
        "{playerDeathRunsConceded}": "N/A",
        "{playerYorkerCount}": "N/A",
        "{matchOpponentRequiredRuns}": "N/A",
        "{playerTotalSeasonWickets}": String(targetPlayerStats?.wickets || 0),
        "{matchOver}": "N/A",
        "{playerSeasonInnings}": String(targetPlayerStats?.innings || 0),
        "{playerSeasonStrikeRate}": seasonStrikeRate,
        "{playerRunContributionPercentage}": runContribution,
        "{seasonBowlerCountTo20Ordinal}": ordinal(Math.max(1, bowlerCountTo20)),
        "{playerSeasonMatches}": String(targetPlayerStats?.matches || 0),
        "{playerBowlingStrikeRate}": benchmarkStrikeRate,
        "{playerSeasonEconomy}": benchmarkEconomy,
        "{playerMultiWicketGames}": String(playerMultiWicketGames),
        "{dismissedBatterName}": dismissedBatterForBenchmark?.name || "the dismissed batter",
        "{playerSeasonFifties}": String(targetSeasonFifties),
        "{playerSeasonCenturies}": String(targetSeasonCenturies),
        "{playerAge}": String(targetPlayer?.age || 0),
        "{matchPlayerPerformance}": playerPerformanceSummary,
        "{playerMatchMetric}": targetPlayerMatchStats?.runs ? `${(targetPlayerMatchStats.runs / Math.max(1, targetPlayerMatchStats.balls || 0) * 100).toFixed(1)} SR` : targetPlayerMatchStats?.overs ? `${(targetPlayerMatchStats.runsConceded / targetPlayerMatchStats.overs).toFixed(2)} Eco` : "N/A",
        "{playerCareerRuns}": String(targetPlayer?.iplStats?.runs ?? targetPlayerStats?.runs ?? 0),
        "{playerCareerWickets}": String(targetPlayer?.iplStats?.wickets ?? targetPlayerStats?.wickets ?? 0),
        "{playerCareerMatches}": String(targetPlayer?.iplStats?.matches ?? targetPlayerStats?.matches ?? 0),
        "{playerChampionshipYears}": "N/A",
        "{playerCareerTrophies}": "N/A",
        "{opponentRuns}": String(lastMatch ? (lastMatch.teamA === userTeamId ? lastMatch.scoreB?.runs || 0 : lastMatch.scoreA?.runs || 0) : 0),
      };

      Object.assign(extraTokens, playerExtraTokens);

      Object.assign(tokens, extraTokens);
      
      if (finalRetirees.length > 0) {
        const retiree = isRetirementArticleTrigger(template.triggerType) && targetPlayer
          ? targetPlayer
          : finalRetirees[0];
        tokens["{retireeName}"] = retiree.name;
        tokens["{retireeAge}"] = String(retiree.age);
        tokens["{retireeRating}"] = String("rating" in retiree ? retiree.rating : Math.max(retiree.currentBatting || 0, retiree.currentBowling || 0));
        tokens["{retireeRole}"] = retiree.role;
      }
      
      if (topScorer) {
        tokens["{topScorerName}"] = topScorer.player.name;
        tokens["{topScorerRuns}"] = String(topScorer.stats.runs);
        tokens["{topScorerBalls}"] = String(topScorer.stats.balls);
        tokens["{topScorerSr}"] = (topScorer.stats.runs / (topScorer.stats.balls || 1) * 100).toFixed(1);
      }
      
      if (topWicketTaker) {
        tokens["{topWicketName}"] = topWicketTaker.player.name;
        tokens["{topWickets}"] = String(topWicketTaker.stats.wickets);
      }
      
      if (standings.length >= 4) {
        tokens["{topFour}"] = standings.slice(0, 4).map(s => s.shortName).join(", ");
        tokens["{contenders}"] = playoffContenders.slice(0, 3).map(s => s.shortName).join(", ") || "no mathematically live challenger";
      }
      
      const youngProspects = Object.values(players)
        .filter((p) => p.age && p.age <= 25)
        .sort((a, b) => Math.max(b.currentBatting, b.currentBowling) - Math.max(a.currentBatting, a.currentBowling));
      if (youngProspects.length > 0) {
        const rookie = youngProspects[0];
        tokens["{rookieName}"] = rookie.name;
        tokens["{rookieAge}"] = String(rookie.age);
        tokens["{rookieRating}"] = String(Math.max(rookie.currentBatting, rookie.currentBowling));
      }
      
      const expensivePlayers = nonRetainedPurchased;
      if (expensivePlayers.length > 0) {
        const topBuy = expensivePlayers[0];
        const topBuySalary = getPlayerSalary(topBuy);
        const topBuySeasonStats = playerStats[topBuy.id];
        const topBuySeasonMatches = getPlayerMatches(topBuy.id);
        const topBuyRuns = topBuySeasonStats?.runs || 0;
        const topBuyBalls = topBuySeasonStats?.balls || 0;
        const topBuyWickets = topBuySeasonStats?.wickets || 0;
        const topBuyEconomy = topBuySeasonStats?.oversBowled
          ? ((topBuySeasonStats.runsConceded || 0) / topBuySeasonStats.oversBowled).toFixed(2)
          : "N/A";
        const topBuyStrikeRate = topBuyBalls > 0 ? ((topBuyRuns / topBuyBalls) * 100).toFixed(1) : "N/A";
        const topBuyTeamId = saleByPlayer.get(topBuy.id)?.teamId;
        const topBuyTeamStanding = standings.find((standing) => standing.teamId === topBuyTeamId);
        const topBuyTeamName = teams[topBuyTeamId || ""]?.name || topBuyTeamId || "their franchise";
        const topBuyTeamWins = topBuyTeamStanding?.won || 0;
        const formatPrice = (price: number) => price >= 100 ? `₹${(price / 100).toFixed(2)} Cr` : `₹${price} Lakhs`;
        
        tokens["{topBuyName}"] = topBuy.name;
        tokens["{topBuyPrice}"] = formatPrice(topBuySalary);
        tokens["{topBuyRating}"] = String(Math.max(topBuy.currentBatting, topBuy.currentBowling));
        tokens["{topBuyTeamName}"] = topBuyTeamName;
        tokens["{topBuySeasonMatches}"] = String(topBuySeasonMatches);
        tokens["{topBuySeasonRuns}"] = String(topBuyRuns);
        tokens["{topBuySeasonBalls}"] = String(topBuyBalls);
        tokens["{topBuySeasonStrikeRate}"] = topBuyStrikeRate;
        tokens["{topBuySeasonWickets}"] = String(topBuyWickets);
        tokens["{topBuySeasonEconomy}"] = topBuyEconomy;
        tokens["{topBuyTeamWins}"] = String(topBuyTeamWins);
        tokens["{topBuyCostPerWin}"] = topBuyTeamWins > 0 ? formatPrice(topBuySalary / topBuyTeamWins) : "not yet measurable";
      }

      // Exact match player figures if they are referenced
      // Matchday narratives use the latest scorecard leader, but the
      // leaderboard/form article must retain the accumulated season total.
      if (matchTopScorer && template.triggerType !== "player_milestone") {
        tokens["{topScorerName}"] = matchTopScorer.name;
        tokens["{topScorerRuns}"] = String(matchTopScorer.runs || 0);
        tokens["{topScorerBalls}"] = String(matchTopScorer.balls || 0);
        tokens["{topScorerSr}"] = matchTopScorer.balls ? ((matchTopScorer.runs || 0) / matchTopScorer.balls * 100).toFixed(1) : "0.0";
      }
      if (matchTopBowler) {
        tokens["{bowlerName}"] = matchTopBowler.name;
        tokens["{bowlerWickets}"] = String(matchTopBowler.wickets || 0);
        tokens["{bowlerRuns}"] = String(matchTopBowler.runsConceded || 0);
      }
      
      let customTeamName = "Retaining Team";
      let customTeamShort = "RET";
      if (template.triggerType === "post_auction_retained_indians_only") {
        customTeamName = indianOnlyRetainedTeam?.name || "Retaining Team";
        customTeamShort = indianOnlyRetainedTeam?.shortName || "RET";
      } else if (template.triggerType === "post_auction_retained_youngster") {
        customTeamName = youngsterRetainedTeam?.name || "Retaining Team";
        customTeamShort = youngsterRetainedTeam?.shortName || "RET";
      } else if (template.triggerType === "post_auction_retained_strongest_core") {
        customTeamName = strongestRetainedTeam?.name || "Retaining Team";
        customTeamShort = strongestRetainedTeam?.shortName || "RET";
      }
      tokens["{retainedTeamName}"] = customTeamName;
      tokens["{retainedTeamShort}"] = customTeamShort;

      for (const [key, value] of Object.entries(tokens)) {
        title = title.replaceAll(key, value);
        subheading = subheading.replaceAll(key, value);
        content = content.replaceAll(key, value);
      }

      // Prevent stale/legacy auction copy from reintroducing invented combined
      // figures after the verified performance summary has been generated.
      if (template.triggerType === "auction_bigmoney_good" || template.triggerType === "auction_bargain_newsletter") {
        content = content.replace(/Today's performance:.*?!/i, `Today's verified performance: ${playerPerformanceSummary}!`);
        content = content.replace(/Today's match effort:.*?!/i, `Today's verified match contribution: ${playerPerformanceSummary}!`);
      }

      // Avoid inventing a result or date for the chasing team in the early-table
      // article; standings alone do not prove that they won "yesterday".
      if (template.triggerType === "early_table_shakeup") {
        content = content.replace("after a statement win yesterday", "and remain within touching distance");
        content = content.replace(/\b(\d+) wins\b/g, (_match, wins: string) => `${wins} ${wins === "1" ? "win" : "wins"}`);
      }
      
      const isPostAuctionTrigger = [
        "post_auction_summary",
        "post_auction_retained_indians_only",
        "post_auction_retained_youngster",
        "post_auction_retained_strongest_core",
        "post_auction_three_biggest_buys",
        "post_auction_user_team_summary"
      ].includes(template.triggerType);

      const publishedDateKey = articlePublicationDate(template);
      const isLegendRetirement = String(template.triggerType).startsWith("retire_legend_");
      const retirementReleaseSeason = isRetirementArticleTrigger(template.triggerType)
        ? retirementRelease(template).season
        : currentSeason;
      let retirementBoundarySeason = retirementReleaseSeason + 1;
      while (getSeasonDates(retirementBoundarySeason).retentionDate <= publishedDateKey) retirementBoundarySeason++;
      const nextRetirementBoundary = getSeasonDates(retirementBoundarySeason).retentionDate;
      let expiryDateKey = getNewsArticleExpiry({
        publishedDate: publishedDateKey,
        durationDays: articleDurationDays(template),
        isFinalResult: Boolean(template.requiresFinalResult),
        isFinalRunnerUp: Boolean(template.requiresFinalRunnerUp),
        isRetirement: isRetirementArticleTrigger(template.triggerType),
        isLegendRetirement,
        nextRetentionDate: nextRetirementBoundary,
        isPostAuction: isPostAuctionTrigger,
        postAuctionCutoffDate: disappearLimitDateKey,
        isFixtureAnnouncement: template.triggerType === "pre_season_fixtures_announced",
        seasonStartDate: seasonStartDateKey,
        nextSeasonStartDate: isRetirementArticleTrigger(template.triggerType) ? nextRetirementBoundary : getLeagueSeasonStartDate(currentSeason + 1),
      });
      if (matchArticleTriggers.has(template.triggerType) && publishedDateKey) {
        const relevantTeamId = template.triggerType.startsWith("player_")
          ? (targetPlayerStats?.teamId || targetPlayer?.currentTeamId || targetPlayer?.teamId)
          : userTeamId;
        const nextRelevantMatchDate = fixtures
          .filter((fixture) => fixture.date && fixture.date > publishedDateKey
            && (!relevantTeamId || fixture.teamA === relevantTeamId || fixture.teamB === relevantTeamId))
          .map((fixture) => String(fixture.date))
          .sort()[0];
        if (nextRelevantMatchDate && nextRelevantMatchDate < expiryDateKey) {
          expiryDateKey = addDays(nextRelevantMatchDate, -1);
        }
      }
      if (currentDate && publishedDateKey && currentDate < publishedDateKey) return null;
      if (currentDate && publishedDateKey && currentDate > expiryDateKey && currentDate > newsWindowEnd(publishedDateKey, 3)) return null;
      const resolvedPublishingDate = formatDate(publishedDateKey);

      // Never publish an article containing an unbound or unavailable stat.
      // The article will be regenerated when the required match/season data
      // exists instead of exposing N/A or raw template placeholders.
      const unresolvedEntityPattern = /\b(?:TEAM|STRG|SEC|RET|MID1|MID2|CON|RIV|ELIM|OPP|Q[1-4]|B[12]|T[1-3]|R[1-6])\b|Player Name|Young Star|Star Player|Star Batter|Star Bowler|Retaining Team|Struggling Team|Second Team|Contender Team|Eliminated Team|Winner Team|(?:Rank|Middle|Bottom) Team|Fourth Team|Fifth Team|Sixth Team|\bthe captain\b/i;
      if ([title, subheading, content].some((value) => value.includes("N/A")
        || /\{[^}]+\}/.test(value)
        || /\b(?:NaN|Infinity|undefined|null)\b/i.test(value)
        || unresolvedEntityPattern.test(value))) {
        return null;
      }

      const article = {
        photo: undefined as PhotoEvent | undefined,
        ...template,
        ...(isRetirementArticleTrigger(template.triggerType)
          || template.triggerType === "post_auction_three_biggest_buys"
          || template.triggerType === "pre_season_fixtures_announced" ? { priority: 65 } : {}),
        title,
        subheading: isRetirementArticleTrigger(template.triggerType) && targetPlayer
          ? retirementNewsSubheading({
            name: targetPlayer.name,
            matches: Number(tokens["{playerCareerMatches}"]),
            runs: Number(tokens["{playerCareerRuns}"]),
            wickets: Number(tokens["{playerCareerWickets}"]),
            seasons: Number(tokens["{playerCareerSeasons}"]),
            bowler: targetPlayer.role === "Pace Bowler" || targetPlayer.role === "Spin Bowler",
          })
          : improveNewsSubheading({ title, subheading, content, tag: template.tag }),
        content: isRetirementArticleTrigger(template.triggerType) && targetPlayer
          ? buildRetirementFeature({
            player: targetPlayer, honours: retiredPlayerSnapshots[targetPlayer.id] ?? targetPlayer,
            titlePeers: Object.values({ ...retiredPlayerSnapshots, ...players }),
            season: retirementReleaseSeason, seasons: Number(tokens["{playerCareerSeasons}"]),
            brand: template.brand, teams, archives: careerSeasonArchives,
          })
          : content,
        timestamp: resolvedPublishingDate,
        publishedAt: publishedDateKey,
        expiresAt: expiryDateKey
      } as NewsArticle;
      if (template.requiresFinalResult && finalResultFixture && finalWinnerId && finalLoserId) {
        const final = finalResultFixture;
        const report = buildFixtureReport({
          fixture: final, simulation: final.simulation, teams, matchNumber: final.matchNumber, stage: "final",
          result: final.archivedResultText || `${finalWinnerName} defeated ${finalLoserName}`,
          scoreLine: finalWinnerScore && finalLoserScore
            ? `${finalWinnerName} ${finalWinnerScore.runs}/${finalWinnerScore.wickets} · ${finalLoserName} ${finalLoserScore.runs}/${finalLoserScore.wickets}`
            : "Full innings totals are unavailable.",
        }, finalWinnerId);
        const rank = standings.findIndex(row => row.teamId === finalWinnerId);
        const table = standings[rank];
        const playoffWins = fixtures.filter(fixture => fixture.played && fixture.winner === finalWinnerId && fixture.id !== final.id
          && /^(qualifier|eliminator)/i.test(String(fixture.stage ?? "")));
        const playoffChapters = playoffWins.sort((a, b) => a.matchNumber - b.matchNumber).map(fixture => {
          const opponentId = fixture.teamA === finalWinnerId ? fixture.teamB : fixture.teamA;
          const opponent = teams[opponentId]?.name ?? opponentId;
          const result = (fixture.simulation?.resultText || fixture.archivedResultText || `${finalWinnerName} beat ${opponent}`).replace(/[.!]$/, "");
          const innings = fixture.simulation?.innings.find(row => row.battingTeamId === finalWinnerId);
          const best = innings?.batting.filter(row => row.balls > 0).sort((a, b) => b.runs - a.runs)[0];
          const award = fixture.simulation?.playerOfTheMatchName;
          return [`${result} in the ${String(fixture.stage).replace(/[_-]/g, " ").replace(/qualifier\s*(\d)/i, "Qualifier $1")}.`,
            best ? `${best.name} led their scoring with ${best.runs}${best.notOut ? " not out" : ""} from ${best.balls} balls.` : "",
            award && award !== best?.name ? `${award} took the match award.` : ""].filter(Boolean).join(" ");
        });
        const seasonPlayers = Object.entries(playerStats).flatMap(([id, stats]) =>
          stats.teamId === finalWinnerId && players[id] ? [{ ...stats, id, name: players[id].name }] : []);
        const batter = seasonPlayers.slice().sort((a, b) => b.runs - a.runs)[0];
        const bowler = seasonPlayers.slice().sort((a, b) => b.wickets - a.wickets)[0];
        const priorTitles = new Set([...HISTORICAL_LEAGUE_HISTORY, ...simulatedLeagueHistory]
          .filter(season => season.season < currentSeason && season.championTeamId === finalWinnerId).map(season => season.season));
        const lastTitle = Math.max(...Array.from(priorTitles));
        const legacy = !priorTitles.size
          ? `${finalWinnerName} have won their first IPL title.`
          : lastTitle === currentSeason - 1 ? `${finalWinnerName} have retained the trophy, bringing their IPL title count to ${priorTitles.size + 1}.`
            : `This is title No. ${priorTitles.size + 1} for ${finalWinnerName}, whose last championship came in ${lastTitle}.`;
        const leagueMatches = fixtures.filter(fixture => fixture.played && !fixture.stage
          && (fixture.teamA === finalWinnerId || fixture.teamB === finalWinnerId)).sort((a, b) => a.matchNumber - b.matchNumber);
        const split = Math.ceil(leagueMatches.length / 2);
        const earlyWins = leagueMatches.slice(0, split).filter(fixture => fixture.winner === finalWinnerId).length;
        const lateWins = leagueMatches.slice(split).filter(fixture => fixture.winner === finalWinnerId).length;
        const momentum = leagueMatches.length >= 6
          ? `${finalWinnerName} won ${earlyWins} of their first ${split} league games and ${lateWins} of their last ${leagueMatches.length - split}. ${lateWins > earlyWins
            ? "Their better results came in the second half, when the race for playoff places was narrowing."
            : lateWins < earlyWins ? "The early wins gave them a cushion when results became harder to come by later in the league stage."
              : "They picked up the same number of wins in both halves of the league stage."}` : "";
        const route = [
          table ? rank === 0
            ? `${finalWinnerName} topped the league table with ${table.points} points and ${table.won} wins from ${table.played} matches. They carried that league-stage advantage all the way to the trophy.`
            : `${finalWinnerName} qualified in position ${rank + 1} after winning ${table.won} of ${table.played} league matches. The playoffs gave them a chance to turn that qualification into a title.` : "",
          momentum,
          ...playoffChapters,
        ].filter(Boolean).join("\n\n");
        const secondBatter = seasonPlayers.filter(player => player.id !== batter?.id).sort((a, b) => b.runs - a.runs)[0];
        const secondBowler = seasonPlayers.filter(player => player.id !== bowler?.id).sort((a, b) => b.wickets - a.wickets)[0];
        const finalBatting = final.simulation?.innings.find(innings => innings.battingTeamId === finalWinnerId)?.batting;
        const finalBowling = final.simulation?.innings.find(innings => innings.bowlingTeamId === finalWinnerId)?.bowling;
        const finalRuns = finalBatting?.find(row => row.id === batter?.id && row.balls > 0);
        const finalWickets = finalBowling?.find(row => row.id === bowler?.id && row.wickets > 0);
        const contributors = [
          batter?.runs ? [
            `${batter.name} was the biggest source of runs over the full campaign, scoring ${batter.runs}${batter.balls ? ` at a strike rate of ${(100 * batter.runs / batter.balls).toFixed(1)}` : ""}.`,
            secondBatter?.runs ? `${secondBatter.name} was next among their batters with ${secondBatter.runs}.` : "",
            finalRuns ? `${batter.name} added ${finalRuns.runs}${finalRuns.notOut ? " not out" : ""} in the final.` : "",
            topScorer?.player.id === batter.id ? "That season tally led the entire tournament." : "",
          ].filter(Boolean).join(" ") : "",
          bowler?.wickets ? [
            `With the ball, ${bowler.name} led the attack with ${bowler.wickets} wickets${topWicketTaker?.player.id === bowler.id ? ", also the most in the tournament" : ""}.`,
            secondBowler?.wickets ? `${secondBowler.name} took another ${secondBowler.wickets}, giving the side a second source of breakthroughs over the campaign.` : "",
            finalWickets ? `On the night the trophy was settled, ${bowler.name} returned ${finalWickets.wickets} for ${finalWickets.runsConceded}.` : "",
          ].filter(Boolean).join(" ") : "",
        ].filter(Boolean).join("\n\n");
        const trophyStory = [legacy, priorTitles.size > 1
          ? `Their previous championships came in ${new Intl.ListFormat("en-GB").format(Array.from(priorTitles).sort((a, b) => a - b).map(String))}. The ${currentSeason} side earned its place alongside those teams by beating ${finalLoserName} in the final.`
          : lastTitle === currentSeason - 1 ? `A year after their first championship, ${finalWinnerName} have won consecutive finals. ${finalLoserName} were the last side standing between them and a second trophy.`
            : priorTitles.size ? `${currentSeason - lastTitle} seasons separate this victory from their previous title. The final against ${finalLoserName} gives the club a second championship side to look back on.`
              : `The result against ${finalLoserName} puts the ${currentSeason} squad in the club's record books as its first title-winning IPL side.`].join(" ");
        const finalAward = final.simulation?.playerOfTheMatchName;
        article.subheading = finalAward ? `${finalAward} took the final's match award as ${finalWinnerName} overcame ${finalLoserName}. ${legacy}` : legacy;
        const match = { ...report.sections[0], heading: "How the final was won" };
        const campaign = { heading: "The road to the final", text: route };
        article.sections = [
          match, campaign,
          { heading: "The players behind the campaign", text: contributors },
          { heading: "What the trophy means", text: trophyStory },
          ...(finalWinnerScore && finalLoserScore ? [report.sections[1]] : []),
        ].filter(section => section.text);
        article.content = article.sections.map(section => section.text).join("\n\n");
        article.editorialRevision = 2;
      }
      if ((centuryPlayerDetected || fiveferPlayerDetected) && targetPlayer?.id && targetPlayerMatchStats?.teamId) {
        article.photo = {
          playerId: targetPlayer.id, teamId: targetPlayerMatchStats.teamId, homeId: lastMatch?.teamA,
          kind: centuryPlayerDetected ? "batting" : "bowling",
          runs: targetPlayerMatchStats.runs, wickets: targetPlayerMatchStats.wickets,
        };
      }
      const articleEntityId = isRetirementArticleTrigger(template.triggerType)
        ? targetPlayer?.id
        : teamFormArticleTriggers.has(template.triggerType)
        || template.triggerType === "league_standing"
        || template.triggerType === "mid_season"
        ? (surgingTeamId || strugglingTeamId || contenderTeam?.teamId || undefined)
        : (template.triggerType === "player_milestone"
          || template.triggerType === "player_century"
          || template.triggerType === "player_fivefer"
          || template.triggerType === "player_season_benchmark"
          || template.triggerType === "player_rookie_spotlight"
          || template.triggerType === "rookie_spotlight_newsletter")
          ? targetPlayer?.id || topScorer?.player.id || undefined
          : undefined;
      if (articleEntityId) {
        const isTeamEntity = teamFormArticleTriggers.has(template.triggerType)
          || template.triggerType === "league_standing"
          || template.triggerType === "mid_season";
        article.associatedEntityIds = isTeamEntity ? { teamId: articleEntityId } : { playerId: articleEntityId };
      }
      try {
        const cached = articleCache;
        const identity = `${article.id}:${article.publishedAt}:${articleEntityId || ""}`;
        const existing = cached.find((item) => articleMatchesLayout(item)
          && `${item.id}:${item.publishedAt}:${item.associatedEntityIds?.teamId || item.associatedEntityIds?.playerId || ""}` === identity);
        if (existing && !isRetirementArticleTrigger(template.triggerType)
          && (existing.editorialRevision ?? 0) >= (article.editorialRevision ?? 0)) {
          return article.photo ? { ...existing, photo: article.photo } : existing;
        }
        if (repeatingArticleTriggers.has(template.triggerType)) {
          const recent = cached
            .filter((item) => articleMatchesLayout(item)
              && item.id === article.id
              && item.publishedAt
              && (item.associatedEntityIds?.teamId || item.associatedEntityIds?.playerId || "") === (articleEntityId || ""))
            .sort((a, b) => String(b.publishedAt).localeCompare(String(a.publishedAt)))[0];
          if (recent?.publishedAt && currentDate < addDays(recent.publishedAt, NEWS_REPEAT_COOLDOWN_DAYS)) return recent;
        }
        const active = cached.filter((item) => (!item.expiresAt || !currentDate || currentDate <= item.expiresAt)
          && !(completedPercent >= 100 && item.id === "art-tournament-league-scenarios")
          && !(playoffQualificationSettled && playoffScenarioTrigger((item as any).triggerType))
          && !(playoffHasStarted && (playoffScenarioTrigger((item as any).triggerType)
            || (item as any).triggerType === "top2_q1_premium"
            || (item as any).triggerType === "top2_spot_battle"))
          && !(playoffHasStarted && (item as any).requiresPlayoffPreview)
          && !(finalHasBeenPlayed && (item as any).requiresFinalPreview)
          && !(completedPercent >= 100
            && (item as any).triggerType !== "post_season"
            && !isRetirementArticleTrigger((item as any).triggerType)
            && !matchArticleTriggers.has((item as any).triggerType)));
        active.push(article);
        articleCache = active;
      } catch {
        // Storage may be unavailable or full; live generation remains functional.
      }
      return article;
    }).filter((art): art is NewsArticle => art !== null);
    let cachedArticles: NewsArticle[] = [];
    try {
      cachedArticles = articleCache
        .filter((article) => articleMatchesLayout(article) && !article.id.startsWith("preseason:") && !article.id.startsWith("staff-news:") && !article.id.startsWith("trade:")
          && (!matchArticleTriggers.has((article as ArticleTemplate).triggerType) || isNewsAnalysisTag(article.tag))
          && (!isRetirementArticleTrigger((article as ArticleTemplate).triggerType)
            || headlineRetireeIds.has(article.associatedEntityIds?.playerId ?? article.playerId ?? (article as ArticleTemplate).retirementTargetId ?? ""))
          && !article.id.startsWith("club-figure-promotion-")
          && (isTournamentArchiveArticle(article) || isNewestStory(article, currentDate) || !article.expiresAt || !currentDate || currentDate <= article.expiresAt)
          && !(completedPercent >= 100 && article.id === "art-tournament-league-scenarios")
          && !(playoffQualificationSettled && playoffScenarioTrigger((article as any).triggerType))
          && !(playoffHasStarted && (playoffScenarioTrigger((article as any).triggerType)
            || (article as any).triggerType === "top2_q1_premium"
            || (article as any).triggerType === "top2_spot_battle"))
          && !(playoffHasStarted && (article as any).requiresPlayoffPreview)
          && !(finalHasBeenPlayed && (article as any).requiresFinalPreview)
          && !(completedPercent >= 100 && !isTournamentArchiveArticle(article)
            && (article as any).triggerType !== "post_season"
            && !isRetirementArticleTrigger((article as any).triggerType)
            && !matchArticleTriggers.has((article as any).triggerType)));

    } catch {
      cachedArticles = [];
    }
    const articleByIdentity = new Map<string, NewsArticle>();
    [...cachedArticles, ...freshArticles].forEach((article) => articleByIdentity.set(article.id.startsWith("career-feature:") ? article.id : `${article.id}:${article.publishedAt}:${article.associatedEntityIds?.teamId || article.associatedEntityIds?.playerId || ""}`, article));

    for (const article of matchStories) articleByIdentity.set(newsArticleIdentity(article), article);
    buildInternationalRetirementNews(internationalCareer, players, currentDate).forEach(article =>
      articleByIdentity.set(newsArticleIdentity(article), { ...article, timestamp: formatDate(article.publishedAt!) }));
    buildIplRetirementNews(players, (id) => teams[id]?.name, currentDate).forEach(article =>
      articleByIdentity.set(newsArticleIdentity(article), { ...article, timestamp: formatDate(article.publishedAt!) }));
    buildStaffNewsArticles(careerStaff, (id) => teams[id]?.name ?? (id === "league" ? "the league" : id), userTeamId, currentDate, [...HISTORICAL_LEAGUE_HISTORY, ...simulatedLeagueHistory])
      .forEach((article) => articleByIdentity.set(newsArticleIdentity(article), publicationCopy({
        ...article, timestamp: formatDate(article.publishedAt),
      })));
    retirementCohorts.forEach(({ season, additional }) => {
      if (additional.length === 0) return;
      const announced = additional.map(record => ({
        name: record.name,
        date: retirementRelease({ retirementTargetId: record.playerId } as ArticleTemplate).date || `${season}-05-31`,
      })).filter(record => record.date <= currentDate).sort((a, b) => a.date.localeCompare(b.date));
      if (!announced.length) return;
      const names = announced.map(record => record.name);
      const publishedAt = announced[0].date;
      const article: NewsArticle = {
        id: `retirement-flurry-${season}`,
        title: `${season} IPL retirement round-up`,
        subheading: names.length === 1 ? `${names[0]} has called time on his IPL career.` : `${names.length} players have announced their IPL retirement.`,
        content: `${new Intl.ListFormat("en-GB").format(names)} ${names.length === 1 ? "has" : "have"} retired from the IPL.`,
        category: "player_news",
        tag: "Retirements",
        timestamp: formatDate(publishedAt),
        publishedAt,
        expiresAt: addDays(getSeasonDates(season + 1).auctionDate, -1),
        imagePlaceholder: "Departing IPL players retirement montage",
        author: "IPL News Desk",
        readTime: "2 min read",
      };
      articleByIdentity.set(article.id, article);
    });
    if (isSeasonConcluded) {
      const teamOfSeason = selectTeamOfSeason(players, Object.entries(playerStats).map(([id, stats]) => ({
        id,
        name: players[id]?.name ?? id,
        teamId: stats.teamId,
        runs: stats.runs,
        balls: stats.balls,
        wickets: stats.wickets,
        runsConceded: stats.runsConceded,
        oversBowled: stats.oversBowled,
        matches: stats.matches ?? getPlayerMatches(id),
        fours: stats.fours,
        sixes: stats.sixes,
        dotBalls: stats.dotBalls,
        catches: stats.catches,
        stumpings: stats.stumpings,
        runOuts: stats.runOuts,
        maidens: stats.maidens,
        battingPerformanceBonus: stats.battingPerformanceBonus,
        bowlingPerformanceBonus: stats.bowlingPerformanceBonus,
      })));
      if (teamOfSeason.length === 12) {
        const finalFixture = [...fixtures]
          .filter((fixture) => fixture.played)
          .sort((left, right) => String(right.date || "").localeCompare(String(left.date || "")) || right.matchNumber - left.matchNumber)[0];
        const publishedAt = finalFixture?.date || currentDate;
        const captain = [...teamOfSeason].sort((left, right) => right.impactScore - left.impactScore)[0];
        const lines = teamOfSeason.map((selection) => {
          const teamShort = teams[selection.stats.teamId]?.shortName || selection.stats.teamId || "IPL";
          const batting = selection.stats.runs >= 100
            ? `${selection.stats.runs} runs at ${selection.battingStrikeRate.toFixed(1)} SR`
            : "";
          const bowling = selection.stats.wickets > 0
            ? `${selection.stats.wickets} wickets${selection.bowlingEconomy === null ? "" : ` at ${selection.bowlingEconomy.toFixed(2)} economy`}`
            : "";
          const seasonStats = [batting, bowling].filter(Boolean).join("; ") || `${selection.stats.matches} matches`;
          return `${selection.player.name} (${teamShort}) - ${seasonStats}`;
        });
        const article: NewsArticle = {
          id: `team-of-season-${currentSeason}`,
          title: `${currentSeason} IPL Team of the Season revealed`,
          subheading: "A balanced XI plus Impact Player, selected from the campaign's leading performers with no more than four overseas players.",
          content: `THE XI + IMPACT PLAYER\n\n${lines.join("\n")}`,
          category: "tournament_league",
          tag: "Team of the Season",
          timestamp: formatDate(publishedAt),
          publishedAt,
          expiresAt: addDays(getLeagueSeasonStartDate(currentSeason + 1), -1),
          imageMockupPrompt: `Editorial graphic presenting the ${currentSeason} IPL Team of the Season as a balanced cricket XI plus Impact Player`,
          imagePlaceholder: "Team of the Season XI graphic",
          author: "IPL Analysis Desk",
          readTime: "4 min read",
          isBreaking: true,
        };
        articleByIdentity.set(article.id, article);
      }
    }
    const clubPromotionsBySeason = new Map<number, Map<string, Array<{
      record: ClubFigureProgression[string];
      promotion: NonNullable<ClubFigureProgression[string]["promotions"]>[number];
    }>>>();
    Object.values(clubFigureProgression).forEach((record) => {
      (record.promotions ?? [])
        .filter((promotion) => promotion.season === currentSeason || promotion.season === currentSeason - 1)
        .forEach((promotion) => {
          const clubs = clubPromotionsBySeason.get(promotion.season) ?? new Map();
          const entries = clubs.get(record.teamId) || [];
          entries.push({ record, promotion });
          clubs.set(record.teamId, entries);
          clubPromotionsBySeason.set(promotion.season, clubs);
        });
    });
    clubPromotionsBySeason.forEach((clubs, latestSeason) => {
      const latestCompletedFixtureDate = [...fixtures]
        .filter((fixture) => fixture.played && fixture.date)
        .sort((left, right) => String(right.date).localeCompare(String(left.date)))[0]?.date;
      const publishedAt = latestSeason === currentSeason
        ? (latestCompletedFixtureDate || `${latestSeason}-05-31`)
        : `${latestSeason}-05-31`;
      const sections = Array.from(clubs.entries())
        .sort(([left], [right]) => (teams[left]?.name ?? left).localeCompare(teams[right]?.name ?? right))
        .map(([teamId, entries]) => {
          const honours = entries
            .sort((left, right) => Number(right.promotion.tier === "legend") - Number(left.promotion.tier === "legend")
              || left.record.playerName.localeCompare(right.record.playerName))
            .map(({ record, promotion }) => `${record.playerName} — Club ${promotion.tier === "legend" ? "Legend" : "Icon"} (${record.points} points, ${record.seasonKeys.length} club seasons)`);
          return `${teams[teamId]?.name ?? teamId}\n${honours.join("\n")}`;
        });
      const count = Array.from(clubs.values()).reduce((total, entries) => total + entries.length, 0);
      const article: NewsArticle = {
        id: `club-figure-promotions-${latestSeason}`,
        title: `${latestSeason} club honours updates`,
        subheading: `${count} ${count === 1 ? "player has" : "players have"} earned new club icon or legend status across ${clubs.size} ${clubs.size === 1 ? "club" : "clubs"}.`,
        content: `The latest club-figure promotions, club by club:\n\n${sections.join("\n\n")}`,
        category: clubs.has(userTeamId) ? "user_team" : "player_news",
        tag: "Club Figures",
        timestamp: formatDate(publishedAt),
        publishedAt,
        expiresAt: addDays(getSeasonDates(latestSeason + 1).retentionDate, -1),
        imagePlaceholder: "IPL club honours graphic",
        author: "IPL Heritage Desk",
        readTime: count > 4 ? "3 min read" : "2 min read",
      };
      articleByIdentity.set(article.id, article);
    });
    buildAvailabilityNews(availabilityPeriods, players, currentSeason, dates.retentionDate)
      .forEach(article => articleByIdentity.set(article.id, publicationCopy(article)));
    const tradeWindow = seasonFinalDate ? getTradeWindowDates(seasonFinalDate, currentSeason) : undefined;
    const speculationDate = tradeWindow && currentDate >= tradeWindow.startsOn
      ? addNewsDays(tradeWindow.startsOn, Math.floor((Date.parse(currentDate) - Date.parse(tradeWindow.startsOn)) / 604_800_000) * 7)
      : undefined;
    const tradeStories = [
      ...buildTradeNews(tradeRecords.filter(trade => trade.season === currentSeason), players, teams),
      ...buildNegotiationNews(tradeNegotiations ?? [], players, teams, currentDate),
      ...(tradeWindow && speculationDate && isTradeWindowOpen(currentDate, seasonFinalDate, currentSeason)
        ? buildTradeSpeculation(players, teams, currentSeason, speculationDate, tradeRecords,
          Object.fromEntries(careerSeasonArchives.map(archive => [archive.season, archive.playerStats])),
          Object.values(teams).flatMap(team => getClubLegendTradeLocks(team, players, clubFigureTierOverrides, clubFigureProgression)))
          .map(article => ({ ...article, expiresAt: tradeWindow.endsOn })) : []),
    ];
    tradeStories
      .filter(articleMatchesLayout)
      .forEach(article => articleByIdentity.set(article.id, publicationCopy(article)));
    const preseason = getPreseasonEdition(layout).filter(article => isNewsPublished(article, currentDate));
    const refreshedPreseason = new Map(preseason.map(article => [article.id, article]));
    for (const article of [...preseason, ...savedPreseason.filter(article => {
      const refreshed = refreshedPreseason.get(article.id);
      return !refreshed || ((article.sections?.length ?? 0) > 1
        && (article.editorialRevision ?? 0) >= (refreshed.editorialRevision ?? 0));
    })]) {
      if (isNewsPublished(article, currentDate)) articleByIdentity.set(article.id, article);
    }
    for (const feature of buildCareerFeatures({
      season: currentSeason, day: currentDate, brand: layout, teams, players, fixtures, stats: playerStats,
      standings, auction, auctionDay: dates.auctionDate, retentionDay: dates.retentionDate, userTeamId,
      final: finalResultFixture, trades: tradeRecords, previews: [...savedPreseason, ...preseason],
      reviewExpiry: getSeasonDates(currentSeason + 1).retentionDate,
    })) articleByIdentity.set(feature.id, publicationCopy(feature));
    const previousSeasonArchive = currentDate <= dates.retentionDate
      ? careerSeasonArchives.find(archive => archive.season === currentSeason - 1)
      : undefined;
    if (previousSeasonArchive) {
      type FeatureEdition = Parameters<typeof buildCareerFeatures>[0];
      const archivedFixtures = previousSeasonArchive.fixtures as FeatureEdition["fixtures"];
      for (const review of buildCareerFeatures({
        season: previousSeasonArchive.season, day: currentDate, brand: layout, teams, players,
        fixtures: archivedFixtures, stats: previousSeasonArchive.playerStats as FeatureEdition["stats"],
        standings: previousSeasonArchive.standings as FeatureEdition["standings"],
        auctionDay: dates.auctionDate, retentionDay: dates.retentionDate, userTeamId,
        final: archivedFixtures.find(fixture => fixture.stage === "final" && fixture.played),
        trades: [], previews: savedPreseason, reviewExpiry: dates.retentionDate, reviewsOnly: true,
      })) articleByIdentity.set(review.id, publicationCopy(review));
    }
    const archiveIds = new Set(getTournamentNewsArchive(Array.from(articleByIdentity.values()), currentDate).map(newsArticleIdentity));
    const published = Array.from(articleByIdentity.values()).filter(article => isNewsPublished(article, currentDate));
    const active = published.filter(article => archiveIds.has(newsArticleIdentity(article))
      || isNewsActive(article, currentDate) || isNewestStory(article, currentDate));
    const activeIds = new Set(active.map(newsArticleIdentity));
    const older = published.filter(article => !activeIds.has(newsArticleIdentity(article)))
      .sort((a, b) => String(b.publishedAt).localeCompare(String(a.publishedAt))).slice(0, MIN_NEWEST_STORIES);
    return { active: active.map(article => withEditorialPreview(article, retiredPlayerSnapshots)),
      older: older.map(article => withEditorialPreview(article, retiredPlayerSnapshots)) };
  }), [userTeamId, players, teams, playerStats, standings, retirements, retirementHistory, retiredPlayerSnapshots, currentSeason, fixtures, topScorer, topWicketTaker, currentDate, saveId, isSeasonConcluded, clubFigureProgression, careerStaff, internationalCareer, auction, availabilityPeriods, tradeRecords, tradeNegotiations, seasonFinalDate, careerSeasonArchives, clubFigureTierOverrides, getPreseasonEdition, simulatedLeagueHistory, matchStories]);

  const generatedArticles = getEdition(layout);
  const persistedEditions = useRef(new WeakSet<object>());
  const { active: activeArticles, older: olderArticles } = generatedArticles;
  const historicalStories = useMemo<NewsArticle[]>(() => {
    if (!currentDate) return [];
    const year = Number(currentDate.slice(0, 4));
    const previous = [...simulatedLeagueHistory, ...HISTORICAL_LEAGUE_HISTORY]
      .filter(season => season.season < year).sort((a, b) => b.season - a.season)[0];
    if (!previous) return [];
    const clubName = (id: string) => teams[id]?.name ?? LEAGUE_HISTORY_TEAMS[id]?.name ?? id;
    const stories = [
      [`${clubName(previous.championTeamId)}'s ${previous.season} title`, `${clubName(previous.championTeamId)} won the ${previous.season} IPL, with ${clubName(previous.runnerUpTeamId)} finishing runners-up.`],
      [`${previous.season} Orange Cap · ${previous.orangeCap.name}`, `${previous.orangeCap.name} of ${clubName(previous.orangeCap.teamId)} led the IPL run charts in ${previous.season}.`],
      [`${previous.season} Purple Cap · ${previous.purpleCap.name}`, `${previous.purpleCap.name} of ${clubName(previous.purpleCap.teamId)} led the IPL wicket charts in ${previous.season}.`],
      previous.mvp
        ? [`${previous.season} MVP · ${previous.mvp.name}`, `${previous.mvp.name} of ${clubName(previous.mvp.teamId)} was named the IPL's most valuable player in ${previous.season}.`]
        : [`${clubName(previous.runnerUpTeamId)}'s run to the ${previous.season} final`, `${clubName(previous.runnerUpTeamId)} reached the ${previous.season} IPL final and finished runners-up to ${clubName(previous.championTeamId)}.`],
    ];
    return stories.map(([title, content], index) => ({
      id: `archive:honours:${previous.season}:${index}`, title, content, subheading: content,
      timestamp: String(previous.season), category: "tournament_league", tag: "From the archive",
      author: "IPL archive", readTime: "1 min read",
    }));
  }, [currentDate, simulatedLeagueHistory, teams]);

  useEffect(() => {
    try {
      if (persistedEditions.current.has(generatedArticles)) return;
      // One write per generation; storage is never mutated during rendering.
      const key = newsArticleCacheKey(saveId, currentSeason);
      const previousCache = window.localStorage.getItem(key);
      const stored = readArticleCache(previousCache);
      const otherPublications = Array.isArray(stored)
        ? (["cricinfo", "cricbuzz", "newsletter"] as const).filter(brand => brand !== layout).flatMap(brand => {
          const articles = (stored as NewsArticle[]).filter(article => article.brand === brand);
          const archive = new Set(getTournamentNewsArchive(articles, currentDate).map(newsArticleIdentity));
          return articles.filter(article => isNewsActive(article, currentDate) || isNewestStory(article, currentDate) || archive.has(newsArticleIdentity(article)));
        }) : [];
      // Preserve original forecasts for season-end reporting after their display window closes.
      const visibleIds = new Set([...activeArticles, ...olderArticles, ...otherPublications].map(a => a.id));
      const forecastSources = (Array.isArray(stored) ? stored as NewsArticle[] : []).filter(a =>
        a.id.startsWith("preseason:") && !visibleIds.has(a.id) && (a.forecastPlayerIds?.length || /:(orange-cap|purple-cap)$/.test(a.id) || a.sections?.some(section => section.lineup)));
      const nextCache = JSON.stringify([
        ...forecastSources,
        ...otherPublications,
        ...[...activeArticles, ...olderArticles].filter((article) => "triggerType" in article || article.id.startsWith("preseason:") || usesPublicationCopy(article.id)),
      ].map(compactArticle));
      if (nextCache !== previousCache) window.localStorage.setItem(key, nextCache);
      persistedEditions.current.add(generatedArticles);
    } catch { /* News still works when browser storage is unavailable. */ }
  }, [generatedArticles, saveId, currentSeason, layout, currentDate]);

  useEffect(() => {
    if (loadedPinKey !== pinSnapshotKey) return;
    const known = new Set(pinnedSnapshots.map(newsArticleIdentity));
    const missing = pinnedArticleIds.filter(id => !known.has(id));
    if (!missing.length) return;
    const available = [...activeArticles, ...olderArticles, ...historicalStories];
    const recovered = missing.flatMap(id => available.find(article => newsArticleIdentity(article) === id) ?? []);
    setPinnedSnapshots([...pinnedSnapshots, ...recovered]);
    setPinnedArticleIds([...Array.from(known), ...recovered.map(newsArticleIdentity)]);
  }, [activeArticles, olderArticles, historicalStories, pinnedArticleIds, pinnedSnapshots, loadedPinKey, pinSnapshotKey]);

  useEffect(() => {
    if (loadedPinKey !== pinSnapshotKey || !pinnedSnapshots.some(article => article.id.endsWith(":opening-pairs"))) return;
    const revisions = new Map(getPreseasonEdition(layout)
      .filter(article => article.id.endsWith(":opening-pairs"))
      .map(article => [newsArticleIdentity(article), article]));
    const refreshed = pinnedSnapshots.map(article => {
      const revision = revisions.get(newsArticleIdentity(article));
      return revision && (revision.editorialRevision ?? 0) > (article.editorialRevision ?? 0) ? revision : article;
    });
    if (refreshed.some((article, index) => article !== pinnedSnapshots[index])) setPinnedSnapshots(refreshed);
  }, [getPreseasonEdition, layout, loadedPinKey, pinSnapshotKey, pinnedSnapshots]);

  useEffect(() => {
    if (loadedPinKey !== pinSnapshotKey || pinnedSnapshots.length !== pinnedArticleIds.length) return;
    try {
      window.localStorage.setItem(pinSnapshotKey, JSON.stringify(pinnedSnapshots));
      window.localStorage.setItem(pinStorageKey, JSON.stringify(pinnedArticleIds));
    } catch { /* Keep the current session's pins when storage is unavailable. */ }
  }, [loadedPinKey, pinSnapshotKey, pinStorageKey, pinnedSnapshots, pinnedArticleIds]);

  // Filter articles based on selected tab
  const categoryArticles = useMemo(() => {
    if (activeTab === "tournament_league") {
      return getTournamentNewsArchive(activeArticles, currentDate)
        .map(article => ({ ...article, isBreaking: isNewsBreaking(article, currentDate) }));
    }
    if (activeTab === "all") {
      const recent = activeArticles.filter(article => isNewestStory(article, currentDate))
        .sort((a, b) => compareNewsArticles(a, b, currentDate));
      const fallback = recent.length >= MIN_NEWEST_STORIES ? [] : [
        ...[...activeArticles.filter(article => !isNewestStory(article, currentDate)), ...olderArticles]
          .sort((a, b) => String(b.publishedAt).localeCompare(String(a.publishedAt))),
        ...historicalStories,
      ].slice(0, MIN_NEWEST_STORIES - recent.length);
      return [...recent, ...fallback]
        .map(article => ({ ...article, isBreaking: isNewsBreaking(article, currentDate) }));
    }
    const articles = activeArticles.filter((article) => article.category === activeTab
        || (activeTab === "team_summaries" && article.tag === "Preseason Squad Review")
        || (activeTab === "user_team" && article.id.startsWith("career-feature:") && article.teamId === userTeamId)
        || (activeTab === "user_team" && isNewsAnalysisTag(article.tag) && newsArticleMentionsClub(article, userTeam)))
      .filter((article) => isNewsActive(article, currentDate)
        || (activeTab === "user_team" && isNewsAnalysisTag(article.tag) && isNewestStory(article, currentDate)));
    return [...articles].sort((a, b) => compareNewsArticles(a, b, currentDate))
      .map((article) => ({ ...article, isBreaking: isNewsBreaking(article, currentDate) }));
  }, [activeTab, currentDate, activeArticles, olderArticles, historicalStories, userTeam, userTeamId]);

  const savedPinnedArticles = useMemo(() => visibleNewsPins(loadedPinKey === pinSnapshotKey ? pinnedSnapshots : [], currentDate), [currentDate, loadedPinKey, pinSnapshotKey, pinnedSnapshots]);

  const filteredArticles = useMemo(() => {
    const pins = new Set(savedPinnedArticles.map(newsArticleIdentity));
    return categoryArticles.filter(article => !pins.has(newsArticleIdentity(article)));
  }, [categoryArticles, savedPinnedArticles]);

  const heroArticle = useMemo(() => {
    return filteredArticles[0];
  }, [filteredArticles]);

  const secondaryArticles = useMemo(() => {
    return filteredArticles.filter((article) => newsArticleIdentity(article) !== (heroArticle ? newsArticleIdentity(heroArticle) : ""));
  }, [filteredArticles, heroArticle]);

  const selectedArticle = useMemo(() => {
    if (!selectedArticleId) return undefined;
    const article = pinnedSnapshots.find(item => newsArticleIdentity(item) === selectedArticleId) ?? [...activeArticles, ...olderArticles, ...historicalStories].find((item) => newsArticleIdentity(item) === selectedArticleId);
    return article ? withEditorialPreview(article, retiredPlayerSnapshots) : undefined;
  }, [selectedArticleId, activeArticles, olderArticles, historicalStories, pinnedSnapshots, retiredPlayerSnapshots]);

  const fixturesAnnounced = Boolean(currentDate)
    && currentDate >= getSeasonScheduleAnnouncementDate(currentSeason);

  // Keep the score/fixture strip private until the official schedule release.
  // Fixtures exist internally before then so the career can prepare the season,
  // but Cricinfo and Cricbuzz should not reveal them early.
  const tickerFixtures = useMemo(() => {
    if (!fixturesAnnounced || !fixtures || fixtures.length === 0) return [];
    const played = fixtures.filter(f => f.played);
    if (played.length > 0) {
      return [...played].sort((a, b) => b.matchNumber - a.matchNumber).slice(0, 10);
    }
    // Pre-season fallback: show upcoming fixtures sorted chronologically
    return [...fixtures].sort((a, b) => a.matchNumber - b.matchNumber).slice(0, 10);
  }, [fixtures, fixturesAnnounced]);

  // Theme matching actual referenced websites
  const pageTheme = layout === "cricinfo"
    ? { 
        shell: "bg-[#f2f4f7] text-[#17202a] font-sans", 
        header: "bg-[#03a9f4] text-white", // ESPNcricinfo blue
        tab: "bg-[#03a9f4] text-white border-transparent", 
        border: "border-[#d8dee6]", 
        surface: "bg-white",
        accentText: "text-[#03a9f4]",
        textPrimary: "text-[#17202a]",
        textSecondary: "text-slate-500"
      }
    : layout === "cricbuzz"
      ? { 
        shell: "bg-[#f5f5f5] text-[#222] font-sans", 
        header: "bg-[#009270] text-white", // Cricbuzz green
        tab: "bg-[#009270] text-white border-transparent", 
        border: "border-[#d9d9d9]", 
        surface: "bg-white",
        accentText: "text-[#009270]",
        textPrimary: "text-[#222222]",
        textSecondary: "text-slate-600"
      }
      : { 
        shell: "bg-[#fffaf3] text-[#252525]", 
        header: "bg-[#242424] text-white", // Newsletter dark charcoal
        tab: "bg-[#e36b2c] text-white border-transparent", 
        border: "border-[#eadfd2]", 
        surface: "bg-white",
        accentText: "text-[#e36b2c]",
        textPrimary: "text-[#252525]",
        textSecondary: "text-slate-600"
      };

  return (
    <div className={`news-page fixed-external-ui relative flex h-full min-h-0 flex-col gap-4 overflow-hidden ${pageTheme.shell}`}>
      {/* 1. Condense Header (Cricinfo / Cricbuzz / Newsletter brand specific layout) */}
      {layout === "cricinfo" && (
        <div className="relative z-50 flex shrink-0 items-center justify-between border-b border-[#d8dee6] px-4 py-1.5 bg-[#03a9f4] text-white">
          <div className="flex items-center gap-6 overflow-hidden">
            <div className="flex items-center shrink-0">
              <span className="font-sans font-black text-sm tracking-tighter lowercase">
                espncricinfo
              </span>
            </div>
            <div className="hidden md:flex items-center gap-4 font-sans text-[9px] font-bold uppercase tracking-wider opacity-90">
              {["Live Scores", "Series", "Teams", "News", "Stats"].map((item) => (
                <button
                  key={item}
                  type="button"
                  disabled={item !== "News" && item !== "Stats"}
                  onClick={() => item === "News" ? setSection("news") : item === "Stats" ? setSection("stats") : undefined}
                  className={`transition-colors enabled:cursor-pointer enabled:hover:opacity-100 disabled:cursor-default ${(item === "News" && section === "news") || (item === "Stats" && section === "stats") ? "border-b-2 border-white pb-0.5" : ""}`}
                >
                  {item}
                </button>
              ))}
            </div>
          </div>
          <div className="flex items-center gap-1 rounded bg-[#002f6c]/25 p-0.5 border border-white/10 shrink-0">
            {["cricinfo", "cricbuzz", "newsletter"].map((id) => (
              <button
                key={id}
                type="button"
                onClick={() => { setLayout(id as NewsLayout); setSelectedArticleId(null); }}
                className={`rounded px-2.5 py-0.5 font-sans text-[8.5px] font-bold uppercase tracking-wider transition-all ${
                  layout === id ? "bg-white text-slate-900 shadow-xs font-extrabold" : "text-white/80 hover:bg-white/10"
                }`}
              >
                {id === "cricinfo" ? "Cricinfo" : id === "cricbuzz" ? "Cricbuzz" : "IPL Daily"}
              </button>
            ))}
          </div>
        </div>
      )}

      {layout === "cricbuzz" && (
        <div className="relative z-50 flex shrink-0 items-center justify-between border-b border-[#007b5e] px-4 py-2 bg-[#009270] text-white">
          <div className="flex items-center gap-6 overflow-hidden">
            <div className="flex items-center shrink-0">
              <span className="font-sans font-black text-sm tracking-tight lowercase">
                cricbuzz<span className="text-[#fbc02d] font-extrabold">.</span>
              </span>
            </div>
            <div className="hidden md:flex items-center gap-4 font-sans text-[9px] font-bold uppercase tracking-wider opacity-90">
              {["Matches", "Series", "Videos", "News", "Stats"].map((item) => (
                <button
                  key={item}
                  type="button"
                  disabled={item !== "News" && item !== "Stats"}
                  onClick={() => item === "News" ? setSection("news") : item === "Stats" ? setSection("stats") : undefined}
                  className={`transition-colors enabled:cursor-pointer enabled:hover:opacity-100 disabled:cursor-default ${(item === "News" && section === "news") || (item === "Stats" && section === "stats") ? "border-b-2 border-[#fbc02d] pb-0.5" : ""}`}
                >
                  {item}
                </button>
              ))}
            </div>
          </div>
          <div className="flex items-center gap-1 rounded bg-black/20 p-0.5 border border-white/10 shrink-0">
            {["cricinfo", "cricbuzz", "newsletter"].map((id) => (
              <button
                key={id}
                type="button"
                onClick={() => { setLayout(id as NewsLayout); setSelectedArticleId(null); }}
                className={`rounded px-2.5 py-0.5 font-sans text-[8.5px] font-bold uppercase tracking-wider transition-all ${
                  layout === id ? "bg-white text-slate-900 shadow-xs font-extrabold" : "text-white/80 hover:bg-white/10"
                }`}
              >
                {id === "cricinfo" ? "Cricinfo" : id === "cricbuzz" ? "Cricbuzz" : "IPL Daily"}
              </button>
            ))}
          </div>
        </div>
      )}

      {layout === "newsletter" && (
        <div className="relative z-50 flex shrink-0 items-center justify-between border-b border-[#eadfd2] px-4 py-2 bg-[#242424] text-white">
          <div className="flex items-center gap-6 overflow-hidden">
            <div className="flex items-center shrink-0">
              <span className="font-serif font-bold text-sm tracking-wide">
                The IPL Daily
              </span>
            </div>
            <div className="hidden md:flex items-center gap-4 font-sans text-[9px] font-bold uppercase tracking-wider opacity-85">
              {["Longforms", "Franchise Deep-Dives", "Editorial Archives"].map((item) => (
                <span key={item} className="cursor-pointer hover:opacity-100 transition-colors">{item}</span>
              ))}
            </div>
          </div>
          <div className="flex items-center gap-1 rounded bg-white/10 p-0.5 border border-white/10 shrink-0">
            {["cricinfo", "cricbuzz", "newsletter"].map((id) => (
              <button
                key={id}
                type="button"
                onClick={() => { setLayout(id as NewsLayout); setSelectedArticleId(null); }}
                className={`rounded px-2.5 py-0.5 font-sans text-[8.5px] font-bold uppercase tracking-wider transition-all ${
                  layout === id ? "bg-white text-slate-900 shadow-xs font-extrabold" : "text-white/80 hover:bg-white/10"
                }`}
              >
                {id === "cricinfo" ? "Cricinfo" : id === "cricbuzz" ? "Cricbuzz" : "IPL Daily"}
              </button>
            ))}
          </div>
        </div>
      )}

      {section === "stats" && layout !== "newsletter" && (
        <OffseasonStatsDashboard
          period={combinedOffseasonPeriod}
          teams={teams}
          layout={layout}
          onOpenPlayer={onOpenPlayer}
        />
      )}

      {/* Score ticker at the top - ESPNcricinfo Light Gray Version */}
      {tickerFixtures.length > 0 && layout === "cricinfo" && (
        <div className="-mt-3 shrink-0 border-b border-[#d8dee6] bg-[#f0f3f6]">
          <div className="flex overflow-x-auto divide-x divide-slate-200 py-1.5 px-4">
            {tickerFixtures.map((fixture) => {
              const teamA = teams[fixture.teamA];
              const teamB = teams[fixture.teamB];
              const isTeamALoser = fixture.played && fixture.winner !== fixture.teamA;
              const isTeamBLoser = fixture.played && fixture.winner !== fixture.teamB;
              return (
                <div key={fixture.id} className="px-4 first:pl-0 min-w-[210px] flex-shrink-0">
                  <div className="flex justify-between items-center text-[7.5px] font-sans font-bold text-slate-500 uppercase mb-0.5">
                    <span>Match {fixture.matchNumber}</span>
                    {fixture.played ? (
                      <span className="text-[#03a9f4] font-extrabold">RESULT</span>
                    ) : (
                      <span className="text-slate-400 font-extrabold">UPCOMING</span>
                    )}
                  </div>
                  <div className="space-y-0.5">
                    <div className={`flex justify-between items-center text-xs ${isTeamALoser ? "opacity-60" : ""}`}>
                      <span className="font-bold flex items-center gap-1.5 text-slate-800">
                        <span className="h-2 w-2 rounded-full inline-block" style={{ backgroundColor: teamA?.primaryColor }} />
                        {teamA?.shortName || fixture.teamA}
                      </span>
                      <span className="font-sans font-bold text-slate-800">
                        {fixture.played && fixture.scoreA ? `${fixture.scoreA.runs}/${fixture.scoreA.wickets}` : "-"}
                      </span>
                    </div>
                    <div className={`flex justify-between items-center text-xs ${isTeamBLoser ? "opacity-60" : ""}`}>
                      <span className="font-bold flex items-center gap-1.5 text-slate-800">
                        <span className="h-2 w-2 rounded-full inline-block" style={{ backgroundColor: teamB?.primaryColor }} />
                        {teamB?.shortName || fixture.teamB}
                      </span>
                      <span className="font-sans font-bold text-slate-800">
                        {fixture.played && fixture.scoreB ? `${fixture.scoreB.runs}/${fixture.scoreB.wickets}` : "-"}
                      </span>
                    </div>
                  </div>
                  <div className="mt-1.5 pt-1 border-t border-slate-200/50 flex items-center justify-between">
                    <span className="text-[8px] font-sans font-medium text-slate-500 italic">
                      {fixture.played 
                        ? `${teams[fixture.winner!]?.shortName || fixture.winner} won`
                        : `Scheduled: ${fixture.date ? formatNewsDates(fixture.date) : "TBD"}`
                      }
                    </span>
                    {fixture.played && (
                      <button
                        type="button"
                        onClick={() => setActiveScorecard(fixture)}
                        className="text-[8.5px] font-sans font-extrabold text-[#03a9f4] hover:underline"
                      >
                        Scorecard →
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
            {/* View All Fixtures Card (Cricinfo style) */}
            <div className="px-4 flex items-center justify-center min-w-[130px] flex-shrink-0">
              <button
                type="button"
                onClick={onViewAllFixtures}
                className="text-[9px] font-sans font-bold text-[#03a9f4] hover:underline uppercase flex items-center gap-1"
              >
                All Matches <ChevronRight size={10} />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Score ticker at the top - Cricbuzz Dark Charcoal Version */}
      {tickerFixtures.length > 0 && layout === "cricbuzz" && (
        <div className="-mt-3 shrink-0 border-b border-[#1b1b1b] bg-[#222222]">
          <div className="flex overflow-x-auto divide-x divide-[#383838] py-1.5 px-4">
            {tickerFixtures.map((fixture) => {
              const teamA = teams[fixture.teamA];
              const teamB = teams[fixture.teamB];
              const isTeamALoser = fixture.played && fixture.winner !== fixture.teamA;
              const isTeamBLoser = fixture.played && fixture.winner !== fixture.teamB;
              return (
                <div key={fixture.id} className="px-4 first:pl-0 min-w-[210px] flex-shrink-0">
                  <div className="flex justify-between items-center text-[7.5px] font-sans font-bold text-[#b0b0b0] uppercase mb-0.5">
                    <span>Match {fixture.matchNumber}</span>
                    {fixture.played ? (
                      <span className="text-[#00d09c] font-extrabold">COMPLETED</span>
                    ) : (
                      <span className="text-[#fbc02d] font-extrabold">LIVE</span>
                    )}
                  </div>
                  <div className="space-y-0.5">
                    <div className={`flex justify-between items-center text-xs ${isTeamALoser ? "opacity-60" : ""}`}>
                      <span className="font-bold flex items-center gap-1.5 text-white">
                        <span className="h-2 w-2 rounded-full inline-block" style={{ backgroundColor: teamA?.primaryColor }} />
                        {teamA?.shortName || fixture.teamA}
                      </span>
                      <span className="font-sans font-bold text-white">
                        {fixture.played && fixture.scoreA ? `${fixture.scoreA.runs}/${fixture.scoreA.wickets}` : "-"}
                      </span>
                    </div>
                    <div className={`flex justify-between items-center text-xs ${isTeamBLoser ? "opacity-60" : ""}`}>
                      <span className="font-bold flex items-center gap-1.5 text-white">
                        <span className="h-2 w-2 rounded-full inline-block" style={{ backgroundColor: teamB?.primaryColor }} />
                        {teamB?.shortName || fixture.teamB}
                      </span>
                      <span className="font-sans font-bold text-white">
                        {fixture.played && fixture.scoreB ? `${fixture.scoreB.runs}/${fixture.scoreB.wickets}` : "-"}
                      </span>
                    </div>
                  </div>
                  <div className="mt-1.5 pt-1 border-t border-[#383838] flex items-center justify-between">
                    <span className="text-[8px] font-sans font-medium text-[#b0b0b0] italic">
                      {fixture.played 
                        ? `${teams[fixture.winner!]?.shortName || fixture.winner} won`
                        : `Scheduled: ${fixture.date ? formatNewsDates(fixture.date) : "TBD"}`
                      }
                    </span>
                    {fixture.played && (
                      <button
                        type="button"
                        onClick={() => setActiveScorecard(fixture)}
                        className="text-[8.5px] font-sans font-extrabold text-[#cbff00] hover:underline"
                      >
                        Scorecard →
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
            {/* View All Fixtures Card (Cricbuzz style) */}
            <div className="px-4 flex items-center justify-center min-w-[130px] flex-shrink-0">
              <button
                type="button"
                onClick={onViewAllFixtures}
                className="text-[9px] font-sans font-bold text-[#cbff00] hover:underline uppercase flex items-center gap-1"
              >
                All Matches <ChevronRight size={10} />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 2. Article filtering tabs */}
      <div className={`-mt-3 flex shrink-0 gap-1.5 overflow-x-auto border-b ${pageTheme.border} px-4 pb-0.5`}>
        {[
          { id: "all", label: CATEGORY_LABELS.all },
          { id: "user_team", label: `${userTeam?.shortName || "My Team"} Focus` },
          { id: "team_summaries", label: CATEGORY_LABELS.team_summaries },
          { id: "player_news", label: CATEGORY_LABELS.player_news },
          { id: "tournament_league", label: CATEGORY_LABELS.tournament_league },
          { id: "transfers_auctions", label: CATEGORY_LABELS.transfers_auctions },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id as NewsTab)}
            className={`whitespace-nowrap rounded px-3 py-1 font-space-mono text-[9px] font-extrabold uppercase tracking-wider transition-all ${
              activeTab === tab.id
                ? `${pageTheme.tab} shadow-sm`
                : "border border-border/40 hover:border-border text-text-secondary hover:text-text-primary bg-surface/50 font-bold"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* 3. Main content workspace */}
      <div className="min-h-0 flex-1 overflow-y-auto px-4 pr-2">
        {filteredArticles.length === 0 && savedPinnedArticles.length === 0 ? (
          <div className="flex h-full min-h-[300px] flex-col items-center justify-center rounded-xl border border-dashed border-border bg-surface p-6 text-center">
            <Newspaper size={32} className="text-text-secondary/40" />
            <h3 className="mt-2 font-anton text-[16px] uppercase text-text-primary">No stories found</h3>
            <p className="mt-1 font-barlow text-xs text-text-secondary max-w-xs">
              There are no articles listed under &quot;{CATEGORY_LABELS[activeTab]}&quot;. Select another filter tab above.
            </p>
          </div>
        ) : (
          <>
            {/* ==================== ESPNCRICINFO LAYOUT ==================== */}
            {layout === "cricinfo" && (
              <div className="space-y-2 pb-4 text-slate-900 font-sans">
                {/* Top Section: Hero Article + Sidebar Widgets */}
                <div className="grid grid-cols-1 lg:grid-cols-[3fr_2fr] gap-3 items-stretch">
                  {/* Left: Hero Lead Story */}
                  {heroArticle && (
                    <div className="flex flex-col rounded bg-white overflow-hidden shadow-[0_1px_4px_rgba(0,0,0,0.08)] border border-slate-200 h-full justify-between">
                      {/* Big Hero Visual Banner */}
                      <div className="relative flex-1 min-h-[145px] bg-gradient-to-br from-slate-900 to-sky-950 flex flex-col justify-between p-4 overflow-hidden group">
                        <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/20 to-transparent z-10" />
                        <PublicationPhoto story={heroArticle.id} event={heroArticle.photo} players={players} teams={teams} />
                        <div className="mt-auto z-20 space-y-2">
                          <div className="flex items-center gap-2">
                            <span className="rounded bg-[#03a9f4] px-2 py-0.5 font-sans text-[9px] font-extrabold text-white uppercase tracking-wider">
                              FEATURED ARTICLE
                            </span>
                            <span className="font-sans text-[10px] text-white/70 font-semibold">{formatNewsDates(heroArticle.timestamp)}</span>
                          </div>
                          <h2 
                            onClick={() => setSelectedArticleId(newsArticleIdentity(heroArticle))}
                            className="font-sans font-black text-[24px] leading-tight text-white cursor-pointer hover:text-sky-200 transition-colors tracking-tight"
                          >
                            {formatNewsDates(heroArticle.title)}
                          </h2>
                        </div>
                      </div>
                      {/* Article summary details */}
                      <div className="px-4 py-2 flex flex-col justify-between shrink-0 bg-white">
                        <p className="font-sans text-[13px] text-slate-600 leading-relaxed font-medium mb-2 line-clamp-2">
                          {formatNewsDates(heroArticle.subheading)}
                        </p>
                        <div className="pt-2 border-t border-slate-100 flex items-center justify-between font-sans text-[10px] text-slate-500 font-semibold">
                          <div className="flex items-center gap-3">
                            <strong className="text-slate-800">{simulatedByline(heroArticle)}</strong>
                            <span>·</span>
                            <span className="flex items-center gap-1"><Clock size={10} /> {heroArticle.readTime}</span>
                          </div>
                          <button 
                            type="button" 
                            onClick={() => setSelectedArticleId(newsArticleIdentity(heroArticle))}
                            className="flex items-center gap-0.5 font-bold uppercase text-[#03a9f4] hover:underline tracking-wide"
                          >
                            Read Story <ArrowUpRight size={10} />
                          </button>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Right: Cricinfo Sidebar (Mini Standings & Career Retirees) */}
                  <div className="flex flex-col justify-between gap-2 h-full">
                    {/* Standings widget */}
                    <div className="rounded bg-white border border-slate-200 overflow-hidden shadow-[0_1px_4px_rgba(0,0,0,0.05)] flex-1 flex flex-col justify-between">
                      <div className="px-3 py-1.5 border-b border-slate-100 bg-[#f8fafc] flex justify-between items-center shrink-0">
                        <h4 className="font-sans font-bold text-xs uppercase tracking-wider text-slate-800">IPL points table</h4>
                        <span className="font-sans text-[9px] uppercase text-slate-400 font-bold tracking-widest">SEASON {currentSeason}</span>
                      </div>
                      <div className="px-2.5 py-1 flex-1">
                        <table className="w-full text-left font-sans text-[11px] text-slate-600">
                          <thead>
                            <tr className="border-b border-slate-200 text-slate-400 text-[9px] uppercase font-bold tracking-wider">
                              <th className="pb-1">Team</th>
                              <th className="pb-1 text-center">PL</th>
                              <th className="pb-1 text-center">W</th>
                              <th className="pb-1 text-center">L</th>
                              <th className="pb-1 text-right">NRR</th>
                              <th className="pb-1 text-right pr-3">PTS</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {standings.slice(0, 5).map((row, idx) => {
                              const isUserRow = row.teamId === userTeamId;
                              let rowBg = "hover:bg-slate-50";
                              let borderIndicator = "";
                              if (idx === 0 || idx === 1) {
                                rowBg = "bg-sky-55/65 hover:bg-sky-100/60 bg-sky-50/50 dark:bg-sky-950/10 dark:hover:bg-sky-950/20";
                                borderIndicator = "border-l-2 border-sky-500 pl-2";
                              } else if (idx === 2 || idx === 3) {
                                rowBg = "bg-indigo-55/55 hover:bg-indigo-100/50 bg-indigo-50/40 dark:bg-indigo-950/10 dark:hover:bg-indigo-950/20";
                                borderIndicator = "border-l-2 border-indigo-500 pl-2";
                              }
                              return (
                                <tr key={row.teamId} className={`transition-colors ${rowBg} ${isUserRow ? "font-bold text-[#03a9f4]" : "text-slate-800"}`}>
                                  <td className={`py-0.5 flex items-center gap-1.5 max-w-[120px] truncate font-medium ${borderIndicator || "pl-2.5"}`}>
                                    <span className="text-slate-400">{idx + 1}.</span>
                                    {row.shortName}
                                  </td>
                                  <td className="py-0.5 text-center font-medium">{row.played}</td>
                                  <td className="py-0.5 text-center font-medium">{row.won}</td>
                                  <td className="py-0.5 text-center font-medium">{row.lost}</td>
                                  <td className="py-0.5 text-right font-medium">{row.nrr >= 0 ? "+" : ""}{row.nrr.toFixed(3)}</td>
                                  <td className="py-0.5 text-right font-bold text-slate-900 pr-3">{row.points}</td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </div>

                    {/* Retirements & Changing of the Guard */}
                    <div className="rounded bg-white border border-slate-200 overflow-hidden shadow-[0_1px_4px_rgba(0,0,0,0.05)] p-2.5 flex flex-col justify-between">
                      <div className="flex items-center gap-1.5 font-sans font-bold text-xs uppercase tracking-wider text-slate-800 border-b border-slate-100 pb-1.5 shrink-0">
                        <TrendingUp size={14} className="text-[#03a9f4]" />
                        <span>CHANGING OF THE GUARD</span>
                      </div>
                      <div className="grid grid-cols-1 gap-1 pt-1 sm:grid-cols-2">
                        {finalRetirees.length > 0 ? (
                          finalRetirees.slice(0, 4).map((retiree) => (
                            <div key={retiree.playerId} className="px-2 py-1 rounded bg-[#f8fafc] border border-slate-100 flex justify-between items-center hover:bg-slate-50 transition-colors">
                              <div>
                                <div className="font-sans text-[12px] font-bold text-slate-800">{retiree.name}</div>
                                <div className="font-sans text-[10px] font-semibold text-slate-400 uppercase tracking-wide">
                                  {retiree.role} · Age {retiree.age}
                                </div>
                              </div>
                              <span className="font-sans text-[9px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200/50">
                                RETIRED
                              </span>
                            </div>
                          ))
                        ) : (
                          <p className="font-sans text-[11px] text-slate-400 py-2">
                            No retirements or veteran alerts currently active.
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Bottom Section: Secondary Articles spanning full width */}
                <div className="pt-2 border-t border-slate-200">
                  <h4 className="font-sans font-bold text-xs uppercase tracking-wider text-slate-800 mb-2">MORE STORIES</h4>
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                    {secondaryArticles.map((art) => (
                      <div 
                        key={newsArticleIdentity(art)}
                        onClick={() => setSelectedArticleId(newsArticleIdentity(art))}
                        className="group flex flex-col justify-between p-2.5 rounded bg-white border border-slate-200 hover:border-[#03a9f4] hover:shadow-[0_2px_8px_rgba(0,0,0,0.06)] transition-all cursor-pointer"
                      >
                        <div>
                          <div className="flex justify-between items-center text-[9px] font-sans text-slate-500 font-bold uppercase mb-1 tracking-wide">
                            <span className="text-[#03a9f4]">{art.tag || art.category.replace("_", " ")}</span>
                            <span>{formatNewsDates(art.timestamp)}</span>
                          </div>
                          <h3 className="font-sans font-extrabold text-[14px] text-slate-800 group-hover:text-[#03a9f4] transition-colors leading-snug tracking-tight">
                            {formatNewsDates(art.title)}
                          </h3>
                          <p className="mt-1 font-sans text-[12px] text-slate-500 leading-relaxed font-medium line-clamp-2">
                            {formatNewsDates(art.subheading)}
                          </p>
                        </div>
                        <div className="mt-2 pt-1 border-t border-slate-100 flex items-center justify-between text-[10px] font-sans text-slate-500 font-semibold font-bold">
                          <span>{simulatedByline(art)}</span>
                          <span className="flex items-center gap-0.5 font-bold text-[#03a9f4] group-hover:underline">
                            Read <ChevronRight size={10} />
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* ==================== CRICBUZZ LAYOUT ==================== */}
            {layout === "cricbuzz" && (
              <div className="grid grid-cols-1 lg:grid-cols-[1fr_320px] gap-6 pb-6 text-slate-800 font-sans">
                {/* Left: Stream of News Entries (Cricbuzz Uniform List Style) */}
                <div className="space-y-6">
                  {/* Uniform Articles List */}
                  <div className="divide-y divide-slate-200 space-y-4">
                    {filteredArticles.map((art) => (
                      <div 
                        key={newsArticleIdentity(art)}
                        onClick={() => setSelectedArticleId(newsArticleIdentity(art))}
                        className="group flex gap-4 pt-4 first:pt-0 cursor-pointer"
                      >
                        {/* Media Thumbnail */}
                        <div className="relative w-28 h-20 rounded bg-slate-100 border border-slate-200 flex items-center justify-center shrink-0 overflow-hidden bg-gradient-to-br from-slate-100 to-emerald-50/30">
                          <Newspaper size={16} className="text-slate-350" />
                          <PublicationPhoto thumbnail story={art.id} event={art.photo} players={players} teams={teams} />
                        </div>
                        {/* Article Info */}
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-1.5 text-[9px] text-[#009270] font-bold uppercase tracking-wider mb-1">
                            <span>{art.tag || art.category.replace("_", " ")}</span>
                            <span className="text-slate-400 font-normal">· {formatNewsDates(art.timestamp)}</span>
                          </div>
                          <h3 className="font-sans font-extrabold text-[14px] text-slate-900 group-hover:text-[#009270] transition-colors leading-snug tracking-tight">
                            {formatNewsDates(art.title)}
                          </h3>
                          <p className="mt-1 font-sans text-[12px] text-slate-500 leading-relaxed font-medium line-clamp-2">
                            {formatNewsDates(art.subheading)}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Right: Cricbuzz Sidebar (Specials & Statistics) */}
                <div className="space-y-5">
                  {/* Cricbuzz Awards & Stats Panel */}
                  <div className="rounded bg-white border border-slate-200 overflow-hidden shadow-[0_1px_3px_rgba(0,0,0,0.05)]">
                    <div className="px-4 py-2.5 border-b border-slate-100 bg-[#f8fafc] flex items-center gap-2">
                      <Award size={14} className="text-[#009270]" />
                      <h4 className="font-sans font-extrabold text-xs uppercase tracking-wider text-slate-800">IPL AWARDS & LEADERBOARD</h4>
                    </div>
                    <div className="p-4 space-y-4 divide-y divide-slate-100">
                      {/* Orange Cap (Top Run Scorer) */}
                      <div className="space-y-1 pt-3 first:pt-0">
                        <span className="font-sans text-[9px] font-black text-[#009270] uppercase">Orange Cap</span>
                        {topScorer ? (
                          <div className="flex items-center justify-between text-xs mt-1">
                            <span className="font-bold text-slate-800">{topScorer.player.name}</span>
                            <span className="text-[#009270] font-bold">{topScorer.stats.runs} Runs</span>
                          </div>
                        ) : (
                          <div className="text-[10px] text-slate-400 font-medium">Awaiting stats...</div>
                        )}
                      </div>

                      {/* Purple Cap (Top Wicket Taker) */}
                      <div className="space-y-1 pt-3">
                        <span className="font-sans text-[9px] font-black text-[#009270] uppercase">Purple Cap</span>
                        {topWicketTaker ? (
                          <div className="flex items-center justify-between text-xs mt-1">
                            <span className="font-bold text-slate-800">{topWicketTaker.player.name}</span>
                            <span className="text-[#009270] font-bold">{topWicketTaker.stats.wickets} Wkts</span>
                          </div>
                        ) : (
                          <div className="text-[10px] text-slate-400 font-medium">Awaiting stats...</div>
                        )}
                      </div>

                      {/* MVP Candidate / Winner */}
                      <div className="space-y-1 pt-3">
                        <span className="font-sans text-[9px] font-black text-[#009270] uppercase">
                          {isSeasonConcluded ? "Most Valuable Player" : "Leading MVP Candidate"}
                        </span>
                        {mvpCandidate ? (
                          <div className="flex items-center justify-between text-xs mt-1">
                            <span className="font-bold text-slate-800">
                              {isSeasonConcluded ? `MVP: ${mvpCandidate.player.name}` : mvpCandidate.player.name}
                            </span>
                            <span className="text-[#009270] font-bold">{mvpCandidate.mvpPoints} Pts</span>
                          </div>
                        ) : (
                          <div className="text-[10px] text-slate-400 font-medium">Awaiting stats...</div>
                        )}
                      </div>

                      {/* Emerging Player Candidate / Winner */}
                      <div className="space-y-1 pt-3">
                        <span className="font-sans text-[9px] font-black text-[#009270] uppercase">
                          {isSeasonConcluded ? "Emerging Player of the Year" : "Leading Emerging Player Candidate"}
                        </span>
                        {emergingCandidate ? (
                          <div className="flex items-center justify-between text-xs mt-1">
                            <span className="font-bold text-slate-800">
                              {isSeasonConcluded ? `Emerging Player: ${emergingCandidate.player.name}` : emergingCandidate.player.name}
                            </span>
                            <span className="text-[#009270] font-bold">{emergingCandidate.mvpPoints} Pts</span>
                          </div>
                        ) : (
                          <div className="text-[10px] text-slate-400 font-medium">Awaiting stats...</div>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Standings widget in Cricbuzz style */}
                  <div className="rounded bg-white border border-slate-200 overflow-hidden shadow-[0_1px_3px_rgba(0,0,0,0.05)]">
                    <div className="px-4 py-2.5 border-b border-slate-100 bg-[#f8fafc] flex justify-between items-center">
                      <h4 className="font-sans font-extrabold text-xs uppercase tracking-wider text-slate-800">IPL STANDINGS</h4>
                      <span className="font-sans text-[9px] uppercase text-slate-400 font-black">SEASON {currentSeason}</span>
                    </div>
                    <div className="p-3">
                      <table className="w-full text-left font-sans text-[11px] text-slate-600">
                        <thead>
                          <tr className="border-b border-slate-200 text-slate-400 text-[9px] uppercase font-bold tracking-wider">
                            <th className="pb-1.5">Team</th>
                            <th className="pb-1.5 text-center">PL</th>
                            <th className="pb-1.5 text-center">W</th>
                            <th className="pb-1.5 text-center">L</th>
                            <th className="pb-1.5 text-right pr-2">PTS</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {standings.slice(0, 5).map((row, idx) => {
                            const isUserRow = row.teamId === userTeamId;
                            return (
                              <tr 
                                key={row.teamId} 
                                className={`hover:bg-slate-50 transition-colors ${isUserRow ? "font-bold text-[#009270]" : "text-slate-800"}`}
                              >
                                <td className="py-2 flex items-center gap-1.5 font-medium">
                                  <span className="text-slate-450">{idx + 1}.</span>
                                  {row.shortName}
                                </td>
                                <td className="py-2 text-center font-medium">{row.played}</td>
                                <td className="py-2 text-center font-medium">{row.won}</td>
                                <td className="py-2 text-center font-medium">{row.lost}</td>
                                <td className="py-2 text-right font-bold text-slate-900 pr-2">{row.points}</td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* ==================== NEWSLETTER LAYOUT ==================== */}
            {layout === "newsletter" && (
              <div className="max-w-4xl mx-auto space-y-8 pb-12">
                <div className="text-center py-4 border-y border-[#eadfd2] space-y-1">
                  <span className="font-space-mono text-[10px] font-bold uppercase tracking-[0.2em] text-[#e36b2c]">
                    The Editorial Briefing
                  </span>
                  <div className={`font-barlow text-[10px] font-medium uppercase ${pageTheme.textSecondary}`}>
                    Season {currentSeason} · Simulated Cricket Intelligence Digest
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                  {filteredArticles.map((art, index) => (
                    <div 
                      key={newsArticleIdentity(art)}
                      onClick={() => setSelectedArticleId(newsArticleIdentity(art))}
                      className={`group flex flex-col justify-between space-y-3 cursor-pointer pb-6 border-b border-[#eadfd2] ${index === 0 ? "md:col-span-2 border-b-2" : ""}`}
                    >
                      <div className="space-y-2">
                        <div className={`flex justify-between items-center font-space-mono text-[8px] uppercase ${pageTheme.textSecondary}`}>
                          <span className="font-extrabold text-[#e36b2c] tracking-wider">{art.tag || art.category.replace("_", " ")}</span>
                          <span>{formatNewsDates(art.timestamp)}</span>
                        </div>
                        
                        <h3 className={`font-anton uppercase leading-tight group-hover:text-[#e36b2c] transition-colors ${pageTheme.textPrimary} ${index === 0 ? "text-[22px]" : "text-[16px]"}`}>
                          {formatNewsDates(art.title)}
                        </h3>
                        
                        <p className={`font-barlow text-[13px] leading-relaxed line-clamp-4 ${pageTheme.textPrimary}`}>
                          {formatNewsDates(art.subheading)}
                        </p>
                      </div>

                      <div className={`pt-2 flex items-center justify-between font-space-mono text-[8.5px] ${pageTheme.textSecondary}`}>
                        <span className="italic">{simulatedByline(art)}</span>
                        <span className="text-[#e36b2c] uppercase font-bold flex items-center gap-0.5 group-hover:underline">
                          Read Full Digest <ChevronRight size={10} />
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {savedPinnedArticles.length > 0 && (
              <section aria-label="Pinned stories" className="mb-4 rounded-md border border-amber-300 bg-amber-50 p-3 text-amber-950">
                <div className="mb-3 flex items-center gap-2 font-space-mono text-[9px] font-extrabold uppercase tracking-[0.18em] text-text-secondary">
                  <Pin size={12} /> Pinned stories
                </div>
                <div className="grid gap-3 md:grid-cols-3">
                  {savedPinnedArticles.map((article) => (
                    <button
                      key={newsArticleIdentity(article)}
                      type="button"
                      onClick={() => setSelectedArticleId(newsArticleIdentity(article))}
                      className="rounded border border-amber-300 border-l-4 border-l-amber-500 bg-white p-3 text-left hover:border-amber-600"
                    >
                      <span className="font-space-mono text-[7px] font-bold uppercase text-amber-800">Pinned · {formatNewsDates(article.timestamp)}</span>
                      <span className="mt-1 block font-anton text-sm uppercase leading-tight text-slate-900">{formatNewsDates(article.title)}</span>
                    </button>
                  ))}
                </div>
              </section>
            )}
          </>
        )}
      </div>

      {/* 4. Realistic Modal Overlay for reading full story */}
      {selectedArticle && (
        <div role="dialog" aria-modal="true" aria-label={formatNewsDates(selectedArticle.title)} className="fixed inset-0 bg-black/70 backdrop-blur-xs z-50 flex items-center justify-center p-2 sm:p-4">
          <div className="bg-surface border border-border rounded-xl w-full max-w-2xl max-h-[85vh] flex flex-col overflow-hidden shadow-2xl animate-in fade-in zoom-in-95 duration-150">
            {/* Modal Header */}
            <div className={`shrink-0 flex flex-wrap items-center justify-between gap-2 border-b p-3 sm:p-4 ${pageTheme.border} bg-slate-50 dark:bg-slate-900/40`}>
              <div className="flex items-center gap-3">
                <span className={`rounded px-2.5 py-0.5 font-space-mono text-[8px] font-bold uppercase tracking-wider text-white ${
                  layout === "cricinfo" ? "bg-[#03a9f4]" : layout === "cricbuzz" ? "bg-[#009270]" : "bg-[#e36b2c]"
                }`}>
                  {selectedArticle.tag || CATEGORY_LABELS[selectedArticle.category as NewsArticle["category"]]}
                </span>
                <span className="font-space-mono text-[9px] text-text-secondary">{formatNewsDates(selectedArticle.timestamp)}</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => toggleArticlePin(selectedArticle)}
                  disabled={!pinnedArticleIds.includes(newsArticleIdentity(selectedArticle)) && pinnedArticleIds.length >= 3}
                  className="inline-flex items-center gap-1 rounded border border-border px-2 py-1 font-space-mono text-[8px] font-extrabold uppercase text-text-secondary hover:text-text-primary disabled:cursor-not-allowed disabled:opacity-40"
                  title={!pinnedArticleIds.includes(newsArticleIdentity(selectedArticle)) && pinnedArticleIds.length >= 3 ? "Unpin a story before pinning another" : undefined}
                >
                  <Pin size={10} /> {pinnedArticleIds.includes(newsArticleIdentity(selectedArticle)) ? "Unpin" : "Pin"} ({pinnedArticleIds.length}/3)
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedArticleId(null)}
                  className="font-space-mono text-[10px] font-extrabold uppercase text-text-secondary hover:text-text-primary tracking-wider"
                >
                  [ CLOSE X ]
                </button>
              </div>
            </div>

            {/* Scrollable Story Body */}
            <div className="min-h-0 overflow-y-auto break-words p-4 sm:p-6 space-y-5">
              <h2 className="font-anton text-[22px] uppercase text-text-primary leading-tight">
                {formatNewsDates(selectedArticle.title)}
              </h2>
              
              <p className={`font-barlow text-sm font-bold text-text-secondary border-l-4 pl-3.5 italic ${
                layout === "cricinfo" ? "border-[#03a9f4]" : layout === "cricbuzz" ? "border-[#009270]" : "border-[#e36b2c]"
              }`}>
                {formatNewsDates(selectedArticle.subheading)}
              </p>
              <PublicationPhoto story={selectedArticle.id} event={selectedArticle.photo} players={players} teams={teams} />

              <div className="font-barlow text-[13.5px] text-text-primary leading-relaxed space-y-3.5">
                {selectedArticle.sections ? selectedArticle.sections.map(({ heading, text, kind, lineup }, index) => (
                  <section key={heading ?? index} className={kind === "package" ? "space-y-3 rounded-lg border border-border bg-black/5 p-4 dark:bg-white/5" : kind === "watch" ? "border-t border-border pt-3" : "space-y-3"}>
                    {heading && <h3 className="mb-1 font-barlow text-base font-bold">{heading}</h3>}
                    {text.split("\n\n").filter(Boolean).map((paragraph, paragraphIndex) => (
                      <p key={paragraphIndex} className="whitespace-pre-line">{formatNewsDates(paragraph)}</p>
                    ))}
                    {lineup && lineup.rows.length > 0 && (
                      <table className="w-full table-fixed border-collapse rounded border border-border bg-surface text-left leading-snug">
                        <caption className="mb-1 text-left font-semibold">Projected XIs</caption>
                        <thead className="bg-black/5 dark:bg-white/10">
                          <tr>
                            <th scope="col" className="w-16 px-2 py-1.5 text-xs">Slot</th>
                            <th scope="col" className="px-2 py-1.5">Batting first</th>
                            <th scope="col" className="px-2 py-1.5">Bowling first</th>
                          </tr>
                        </thead>
                        <tbody>
                          {lineup.rows.map(({ battingFirst, bowlingFirst }, slot) => (
                            <tr key={slot} className="border-t border-border">
                              <th scope="row" className="px-2 py-1 text-xs font-normal text-text-secondary">{slot + 1}</th>
                              <td className={`break-words px-2 py-1 ${battingFirst !== bowlingFirst ? "font-semibold" : ""}`}>{battingFirst ?? "—"}</td>
                              <td className={`break-words px-2 py-1 ${battingFirst !== bowlingFirst ? "font-semibold" : ""}`}>{bowlingFirst ?? "—"}</td>
                            </tr>
                          ))}
                          {(lineup.impact.battingFirst || lineup.impact.bowlingFirst) && (
                            <tr className="border-t border-border bg-black/5 font-semibold dark:bg-white/10">
                              <th scope="row" className="px-2 py-1.5 text-xs">Impact</th>
                              <td className="break-words px-2 py-1.5">{lineup.impact.battingFirst ?? "—"}</td>
                              <td className="break-words px-2 py-1.5">{lineup.impact.bowlingFirst ?? "—"}</td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    )}
                  </section>
                )) : <p className="whitespace-pre-line">{formatNewsDates(selectedArticle.content)}</p>}
              </div>

            </div>

            {/* Modal Footer */}
            <div className="shrink-0 p-4 border-t border-border bg-slate-50 dark:bg-slate-900/40 flex items-center justify-between font-space-mono text-[9px] text-text-secondary">
              <strong>{simulatedByline(selectedArticle)}</strong>
              <span className="flex items-center gap-1"><Clock size={10} /> {selectedArticle.readTime}</span>
            </div>
          </div>
        </div>
      )}

      {/* Fixture Scorecard Modal (Loaded only when activeScorecard is set to avoid overhead) */}
      {activeScorecard && (
        <MatchScorecardModal
          match={activeScorecard}
          teams={teams}
          players={players}
          isOpen={Boolean(activeScorecard)}
          onClose={() => setActiveScorecard(null)}
        />
      )}
    </div>
  );
}
