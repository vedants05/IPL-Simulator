"use client";


import React, { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import dynamic from "next/dynamic";
import Link from "next/link";
import { Award, BarChart3, Bookmark, Lock, Pencil, UserRound, X } from "lucide-react";
import { INITIAL_ACTIVE_SEASON, useGameStore } from "@/lib/store/gameStore";
import { useEditorAccess } from "@/lib/store/editorAccessStore";
import { formatPrice } from "@/lib/logic/auctionRules";
import { formatDisplayDate, formatLongDisplayDate } from "@/lib/logic/displayDate";
import { formatStatValue } from "@/lib/logic/statFormatting";
import { formatTopSevenBattingPositions } from "@/lib/logic/playerBattingPositions";
import { classifyBowlingUsage } from "@/lib/logic/playerBowlingUsage";
import { relationshipProfileLabel, relationshipsForPerson } from "@/lib/logic/careerRelationships";
import { evaluateHallOfFameSource } from "@/lib/logic/hallOfFame";
import { hallOfFameStanding, clubLegacyStanding } from "@/lib/logic/playerProfileLabels";
import { buildInternationalSelectionPerformance } from "@/lib/logic/internationalSelectionPerformance";
import { getPlayerClubFigure, type ClubFigureTier } from "@/lib/data/clubFigures";
import { RecentInjuriesTile } from "@/components/player/RecentInjuriesTile";
import type { createPlayerProfilePreview } from "./playerProfilePreview";
import { SeasonMatchesTile } from "@/components/player/SeasonMatchesTile";
import { developerPlayerRatings, useDeveloperToolsEnabled } from "@/lib/logic/developerTools";
import { ScoutNotesTile } from "@/components/player/ScoutNotesTile";
import ExpandableProfileTile from "./ExpandableProfileTile";
import ClubLegacySelector from "./ClubLegacySelector";
import PlayerFormTile from "./PlayerFormTile";
import { PlayerDevelopmentBreakdown } from "./PlayerDevelopmentBreakdown";
import InternationalSelectionDetails from "./InternationalSelectionDetails";
import { AuctionValueTile } from "@/components/player/AuctionValueTile";
import { PlayerCompetitionTile } from "@/components/player/PlayerCompetitionTile";
import { isT20IRetiredOn, t20iRetirementDescription } from "@/lib/logic/internationalRetirements";
import { getLastInternationalSelection, getInternationalCareerStatus } from "@/lib/logic/internationalCareerStatus";
import { careerAbilityComment, summarizeCareerSeasons, getPlayerCareerStage } from "@/lib/logic/playerCareerStage";
import { HISTORICAL_LEAGUE_HISTORY, LEAGUE_HISTORY_TEAMS } from "@/lib/data/leagueHistory";
import { playerHonours } from "@/lib/logic/playerHonours";
import type { InternationalCareerState } from "@/lib/logic/international";
import {
  buildPlayerTeamHistoryTimeline,
  getInjuryReplacementHistoryNote,
  getPlayerSeasonHistory,
  mergePlayerIplHistory,
  protectCompletedSeasonTeamsFromTrades,
  summarizeIplPlayerFixtures,
  summarizeIplSeasonMatchLogs,
  upsertPlayerContractHistory,
  upsertPlayerIplHistory,
  wasPlayerAcquiredViaRtm,
} from "@/lib/logic/playerHistory";
import { retiredSnapshotPlayer } from "@/lib/logic/retiredSnapshotPlayer";
import { portraitAgeOnDate } from "@/lib/logic/faceAge";
import { playerFaceRecipe } from "@/lib/logic/regenFace";
import type { Player } from "@/lib/types";

const NATIONAL_CAP_COLORS: Record<string, string> = {
  india: "#1d4ed8", indian: "#1d4ed8", ind: "#1d4ed8",
  "south africa": "#15803d", sa: "#15803d",
  australia: "#a16207", aus: "#a16207",
  england: "#b91c1c", eng: "#b91c1c",
  pakistan: "#15803d", pak: "#15803d",
  "new zealand": "#334155", nz: "#334155",
  "west indies": "#881337", wi: "#881337",
  "sri lanka": "#1e40af", sl: "#1e40af",
  bangladesh: "#166534", ban: "#166534",
  afghanistan: "#2563eb", afg: "#2563eb",
  zimbabwe: "#b91c1c", zim: "#b91c1c",
  ireland: "#15803d", ire: "#15803d",
  scotland: "#1d4ed8", sco: "#1d4ed8",
  netherlands: "#c2410c", ned: "#c2410c",
  nepal: "#b91c1c", nep: "#b91c1c",
  "united states": "#1d4ed8", usa: "#1d4ed8",
  canada: "#b91c1c", can: "#b91c1c",
  namibia: "#1d4ed8", nam: "#1d4ed8",
  "united arab emirates": "#b91c1c", uae: "#b91c1c",
  oman: "#b91c1c", oma: "#b91c1c",
  "papua new guinea": "#b91c1c", png: "#b91c1c",
  uganda: "#b91c1c", uga: "#b91c1c",
  kenya: "#15803d", ken: "#15803d",
  "hong kong": "#b91c1c", hkg: "#b91c1c",
  malaysia: "#1d4ed8", mas: "#1d4ed8",
  italy: "#1d4ed8", ita: "#1d4ed8",
  jersey: "#b91c1c", jer: "#b91c1c",
};

export interface ProfileMatchInnings {
  batting: Array<{
    id: string;
    runs?: number;
    balls?: number;
    fours?: number;
    sixes?: number;
    notOut?: boolean;
    dismissal?: string;
    didNotBat?: boolean;
  }>;
  bowling: Array<{
    id: string;
    overs?: number;
    balls?: number;
    runsConceded?: number;
    wickets?: number;
    maidens?: number;
    dotBalls?: number;
  }>;
  oversDetail?: Array<{ deliveries: Array<{ bowlerId: string; isLegal: boolean; totalRuns: number }> }>;
}

export interface ProfileModalMatch {
  id: string;
  matchNumber?: number;
  played: boolean;
  winner?: string;
  date?: string;
  teamA?: string;
  teamB?: string;
  simulation?: {
    playerOfTheMatchId?: string;
    lineups?: Record<string, { startingXI?: string[]; finalXI?: string[]; impactSubs?: string[] }>;
    impactDecisions?: Array<{ teamId: string; used: boolean; incomingPlayerId?: string }>;
    innings?: ProfileMatchInnings[];
  };
  scorecard?: {
    inningsA: ProfileMatchInnings;
    inningsB: ProfileMatchInnings;
  };
}

interface PlayerPersonnelRelationship {
  dynamic_id: number;
  dynamic_type_name: string;
  rating: number;
  partner_name: string;
  partner_type: "player" | "staff";
  partner_id: string;
  partner_role: string;
  subject_reason: string | null;
}

const PlayerEditorModal = dynamic(() => import("@/components/player/PlayerEditorModal").then(module => module.PlayerEditorModal));
const LinkedStaffProfile = dynamic(() => import("@/components/club/StaffManagementPage").then((module) => module.LinkedStaffProfile), { ssr: false });
const PlayerPortrait = dynamic(() => import("@/components/shared/RegenFacePortrait"), { ssr: false });
const PlayerPortraitDialog = dynamic(() => import("./PlayerPortraitEditor"), { ssr: false });

export interface PlayerProfileModalProps {
  playerId: string | null;
  onClose: () => void;
  onOpenPlayer?: (playerId: string) => void;
  analysisHref?: string;
  customFixtures?: ProfileModalMatch[];
  additionalCareerT20Stats?: { matches: number; runs: number; wickets: number; balls?: number; dismissals?: number; bowlingInnings?: number; runsConceded?: number };
  internationalStats?: { matches: number; innings: number; runs: number; balls: number; notOuts: number; highestScore: number; bowlingInnings: number; bowlingBalls: number; runsConceded: number; wickets: number; bestBowlingWickets: number; bestBowlingRuns: number };
  internationalCareer?: InternationalCareerState | null;
  isShortlisted?: boolean;
  onToggleShortlist?: (playerId: string) => void;
}

function FittedStatus({ text, inline = false }: { text: string; inline?: boolean }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const measureRef = useRef<HTMLSpanElement>(null);
  const [fontSize, setFontSize] = useState(25);

  useEffect(() => {
    const container = containerRef.current;
    const measure = measureRef.current;
    if (!container || !measure) return;
    const fit = () => {
      // Both widths must use layout pixels; the profile canvas can be scaled.
      const naturalWidth = measure.scrollWidth;
      const availableWidth = Math.max(0, container.clientWidth - 4);
      if (naturalWidth > 0 && availableWidth > 0) {
        setFontSize(Math.min(25, 25 * availableWidth / naturalWidth));
      }
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(container);
    let active = true;
    document.fonts.ready.then(() => { if (active) fit(); });
    document.fonts.addEventListener("loadingdone", fit);
    return () => { active = false; observer.disconnect(); document.fonts.removeEventListener("loadingdone", fit); };
  }, [text]);

  return <div ref={containerRef} className={inline ? "min-w-0 overflow-hidden" : "mt-1 min-w-0 overflow-hidden"}>
    <span ref={measureRef} aria-hidden="true" className="pointer-events-none invisible absolute w-max whitespace-nowrap font-barlow-condensed text-[25px] font-bold tracking-tight">{text}</span>
    <p className="whitespace-nowrap pb-0.5 font-barlow-condensed font-bold leading-[1.35] tracking-tight text-accent" style={{ fontSize }}>{text}</p>
  </div>;
}

export function PlayerProfileModal({
  playerId,
  onClose,
  onOpenPlayer,
  analysisHref,
  customFixtures,
  additionalCareerT20Stats,
  internationalStats,
  internationalCareer,
  isShortlisted: propsIsShortlisted,
  onToggleShortlist,
  returnTo,
  preview,
}: PlayerProfileModalProps & { returnTo?: string; preview?: ReturnType<typeof createPlayerProfilePreview> }) {
  const developerToolsEnabled = useDeveloperToolsEnabled();
  const [profileTab, setProfileTab] = useState<"info" | "stats">("info");
  const [internationalDetailTab, setInternationalDetailTab] = useState<"info" | "selection">("info");
  const infoViewportRef = useRef<HTMLDivElement>(null);
  const [infoLayout, setInfoLayout] = useState({ scale: 1, width: 952, height: 686 });
  const [linkedPlayerId, setLinkedPlayerId] = useState<string | null>(null);
  useEffect(() => setInternationalDetailTab("info"), [playerId, linkedPlayerId]);
  useEffect(() => setProfileTab("info"), [playerId, linkedPlayerId]);
  const [linkedStaffId, setLinkedStaffId] = useState<string | null>(null);
  const [relationshipTooltip, setRelationshipTooltip] = useState<{ text: string; left: number; top: number; below: boolean } | null>(null);
  const showRelationshipTooltip = (element: HTMLElement, text: string) => {
    const bounds = element.getBoundingClientRect();
    setRelationshipTooltip({
      text,
      left: Math.max(12, Math.min(bounds.left, window.innerWidth - 332)),
      top: bounds.top >= 100 ? bounds.top - 6 : bounds.bottom + 6,
      below: bounds.top < 100,
    });
  };
  const awardTooltipProps = (text: string) => ({
    tabIndex: 0,
    "aria-label": text,
    onMouseEnter: (event: React.MouseEvent<HTMLSpanElement>) => showRelationshipTooltip(event.currentTarget, text),
    onMouseLeave: () => setRelationshipTooltip(null),
    onFocus: (event: React.FocusEvent<HTMLSpanElement>) => showRelationshipTooltip(event.currentTarget, text),
    onBlur: () => setRelationshipTooltip(null),
  });
  useEffect(() => setRelationshipTooltip(null), [playerId, linkedPlayerId, linkedStaffId, profileTab]);
  const players = useGameStore((state) => state.players);
  const careerStaff = useGameStore((state) => state.careerStaff);
  const careerRelationships = useGameStore((state) => state.careerRelationships);
  const teams = useGameStore((state) => state.teams);
  const currentSeason = useGameStore((state) => state.currentSeason);
  const currentDate = useGameStore((state) => state.currentDate);
  const auction = useGameStore((state) => state.auction);
  const retiredPlayerSnapshots = useGameStore((state) => state.retiredPlayerSnapshots);
  const careerRetirementHistory = useGameStore((state) => state.careerRetirementHistory);
  const retiredPlayerIds = useMemo(() => new Set(careerRetirementHistory.map((record) => record.playerId)), [careerRetirementHistory]);
  const simulatedLeagueHistory = useGameStore((state) => state.simulatedLeagueHistory);
  const clubFigureProgression = useGameStore((state) => state.clubFigureProgression);
  const clubFigureTierOverrides = useGameStore((state) => state.clubFigureTierOverrides);
  const tradeRecords = useGameStore((state) => state.tradeRecords);
  const injuryReplacementRecords = useGameStore((state) => state.injuryReplacementRecords);
  const careerSeasonArchives = useGameStore((state) => state.careerSeasonArchives);
  const internalShortlist = useGameStore((state) => state.playerShortlist);
  const setInternalShortlist = useGameStore((state) => state.setPlayerShortlist);
  const viewedPlayerId = linkedPlayerId ?? playerId;
  const playerOverride = useGameStore((state) => (viewedPlayerId ? state.playerOverrides[viewedPlayerId] : undefined));
  const frozenAttributes = useGameStore((state) => (viewedPlayerId ? state.frozenPlayerAttributes[viewedPlayerId] : undefined));
  const [isEditing, setIsEditing] = useState(false);
  const [portraitPlayerId, setPortraitPlayerId] = useState<string | null>(null);
  const { enabled: editorEnabled } = useEditorAccess();
  useEffect(() => { if (!editorEnabled) setIsEditing(false); }, [editorEnabled]);
  const activePlayer = preview?.player ?? (viewedPlayerId ? players[viewedPlayerId] ?? null : null);
  const retiredSnapshot = viewedPlayerId && !activePlayer
    ? retiredPlayerSnapshots[viewedPlayerId] ?? null
    : null;
  const hallOfFameEvaluation = useMemo(() => {
    const candidate = activePlayer ?? retiredSnapshot;
    return candidate ? evaluateHallOfFameSource(candidate, !activePlayer, [...HISTORICAL_LEAGUE_HISTORY, ...simulatedLeagueHistory]) : null;
  }, [activePlayer, retiredSnapshot, simulatedLeagueHistory]);
  const isHallOfFamer = Boolean(preview || hallOfFameEvaluation?.inducted);
  const legacyTeamIds = useMemo(() => {
    if (!activePlayer) return [];
    const historyTeams = [...activePlayer.iplHistory]
      .sort((left, right) => Number(right.season) - Number(left.season))
      .map((entry) => entry.teamId);
    return Array.from(new Set([activePlayer.currentTeamId, ...historyTeams]))
      .filter((id): id is string => Boolean(id && id !== "UNSOLD" && teams[id]));
  }, [activePlayer, teams]);
  const [legacySelection, setLegacySelection] = useState<{ playerId: string; teamId: string } | null>(null);
  const legacyTeamId = legacySelection?.playerId === viewedPlayerId && legacyTeamIds.includes(legacySelection.teamId)
    ? legacySelection.teamId : legacyTeamIds[0];
  const clubLegacy = useMemo(() => {
    if (!activePlayer) return null;
    const teamId = legacyTeamId;
    if (!teamId) return null;
    if (preview) {
      const standings: Record<string, { points: number; tier: ClubFigureTier | null }> = {
        RCB: { points: 320, tier: "legend" },
        MI: { points: 180, tier: "icon" },
        KKR: { points: 95, tier: "hero" },
        CSK: { points: 25, tier: null },
        PBKS: { points: 5, tier: null },
      };
      return { teamId, ...standings[teamId] };
    }
    const figure = getPlayerClubFigure(teamId, activePlayer.id, players, clubFigureTierOverrides, clubFigureProgression, retiredPlayerSnapshots);
    const progress = Object.values(clubFigureProgression).find((entry) => entry.teamId === teamId && entry.playerId === activePlayer.id);
    return { teamId, points: figure?.legacyPoints ?? progress?.points ?? 0, tier: figure?.tier ?? progress?.tier ?? null };
  }, [activePlayer, players, clubFigureTierOverrides, clubFigureProgression, retiredPlayerSnapshots, preview, legacyTeamId, legacyTeamIds]);
  const currentClubStats = useMemo(() => activePlayer && legacyTeamId
    ? summarizeIplPlayerFixtures(customFixtures, activePlayer.id, {
      season: currentSeason, teamIds: new Set(Object.keys(teams)), clubId: legacyTeamId,
    }) : undefined, [activePlayer, legacyTeamId, customFixtures, currentSeason, teams]);

  useEffect(() => {
    const viewport = infoViewportRef.current;
    if (!viewport || retiredSnapshot) return;
    const updateScale = () => {
      if (!viewport.clientWidth || !viewport.clientHeight) return;
      const usableWidth = Math.max(1, viewport.clientWidth - 8);
      // Keep the transformed canvas inside the viewport, including fractional
      // pixel rounding at browser zoom levels. Its last border must not land
      // directly on the overflow clip edge.
      const usableHeight = Math.max(1, viewport.clientHeight - 8);
      const scale = Math.min(1, usableHeight / 686, usableWidth / 952);
      const width = Math.floor(usableWidth / scale);
      const height = Math.floor(usableHeight / scale);
      setInfoLayout((previous) => previous.scale === scale && previous.width === width && previous.height === height
        ? previous : { scale, width, height });
    };
    updateScale();
    const observer = new ResizeObserver(updateScale);
    observer.observe(viewport);
    return () => observer.disconnect();
  }, [profileTab, retiredSnapshot, viewedPlayerId]);

  useEffect(() => {
    if (!playerId || linkedStaffId || returnTo || portraitPlayerId) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      onClose();
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [onClose, playerId, linkedStaffId, returnTo, portraitPlayerId]);

  const profilePlayer = useMemo(() => {
    if (!viewedPlayerId) return null;
    if (!retiredSnapshot) return activePlayer;

    const player = retiredSnapshotPlayer(retiredSnapshot);
    return { ...player, age: Math.floor(portraitAgeOnDate(player.dateOfBirth, currentDate, player.age)) };
  }, [viewedPlayerId, activePlayer, retiredSnapshot, currentDate]);
  const detailedPlayer = useMemo(() => profilePlayer
    ? { ...profilePlayer, ...playerHonours(profilePlayer, retiredSnapshot ? [...HISTORICAL_LEAGUE_HISTORY, ...simulatedLeagueHistory] : simulatedLeagueHistory, Boolean(retiredSnapshot)) }
    : null, [profilePlayer, simulatedLeagueHistory, retiredSnapshot]);
  const savedRelationships: PlayerPersonnelRelationship[] = preview
    ? [...Object.values(players).filter((player) => player.id !== preview.player.idol?.playerId)
      .sort((left, right) => Number(right.currentTeamId === preview.player.currentTeamId) - Number(left.currentTeamId === preview.player.currentTeamId) || left.name.localeCompare(right.name))
      .slice(0, 9).map((player, index): PlayerPersonnelRelationship => ({
      dynamic_id: index,
      dynamic_type_name: ["Longtime Teammates", "Mentor & Protégé", "Friendly Rivalry"][index % 3],
      rating: 96 - index * 4,
      partner_name: player.name,
      partner_type: "player",
      partner_id: player.id,
      partner_role: player.role,
      subject_reason: "Sample relationship for the test profile.",
    })), ...Object.values(careerStaff.contracts)
      .sort((left, right) => Number(right.teamId === preview.player.currentTeamId) - Number(left.teamId === preview.player.currentTeamId) || left.fullName.localeCompare(right.fullName))
      .slice(0, 8).map((staff, index): PlayerPersonnelRelationship => ({
        dynamic_id: 100 + index,
        dynamic_type_name: ["Coached by / Mentored", "Trusted Coach", "Former Coach", "Development Mentor"][index % 4],
        rating: 95 - index * 4,
        partner_name: staff.fullName,
        partner_type: "staff",
        partner_id: staff.staffId,
        partner_role: staff.primaryRole,
        subject_reason: "Sample staff relationship for the test profile.",
      }))]
    : detailedPlayer
    ? relationshipsForPerson(careerRelationships, players, careerStaff, { kind: "player", id: detailedPlayer.id, name: detailedPlayer.name }, detailedPlayer.idol).map(({ record, partner, description }, index) => ({
      dynamic_id: index,
      dynamic_type_name: relationshipProfileLabel(record),
      rating: record.rating,
      partner_name: partner.name,
      partner_type: partner.kind,
      partner_id: partner.kind === "staff" ? Object.values(careerStaff.contracts).find((contract) => contract.staffSlug === partner.id)?.staffId ?? "" : partner.id,
      partner_role: partner.kind === "staff" ? "Staff" : "Player",
      subject_reason: description,
    })) : [];
  const profileRelationships = savedRelationships.map((relationship) => ({
    ...relationship,
    isRetiredWithoutProfile: relationship.partner_type === "player" && retiredPlayerIds.has(relationship.partner_id)
      && !players[relationship.partner_id] && !retiredPlayerSnapshots[relationship.partner_id],
  }));
  const careerT20Matches = (detailedPlayer?.careerStats?.batting.matches ?? 0) + (additionalCareerT20Stats?.matches ?? 0);
  const careerT20Innings = (detailedPlayer?.careerStats?.batting.innings ?? 0) + (additionalCareerT20Stats?.matches ?? 0);
  const careerT20Runs = (detailedPlayer?.careerStats?.batting.runs ?? 0) + (additionalCareerT20Stats?.runs ?? 0);
  const careerT20BowlingMatches = (detailedPlayer?.careerStats?.bowling.matches ?? 0) + (additionalCareerT20Stats?.bowlingInnings ?? 0);
  const careerT20Wickets = (detailedPlayer?.careerStats?.bowling.wickets ?? 0) + (additionalCareerT20Stats?.wickets ?? 0);
  const baseBattingDismissals = detailedPlayer?.careerStats?.batting.dismissals
    ?? ((detailedPlayer?.careerStats?.batting.average ?? 0) > 0 ? (detailedPlayer?.careerStats?.batting.runs ?? 0) / detailedPlayer!.careerStats.batting.average : 0);
  const baseBattingBalls = detailedPlayer?.careerStats?.batting.balls
    ?? ((detailedPlayer?.careerStats?.batting.strikeRate ?? 0) > 0 ? (detailedPlayer?.careerStats?.batting.runs ?? 0) * 100 / detailedPlayer!.careerStats.batting.strikeRate : 0);
  const careerT20Average = careerT20Runs > 0 && baseBattingDismissals + (additionalCareerT20Stats?.dismissals ?? 0) > 0
    ? careerT20Runs / (baseBattingDismissals + (additionalCareerT20Stats?.dismissals ?? 0)) : 0;
  const careerT20StrikeRate = careerT20Runs > 0 && baseBattingBalls + (additionalCareerT20Stats?.balls ?? 0) > 0
    ? careerT20Runs * 100 / (baseBattingBalls + (additionalCareerT20Stats?.balls ?? 0)) : 0;
  const baseBowlingRuns = detailedPlayer?.careerStats?.bowling.runsConceded
    ?? (detailedPlayer?.careerStats?.bowling.wickets ?? 0) * (detailedPlayer?.careerStats?.bowling.average ?? 0);
  const careerT20BowlingAverage = careerT20Wickets > 0 ? (baseBowlingRuns + (additionalCareerT20Stats?.runsConceded ?? 0)) / careerT20Wickets : 0;

  const effectiveInternationalStats = useMemo(() => {
    const dbStats = detailedPlayer?.t20iStats;
    const simStats = internationalStats;
    const matches = (dbStats?.matches ?? 0) + (simStats?.matches ?? 0);
    const innings = (dbStats?.battingInnings ?? 0) + (simStats?.innings ?? 0);
    const runs = (dbStats?.runs ?? 0) + (simStats?.runs ?? 0);
    const balls = (dbStats?.ballsFaced ?? 0) + (simStats?.balls ?? 0);
    const notOuts = (dbStats?.notOuts ?? 0) + (simStats?.notOuts ?? 0);
    const highestScore = Math.max(dbStats?.highScore ?? 0, simStats?.highestScore ?? 0);
    const bowlingInnings = (dbStats?.bowlingInnings ?? 0) + (simStats?.bowlingInnings ?? 0);
    const bowlingBalls = (dbStats?.bowlingBalls ?? 0) + (simStats?.bowlingBalls ?? 0);
    const runsConceded = (dbStats?.runsConceded ?? 0) + (simStats?.runsConceded ?? 0);
    const wickets = (dbStats?.wickets ?? 0) + (simStats?.wickets ?? 0);

    let bestBowlingWickets = 0;
    let bestBowlingRuns = 0;
    const dbBestW = dbStats?.bestBowlingWickets ?? 0;
    const dbBestR = dbStats?.bestBowlingRuns ?? 0;
    const simBestW = simStats?.bestBowlingWickets ?? 0;
    const simBestR = simStats?.bestBowlingRuns ?? 0;

    if (dbBestW > simBestW || (dbBestW === simBestW && dbBestW > 0 && dbBestR <= simBestR)) {
      bestBowlingWickets = dbBestW;
      bestBowlingRuns = dbBestR;
    } else {
      bestBowlingWickets = simBestW;
      bestBowlingRuns = simBestR;
    }

    return {
      matches,
      innings,
      runs,
      balls,
      notOuts,
      highestScore,
      bowlingInnings,
      bowlingBalls,
      runsConceded,
      wickets,
      bestBowlingWickets,
      bestBowlingRuns,
    };
  }, [detailedPlayer?.t20iStats, internationalStats]);

  const isPlayerShortlisted = propsIsShortlisted !== undefined
    ? propsIsShortlisted
    : Boolean(detailedPlayer && internalShortlist.includes(detailedPlayer.id));

  const handleToggleShortlist = () => {
    if (!detailedPlayer) return;
    if (onToggleShortlist) {
      onToggleShortlist(detailedPlayer.id);
      return;
    }
    const nextList = internalShortlist.includes(detailedPlayer.id)
      ? internalShortlist.filter((id) => id !== detailedPlayer.id)
      : [...internalShortlist, detailedPlayer.id];
    setInternalShortlist(nextList);
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("ipl_shortlist_updated", { detail: { shortlist: nextList } }));
    }
  };

  const rosterSeason = String(auction?.season ?? currentSeason);
  const selectionPerformance = useMemo(() => buildInternationalSelectionPerformance(customFixtures ?? [], currentSeason), [customFixtures, currentSeason]);
  const internationalCareerStatus = useMemo(() => activePlayer
    ? getInternationalCareerStatus(activePlayer, internationalCareer, players, selectionPerformance)
    : null, [activePlayer, internationalCareer, players, selectionPerformance]);

  const currentSeasonHistory = useMemo(() => {
    if (!viewedPlayerId) return undefined;
    const sales = auction?.saleHistory ?? [];
    for (let index = sales.length - 1; index >= 0; index--) {
      const sale = sales[index];
      if (sale.playerId !== viewedPlayerId) continue;
      return {
        teamId: sale.teamId,
        season: rosterSeason,
        price: sale.price,
        isRtm: wasPlayerAcquiredViaRtm(sale),
      };
    }
    const entry = getPlayerSeasonHistory(players[viewedPlayerId]?.iplHistory, rosterSeason);
    return entry && entry.teamId !== "UNSOLD" && entry.price > 0 ? entry : undefined;
  }, [auction?.saleHistory, players, rosterSeason, viewedPlayerId]);

  // Calculate Current Season Stats from fixtures
  const seasonStats = useMemo(() => {
    if (!detailedPlayer) return null;

    let batInnings = 0;
    let runs = 0;
    let balls = 0;
    let fours = 0;
    let sixes = 0;
    let notOuts = 0;
    let highScore = 0;
    let highScoreNotOut = false;

    let bowlMatches = 0;
    let bowlBalls = 0;
    let bowlRunsConceded = 0;
    let bowlWickets = 0;
    let threeFers = 0;
    let bestWickets = 0;
    let bestRunsConceded = 999;

    const playerMatchSet = new Set<string>();

    const fixturesToScan = customFixtures ?? [];

    fixturesToScan.forEach((fixture) => {
      if (!fixture.played) return;
      if (fixture.date && Number(fixture.date.slice(0, 4)) !== currentSeason) return;
      if (!fixture.teamA || !fixture.teamB || !teams[fixture.teamA] || !teams[fixture.teamB]) return;
      if (Object.values(fixture.simulation?.lineups ?? {}).some((lineup) => (
        lineup.startingXI?.includes(detailedPlayer.id) || lineup.finalXI?.includes(detailedPlayer.id)
      ))) playerMatchSet.add(fixture.id);
      const inningsRows = fixture.simulation?.innings
        ?? (fixture.scorecard ? [fixture.scorecard.inningsA, fixture.scorecard.inningsB] : []);

      inningsRows.forEach((innings) => {
        const batEntry = innings.batting.find((b) => b.id === detailedPlayer.id);
        if (batEntry) {
          const bRuns = batEntry.runs ?? 0;
          const bBalls = batEntry.balls ?? 0;
          const bFours = batEntry.fours ?? 0;
          const bSixes = batEntry.sixes ?? 0;
          const isNotOut = (batEntry as any).notOut ?? (batEntry.dismissal === "not out");

          if (bBalls > 0 || bRuns > 0) {
            playerMatchSet.add(fixture.id);
            batInnings += 1;
            runs += bRuns;
            balls += bBalls;
            fours += bFours;
            sixes += bSixes;
            if (isNotOut) notOuts += 1;

            if (
              bRuns > highScore ||
              (bRuns === highScore && isNotOut && !highScoreNotOut)
            ) {
              highScore = bRuns;
              highScoreNotOut = isNotOut;
            }
          }
        }

        const bowlEntry = innings.bowling.find((bw) => bw.id === detailedPlayer.id);
        if (bowlEntry && (bowlEntry.overs ?? 0) > 0) {
          const bwOvers = bowlEntry.overs ?? 0;
          const bwRuns = bowlEntry.runsConceded ?? 0;
          const bwWkts = bowlEntry.wickets ?? 0;

          playerMatchSet.add(fixture.id);
          bowlMatches += 1;

          const wholeOvers = Math.floor(bwOvers);
          const fraction = Math.round((bwOvers - wholeOvers) * 10);
          bowlBalls += wholeOvers * 6 + fraction;

          bowlRunsConceded += bwRuns;
          bowlWickets += bwWkts;

          if (bwWkts >= 3) {
            threeFers += 1;
          }

          const isBetterBest =
            bwWkts > bestWickets ||
            (bwWkts === bestWickets && bwRuns < bestRunsConceded);

          if (isBetterBest) {
            bestWickets = bwWkts;
            bestRunsConceded = bwRuns;
          }
        }
      });
    });

    const matches = playerMatchSet.size;
    const dismissals = Math.max(1, batInnings - notOuts);
    const batAvg = batInnings > 0 ? formatStatValue(runs / dismissals) : "-";
    const batSR = balls > 0 ? ((runs / balls) * 100).toFixed(1) : "-";

    const bowlAvg = bowlWickets > 0 ? formatStatValue(bowlRunsConceded / bowlWickets) : "-";
    const bowlSR = bowlWickets > 0 ? (bowlBalls / bowlWickets).toFixed(1) : "-";
    const bestFiguresStr = bestWickets > 0 || bestRunsConceded < 999 ? `${bestWickets}/${bestRunsConceded === 999 ? 0 : bestRunsConceded}` : "-";

    return {
      matches,
      runs,
      batSR,
      batAvg,
      fours,
      sixes,
      highScore: highScore > 0 ? `${highScore}${highScoreNotOut ? "*" : ""}` : "-",
      bowlMatches,
      bowlWickets,
      bowlAvg,
      bowlSR,
      threeFers,
      bestFiguresStr,
    };
  }, [customFixtures, currentSeason, detailedPlayer, teams]);

  const recentForm = useMemo(() => {
    if (!detailedPlayer) return [];
    return (customFixtures ?? [])
      .filter((fixture) => fixture.played && (!fixture.date || Number(fixture.date.slice(0, 4)) === currentSeason))
      .flatMap((fixture) => {
        const innings = fixture.simulation?.innings
          ?? (fixture.scorecard ? [fixture.scorecard.inningsA, fixture.scorecard.inningsB] : []);
        const batting = innings.flatMap((entry) => entry.batting).find((entry) => entry.id === detailedPlayer.id);
        const bowling = innings.flatMap((entry) => entry.bowling).find((entry) => entry.id === detailedPlayer.id);
        const didNotBat = !batting || batting.dismissal === "did not bat"
          || ((batting.balls ?? 0) === 0 && (batting.runs ?? 0) === 0 && (!batting.dismissal || batting.dismissal === "not out"));
        const lineupTeamId = Object.entries(fixture.simulation?.lineups ?? {}).find(([, lineup]) =>
          lineup.startingXI?.includes(detailedPlayer.id) || lineup.finalXI?.includes(detailedPlayer.id)
        )?.[0];
        if (!batting && !bowling && !lineupTeamId) return [];
        const teamId = lineupTeamId ?? [fixture.teamA, fixture.teamB].find((id) => id === detailedPlayer.currentTeamId);
        const opponentId = fixture.teamA === teamId ? fixture.teamB : fixture.teamB === teamId ? fixture.teamA : null;
        return [{
          id: fixture.id,
          matchNumber: fixture.matchNumber,
          date: fixture.date,
          opponent: opponentId ? teams[opponentId]?.shortName ?? opponentId : "Match",
          runs: didNotBat ? undefined : batting?.runs,
          balls: didNotBat ? undefined : batting?.balls,
          didNotBat,
          notOut: !didNotBat && (batting?.notOut ?? batting?.dismissal === "not out"),
          wickets: bowling?.wickets,
          conceded: bowling?.runsConceded,
          bowled: (bowling?.overs ?? 0) > 0,
        }];
      })
      .sort((a, b) => (b.date ?? "").localeCompare(a.date ?? "") || (b.matchNumber ?? 0) - (a.matchNumber ?? 0));
  }, [customFixtures, currentSeason, detailedPlayer, teams]);

  const currentIplHistoryStats = useMemo(
    () => detailedPlayer ? summarizeIplPlayerFixtures(customFixtures, detailedPlayer.id, {
      season: currentSeason,
      teamIds: new Set(Object.keys(teams)),
    }) : undefined,
    [customFixtures, currentSeason, detailedPlayer, teams],
  );

  const detailedPlayerHistory = useMemo(() => {
    if (!detailedPlayer) return [];
    const mergedHistory = mergePlayerIplHistory([], detailedPlayer.iplHistory);
    const currentEntry = currentSeasonHistory;
    let history = currentEntry ? upsertPlayerContractHistory(mergedHistory, currentEntry) : mergedHistory;

    // Only IPL fixtures may contribute to the current IPL history row.
    if (currentIplHistoryStats) {
      const currentSeasonStr = String(currentSeason);
      const resolvedSeasonStats = {
        ...currentIplHistoryStats,
        balls: 0,
        runsConceded: 0,
        oversBowled: 0,
      };
      if (!history.some((entry) => entry.season === currentSeasonStr)) {
        history = upsertPlayerIplHistory(history, {
          teamId: detailedPlayer.currentTeamId ?? "UNSOLD",
          season: currentSeasonStr,
          price: detailedPlayer.basePrice,
          seasonStats: resolvedSeasonStats,
        });
      }
      history = history.map((entry) => {
        if (entry.season === currentSeasonStr) {
          return {
            ...entry,
            seasonStats: resolvedSeasonStats,
          };
        }
        return entry;
      });
    }

    return protectCompletedSeasonTeamsFromTrades(history, detailedPlayer.id, tradeRecords);
  }, [currentSeasonHistory, currentIplHistoryStats, currentSeason, detailedPlayer, tradeRecords]);
  const teamHistoryTimeline = useMemo(() => detailedPlayer
    ? buildPlayerTeamHistoryTimeline(detailedPlayerHistory, detailedPlayer.id, tradeRecords)
    : [], [detailedPlayer, detailedPlayerHistory, tradeRecords]);

  const teamHistoryIplStats = useMemo(() => {
    const bySeason = new Map<string, { matches: number; runs: number; wickets: number }>();
    if (!detailedPlayer) return bySeason;
    detailedPlayerHistory.forEach((entry) => {
      if (preview && entry.seasonStats && entry.season !== String(currentSeason)) {
        bySeason.set(entry.season, entry.seasonStats);
        return;
      }
      if (entry.season === String(currentSeason)) {
        if (currentIplHistoryStats) bySeason.set(entry.season, currentIplHistoryStats);
        return;
      }
      const archive = careerSeasonArchives.find((record) => String(record.season) === entry.season);
      if (archive) {
        const verified = summarizeIplSeasonMatchLogs(archive.playerMatchLogs?.[detailedPlayer.id]);
        if (verified) bySeason.set(entry.season, verified);
      } else if (Number(entry.season) < INITIAL_ACTIVE_SEASON && entry.seasonStats) {
        // Imported pre-career IPL history has no simulation match archive.
        bySeason.set(entry.season, entry.seasonStats);
      }
    });
    return bySeason;
  }, [careerSeasonArchives, currentIplHistoryStats, currentSeason, detailedPlayer, detailedPlayerHistory, preview]);
  const careerStage = detailedPlayer ? getPlayerCareerStage(detailedPlayer,
    Array.from(teamHistoryIplStats, ([season, stats]) => ({
      season: Number(season), matches: stats.matches, runs: stats.runs, wickets: stats.wickets,
    }))) : null;

  const lastInternationalSelection = useMemo(() => detailedPlayer
    ? getLastInternationalSelection(detailedPlayer, internationalCareer, currentDate)
    : { label: "Not recorded", date: undefined }, [detailedPlayer, internationalCareer, currentDate]);

  if (linkedStaffId) return <LinkedStaffProfile staffId={linkedStaffId} customFixtures={customFixtures} onClose={() => setLinkedStaffId(null)} />;
  if (!detailedPlayer) return null;
  const portrait = playerFaceRecipe(detailedPlayer);
  const canEditPortrait = Boolean(activePlayer && !preview);
  const PortraitFrame = canEditPortrait ? "button" : "div";

  const currentTeam = teams[detailedPlayer.currentTeamId ?? ""];
  const isRetired = Boolean(retiredSnapshot);
  const internationalCareerStatsLine = `${effectiveInternationalStats?.matches ?? 0}M · ${(effectiveInternationalStats?.runs ?? 0).toLocaleString()} runs @ ${effectiveInternationalStats?.balls ? (effectiveInternationalStats.runs * 100 / effectiveInternationalStats.balls).toFixed(1) : "—"} · ${effectiveInternationalStats?.wickets ?? 0} wickets @ ${effectiveInternationalStats?.bowlingBalls ? (effectiveInternationalStats.runsConceded * 6 / effectiveInternationalStats.bowlingBalls).toFixed(2) : "—"}`;
  const internationalCareerRows = [
    ["Debut", detailedPlayer.internationalDebutDate ? formatLongDisplayDate(new Date(detailedPlayer.internationalDebutDate + "T12:00:00")) : "Not yet"],
    ["Last squad selection", lastInternationalSelection.label],
  ];
  if (lastInternationalSelection.date) internationalCareerRows.push([lastInternationalSelection.label === "Retired" ? "Retired on" : "Last squad match", formatLongDisplayDate(new Date(lastInternationalSelection.date + "T12:00:00"))]);

  const buildCareerSummaryRows = () => {
    const seasonSummary = summarizeCareerSeasons(detailedPlayer, Array.from(teamHistoryIplStats, ([season, stats]) => ({ season: Number(season), ...stats })));
    const recordedFirstSeason = [...detailedPlayerHistory]
      .filter((entry) => entry.teamId && entry.teamId !== "UNSOLD" && Number(entry.season) <= currentSeason)
      .map((entry) => Number(entry.season)).sort((a, b) => a - b)[0];
    const debutSeason = seasonSummary.played[0]?.season;
    const firstSeason = recordedFirstSeason ?? debutSeason;
    const debutDates = (customFixtures ?? []).filter((fixture) => fixture.played && fixture.date
      && Number(fixture.date.slice(0, 4)) === firstSeason
      && (Object.values(fixture.simulation?.lineups ?? {}).some((lineup) => lineup.startingXI?.includes(detailedPlayer.id) || lineup.finalXI?.includes(detailedPlayer.id))
        || (fixture.simulation?.innings ?? []).some((innings) => innings.batting.some((entry) => entry.id === detailedPlayer.id) || innings.bowling.some((entry) => entry.id === detailedPlayer.id))))
      .map((fixture) => fixture.date!).sort();
    const careerSummaryRows: Array<[string, string]> = [["Age", String(detailedPlayer.age)]];
    if (firstSeason) careerSummaryRows.push([debutSeason === firstSeason ? "IPL debut season" : "First recorded IPL season", String(firstSeason) + (debutDates[0] ? ` · ${formatDisplayDate(debutDates[0])}` : "")]);
    for (const [label, entry] of [["Best season", seasonSummary.best], ["Weakest season", seasonSummary.worst]] as const) {
      if (!entry) continue;
      const existing = careerSummaryRows.findIndex(([key]) => key.includes("season") && firstSeason === entry.season);
      const historicalStats = detailedPlayerHistory.find((history) => Number(history.season) === entry.season)?.seasonStats;
      let balls = historicalStats?.balls ?? 0;
      let conceded = historicalStats?.runsConceded ?? 0;
      const overs = historicalStats?.oversBowled ?? 0;
      let bowlingBalls = Math.floor(overs) * 6 + Math.round((overs % 1) * 10);
      const fixtures = (customFixtures ?? []).filter((fixture) => fixture.played && fixture.date && Number(fixture.date.slice(0, 4)) === entry.season);
      const logs = careerSeasonArchives.find((archive) => archive.season === entry.season)?.playerMatchLogs?.[detailedPlayer.id];
      if (fixtures.length) {
        balls = 0;
        conceded = 0;
        bowlingBalls = 0;
        for (const fixture of fixtures) {
          const innings = fixture.simulation?.innings ?? (fixture.scorecard ? [fixture.scorecard.inningsA, fixture.scorecard.inningsB] : []);
          for (const inningsRow of innings) {
            for (const batting of inningsRow.batting) if (batting.id === detailedPlayer.id) balls += batting.balls ?? 0;
            for (const bowling of inningsRow.bowling) if (bowling.id === detailedPlayer.id) {
              conceded += bowling.runsConceded ?? 0;
              bowlingBalls += Math.floor(bowling.overs ?? 0) * 6 + Math.round(((bowling.overs ?? 0) % 1) * 10);
            }
          }
        }
      } else if (logs?.length) {
        balls = 0;
        conceded = 0;
        bowlingBalls = 0;
        for (const logValue of logs) {
          if (!logValue || typeof logValue !== "object") continue;
          const log = logValue as { batting?: string; bowling?: string };
          balls += Number(log.batting?.match(/\((\d+)\)/)?.[1] ?? 0);
          const bowling = log.bowling?.match(/^(\d+)\/(\d+)\s*\((\d+)(?:\.(\d))?\)/);
          if (bowling) {
            conceded += Number(bowling[2]);
            bowlingBalls += Number(bowling[3]) * 6 + Number(bowling[4] ?? 0);
          }
        }
      }
      const strikeRate = balls > 0 ? (entry.runs * 100 / balls).toFixed(1) : "—";
      const economy = bowlingBalls > 0 ? (conceded * 6 / bowlingBalls).toFixed(2) : "—";
      const stats = `${entry.matches}M · ${entry.runs.toLocaleString()} runs @ ${strikeRate} · ${entry.wickets} wickets @ ${economy}`;
      if (existing >= 0) careerSummaryRows[existing] = [careerSummaryRows[existing][0] + ` / ${label.toLowerCase()}`, `${entry.season} · ${stats}`];
      else careerSummaryRows.push([label, `${entry.season} · ${stats}`]);
    }
    return careerSummaryRows;
  };

  const iplContractsBySeason = new Map<string, number>();
  detailedPlayerHistory.forEach((entry) => {
    if (!entry.teamId || entry.teamId === "UNSOLD" || Number(entry.season) > currentSeason) return;
    iplContractsBySeason.set(entry.season, Math.max(iplContractsBySeason.get(entry.season) ?? 0, entry.price ?? 0));
  });
  const iplCareerEarnings = Array.from(iplContractsBySeason.values()).reduce((sum, price) => sum + price, 0);
  const relationshipsExtraWidth = returnTo ? 64 : 0;
  const bottomRowOverlap = 88 + relationshipsExtraWidth;
  const isEdited = Boolean(
    (playerOverride && Object.keys(playerOverride).length > 0)
    || (frozenAttributes && Object.keys(frozenAttributes).length > 0),
  );
  const frozenMark = (key: keyof Player) => (
    frozenAttributes && key in frozenAttributes
      ? <Lock size={7} className="ml-1 inline-block align-middle text-accent" aria-label="Frozen" />
      : null
  );
  const careerPeaks = (() => {
    const history = detailedPlayer.careerState?.ratingHistory ?? [];
    const peakOf = (
      pick: (entry: { season: number; batting: number; bowling: number; potentialBatting: number; potentialBowling: number }) => number,
      liveValue: number,
    ) => {
      let best = { value: liveValue, season: currentSeason };
      history.forEach((entry) => {
        const value = pick(entry);
        if (value > best.value || (value === best.value && entry.season < best.season)) best = { value, season: entry.season };
      });
      return best;
    };
    return {
      BAT: {
        ca: peakOf((entry) => entry.batting, detailedPlayer.currentBatting),
        pa: peakOf((entry) => entry.potentialBatting, detailedPlayer.potentialBatting),
      },
      BOWL: {
        ca: peakOf((entry) => entry.bowling, detailedPlayer.currentBowling),
        pa: peakOf((entry) => entry.potentialBowling, detailedPlayer.potentialBowling),
      },
    } as Record<string, { ca: { value: number; season: number }; pa: { value: number; season: number } }>;
  })();
  const doesNotBowl = detailedPlayer.currentBowling === 0 && detailedPlayer.potentialBowling === 0;
  const iplBowling = detailedPlayer.iplStats;
  const hasIplBowling = Boolean(iplBowling && (
    (iplBowling.bowlingInnings ?? 0) > 0 || (iplBowling.bowlingBalls ?? 0) > 0 ||
    (iplBowling.runsConceded ?? 0) > 0 || (iplBowling.bowlingRunsConceded ?? 0) > 0 ||
    (iplBowling.wickets ?? 0) > 0 || (iplBowling.bowlingAverage ?? 0) > 0 ||
    (iplBowling.economy ?? 0) > 0 || (iplBowling.fourWickets ?? 0) > 0 ||
    (iplBowling.fiveWickets ?? 0) > 0 ||
    (iplBowling.bestBowlingFigures && iplBowling.bestBowlingFigures !== "0/0" && iplBowling.bestBowlingFigures !== "-")
  ));
  const hasCareerT20Bowling = careerT20BowlingMatches > 0 || careerT20Wickets > 0 ||
    baseBowlingRuns > 0 || (additionalCareerT20Stats?.runsConceded ?? 0) > 0;
  const hasInternationalBowling = Boolean(effectiveInternationalStats && (
    effectiveInternationalStats.bowlingInnings > 0 || effectiveInternationalStats.bowlingBalls > 0 ||
    effectiveInternationalStats.runsConceded > 0 || effectiveInternationalStats.wickets > 0 ||
    effectiveInternationalStats.bestBowlingWickets > 0
  ));
  const showIplStumpings = (detailedPlayer.role === "WK-Batsman" || detailedPlayer.isWicketkeeper || detailedPlayer.isPartTimeWk)
    && (detailedPlayer.iplStats?.stumpings ?? 0) > 0;
  const nationalityLabel = detailedPlayer.nationality === "Overseas"
    && detailedPlayer.country
    && detailedPlayer.country !== "Overseas"
    ? detailedPlayer.country
    : detailedPlayer.nationality;
  const cappedCountry = String(detailedPlayer.internationalDebutCountry ?? detailedPlayer.country ?? nationalityLabel).toLowerCase();
  const cappedColor = NATIONAL_CAP_COLORS[cappedCountry] ?? "#475569";
  const showProfileActions = !isRetired && (!preview || Boolean(analysisHref));
  const stackProfileActions = Boolean(returnTo && showProfileActions);
  const profileActionSize = stackProfileActions ? "size-8" : "size-9";
  const analysisProfileAction = (
    <Link
      href={analysisHref ?? `/game/overview?tab=scouting&subtab=playeranalysis&player=${encodeURIComponent(detailedPlayer.id)}`}
      onClick={returnTo ? undefined : onClose}
      className={`flex ${profileActionSize} shrink-0 items-center justify-center rounded border border-border bg-surface text-text-primary transition-all hover:border-accent hover:text-accent hover:bg-accent/5`}
      title="View player analysis"
      aria-label="View player analysis"
    >
      <BarChart3 size={17} />
    </Link>
  );
  const closeProfileAction = (
    <button
      type="button"
      onClick={onClose}
      className={`flex ${profileActionSize} shrink-0 items-center justify-center rounded border border-border bg-surface text-text-primary transition-colors hover:bg-black/5 dark:hover:bg-white/10`}
      aria-label="Close player profile"
    >
      <X size={17} />
    </button>
  );

  return (
    <div
      className={returnTo
        ? "app-theme-background flex min-h-0 flex-1 flex-col overflow-hidden bg-bg"
        : "fixed inset-0 z-[120] flex items-center justify-center overflow-hidden bg-black/70 p-1 backdrop-blur-sm animate-in fade-in duration-200"}
      onMouseDown={returnTo ? undefined : onClose}
    >
      <div
        className={returnTo
          ? "flex min-h-0 flex-1 flex-col overflow-hidden text-text-primary"
          : "flex w-[calc(100%-0.5rem)] max-w-[1800px] min-h-0 flex-col overflow-hidden rounded-lg border-2 border-border bg-surface text-text-primary shadow-2xl animate-in zoom-in-95 duration-200"}
        style={returnTo ? undefined : { height: "calc(var(--app-viewport-height, 100vh) - 0.5rem)" }}
        onMouseDown={returnTo ? undefined : (event) => event.stopPropagation()}
      >
        {/* Header */}
        <header className="max-h-[45vh] shrink-0 overflow-y-auto border-b-2 border-border bg-surface px-4 pt-3 pb-1">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-stretch lg:justify-between">
          <div className="flex min-w-0 flex-1 items-start gap-3">
          <PortraitFrame
            {...(canEditPortrait ? { type: "button" as const, onClick: () => setPortraitPlayerId(detailedPlayer.id) } : { role: "img" })}
            aria-label={canEditPortrait ? `Edit portrait for ${detailedPlayer.name}` : `${detailedPlayer.name} portrait`}
            className="relative grid h-24 w-20 shrink-0 place-items-center overflow-hidden rounded border border-border bg-bg/60 text-text-secondary enabled:hover:border-accent"
          >
            {portrait ? <PlayerPortrait recipe={portrait} age={detailedPlayer.age} playerId={detailedPlayer.id} />
              : <UserRound size={40} strokeWidth={1.25} aria-hidden="true" />}
            {canEditPortrait && <span className="absolute bottom-0 right-0 rounded-tl border-l border-t border-border bg-surface p-1" aria-hidden="true"><Pencil size={10} /></span>}
          </PortraitFrame>
          <div className="min-w-0 flex-1">
            <div className="mb-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-1">
              <p className="inline-flex items-center font-space-mono text-[12px] font-bold uppercase text-text-secondary sm:text-[13px]">
                {detailedPlayer.role}<span className="mx-0.5">·</span>{detailedPlayer.isIplRetired ? "Retired from IPL" : currentTeam ? (
                  <Link
                    href={`/game/teams/${encodeURIComponent(currentTeam.id)}`}
                    aria-label={currentTeam.name}
                    title={currentTeam.name}
                    className="inline-flex items-center rounded-[2px] px-1.5 py-0.5 text-[10px] font-bold leading-none hover:brightness-110 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                    style={{ backgroundColor: currentTeam.primaryColor, color: currentTeam.secondaryColor }}
                  >
                    {currentTeam.shortName}
                  </Link>
                ) : (retiredSnapshot ? `Retired ${retiredSnapshot.retirementSeason}` : "No current club")}
              </p>
              {isEdited && (
                <span
                  className="rounded-[2px] border border-accent/60 bg-accent/10 px-1.5 py-0.5 font-space-mono text-[8px] font-bold uppercase text-accent"
                  title="This player has manual edits or frozen ratings in this save"
                >
                  Edited
                </span>
              )}
              {(() => {
                const titles = detailedPlayer.iplTitleSeasons?.length ?? 0;
                const runnersUp = detailedPlayer.iplRunnerUpSeasons?.length ?? 0;
                const orangeCaps = detailedPlayer.iplOrangeCapSeasons?.length ?? 0;
                const purpleCaps = detailedPlayer.iplPurpleCapSeasons?.length ?? 0;
                const mvps = detailedPlayer.iplMvpSeasons?.length ?? 0;
                const emerging = detailedPlayer.iplEmergingPlayerSeasons?.length ?? 0;

                if (!titles && !runnersUp && !orangeCaps && !purpleCaps && !mvps && !emerging && (isRetired || !isHallOfFamer)) return null;

                return (
                  <div className="flex flex-wrap items-center gap-1">
                    {!isRetired && isHallOfFamer && (
                      <span className="inline-flex items-center gap-1 rounded border border-amber-500/50 bg-amber-500/20 px-1.5 py-0.5 font-space-mono text-[8px] font-bold uppercase text-amber-700 dark:text-amber-300" {...awardTooltipProps("League Hall of Fame inductee")}>
                        <Award size={10} aria-hidden="true" /> Hall of Fame
                      </span>
                    )}
                    {titles > 0 && (
                      <span className="inline-flex items-center gap-1 rounded bg-amber-500/15 px-1.5 py-0.5 font-space-mono text-[8px] font-bold uppercase text-amber-600 dark:text-amber-400 border border-amber-500/30" {...awardTooltipProps(`IPL Champion: ${detailedPlayer.iplTitleSeasons?.join(", ")}`)}>
                        🏆 {titles}× Champion
                      </span>
                    )}
                    {orangeCaps > 0 && (
                      <span className="inline-flex items-center gap-1 rounded bg-orange-500/15 px-1.5 py-0.5 font-space-mono text-[8px] font-bold uppercase text-orange-600 dark:text-orange-400 border border-orange-500/30" {...awardTooltipProps(`Orange Cap: ${detailedPlayer.iplOrangeCapSeasons?.join(", ")}`)}>
                        🧢 {orangeCaps}× Orange Cap
                      </span>
                    )}
                    {purpleCaps > 0 && (
                      <span className="inline-flex items-center gap-1 rounded bg-purple-500/15 px-1.5 py-0.5 font-space-mono text-[8px] font-bold uppercase text-purple-600 dark:text-purple-400 border border-purple-500/30" {...awardTooltipProps(`Purple Cap: ${detailedPlayer.iplPurpleCapSeasons?.join(", ")}`)}>
                        🟣 {purpleCaps}× Purple Cap
                      </span>
                    )}
                    {mvps > 0 && (
                      <span className="inline-flex items-center gap-1 rounded bg-emerald-500/15 px-1.5 py-0.5 font-space-mono text-[8px] font-bold uppercase text-emerald-600 dark:text-emerald-400 border border-emerald-500/30" {...awardTooltipProps(`Tournament MVP: ${detailedPlayer.iplMvpSeasons?.join(", ")}`)}>
                        ⭐ {mvps}× MVP
                      </span>
                    )}
                    {emerging > 0 && (
                      <span className="inline-flex items-center gap-1 rounded bg-sky-500/15 px-1.5 py-0.5 font-space-mono text-[8px] font-bold uppercase text-sky-600 dark:text-sky-400 border border-sky-500/30" {...awardTooltipProps(`Emerging Player: ${detailedPlayer.iplEmergingPlayerSeasons?.join(", ")}`)}>
                        🌟 Emerging Player ({detailedPlayer.iplEmergingPlayerSeasons?.join(", ")})
                      </span>
                    )}
                    {runnersUp > 0 && (
                      <span className="inline-flex items-center gap-1 rounded bg-zinc-500/15 px-1.5 py-0.5 font-space-mono text-[8px] font-bold uppercase text-zinc-600 dark:text-zinc-400 border border-zinc-500/30" {...awardTooltipProps(`IPL Finalist / Runner-up: ${detailedPlayer.iplRunnerUpSeasons?.join(", ")}`)}>
                        🥈 {runnersUp}× Finalist
                      </span>
                    )}
                  </div>
                );
              })()}
            </div>
            <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 py-1">
              <h3 className="min-w-0 max-w-full break-words font-anton text-[32px] uppercase leading-none text-text-primary sm:text-[38px]" title={developerToolsEnabled ? undefined : detailedPlayer.name} data-developer-tooltip={developerToolsEnabled ? developerPlayerRatings(detailedPlayer) : undefined} tabIndex={developerToolsEnabled ? 0 : undefined}>{detailedPlayer.name}</h3>
              <div className="grid min-h-10 min-w-0 max-w-full self-center font-space-mono text-[12px] font-bold uppercase leading-none tracking-wider text-text-secondary sm:text-[13px]">
                <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  {nationalityLabel}{detailedPlayer.state?.trim() ? ` (${detailedPlayer.state.trim()})` : ""}
                  {detailedPlayer.nationality === "Overseas" && (
                    <span className="rounded-[2px] px-1.5 py-0.5 text-[8px] font-bold text-white" style={{ backgroundColor: currentTeam?.primaryColor ?? "var(--accent)" }}>OS</span>
                  )}
                  <span
                    className="rounded-[2px] border px-1.5 py-0.5 text-[8px] font-bold"
                    style={detailedPlayer.isCapped
                      ? { color: cappedColor, borderColor: `${cappedColor}80`, backgroundColor: `${cappedColor}1f` }
                      : { color: "#64748b", borderColor: "#94a3b880", backgroundColor: "#94a3b81f" }}
                  >
                    {detailedPlayer.isCapped ? "Capped" : "Uncapped"}
                  </span>
                </span>
                <span className="flex min-h-[17px] flex-wrap items-baseline self-end gap-1 whitespace-nowrap pb-1">
                  <span>Age {detailedPlayer.age} · {formatDisplayDate(detailedPlayer.dateOfBirth) || "Not available"}</span>
                  {detailedPlayer.isCapped && detailedPlayer.internationalDebutDate
                    && detailedPlayer.internationalDebutDate <= currentDate && (
                    <span className="inline-flex h-4 items-center gap-1 rounded-[2px] border border-border bg-bg px-1 text-[8px] font-bold leading-none tracking-normal text-text-secondary">
                      Intl debut <time dateTime={detailedPlayer.internationalDebutDate}>{formatDisplayDate(detailedPlayer.internationalDebutDate) || "Not available"}</time>
                    </span>
                  )}
                  {isT20IRetiredOn(detailedPlayer, currentDate) && (
                    <span className="inline-flex h-4 items-center gap-1 rounded-[2px] border border-text-primary bg-slate-500/15 px-1 text-[8px] font-bold leading-none tracking-normal text-text-secondary" title={t20iRetirementDescription(detailedPlayer)}>
                      T20I Retired {detailedPlayer.t20iRetirement?.effectiveOn && <time dateTime={detailedPlayer.t20iRetirement.effectiveOn}>{formatDisplayDate(detailedPlayer.t20iRetirement.effectiveOn)}</time>}
                    </span>
                  )}
                </span>
              </div>
            </div>
          {/* Player details across the header */}
          <section className="mt-1.5">
              <div className="flex flex-wrap gap-x-4 gap-y-1.5 font-space-mono text-[9px]">
                {[
                  ["Batting", detailedPlayer.battingStyle],
                  ["Bats at", formatTopSevenBattingPositions(detailedPlayer)],
                  ...(!doesNotBowl ? [["Bowling", (() => {
                    if (!detailedPlayer.bowlingStyle) return "DNB";
                    const hand = detailedPlayer.bowlingHand === "Left-hand" ? "Left-arm" : detailedPlayer.bowlingHand === "Right-hand" ? "Right-arm" : "";
                    if (detailedPlayer.bowlingStyle === "Pacer") {
                      const band = detailedPlayer.paceSpeedBand;
                      let bandLabel = "Pacer";
                      if (band === "express") bandLabel = "Express Fast (150+ km/h)";
                      else if (band === "fast") bandLabel = "Fast (140-150 km/h)";
                      else if (band === "fast_medium") bandLabel = "Fast-Medium (130-140 km/h)";
                      else if (band === "medium") bandLabel = "Medium (<130 km/h)";
                      return hand ? `${hand} ${bandLabel}` : bandLabel;
                    }
                    if (detailedPlayer.bowlingStyle === "Spinner") {
                      const style = detailedPlayer.spinStyle;
                      let styleLabel = "Spinner";
                      if (style === "leg_spin") styleLabel = "Leg-spin";
                      else if (style === "off_spin") styleLabel = "Off-spin";
                      else if (style === "left_arm_orthodox") styleLabel = "Orthodox";
                      else if (style === "left_arm_wrist_spin") styleLabel = "Wrist-spin (Chinaman)";
                      else if (style === "mystery_spin") styleLabel = "Mystery Spin";
                      return hand ? `${hand} ${styleLabel}` : styleLabel;
                    }
                    return detailedPlayer.bowlingStyle;
                  })()],
                  ["Bowling Usage", (() => {
                    const usage = detailedPlayer.bowlingUsage ?? classifyBowlingUsage(detailedPlayer);
                    if (usage === "frontline") return "Frontline";
                    if (usage === "regular") return "Regular";
                    if (usage === "part_time") return "Part-time";
                    if (usage === "emergency") return "Emergency";
                    return "Does Not Bowl";
                  })()]] : []),
                ].map(([label, value]) => (
                  <span key={label} className="inline-flex items-baseline gap-1.5 leading-snug">
                    <span className="whitespace-nowrap uppercase text-text-secondary">{label}</span>
                    <span className="font-bold text-text-primary">{value}</span>
                  </span>
                ))}
              </div>
          </section>

          </div>
          </div>
          <div className="flex w-full flex-wrap items-start justify-end gap-2 lg:ml-4 lg:w-auto lg:shrink-0 lg:flex-nowrap lg:items-stretch">
            {isRetired && isHallOfFamer && (
              <div
                className="mr-20 flex h-[88px] w-[132px] shrink-0 -rotate-6 flex-col items-center justify-center rounded-[18px] border-4 border-double border-amber-500 bg-gradient-to-br from-amber-200 via-yellow-100 to-amber-400 px-2 text-center text-amber-950 shadow-[0_3px_0_#92400e,0_8px_18px_rgba(120,53,15,0.35)] dark:from-amber-700 dark:via-yellow-500 dark:to-amber-800 dark:text-amber-950"
                aria-label="League Hall of Fame inductee"
              >
                <Award size={20} strokeWidth={2.5} aria-hidden="true" />
                <span className="font-anton text-[19px] uppercase leading-none tracking-wide">Hall of Fame</span>
                <span className="mt-0.5 font-space-mono text-[7px] font-bold uppercase tracking-[0.22em]">Inductee</span>
              </div>
            )}
            {!isRetired && (
              <div className={`flex w-full max-w-[17rem] shrink-0 border-l-2 border-accent/50 bg-bg/60 lg:w-[17rem] lg:self-stretch ${returnTo ? "lg:-mt-2" : ""}`}>
                {[
                  ["BAT", detailedPlayer.currentBatting, detailedPlayer.potentialBatting],
                  ...(doesNotBowl
                    ? [] : [["BOWL", detailedPlayer.currentBowling, detailedPlayer.potentialBowling]]),
                ].map(([label, current, potential]) => (
                  <div key={label} className={`relative flex min-w-0 flex-1 flex-col justify-between border-r border-border/50 px-3 pb-0.5 last:border-r-0 ${returnTo ? "pt-0.5" : "pt-2"}`} aria-label={`${label} current ability ${current}, potential ability ${potential}`}>
                    {developerToolsEnabled && (() => {
                      const skill = label === "BAT" ? "batting" : "bowling";
                      const history = [...(detailedPlayer.careerState?.ratingHistory ?? [])].sort((a, b) => a.season - b.season);
                      const latest = history.at(-1);
                      const previous = latest && Number(current) !== latest[skill] ? latest : history.at(-2);
                      const change = previous ? Number(current) - previous[skill] : null;
                      const bank = skill === "batting" ? detailedPlayer.careerState?.battingDevelopmentBank : detailedPlayer.careerState?.bowlingDevelopmentBank;
                      const symbol = change == null ? "?" : change > 0 ? "↑" : change < 0 ? "↓" : "→";
                      const description = change == null ? "No earlier rating available" : `Since ${previous!.season}: ${change > 0 ? "+" : ""}${change} CA (${previous![skill]} → ${current})`;
                      return <button type="button" aria-label={`${label} development: ${description}`} data-developer-tooltip={`${label} development\n${description}\nCurrent ability: ${current} · Potential: ${potential}\nDevelopment bank: ${bank == null ? "Not available" : bank.toFixed(2)}\nPast changes and the bank do not guarantee the next change.`} className="absolute right-1 top-1 z-10 flex h-4 w-4 items-center justify-center rounded border border-accent bg-surface font-space-mono text-[10px] font-bold leading-none text-accent">{symbol}</button>;
                    })()}
                    <div className="flex items-start gap-1.5">
                      <span className="font-anton text-[48px] leading-none text-text-primary">
                        {current}{frozenMark(label === "BAT" ? "currentBatting" : "currentBowling")}
                      </span>
                      <span className="flex flex-col pt-1 font-space-mono text-text-secondary">
                        <span className="text-[7px] font-bold uppercase leading-none">PA{frozenMark(label === "BAT" ? "potentialBatting" : "potentialBowling")}</span>
                        <span className="font-anton text-lg leading-tight">{potential}</span>
                      </span>
                    </div>
                    <span className="font-anton text-[14px] uppercase tracking-wide text-text-secondary">{label}</span>
                    {careerPeaks[String(label)] && (
                      <div
                        className="mt-1 flex items-center gap-1.5 font-space-mono text-[7px] font-bold uppercase text-text-secondary"
                        title={`Career peak current ability ${careerPeaks[String(label)].ca.value} (${careerPeaks[String(label)].ca.season}), potential ${careerPeaks[String(label)].pa.value} (${careerPeaks[String(label)].pa.season})`}
                      >
                        <span className="tracking-wide">Peak</span>
                        <span className="flex flex-col gap-0.5">
                          {(["ca", "pa"] as const).map((ability) => (
                            <span key={ability} className="whitespace-nowrap leading-tight">
                              {ability.toUpperCase()} <span className="text-[10px] text-text-primary">{careerPeaks[String(label)][ability].value}</span> {careerPeaks[String(label)][ability].season}
                            </span>
                          ))}
                        </span>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
            {!preview && activePlayer && editorEnabled && (
              <button
                type="button"
                onClick={() => setIsEditing(true)}
                className="flex h-9 w-9 shrink-0 items-center justify-center self-start rounded border border-border bg-surface text-text-primary transition-all hover:border-accent hover:text-accent hover:bg-accent/5"
                title="Edit player"
                aria-label="Edit player"
              >
                <Pencil size={17} />
              </button>
            )}
            <div className={stackProfileActions
              ? `flex shrink-0 flex-col items-end justify-between gap-1 lg:-mt-2 ${preview ? "lg:w-8" : "lg:w-[7.75rem]"}`
              : "flex shrink-0 items-start gap-2"}
            >
              {stackProfileActions && closeProfileAction}
              {!stackProfileActions && showProfileActions && analysisProfileAction}
              {showProfileActions && (
                <button
                  type="button"
                  onClick={handleToggleShortlist}
                  className={`flex ${profileActionSize} shrink-0 items-center justify-center rounded border transition-all ${
                    isPlayerShortlisted
                      ? "border-amber-500/60 bg-amber-500/15 text-amber-600 dark:text-amber-400 hover:bg-amber-500/25"
                      : "border-border bg-surface text-text-primary hover:border-accent hover:text-accent hover:bg-accent/5"
                  }`}
                  title={isPlayerShortlisted ? "Remove from auction shortlist" : "Add to auction shortlist"}
                  aria-label={isPlayerShortlisted ? "Remove from auction shortlist" : "Add to auction shortlist"}
                >
                  <Bookmark size={17} className={isPlayerShortlisted ? "fill-current" : ""} />
                </button>
              )}
              {stackProfileActions ? analysisProfileAction : closeProfileAction}
            </div>
          </div>
          </div>
        </header>

        {/* Content Body */}
        <div className="min-h-0 flex-1 overflow-x-auto overflow-y-hidden bg-surface p-3">
          <div className={`grid h-full min-h-0 grid-cols-[minmax(0,2.8fr)_minmax(300px,0.95fr)] grid-rows-[minmax(0,1fr)] gap-2.5 ${isRetired ? "min-w-[1300px]" : "min-w-[1050px]"}`}>
            <div ref={infoViewportRef} className={`relative min-h-0 ${!isRetired && profileTab === "info" ? "overflow-hidden" : "overflow-y-auto overscroll-contain pr-1"}`}>
              {!isRetired && profileTab === "stats" && <span aria-hidden="true" className="pointer-events-none absolute top-0 z-[1] h-[34px] rounded-bl-lg border-b border-l border-border bg-surface" style={{ left: (infoLayout.width - 212) * infoLayout.scale - 4, width: 212 * infoLayout.scale + 8 }} />}
              {!isRetired && <div className="absolute top-1 z-10 flex rounded border border-border bg-surface/95 p-0.5 shadow-sm" style={{ width: 212 * infoLayout.scale, left: (infoLayout.width - 212) * infoLayout.scale }} role="tablist" aria-label="Player profile view">
                {(["info", "stats"] as const).map((tab) => (
                  <button key={tab} type="button" role="tab" aria-selected={profileTab === tab}
                    onClick={() => setProfileTab(tab)}
                    className={`min-w-0 flex-1 rounded px-2 py-0.5 font-space-mono text-[8px] font-bold uppercase tracking-wide transition-colors ${profileTab === tab ? "bg-accent text-white" : "text-text-secondary hover:text-text-primary"}`}>
                    {tab}
                  </button>
                ))}
              </div>}
              <div
                className={`grid gap-2 ${!isRetired && profileTab === "info" ? "grid-cols-[480px_minmax(244px,1fr)_212px] grid-rows-[300px_150px_minmax(0,1fr)]" : "content-start"}`}
                style={!isRetired && profileTab === "info" ? {
                  width: infoLayout.width,
                  height: infoLayout.height,
                  transform: `scale(${infoLayout.scale})`,
                  transformOrigin: "top left",
                } : undefined}
              >
            {/* Hidden Attributes tile: retained for a future return. */}
            {!isRetired && <section className="hidden order-3 rounded border border-border bg-bg p-2.5">
              <h4 className="mb-1.5 border-b border-border pb-1 font-space-mono text-[10px] font-bold uppercase text-text-primary">Hidden Attributes</h4>
              {/* Phase Breakdown */}
              {(detailedPlayer.powerplayBatting != null || detailedPlayer.powerplayBowling != null) && (
                <div className="mt-2 grid grid-cols-2 gap-1.5">
                  <div className="rounded border border-border/70 bg-surface/60 p-1">
                    <div className="mb-1 text-center font-space-mono text-[7.5px] font-bold uppercase tracking-wider text-text-secondary">Batting Phases</div>
                    <div className="grid grid-cols-3 gap-1 text-center">
                      <div className="rounded bg-bg p-1">
                        <div className="font-space-mono text-[7px] uppercase text-text-secondary">PP (1-6){frozenMark("powerplayBatting")}</div>
                        <div className="font-anton text-[14px] text-text-primary">{detailedPlayer.powerplayBatting ?? "-"}</div>
                      </div>
                      <div className="rounded bg-bg p-1">
                        <div className="font-space-mono text-[7px] uppercase text-text-secondary">MID (7-15){frozenMark("middleOversBatting")}</div>
                        <div className="font-anton text-[14px] text-text-primary">{detailedPlayer.middleOversBatting ?? "-"}</div>
                      </div>
                      <div className="rounded bg-bg p-1">
                        <div className="font-space-mono text-[7px] uppercase text-text-secondary">DTH (16-20){frozenMark("deathBatting")}</div>
                        <div className="font-anton text-[14px] text-text-primary">{detailedPlayer.deathBatting ?? "-"}</div>
                      </div>
                    </div>
                  </div>
                  <div className="rounded border border-border/70 bg-surface/60 p-1">
                    <div className="mb-1 text-center font-space-mono text-[7.5px] font-bold uppercase tracking-wider text-text-secondary">Bowling Phases</div>
                    <div className="grid grid-cols-3 gap-1 text-center">
                      <div className="rounded bg-bg p-1">
                        <div className="font-space-mono text-[7px] uppercase text-text-secondary">PP (1-6){frozenMark("powerplayBowling")}</div>
                        <div className="font-anton text-[14px] text-text-primary">{detailedPlayer.powerplayBowling ?? "-"}</div>
                      </div>
                      <div className="rounded bg-bg p-1">
                        <div className="font-space-mono text-[7px] uppercase text-text-secondary">MID (7-15){frozenMark("middleOversBowling")}</div>
                        <div className="font-anton text-[14px] text-text-primary">{detailedPlayer.middleOversBowling ?? "-"}</div>
                      </div>
                      <div className="rounded bg-bg p-1">
                        <div className="font-space-mono text-[7px] uppercase text-text-secondary">DTH (16-20){frozenMark("deathBowling")}</div>
                        <div className="font-anton text-[14px] text-text-primary">{detailedPlayer.deathBowling ?? "-"}</div>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Match Traits */}
              {(detailedPlayer.stamina != null || detailedPlayer.consistency != null || detailedPlayer.bigMatchRating != null || detailedPlayer.pressureRating != null || detailedPlayer.battingAggression != null || detailedPlayer.aggression != null || detailedPlayer.fieldingRating != null || detailedPlayer.wicketkeepingRating != null || detailedPlayer.injuryProneness != null || detailedPlayer.paceRating != null || detailedPlayer.spinRating != null) && (
                <div className="mt-2 grid grid-cols-5 gap-1 lg:gap-1.5">
                  <div className="rounded border border-border/70 bg-surface/60 p-1 text-center">
                    <div className="whitespace-nowrap font-space-mono text-[7px] font-bold uppercase text-text-secondary">Bat Cons{frozenMark("battingConsistency")}</div>
                    <div className="mt-0.5 font-anton text-[14px] text-text-primary">{detailedPlayer.battingConsistency ?? detailedPlayer.stamina ?? "-"}</div>
                  </div>
                  <div className="rounded border border-border/70 bg-surface/60 p-1 text-center">
                    <div className="whitespace-nowrap font-space-mono text-[7px] font-bold uppercase text-text-secondary">Bowl Cons{frozenMark("bowlingConsistency")}</div>
                    <div className="mt-0.5 font-anton text-[14px] text-text-primary">{detailedPlayer.bowlingConsistency ?? detailedPlayer.consistency ?? "-"}</div>
                  </div>
                  <div className="rounded border border-border/70 bg-surface/60 p-1 text-center">
                    <div className="whitespace-nowrap font-space-mono text-[7px] font-bold uppercase text-text-secondary">Aggression{frozenMark("battingAggression")}</div>
                    <div className="mt-0.5 font-anton text-[14px] text-text-primary">{detailedPlayer.battingAggression ?? detailedPlayer.aggression ?? "-"}</div>
                  </div>
                  <div className="rounded border border-border/70 bg-surface/60 p-1 text-center">
                    <div className="whitespace-nowrap font-space-mono text-[7px] font-bold uppercase text-text-secondary">Big Match{frozenMark("bigMatchRating")}</div>
                    <div className="mt-0.5 font-anton text-[14px] text-text-primary">{detailedPlayer.bigMatchRating ?? "-"}</div>
                  </div>
                  <div className="rounded border border-border/70 bg-surface/60 p-1 text-center">
                    <div className="whitespace-nowrap font-space-mono text-[7px] font-bold uppercase text-text-secondary">Pressure{frozenMark("pressureRating")}</div>
                    <div className="mt-0.5 font-anton text-[14px] text-text-primary">{detailedPlayer.pressureRating ?? "-"}</div>
                  </div>
                  <div className="rounded border border-border/70 bg-surface/60 p-1 text-center">
                    <div className="whitespace-nowrap font-space-mono text-[7px] font-bold uppercase text-text-secondary">Fielding{frozenMark("fieldingRating")}</div>
                    <div className="mt-0.5 font-anton text-[14px] text-text-primary">{detailedPlayer.fieldingRating ?? "-"}</div>
                  </div>
                  <div className="rounded border border-border/70 bg-surface/60 p-1 text-center">
                    <div className="whitespace-nowrap font-space-mono text-[7px] font-bold uppercase text-text-secondary">Keeping{frozenMark("wicketkeepingRating")}</div>
                    <div className="mt-0.5 font-anton text-[14px] text-text-primary">{detailedPlayer.wicketkeepingRating ?? "-"}</div>
                  </div>
                  <div className="rounded border border-border/70 bg-surface/60 p-1 text-center">
                    <div className="whitespace-nowrap font-space-mono text-[7px] font-bold uppercase text-text-secondary">Injury Risk{frozenMark("injuryProneness")}</div>
                    <div className="mt-0.5 font-anton text-[14px] text-text-primary">{detailedPlayer.injuryProneness ?? "-"}</div>
                  </div>
                  <div className="rounded border border-border/70 bg-surface/60 p-1 text-center">
                    <div className="whitespace-nowrap font-space-mono text-[7px] font-bold uppercase text-text-secondary">Vs Pace{frozenMark("paceRating")}</div>
                    <div className="mt-0.5 font-anton text-[14px] text-text-primary">{detailedPlayer.paceRating ?? "-"}</div>
                  </div>
                  <div className="rounded border border-border/70 bg-surface/60 p-1 text-center">
                    <div className="whitespace-nowrap font-space-mono text-[7px] font-bold uppercase text-text-secondary">Vs Spin{frozenMark("spinRating")}</div>
                    <div className="mt-0.5 font-anton text-[14px] text-text-primary">{detailedPlayer.spinRating ?? "-"}</div>
                  </div>
                </div>
              )}
            </section>}

            {!isRetired && profileTab === "info" && (
              <PlayerFormTile key={viewedPlayerId} matches={recentForm} role={detailedPlayer.role} />
            )}

            {!isRetired && profileTab === "info" && (
              <div className="col-start-1 row-start-1 h-full min-h-0">
                <SeasonMatchesTile
                  player={detailedPlayer}
                  teamId={currentSeasonHistory?.teamId ?? detailedPlayer.currentTeamId}
                  season={currentSeason}
                  fixtures={customFixtures}
                  availabilityPeriods={preview?.availability}
                  teams={teams}
                />
              </div>
            )}

            {!isRetired && profileTab === "info" && (
              <div className="col-start-2 row-span-3 row-start-1 flex min-h-0 flex-col gap-2">
                <div className="h-[458px] shrink-0"><ScoutNotesTile player={detailedPlayer} longestPreview={Boolean(preview)} /></div>
                <div className="min-h-0 flex-1" style={{ marginLeft: bottomRowOverlap }}>
                  <PlayerCompetitionTile
                    player={detailedPlayer}
                    players={players}
                    teams={teams}
                    onSelectPlayer={(targetId) => {
                      if (onOpenPlayer) onOpenPlayer(targetId);
                      else setLinkedPlayerId(targetId);
                    }}
                  />
                </div>
              </div>
            )}

            {!isRetired && profileTab === "info" && (
              <div className="col-start-1 row-start-3 flex h-full min-h-0 items-start overflow-hidden" style={{ width: `calc(100% + ${bottomRowOverlap}px)` }}>
              <ExpandableProfileTile key={viewedPlayerId} label="personnel relationships" expandedWidthMultiplier={2.25 + 150 / (260 + relationshipsExtraWidth)} expansionScale={1.9} className="h-full min-h-0 shrink-0" style={{ width: 260 + relationshipsExtraWidth }}>
              {(expanded) => <section className="flex h-full min-h-0 w-full flex-col overflow-hidden rounded border border-border bg-bg p-2.5">
                <h4 className="mb-2 shrink-0 border-b border-border pb-1 pr-5 font-space-mono text-[10px] font-bold uppercase text-text-primary">Personnel Relationships</h4>
                <div className={expanded ? "grid min-h-0 flex-1 grid-cols-3 gap-3" : "flex min-h-0 flex-1 flex-col"}>
                {(expanded ? ["player", "staff", "retired"] as const : ["all"] as const).map((kind) => {
                  const relationships = profileRelationships.filter((relationship) => kind === "all"
                    || kind === (relationship.isRetiredWithoutProfile ? "retired" : relationship.partner_type));
                  return <div key={kind} className="flex min-h-0 min-w-0 flex-1 flex-col">
                  {expanded && <h5 className="mb-1 shrink-0 border-b border-border pb-1 font-space-mono text-[9px] font-bold uppercase text-text-secondary">{kind} relationships</h5>}
                  {relationships.length === 0 && <p className="font-space-mono text-[9px] text-text-secondary">{expanded ? `No ${kind} relationships recorded.` : "No personnel relationships recorded."}</p>}
                  <div className="grid min-h-0 flex-1 content-start gap-1 overflow-y-auto pr-1" style={{ gridAutoRows: expanded ? "34px" : "minmax(40px, calc((100% - 16px) / 5))" }}>
                    {relationships.map((relationship) => {
                      const targetPlayerId = relationship.partner_type === "player" && !relationship.isRetiredWithoutProfile
                        ? players[relationship.partner_id]?.id
                          ?? retiredPlayerSnapshots[relationship.partner_id]?.id
                          ?? Object.values(players).find((player) => player.name === relationship.partner_name)?.id
                          ?? Object.values(retiredPlayerSnapshots).find((snapshot) => snapshot.name === relationship.partner_name)?.id
                        : null;
                      const canOpen = relationship.partner_type === "staff" ? Boolean(relationship.partner_id) : Boolean(targetPlayerId);
                      const Row = relationship.isRetiredWithoutProfile ? "div" : "button";
                      return (
                      <Row
                        key={relationship.dynamic_id}
                        {...(Row === "div" ? {} : { type: "button" as const, disabled: !canOpen })}
                        className="flex h-full min-h-0 w-full items-center gap-2 overflow-hidden rounded border border-border/70 bg-surface px-2 py-0.5 text-left leading-tight enabled:cursor-pointer enabled:hover:border-accent/60 enabled:hover:bg-accent/5 enabled:focus-visible:outline enabled:focus-visible:outline-2 enabled:focus-visible:outline-accent"
                        aria-label={`${relationship.partner_name}, ${relationship.dynamic_type_name}. ${relationship.subject_reason || "No reason recorded."}`}
                        onClick={Row === "div" ? undefined : () => {
                          setRelationshipTooltip(null);
                          if (relationship.partner_type === "staff") setLinkedStaffId(relationship.partner_id);
                          else if (targetPlayerId) {
                            if (onOpenPlayer) onOpenPlayer(targetPlayerId);
                            else setLinkedPlayerId(targetPlayerId);
                          }
                        }}
                        onFocus={(event) => showRelationshipTooltip(event.currentTarget, relationship.subject_reason || "No reason recorded.")}
                        onBlur={() => setRelationshipTooltip(null)}
                      >
                        <div
                          className="flex min-w-0 items-center gap-2"
                          onMouseEnter={(event) => showRelationshipTooltip(event.currentTarget, relationship.subject_reason || "No reason recorded.")}
                          onMouseLeave={() => setRelationshipTooltip(null)}
                        >
                        <span className={`flex shrink-0 items-center justify-center font-anton leading-none text-accent ${expanded ? "h-7 w-8 text-[24px]" : "h-6 w-6 rounded-full border border-accent/70 bg-accent/10 text-[16px]"}`} aria-label={`Relationship strength ${relationship.rating}`}>
                          {relationship.rating}
                        </span>
                        <div className="flex min-w-0 flex-col leading-tight">
                          <span className={`truncate font-space-mono font-bold text-text-primary ${expanded ? "text-[11px]" : "text-[10px]"}`}>{relationship.partner_name}</span>
                          <span className="truncate font-space-mono text-[8px] uppercase text-accent">{relationship.dynamic_type_name}</span>
                        </div>
                        </div>
                      </Row>
                    );})}
                  </div>
                  </div>;
                })}
                </div>
              </section>}
              </ExpandableProfileTile>
              <div className="ml-2 flex h-full min-h-0 min-w-0 flex-1 items-start">
                <AuctionValueTile player={detailedPlayer} players={players} teams={teams} auction={auction} />
              </div>
              </div>
            )}

            {!isRetired && profileTab === "info" && (
              <div className="col-start-3 row-span-3 row-start-1 flex min-h-0 flex-col gap-2" style={{ paddingTop: 34 / infoLayout.scale }}>
                <div className="grid min-h-0 shrink-0 auto-rows-auto gap-2">
                  <ExpandableProfileTile key={`international career status-${viewedPlayerId}`} className="min-w-0 w-full" label="international career" fitExpandedContent fitExpandedHeight contentKey={internationalDetailTab} expandedHeight={internationalDetailTab === "selection" ? 320 : 200} expansionScale={1.4}>{(expanded) => <section data-expanded-height
                    className="relative flex h-full min-h-0 w-full flex-col overflow-hidden rounded border border-border bg-bg px-2 py-1.5">
                    <h4 className="border-b border-border pb-0.5 pr-5 font-space-mono text-[9px] font-bold uppercase text-text-primary">International Career</h4>
                    {expanded ? <>
                      <div className="mt-1 flex shrink-0 gap-1" role="tablist" aria-label="International career details">
                        {(["info", "selection"] as const).map((tab) => <button key={tab} type="button" role="tab"
                          aria-selected={internationalDetailTab === tab}
                          onClick={() => setInternationalDetailTab(tab)}
                          className={`rounded border px-2 py-0.5 font-space-mono text-[9px] font-bold uppercase ${internationalDetailTab === tab ? "border-accent bg-accent/15 text-accent" : "border-border text-text-secondary"}`}>{tab}</button>)}
                      </div>
                      <div className={internationalDetailTab === "info" ? "contents" : "hidden"}>
                      <p className="shrink-0 py-1.5 font-barlow-condensed text-[22px] font-bold leading-tight text-accent">{internationalCareerStatus ?? "Selection Untracked"}</p>
                      <p className="mb-1 font-space-mono text-[9px] uppercase text-text-secondary">T20 Internationals</p>
                      <p data-expanded-width className="mb-2 shrink-0 whitespace-nowrap border-b border-border pb-1 font-space-mono text-[10px] font-bold text-text-primary">{internationalCareerStatsLine}</p>
                      <dl className="shrink-0 space-y-0.5">
                        {internationalCareerRows.map(([label, value]) => <div key={label} data-expanded-width className="flex items-baseline justify-between gap-3 border-b border-border/50 py-0.5">
                          <dt className="whitespace-nowrap font-space-mono text-[9px] uppercase text-text-secondary">{label}</dt>
                          <dd className="whitespace-nowrap font-space-mono text-[10px] font-bold text-text-primary">{value}</dd>
                        </div>)}
                      </dl>
                      </div>
                      {internationalDetailTab === "selection" && <span data-expanded-width className="invisible absolute whitespace-nowrap font-space-mono text-[10px]">{internationalCareerStatsLine}</span>}
                      {internationalDetailTab === "selection" && <InternationalSelectionDetails
                        player={detailedPlayer} career={internationalCareer} players={players} performance={selectionPerformance} date={currentDate}
                        onOpenPlayer={(id) => onOpenPlayer ? onOpenPlayer(id) : setLinkedPlayerId(id)} />}
                    </> : <FittedStatus text={internationalCareerStatus ?? "Selection Untracked"} />}
                  </section>}</ExpandableProfileTile>
                  <ExpandableProfileTile key={`career stage-${viewedPlayerId}`} className="min-w-0 w-full" label="career stage" fitExpandedContent fitExpandedHeight expandedHeight={420} expansionScale={1.4}>{(expanded) => <section data-expanded-height
                    className="relative flex h-full min-h-0 w-full flex-col overflow-hidden rounded border border-border bg-bg px-2 py-1.5">
                    <h4 className="border-b border-border pb-0.5 pr-5 font-space-mono text-[9px] font-bold uppercase text-text-primary">Career Stage</h4>
                    {expanded ? <>
                      <p className="shrink-0 py-1.5 font-barlow-condensed text-[22px] font-bold leading-tight text-accent">{careerStage ?? "Stage Untracked"}</p>
                      <div className="min-h-0 flex-1 overflow-y-auto border-t border-border pt-1">
                        <dl className="space-y-1">
                          {buildCareerSummaryRows().map(([label, value]) => <div key={label} data-expanded-width className="flex items-baseline justify-between gap-x-3 border-b border-border/50 py-0.5">
                            <dt className="whitespace-nowrap font-space-mono text-[9px] uppercase text-text-secondary">{label}</dt>
                            <dd className="whitespace-nowrap font-space-mono text-[10px] font-bold text-text-primary">{value}</dd>
                          </div>)}
                        </dl>
                        <p className="mt-2 font-space-mono text-[10px] leading-snug text-text-secondary">{careerAbilityComment(detailedPlayer)}</p>
                        <PlayerDevelopmentBreakdown player={detailedPlayer} />
                      </div>
                    </> : <FittedStatus text={careerStage ?? "Stage Untracked"} />}
                  </section>}</ExpandableProfileTile>
                  <ExpandableProfileTile key={`hall of fame-${viewedPlayerId}`} className="min-w-0 w-full" label="ipl status" expandedWidthMultiplier={1.6} expandedHeight={200} expansionScale={1.4}>{(expanded) => <section
                    className="relative flex h-full min-h-0 w-full flex-col overflow-hidden rounded border border-border bg-bg px-2 py-1.5">
                    <h4 className="border-b border-border pb-0.5 pr-5 font-space-mono text-[9px] font-bold uppercase text-text-primary">IPL Status {isHallOfFamer && <span className="ml-1 text-amber-500">· HOF Inducted</span>}</h4>
                    {expanded ? <>
                      <p className="shrink-0 py-1.5 font-barlow-condensed text-[22px] font-bold leading-tight text-accent">{hallOfFameStanding(preview ? 95 : hallOfFameEvaluation?.score ?? 0)}</p>
                      <div className="min-h-0 flex-1 overflow-y-auto border-t border-border pt-2">
                        <h5 className="mb-1 font-space-mono text-[9px] font-bold uppercase text-text-secondary">IPL Career</h5>
                        <dl className="grid grid-cols-2 gap-x-4 gap-y-0.5">
                          {[
                            ["Seasons", iplContractsBySeason.size.toLocaleString()],
                            ["Matches", (detailedPlayer.iplStats?.matches ?? 0).toLocaleString()],
                            ["Runs", (detailedPlayer.iplStats?.runs ?? 0).toLocaleString()],
                            ["Wickets", (detailedPlayer.iplStats?.wickets ?? 0).toLocaleString()],
                            ["IPL titles", (detailedPlayer.iplTitleSeasons?.length ?? 0).toLocaleString()],
                            ["IPL earnings", formatPrice(iplCareerEarnings)],
                          ].map(([label, value]) => <div key={label} className="flex items-baseline justify-between gap-2 border-b border-border/50 py-0.5">
                            <dt className="font-space-mono text-[9px] uppercase text-text-secondary">{label}</dt>
                            <dd className="whitespace-nowrap font-barlow-condensed text-[15px] font-bold text-text-primary">{value}</dd>
                          </div>)}
                        </dl>
                      </div>
                    </> : <FittedStatus text={hallOfFameStanding(preview ? 95 : hallOfFameEvaluation?.score ?? 0)} />}
                  </section>}</ExpandableProfileTile>
                  <ExpandableProfileTile key={`club legacy-${viewedPlayerId}`} className="min-w-0 w-full" label="club legacy" expandedWidthMultiplier={1.6} expandedHeightMultiplier={1.15}>{(expanded) => <section
                    className="relative h-full min-h-0 w-full overflow-hidden rounded border border-border bg-bg px-2 py-1.5">
                    <div className="flex items-center gap-1 border-b border-border pb-0.5 pr-5">
                      <h4 className="shrink-0 font-space-mono text-[9px] font-bold uppercase text-text-primary">Club Legacy</h4>
                      {clubLegacy && (expanded && legacyTeamIds.length > 1 ? (
                        <ClubLegacySelector teamIds={legacyTeamIds} selectedTeamId={clubLegacy.teamId} teams={teams}
                          onSelect={(teamId) => viewedPlayerId && setLegacySelection({ playerId: viewedPlayerId, teamId })} />
                      ) : <span title={teams[clubLegacy.teamId]?.name} className="ml-auto truncate font-space-mono text-[9px] font-bold text-text-secondary">{teams[clubLegacy.teamId]?.shortName ?? clubLegacy.teamId}</span>)}

                    </div>
                    {(() => {
                      if (!clubLegacy || !activePlayer) return <FittedStatus text="No Club Yet" />;
                      const current = activePlayer.currentTeamId === clubLegacy.teamId;
                      return <>
                        {expanded && <p className="mt-1 font-space-mono text-[9px] font-bold uppercase leading-none text-text-secondary">{current ? "Current club" : "Former club"}</p>}
                        <FittedStatus inline={expanded} text={clubLegacyStanding(
                          clubLegacy.points, clubLegacy.tier, activePlayer, clubLegacy.teamId, currentSeason, simulatedLeagueHistory, currentClubStats,
                        )} />
                      </>;
                    })()}
                  </section>}</ExpandableProfileTile>
                </div>
                {viewedPlayerId && (
                  <ExpandableProfileTile key={viewedPlayerId} label="recent injuries" className="min-h-[160px] flex-1" expandedWidthMultiplier={2} expandedHeight={340} expansionScale={1.4}>
                    {(expanded) => <RecentInjuriesTile playerId={viewedPlayerId} currentDate={currentDate} previewInjuries={preview?.injuries} expanded={expanded} />}
                  </ExpandableProfileTile>
                )}
              </div>
            )}

            {(isRetired || profileTab === "stats") && (
              <>
            {/* Current Season Stats */}
            {!isRetired && seasonStats && (
              <section className="self-start rounded border border-border bg-bg p-2.5">
                <div className="mb-1.5 flex min-h-[26px] items-center border-b border-border pb-1" style={{ paddingRight: 212 * infoLayout.scale + 8 }}>
                  <h4 className="font-space-mono text-[10px] font-bold uppercase text-text-primary">Current Season Stats ('{rosterSeason.slice(-2)})</h4>
                </div>

                <div className={`grid gap-1.5 ${seasonStats.bowlMatches > 0 ? "grid-cols-2" : "grid-cols-1"}`}>
                  {/* Batting Season Stats */}
                  <div className="space-y-1 rounded border border-border/80 bg-surface p-1.5">
                    <div className="font-anton text-[11px] uppercase text-accent border-b border-border/40 pb-1">Batting Figures</div>
                    <div className="grid grid-cols-7 gap-1.5 text-center">
                      <div>
                        <div className="font-space-mono text-[7px] font-bold uppercase text-text-secondary">Matches</div>
                        <div className="font-anton text-[14px] text-text-primary mt-0.5">{seasonStats.matches}</div>
                      </div>
                      <div>
                        <div className="font-space-mono text-[7px] font-bold uppercase text-text-secondary">Runs</div>
                        <div className="font-anton text-[14px] text-text-primary mt-0.5">{seasonStats.runs}</div>
                      </div>
                      <div>
                        <div className="font-space-mono text-[7px] font-bold uppercase text-text-secondary">SR</div>
                        <div className="font-anton text-[14px] text-text-primary mt-0.5">{seasonStats.batSR}</div>
                      </div>
                      <div>
                        <div className="font-space-mono text-[7px] font-bold uppercase text-text-secondary">Average</div>
                        <div className="font-anton text-[14px] text-text-primary mt-0.5">{seasonStats.batAvg}</div>
                      </div>
                      <div>
                        <div className="font-space-mono text-[7px] font-bold uppercase text-text-secondary">4s</div>
                        <div className="font-anton text-[14px] text-text-primary mt-0.5">{seasonStats.fours}</div>
                      </div>
                      <div>
                        <div className="font-space-mono text-[7px] font-bold uppercase text-text-secondary">6s</div>
                        <div className="font-anton text-[14px] text-text-primary mt-0.5">{seasonStats.sixes}</div>
                      </div>
                      <div>
                        <div className="font-space-mono text-[7px] font-bold uppercase text-text-secondary whitespace-nowrap">H. Score</div>
                        <div className="font-anton text-[14px] text-accent mt-0.5">{seasonStats.highScore}</div>
                      </div>
                    </div>
                  </div>

                  {/* Bowling Season Stats */}
                  {seasonStats.bowlMatches > 0 && <div className="space-y-1 rounded border border-border/80 bg-surface p-1.5">
                    <div className="font-anton text-[11px] uppercase text-accent border-b border-border/40 pb-1">Bowling Figures</div>
                    <div className="grid grid-cols-6 gap-1.5 text-center">
                      <div>
                        <div className="font-space-mono text-[7px] font-bold uppercase text-text-secondary">Matches</div>
                        <div className="font-anton text-[14px] text-text-primary mt-0.5">{seasonStats.bowlMatches}</div>
                      </div>
                      <div>
                        <div className="font-space-mono text-[7px] font-bold uppercase text-text-secondary">Wickets</div>
                        <div className="font-anton text-[14px] text-text-primary mt-0.5">{seasonStats.bowlWickets}</div>
                      </div>
                      <div>
                        <div className="font-space-mono text-[7px] font-bold uppercase text-text-secondary">Bowl Avg</div>
                        <div className="font-anton text-[14px] text-text-primary mt-0.5">{seasonStats.bowlAvg}</div>
                      </div>
                      <div>
                        <div className="font-space-mono text-[7px] font-bold uppercase text-text-secondary">Bowl SR</div>
                        <div className="font-anton text-[14px] text-text-primary mt-0.5">{seasonStats.bowlSR}</div>
                      </div>
                      <div>
                        <div className="font-space-mono text-[7px] font-bold uppercase text-text-secondary">3fers</div>
                        <div className="font-anton text-[14px] text-text-primary mt-0.5">{seasonStats.threeFers}</div>
                      </div>
                      <div>
                        <div className="font-space-mono text-[7px] font-bold uppercase text-text-secondary whitespace-nowrap">B. Figs</div>
                        <div className="font-anton text-[14px] text-accent mt-0.5">{seasonStats.bestFiguresStr}</div>
                      </div>
                    </div>
                  </div>}
                </div>
              </section>
            )}

            {/* All-Time IPL Stats */}
            <section className={`self-start rounded border border-border bg-bg p-2.5 ${isRetired ? "order-3" : ""}`}>
              <h4 className="mb-1.5 border-b border-border pb-1 font-space-mono text-[10px] font-bold uppercase text-text-primary">IPL All-Time Stats</h4>
              <div className="space-y-1.5">
                <div>
                  <div className="mb-1 font-space-mono text-[7px] font-bold uppercase tracking-wider text-accent">Batting</div>
                  <div className="grid grid-cols-[0.8fr_0.7fr_0.75fr_0.85fr_0.85fr_1fr_1fr_0.6fr_0.65fr_0.7fr_0.7fr_0.9fr] gap-1 lg:gap-1.5">
                    {[
                      ["Matches", detailedPlayer.iplStats?.matches ?? 0],
                      ["Innings", detailedPlayer.iplStats?.innings ?? 0],
                      ["Not Outs", detailedPlayer.iplStats?.notOuts ?? 0],
                      ["Runs", detailedPlayer.iplStats?.runs ?? 0],
                      ["Balls", detailedPlayer.iplStats?.ballsFaced ?? detailedPlayer.iplStats?.battingBalls ?? 0],
                      ["Average", (detailedPlayer.iplStats?.battingAverage ?? 0) > 0 ? formatStatValue(Number(detailedPlayer.iplStats?.battingAverage)) : "-"],
                      ["Bat SR", (detailedPlayer.iplStats?.strikeRate ?? 0) > 0 ? formatStatValue(Number(detailedPlayer.iplStats?.strikeRate)) : "-"],
                      ["50s", detailedPlayer.iplStats?.fifties ?? 0],
                      ["100s", detailedPlayer.iplStats?.hundreds ?? 0],
                      ["Fours", detailedPlayer.iplStats?.fours ?? 0],
                      ["Sixes", detailedPlayer.iplStats?.sixes ?? 0],
                      ["H. Score", detailedPlayer.iplStats?.highScore || "-"],
                    ].map(([label, value]) => (
                      <div key={label} className="flex min-w-0 flex-col rounded border border-border bg-surface px-1 py-1 text-center">
                        <div className="flex h-5 items-center justify-center whitespace-nowrap font-space-mono text-[7px] font-bold uppercase leading-none text-text-secondary">{label}</div>
                        <div className="mt-0.5 font-anton text-[14px] leading-tight text-text-primary">{value}</div>
                      </div>
                    ))}
                  </div>
                </div>

                {hasIplBowling && <div>
                  <div className="mb-1 font-space-mono text-[7px] font-bold uppercase tracking-wider text-accent">Bowling</div>
                  <div className="grid grid-cols-[0.72fr_0.7fr_1.15fr_0.82fr_0.9fr_0.9fr_1fr_0.8fr_0.8fr] gap-1 lg:gap-1.5">
                    {[
                      ["Innings", detailedPlayer.iplStats?.bowlingInnings ?? 0],
                      ["Overs", (() => {
                        const balls = detailedPlayer.iplStats?.bowlingBalls ?? 0;
                        if (balls === 0) return "-";
                        return `${Math.floor(balls / 6)}.${balls % 6}`;
                      })()],
                      ["Runs Conceded", (() => {
                        const balls = detailedPlayer.iplStats?.bowlingBalls ?? 0;
                        const runs = detailedPlayer.iplStats?.runsConceded ?? detailedPlayer.iplStats?.bowlingRunsConceded ?? 0;
                        return balls > 0 ? runs : "-";
                      })()],
                      ["Wickets", detailedPlayer.iplStats?.wickets ?? 0],
                      ["Average", (() => {
                        const wkts = detailedPlayer.iplStats?.wickets ?? 0;
                        const runs = detailedPlayer.iplStats?.runsConceded ?? detailedPlayer.iplStats?.bowlingRunsConceded ?? 0;
                        const avg = Number(detailedPlayer.iplStats?.bowlingAverage ?? 0);
                        if (wkts > 0) {
                          return formatStatValue(avg > 0 ? avg : runs / wkts);
                        }
                        return "-";
                      })()],
                      ["Economy", (() => {
                        const balls = detailedPlayer.iplStats?.bowlingBalls ?? 0;
                        const runs = detailedPlayer.iplStats?.runsConceded ?? detailedPlayer.iplStats?.bowlingRunsConceded ?? 0;
                        if (balls > 0) {
                          const eco = (detailedPlayer.iplStats?.economy ?? 0) > 0
                            ? Number(detailedPlayer.iplStats?.economy)
                            : (runs / (balls / 6));
                          return formatStatValue(eco);
                        }
                        return "-";
                      })()],
                      ["Best Figures", detailedPlayer.iplStats?.bestBowlingFigures && detailedPlayer.iplStats.bestBowlingFigures !== "0/0" ? detailedPlayer.iplStats.bestBowlingFigures : "-"],
                      ["4W Hauls", detailedPlayer.iplStats?.fourWickets ?? 0],
                      ["5W Hauls", detailedPlayer.iplStats?.fiveWickets ?? 0],
                    ].map(([label, value]) => (
                      <div key={label} className="flex min-w-0 flex-col rounded border border-border bg-surface px-1 py-1 text-center">
                        <div className="flex h-5 items-center justify-center whitespace-nowrap font-space-mono text-[7px] font-bold uppercase leading-none text-text-secondary">{label}</div>
                        <div className="mt-0.5 font-anton text-[14px] leading-tight text-text-primary">{value}</div>
                      </div>
                    ))}
                  </div>
                </div>}

                <div>
                  <div className="mb-1 font-space-mono text-[7px] font-bold uppercase tracking-wider text-accent">Fielding</div>
                  <div className={`grid gap-2 ${showIplStumpings ? "grid-cols-3" : "grid-cols-2"}`}>
                    {[
                      ["Catches", detailedPlayer.iplStats?.catches ?? 0],
                      ...(showIplStumpings ? [["Stumpings", detailedPlayer.iplStats?.stumpings ?? 0]] : []),
                      ["Run Outs", detailedPlayer.iplStats?.runOuts ?? 0],
                    ].map(([label, value]) => (
                      <div key={label} className="rounded border border-border bg-surface px-1 py-1 text-center">
                        <div className="font-space-mono text-[7px] font-bold uppercase leading-none text-text-secondary">{label}</div>
                        <div className="mt-0.5 font-anton text-[14px] leading-tight text-text-primary">{value}</div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </section>

            {/* Career T20 Stats */}
            <section className={`self-start rounded border border-border bg-bg p-2.5 ${isRetired ? "order-1" : ""}`}>
              <h4 className="mb-1.5 border-b border-border pb-1 font-space-mono text-[10px] font-bold uppercase text-text-primary">Career T20 Stats</h4>
              <div className={`grid gap-1.5 ${hasCareerT20Bowling ? "grid-cols-8" : "grid-cols-5"}`}>
                {[
                  ["Matches", careerT20Matches],
                  ["Bat Inns", careerT20Innings],
                  ["Runs", careerT20Runs],
                  ["Bat Avg", careerT20Average > 0 ? formatStatValue(careerT20Average) : "-"],
                  ["SR", careerT20StrikeRate > 0 ? formatStatValue(careerT20StrikeRate) : "-"],
                  ...(hasCareerT20Bowling ? [
                    ["Bowl Inns", careerT20BowlingMatches],
                    ["Wickets", careerT20Wickets],
                    ["Bowl Avg", careerT20BowlingAverage > 0 ? formatStatValue(careerT20BowlingAverage) : "-"],
                  ] : []),
                ].map(([label, value]) => (
                  <div key={label} className="rounded border border-border bg-surface px-1 py-1 text-center">
                    <div className="whitespace-nowrap font-space-mono text-[7px] font-bold uppercase leading-none text-text-secondary">{label}</div>
                    <div className="mt-0.5 font-anton text-[14px] leading-tight text-text-primary">{value}</div>
                  </div>
                ))}
              </div>
            </section>

            <section className={`self-start rounded border border-border bg-bg p-2.5 ${isRetired ? "order-2" : ""}`}>
              <h4 className="mb-1.5 border-b border-border pb-1 font-space-mono text-[10px] font-bold uppercase text-text-primary">International T20</h4>
              <div className={`grid gap-1.5 ${hasInternationalBowling ? "grid-cols-8" : "grid-cols-5"}`}>
                {[
                  ["Matches", effectiveInternationalStats?.matches ?? 0], ["Innings", effectiveInternationalStats?.innings ?? 0],
                  ["Runs", effectiveInternationalStats?.runs ?? 0], ["Highest", effectiveInternationalStats?.highestScore ?? 0],
                  ["Strike rate", effectiveInternationalStats?.balls ? formatStatValue(effectiveInternationalStats.runs * 100 / effectiveInternationalStats.balls) : "-"],
                  ...(hasInternationalBowling ? [
                    ["Wickets", effectiveInternationalStats?.wickets ?? 0],
                    ["Economy", effectiveInternationalStats?.bowlingBalls ? formatStatValue(effectiveInternationalStats.runsConceded * 6 / effectiveInternationalStats.bowlingBalls) : "-"],
                    ["Best", effectiveInternationalStats?.bowlingInnings && effectiveInternationalStats.bestBowlingWickets > 0 ? `${effectiveInternationalStats.bestBowlingWickets}/${effectiveInternationalStats.bestBowlingRuns}` : "-"],
                  ] : []),
                ].map(([label, value]) => <div key={label} className="rounded border border-border bg-surface px-1 py-1 text-center"><div className="font-space-mono text-[7px] uppercase text-text-secondary">{label}</div><div className="font-anton text-[14px] text-text-primary">{value}</div></div>)}
              </div>
            </section>

              </>
            )}
              </div>
            </div>
            {/* Team History */}
            <section className="h-full min-h-0 overflow-y-auto overscroll-contain rounded border border-border bg-bg p-3">
              <h4 className="mb-2 border-b border-border pb-1.5 font-space-mono text-[10px] font-bold uppercase text-text-primary">Team History</h4>
              <div className="grid grid-cols-[3rem_minmax(0,1fr)_auto_auto] gap-2 border-b border-border pb-1.5 font-space-mono text-[7px] font-bold uppercase text-text-secondary">
                <span>Season</span>
                <span>Team</span>
                <span className="text-right">Price</span>
                <span className="text-right">Method</span>
              </div>
              <div className="min-h-0">
                {teamHistoryTimeline.map((item) => {
                    if (item.kind === "trade") {
                      return (
                        <div key={item.id} className="grid min-h-7 place-items-center border-b border-border/60 bg-accent/10 px-2 py-1 text-center font-space-mono text-[7px] font-bold uppercase leading-tight text-text-primary">
                          <p>
                            <span className="underline decoration-dotted underline-offset-2">{detailedPlayer.name}</span>
                            {" was traded from "}{teams[item.fromTeamId]?.shortName ?? item.fromTeamId}
                            {" to "}{teams[item.toTeamId]?.shortName ?? item.toTeamId}
                            {item.exchangeIds.length > 0 && " in exchange for "}
                            {item.exchangeIds.map((id, index) => (
                              <React.Fragment key={id}>
                                {index > 0 && " + "}
                                <span className="underline decoration-dotted underline-offset-2">{players[id]?.name ?? id}</span>
                              </React.Fragment>
                            ))}
                          </p>
                        </div>
                      );
                    }
                    const { entry } = item;
                    const iplStats = teamHistoryIplStats.get(entry.season);
                    const replacementNote = getInjuryReplacementHistoryNote(entry, detailedPlayer.id, injuryReplacementRecords, players, retiredPlayerSnapshots);
                    return (
                    <div
                      key={`${entry.season}-${entry.teamId}`}
                      className="grid min-h-7 grid-cols-[3rem_minmax(0,1fr)_auto_auto] items-center gap-x-2 gap-y-0.5 border-b border-border/60 py-0.5 text-[9px]"
                    >
                      <span className="font-space-mono text-text-secondary">{entry.season}</span>
                      <span className="min-w-0 font-semibold text-text-primary">
                        <span className="block truncate">{teams[entry.teamId]?.name ?? LEAGUE_HISTORY_TEAMS[entry.teamId]?.name ?? entry.teamId}</span>
                        {iplStats && (
                          <span className="mt-0.5 block whitespace-nowrap font-space-mono text-[7px] font-bold text-accent">
                            {iplStats.matches} Mts&nbsp;&nbsp;&nbsp;{iplStats.runs} Rs&nbsp;&nbsp;&nbsp;{iplStats.wickets} Ws
                          </span>
                        )}
                      </span>
                      <span className="text-right font-space-mono text-text-primary">{entry.price > 0 ? formatPrice(entry.price) : "—"}</span>
                      <span className="text-right font-space-mono text-[8px] font-bold uppercase text-text-secondary">
                        {entry.isRtm && !replacementNote ? "RTM" : "Signed"}
                      </span>
                      {replacementNote && <p className="col-span-full pb-0.5 font-space-mono text-[7px] font-bold uppercase leading-tight text-text-primary">{replacementNote}</p>}
                    </div>
                    );
                  })}
                {teamHistoryTimeline.length === 0 && (
                  <p className="py-5 text-center text-xs text-text-secondary">No team history recorded.</p>
                )}
              </div>
            </section>
          </div>
        </div>

        {isEditing && editorEnabled && activePlayer && (
          <PlayerEditorModal player={activePlayer} onClose={() => setIsEditing(false)} />
        )}
        {portraitPlayerId && activePlayer?.id === portraitPlayerId && !preview && (
          <PlayerPortraitDialog player={activePlayer} onClose={() => setPortraitPlayerId(null)} />
        )}
      </div>
      {relationshipTooltip && createPortal(
        <div
          role="tooltip"
          className="pointer-events-none fixed z-[200] max-w-[320px] whitespace-pre-line rounded border border-accent/50 bg-surface px-3 py-2 font-space-mono text-[10px] leading-snug text-text-primary shadow-xl"
          style={{ left: relationshipTooltip.left, top: relationshipTooltip.top, transform: relationshipTooltip.below ? undefined : "translateY(-100%)" }}
        >
          {relationshipTooltip.text}
        </div>,
        document.body
      )}
    </div>
  );
}
