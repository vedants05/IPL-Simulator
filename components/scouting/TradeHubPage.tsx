"use client";
import { formatDisplayDate, formatLongDisplayDate } from "@/lib/logic/displayDate";

import { Fragment, useEffect, useMemo, useState, type ReactNode } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import ExpandableProfileTile from "@/components/player/ExpandableProfileTile";
import { PlayerMinipreviewIcon, usePlayerMinipreview, type MinipreviewFixture } from "@/components/player/PlayerMinipreview";
import type { InternationalCareerState } from "@/lib/logic/international";
import type { TeamLeadershipContinuity } from "@/lib/logic/captaincy";
import type { AuctionType, Player, Team, TradeRecord } from "@/lib/types";
import { calculateTeamTradeValue, calculateTradePackageValue, requestedTradeValue, getRequestedTradePremium, getTeamTradeWillingness, getTradeOverseasLimit, getTradeSalaryBand, getTradeSalaryOptions, getTradeWindowDates, isTradeBalanced, isTradeWindowOpen, getMiniTradeOverdraftLakhs } from "@/lib/logic/tradeEngine";
import { getPlayerSeasonHistory } from "@/lib/logic/playerHistory";
import { addDaysToDateKey } from "@/lib/logic/careerCalendar";
import TradeHubGuidedTour from "./TradeHubGuidedTour";
import TradeBlockPlayerCard from "./TradeBlockPlayerCard";
import { getTradeablePlayers } from "@/lib/logic/tradeAvailability";
import { INITIAL_ACTIVE_SEASON, useGameStore } from "@/lib/store/gameStore";
import { getClubLegendTradeLocks } from "@/lib/data/clubFigures";
import { mergeDeveloperActivity } from "@/lib/logic/developerActivity";

interface TradeHubPageProps {
  currentDate: string;
  currentSeason: number;
  finalDate?: string;
  previousFinalDate?: string;
  auctionType: AuctionType;
  userTeamId: string;
  players: Record<string, Player>;
  teams: Record<string, Team>;
  fixtures: MinipreviewFixture[];
  internationalCareer: InternationalCareerState | null;
  leadershipByTeam: Record<string, TeamLeadershipContinuity>;
  onOpenPlayer: (id: string) => void;
  tradeRecords: TradeRecord[];
  tradeHistoryPlayers: Record<string, Player>;
  negotiationCooldowns: Record<string, string>;
  injuredPlayerIds: string[];
  seasonStats: Record<number, Record<string, unknown>>;
  currentSeasonStats: Record<string, { matches?: number; runs?: number; balls?: number; wickets?: number; runsConceded?: number; oversBowled?: number }>;
  onSetNegotiationCooldown: (teamId: string, recoversOn: string | null) => void;
  onExecuteTrade: (input: {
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
  }) => boolean;
}

const money = (lakhs: number) => `₹${(lakhs / 100).toFixed(2)} Cr`;
const tradeDate = (value: string) => formatLongDisplayDate(new Date(`${value.slice(0, 10)}T00:00:00`)) || formatDisplayDate(value);
const tradePlayerDetails = (player: Player) => {
  const ratings = player.role === "All-Rounder"
    ? (player.currentBowling > player.currentBatting
      ? `${player.currentBowling} BOWL/${player.currentBatting} BAT`
      : `${player.currentBatting} BAT/${player.currentBowling} BOWL`)
    : player.role === "Pace Bowler" || player.role === "Spin Bowler"
      ? `${player.currentBowling} BOWL`
      : `${player.currentBatting} BAT`;
  return `${player.name} (${player.age}yo ${ratings})`;
};
const displayPlayerName = (name: string) => {
  const spaced = name.replace(/[-_]+/g, " ").replace(/\s+/g, " ").trim();
  return spaced === spaced.toLocaleLowerCase("en-GB")
    ? spaced.replace(/\b\w/g, (letter) => letter.toUpperCase())
    : spaced;
};

function TradeActionCard({ children, onClick, className, label }: { children: ReactNode; onClick: () => void; className: string; label: string }) {
  return <div className={`relative isolate ${className}`}>
    <button type="button" onClick={onClick} aria-label={label} className="absolute inset-0 z-0 rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent" />
    <div className="pointer-events-none contents [&>*]:relative [&>*]:z-[1]">{children}</div>
  </div>;
}

export default function TradeHubPage({
  currentDate,
  currentSeason,
  finalDate,
  previousFinalDate,
  auctionType,
  userTeamId,
  players,
  teams,
  fixtures,
  internationalCareer,
  leadershipByTeam,
  onOpenPlayer,
  tradeRecords,
  tradeHistoryPlayers,
  negotiationCooldowns,
  injuredPlayerIds,
  seasonStats,
  currentSeasonStats,
  onSetNegotiationCooldown,
  onExecuteTrade,
}: TradeHubPageProps) {
  const minipreview = usePlayerMinipreview({ players, teams, fixtures, internationalCareer, season: currentSeason, leadershipByTeam, onOpenPlayer, zIndex: 160 });
  const playerName = (player: Player, text: ReactNode = player.name, onOpen = minipreview.openPlayerProfile) => (
    <span className="inline-flex max-w-full min-w-0 items-center gap-1 align-middle">
      <PlayerMinipreviewIcon player={player} matchTextSize onPreview={minipreview.openPreview} onLeave={minipreview.closePreview} onOpenPlayer={onOpen} />
      <span className="min-w-0">{text}</span>
    </span>
  );
  const playerNames = (ids: string[], detailed = false) => ids.length ? ids.map((id, index) => (
    <Fragment key={id}>{index > 0 && " + "}{players[id] ? playerName(players[id], detailed ? tradePlayerDetails(players[id]) : players[id].name) : id}</Fragment>
  )) : "—";
  const clubTradeLabels = useGameStore((state) => state.clubTradeLabels[userTeamId]);
  const setClubTradeLabel = useGameStore((state) => state.setClubTradeLabel);
  const figureOverrides = useGameStore((state) => state.clubFigureTierOverrides);
  const figureProgression = useGameStore((state) => state.clubFigureProgression);
  const legendIds = useMemo(() => new Set(Object.values(teams).flatMap(team =>
    getClubLegendTradeLocks(team, players, figureOverrides, figureProgression))),
  [teams, players, figureOverrides, figureProgression]);
  const [clubPicker, setClubPicker] = useState<"untradeable" | "trade_block" | null>(null);
  const [clubPickerSearch, setClubPickerSearch] = useState("");
  const [clubPickerPage, setClubPickerPage] = useState(0);
  const [tradeBlockIndex, setTradeBlockIndex] = useState(0);
  const [recommendedPage, setRecommendedPage] = useState(0);
  const [tradeHistoryYear, setTradeHistoryYear] = useState<number | null>(null);
  const [recipientTeamId, setRecipientTeamId] = useState("");
  const [offeredIds, setOfferedIds] = useState<string[]>([]);
  const [requestedIds, setRequestedIds] = useState<string[]>([]);
  const [salaryInputs, setSalaryInputs] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<string | null>(null);
  const [counterOffer, setCounterOffer] = useState<string | null>(null);
  const [counterOptions, setCounterOptions] = useState<string[][]>([]);
  const [counterIndex, setCounterIndex] = useState(0);
  const [leagueOffers, setLeagueOffers] = useState<Array<{ teamId: string; playerIds: string[]; surplus: number; score: number }> | null>(null);
  useEffect(() => {
    setLeagueOffers(null);
  }, [offeredIds, currentDate, tradeRecords, players, teams, negotiationCooldowns]);
  const [contractNegotiationOpen, setContractNegotiationOpen] = useState(false);
  const [hubView, setHubView] = useState<"hub" | "builder">("hub");
  const [showGuide, setShowGuide] = useState(false);
  const injuredIds = useMemo(() => new Set(injuredPlayerIds), [injuredPlayerIds]);
  const [patienceByTeam, setPatienceByTeam] = useState<Record<string, number>>({});

  useEffect(() => {
    const openPageGuide = (event: Event) => {
      const customEvent = event as CustomEvent<{ page?: string }>;
      if (customEvent.detail?.page === "trade-hub") {
        setHubView("builder");
        setShowGuide(true);
      }
    };
    window.addEventListener("open-page-guide", openPageGuide);
    return () => window.removeEventListener("open-page-guide", openPageGuide);
  }, []);

  const open = isTradeWindowOpen(currentDate, finalDate, currentSeason);
  const tradeWindow = finalDate ? getTradeWindowDates(finalDate, currentSeason) : undefined;
  const beforeTradeWindow = Boolean(tradeWindow && currentDate < tradeWindow.startsOn);
  const userTeam = teams[userTeamId];
  const recipientTeam = recipientTeamId ? teams[recipientTeamId] : undefined;
  const cooldownEndsOn = recipientTeamId ? negotiationCooldowns[recipientTeamId] : undefined;
  const negotiationCoolingDown = Boolean(cooldownEndsOn && currentDate < cooldownEndsOn);
  const patience = recipientTeamId
    ? (negotiationCoolingDown ? 0 : patienceByTeam[recipientTeamId] ?? 4)
    : 4;

  useEffect(() => {
    Object.entries(negotiationCooldowns).forEach(([teamId, recoversOn]) => {
      if (currentDate >= recoversOn) onSetNegotiationCooldown(teamId, null);
    });
  }, [currentDate, negotiationCooldowns, onSetNegotiationCooldown]);

  const setTeamPatience = (value: number) => {
    if (!recipientTeamId) return;
    setPatienceByTeam((current) => ({ ...current, [recipientTeamId]: value }));
  };
  const setPatience = setTeamPatience;
  const currentWindowTradeRecords = useMemo(() => tradeRecords.filter((record) => (
    record.season === currentSeason
    && record.source !== "opening"
    && record.date <= currentDate
    && isTradeWindowOpen(record.date, finalDate, currentSeason)
  )), [currentDate, currentSeason, finalDate, tradeRecords]);
  const showPreviousWindow = Boolean(previousFinalDate && (!tradeWindow || currentDate < tradeWindow.startsOn));
  const displayedWindowSeason = showPreviousWindow ? currentSeason - 1 : currentSeason;
  const displayedWindowTrades = showPreviousWindow ? tradeRecords.filter((record) =>
    record.season === displayedWindowSeason && record.source !== "opening" && record.date <= currentDate
    && isTradeWindowOpen(record.date, previousFinalDate, displayedWindowSeason)
  ) : currentWindowTradeRecords;
  const tradedIds = useMemo(() => new Set(
    currentWindowTradeRecords
      .filter((record) => record.source !== "opening")
      .flatMap((record) => [...record.outgoingPlayerIds, ...record.incomingPlayerIds]),
  ), [currentWindowTradeRecords]);
  const tradeablePlayers = useMemo(() => getTradeablePlayers({
    players, teams, season: currentSeason, excludedIds: new Set([...Array.from(tradedIds), ...Array.from(injuredIds), ...Array.from(legendIds)]), seasonStats,
  }), [players, teams, currentSeason, tradedIds, injuredIds, legendIds, seasonStats]);
  const externalTradeablePlayers = useMemo(() => getTradeablePlayers({
    players, teams, season: currentSeason, excludedIds: new Set([...Array.from(tradedIds), ...Array.from(injuredIds), ...Array.from(legendIds), ...(userTeam?.squad ?? [])]), seasonStats,
  }).filter((entry) => entry.teamId !== userTeamId), [players, teams, currentSeason, tradedIds, injuredIds, legendIds, seasonStats, userTeam, userTeamId]);
  const nearestTradeablePlayers = useMemo(() => externalTradeablePlayers.length ? [] : getTradeablePlayers({
    players, teams, season: currentSeason, excludedIds: new Set([...Array.from(tradedIds), ...Array.from(injuredIds), ...Array.from(legendIds), ...(userTeam?.squad ?? [])]), nearest: true, seasonStats,
  }).filter((entry) => entry.teamId !== userTeamId), [externalTradeablePlayers, players, teams, currentSeason, tradedIds, injuredIds, legendIds, seasonStats, userTeam, userTeamId]);
  const showingTradeWatchlist = externalTradeablePlayers.length === 0;
  const displayedTradeablePlayers = userTeam?.captainReview?.replace && !showingTradeWatchlist
    ? [...externalTradeablePlayers].sort((a, b) => Number(b.motive === "captaincy") - Number(a.motive === "captaincy"))
    : showingTradeWatchlist ? nearestTradeablePlayers : externalTradeablePlayers;
  const clubListedIds = useMemo(() => new Set(tradeablePlayers.filter((entry) => entry.kind === "club").map((entry) => entry.playerId)), [tradeablePlayers]);
  const selectableUserPlayers = (userTeam?.squad ?? [])
    .map((id) => players[id])
    .filter((player): player is Player => Boolean(player) && !tradedIds.has(player.id) && !legendIds.has(player.id))
    .sort((a, b) => Math.max(b.currentBatting, b.currentBowling) - Math.max(a.currentBatting, a.currentBowling));
  const selectableRecipientPlayers = (recipientTeam?.squad ?? [])
    .map((id) => players[id])
    .filter((player): player is Player => Boolean(player) && !tradedIds.has(player.id) && !legendIds.has(player.id))
    .sort((a, b) => Math.max(b.currentBatting, b.currentBowling) - Math.max(a.currentBatting, a.currentBowling));

  const selectedPlayers = (ids: string[]) => ids.map((id) => players[id]).filter((p): p is Player => Boolean(p));
  const contractSalary = (id: string) => getPlayerSeasonHistory(players[id]?.iplHistory, String(currentSeason))?.price ?? players[id]?.basePrice ?? 0;
  const overseasCountAfter = (team: Team | undefined, outgoing: string[], incoming: string[]) => {
    if (!team) return 0;
    return team.squad.filter((id) => !outgoing.includes(id)).filter((id) => players[id]?.nationality !== "Indian").length
      + incoming.filter((id) => players[id]?.nationality !== "Indian").length;
  };
  const requirements = (team: Team | undefined, outgoing: string[], incoming: string[], salaryDelta: number) => {
    if (!team) return [] as string[];
    const overseas = overseasCountAfter(team, outgoing, incoming);
    const overseasLimit = getTradeOverseasLimit(team, players);
    const purse = team.remainingPurse + salaryDelta;
    return [
      `${overseas}/${overseasLimit} overseas players after trade ${overseas <= overseasLimit ? "✓" : "✕"}`,
      auctionType === "mini" ? `₹${(purse / 100).toFixed(2)} Cr projected purse · ₹5 Cr trade allowance ${purse >= -getMiniTradeOverdraftLakhs() ? "✓" : "✕"}` : "Mega auction: purse limit is not applied before fixed retentions ✓",
      `${incoming.length <= 3 && outgoing.length <= 3 ? "1–3 players per side ✓" : "Maximum three players per side ✕"}`,
      "Each player can be traded once this window ✓",
    ];
  };
  const offeredSalary = offeredIds.reduce((sum, id) => sum + contractSalary(id), 0);
  const requestedSalary = requestedIds.reduce((sum, id) => sum + Number(salaryInputs[id] ?? getTradeSalaryBand(players[id], currentSeason).demand), 0);
  const requestedCurrentSalary = requestedIds.reduce((sum, id) => sum + contractSalary(id), 0);
  const yourRequirements = requirements(userTeam, offeredIds, requestedIds, offeredSalary - requestedSalary);
  const targetRequirements = requirements(recipientTeam, requestedIds, offeredIds, requestedCurrentSalary - offeredSalary);

  const toggle = (id: string, selected: string[], setSelected: (value: string[]) => void) => {
    setLeagueOffers(null);
    if (selected.includes(id)) setSelected(selected.filter((value) => value !== id));
    else if (selected.length < 3) setSelected([...selected, id]);
  };

  const findLeagueTrades = () => {
    if (!open || !userTeam || offeredIds.length === 0) return;
    const offered = selectedPlayers(offeredIds);
    if (offered.length !== offeredIds.length) return;
    const offers: Array<{ teamId: string; playerIds: string[]; surplus: number; score: number }> = [];
    const remainingSquad = userTeam.squad.filter((id) => !offeredIds.includes(id)).map((id) => players[id]).filter((player): player is Player => Boolean(player));
    const willingnessRank = { available: 0, open: 1, reluctant: 2, "highly-reluctant": 3 } as const;
    for (const team of Object.values(teams)) {
      if (team.id === userTeamId || (negotiationCooldowns[team.id] && currentDate < negotiationCooldowns[team.id])) continue;
      const pool = team.squad.map((id) => players[id]).filter((player): player is Player => Boolean(player) && !tradedIds.has(player.id));
      const values = new Map([...pool, ...offered].map((player) => [player.id, calculateTeamTradeValue({
        player, team, players, season: currentSeason, auctionType, currentInjured: injuredIds.has(player.id),
      })]));
      const willingnessById = new Map(pool.map((player) => [player.id, getTeamTradeWillingness({
        player, team, players, season: currentSeason, currentInjured: injuredIds.has(player.id),
      })]));
      const value = (group: Player[]) => calculateTradePackageValue(group.map((player) => values.get(player.id) ?? 0));
      const offeredValue = value(offered);
      const consider = (group: Player[]) => {
        const ids = group.map((player) => player.id);
        const willingness = group.reduce((highest, player) => {
          const current = willingnessById.get(player.id) ?? "available";
          return willingnessRank[current] > willingnessRank[highest] ? current : highest;
        }, "available" as keyof typeof willingnessRank);
        const requestedValue = calculateTradePackageValue(group.map((player) => requestedTradeValue(values.get(player.id) ?? 0, player.id, clubListedIds)));
        if (!isTradeBalanced({ offeredValue, requestedValue, requestedWillingness: willingness, requestedPremium: getRequestedTradePremium(group) })) return;
        if (overseasCountAfter(userTeam, offeredIds, ids) > getTradeOverseasLimit(userTeam, players)
          || overseasCountAfter(team, ids, offeredIds) > getTradeOverseasLimit(team, players)) return;
        const outgoingSalary = offeredIds.reduce((sum, id) => sum + contractSalary(id), 0);
        const requestedSalary = group.reduce((sum, player) => sum + getTradeSalaryBand(player, currentSeason).demand, 0);
        const targetSalary = ids.reduce((sum, id) => sum + contractSalary(id), 0);
        if (auctionType === "mini" && (userTeam.remainingPurse + outgoingSalary - requestedSalary < -getMiniTradeOverdraftLakhs()
          || team.remainingPurse + targetSalary - outgoingSalary < -getMiniTradeOverdraftLakhs())) return;
        const validation = onExecuteTrade({
          proposerTeamId: userTeamId, recipientTeamId: team.id, offeredPlayerIds: offeredIds,
          requestedPlayerIds: ids, salaries: Object.fromEntries(group.map((player) => [player.id, getTradeSalaryBand(player, currentSeason).demand])),
          date: currentDate, finalDate, auctionType, explanation: "Trade Hub validation", validateOnly: true,
        });
        if (validation) {
          const rankedPlayers = [...group].sort((a, b) => Math.max(b.currentBatting, b.currentBowling) - Math.max(a.currentBatting, a.currentBowling));
          const weights = [1, 0.35, 0.2];
          const quality = rankedPlayers.reduce((sum, player, index) => sum + Math.max(player.currentBatting, player.currentBowling) * weights[index], 0);
          const need = rankedPlayers.reduce((sum, player, index) => {
            const depth = remainingSquad.filter((squadPlayer) => squadPlayer.role === player.role).length
              + rankedPlayers.slice(0, index).filter((earlier) => earlier.role === player.role).length;
            return sum + Math.max(0, 5 - depth) * 4 * weights[index];
          }, 0);
          offers.push({ teamId: team.id, playerIds: ids, surplus: offeredValue - requestedValue, score: quality * 0.8 + need * 0.2 });
        }
      };
      for (let i = 0; i < pool.length; i += 1) {
        consider([pool[i]]);
        for (let j = i + 1; j < pool.length; j += 1) {
          consider([pool[i], pool[j]]);
          for (let k = j + 1; k < pool.length; k += 1) consider([pool[i], pool[j], pool[k]]);
        }
      }
    }
    const bestOffers = offers.sort((a, b) => b.score - a.score || a.surplus - b.surplus || a.teamId.localeCompare(b.teamId)).slice(0, 30);
    bestOffers.sort((a, b) => a.teamId.localeCompare(b.teamId) || b.score - a.score);
    setMessage(null);
    setLeagueOffers(bestOffers);
  };

  const submit = () => {
    if (!recipientTeam || offeredIds.length === 0 || requestedIds.length === 0) {
      setMessage("Choose a team and between one and three players on each side.");
      return;
    }
    const failedRequirements = [...yourRequirements, ...targetRequirements].filter((item) => item.includes("✕"));
    if (failedRequirements.length > 0) {
      setMessage(`Trade cannot be submitted: ${failedRequirements.join("; ")}`);
      return;
    }
    if (negotiationCoolingDown) { setMessage(`This club will not reopen negotiations until ${formatDisplayDate(cooldownEndsOn)}.`); return; }
    if (patience <= 0) { setMessage("Negotiation has broken down for now."); return; }
    const demandedSalaries = Object.fromEntries(requestedIds.map((id) => [id, getTradeSalaryBand(players[id], currentSeason).demand]));
    const salaries = Object.fromEntries(requestedIds.map((id) => [id, Number(salaryInputs[id] ?? demandedSalaries[id])]));
    const successful = onExecuteTrade({
      proposerTeamId: userTeamId,
      recipientTeamId: recipientTeam.id,
      offeredPlayerIds: offeredIds,
      requestedPlayerIds: requestedIds,
      salaries,
      date: currentDate,
      finalDate,
      auctionType,
      explanation: `User proposal: ${recipientTeam.shortName} squad adjustment`,
      validateOnly: true,
    });
    if (successful) {
      const requiresNegotiation = auctionType === "mini" && requestedIds.some((id) => demandedSalaries[id] !== contractSalary(id));
      if (requiresNegotiation) {
        setSalaryInputs(Object.fromEntries(requestedIds.map((id) => [id, String(demandedSalaries[id])])));
        setContractNegotiationOpen(true);
        setMessage("The club accepted the player trade. Complete the incoming player contract negotiation to finalise it.");
        return;
      }
      const completed = onExecuteTrade({
        proposerTeamId: userTeamId, recipientTeamId: recipientTeam.id, offeredPlayerIds: offeredIds, requestedPlayerIds: requestedIds,
        salaries: demandedSalaries, date: currentDate, finalDate, auctionType,
        explanation: `User proposal: ${recipientTeam.shortName} squad adjustment`,
      });
      if (completed) {
        setMessage("Trade completed and recorded."); setTeamPatience(4); setCounterOptions([]); setOfferedIds([]); setRequestedIds([]); setSalaryInputs({});
      }
      return;
    }
    if (!successful) {
      const requested = selectedPlayers(requestedIds);
      const offeredValue = calculateTradePackageValue(selectedPlayers(offeredIds).map((player) => calculateTeamTradeValue({ player, team: recipientTeam, players, season: currentSeason, auctionType, currentInjured: injuredIds.has(player.id) })));
      const requestedValue = calculateTradePackageValue(requested.map((player) => requestedTradeValue(calculateTeamTradeValue({ player, team: recipientTeam, players, season: currentSeason, auctionType, currentInjured: injuredIds.has(player.id) }), player.id, clubListedIds)));
      const rank = { available: 0, open: 1, reluctant: 2, "highly-reluctant": 3 } as const;
      const willingness = requested.reduce((best, player) => { const current = getTeamTradeWillingness({ player, team: recipientTeam, players, season: currentSeason, currentInjured: injuredIds.has(player.id) }); return rank[current] > rank[best] ? current : best; }, "available" as keyof typeof rank);
      const valuationFailed = !isTradeBalanced({ offeredValue, requestedValue, requestedWillingness: willingness, requestedPremium: getRequestedTradePremium(requested) });
      useGameStore.setState(state => ({ developerActivity: mergeDeveloperActivity(state.developerActivity, [{ id: `trade-rejected:${currentDate}:${recipientTeam.id}:${offeredIds.join("-")}:${requestedIds.join("-")}:${patience}`, date: currentDate, season: currentSeason, category: "trade", title: `${recipientTeam.shortName} trade proposal rejected`, detail: `Offered ${selectedPlayers(offeredIds).map(p => p.name).join(", ")} for ${requested.map(p => p.name).join(", ")}. ${valuationFailed ? `Offered value ${offeredValue}; requested value ${requestedValue}, with ${willingness} willingness and any reputation premium applied.` : "The trade failed another game requirement; the validator did not record a more specific cause."}` }]) }));
      const next = patience - 1;
      setTeamPatience(next);
      if (next > 0) {
        const offeredRating = selectedPlayers(offeredIds).reduce((sum, p) => sum + Math.max(p.currentBatting, p.currentBowling), 0);
        const options = selectableRecipientPlayers.filter((p) => {
          if (requestedIds.includes(p.id)) return false;
          const offeredValue = calculateTradePackageValue(selectedPlayers(offeredIds).map((player) => calculateTeamTradeValue({ player, team: userTeam, players, season: currentSeason, auctionType })));
          const requestedValue = requestedTradeValue(calculateTeamTradeValue({ player: p, team: recipientTeam, players, season: currentSeason, auctionType }), p.id, clubListedIds);
          const reverseOffered = calculateTeamTradeValue({ player: p, team: userTeam, players, season: currentSeason, auctionType });
          const reverseRequested = calculateTradePackageValue(selectedPlayers(offeredIds).map((player) => calculateTeamTradeValue({ player, team: recipientTeam, players, season: currentSeason, auctionType })));
          const candidateSalary = getTradeSalaryBand(p, currentSeason).demand;
          const userOverseas = overseasCountAfter(userTeam, offeredIds, [p.id]);
          const targetOverseas = overseasCountAfter(recipientTeam, [p.id], offeredIds);
          const userPurseAfter = userTeam.remainingPurse + selectedPlayers(offeredIds).reduce((sum, player) => sum + (player.basePrice ?? 0), 0) - candidateSalary;
          const targetPurseAfter = recipientTeam.remainingPurse + candidateSalary - selectedPlayers(offeredIds).reduce((sum, player) => sum + (player.basePrice ?? 0), 0);
          return isTradeBalanced({ offeredValue, requestedValue, requestedWillingness: getTeamTradeWillingness({ player: p, team: recipientTeam, players, season: currentSeason }), requestedPremium: getRequestedTradePremium([p]) })
            && isTradeBalanced({ offeredValue: reverseOffered, requestedValue: reverseRequested, requestedWillingness: "open" })
            && userOverseas <= getTradeOverseasLimit(userTeam, players) && targetOverseas <= getTradeOverseasLimit(recipientTeam, players)
            && (auctionType === "mega" || (userPurseAfter >= -getMiniTradeOverdraftLakhs() && targetPurseAfter >= -getMiniTradeOverdraftLakhs()));
        }).sort((a, b) => Math.abs(Math.max(a.currentBatting, a.currentBowling) - offeredRating) - Math.abs(Math.max(b.currentBatting, b.currentBowling) - offeredRating)).slice(0, 5).map((p) => [p.id]);
        setCounterOptions(options);
        setCounterIndex(0);
        if (options.length > 0) {
          const counter = options[0].map((id) => players[id] ? displayPlayerName(players[id].name) : id).join(" + ");
          setCounterOffer(`Club counteroffer: ${counter}. This player exchange is within the club's acceptable valuation range.`);
          setMessage(`Your offer was rejected. A valid counteroffer is available (${next} patience remaining).`);
        } else {
          setCounterOffer(null);
          setMessage(`Your offer was rejected and the club found no legal counteroffer using the current players (${next} patience remaining).`);
        }
      } else {
        setCounterOffer(null);
        const recoversOn = addDaysToDateKey(currentDate, 7);
        onSetNegotiationCooldown(recipientTeam.id, recoversOn);
        setMessage(`Negotiation broke down after repeated rejected offers. The club will talk again on ${formatDisplayDate(recoversOn)}.`);
      }
    } else {
      setMessage("Trade completed and recorded.");
      setTeamPatience(4);
      setCounterOptions([]);
    }
    if (successful) {
      setOfferedIds([]);
      setRequestedIds([]);
      setSalaryInputs({});
    }
  };

  const balanceTrade = () => {
    if (!recipientTeam) { setMessage("Choose a team first."); return; }
    const legal = (outgoing: string[], incoming: string[]) => {
      const outSalary = outgoing.reduce((s, id) => s + contractSalary(id), 0);
      const inSalary = incoming.reduce((s, id) => s + (getTradeSalaryBand(players[id], currentSeason).demand), 0);
      const recipientOutgoingSalary = incoming.reduce((s, id) => s + contractSalary(id), 0);
      return overseasCountAfter(userTeam, outgoing, incoming) <= getTradeOverseasLimit(userTeam, players)
        && overseasCountAfter(recipientTeam, incoming, outgoing) <= getTradeOverseasLimit(recipientTeam, players)
        && (auctionType === "mega" || (userTeam.remainingPurse + outSalary - inSalary >= -getMiniTradeOverdraftLakhs() && recipientTeam.remainingPurse + recipientOutgoingSalary - outSalary >= -getMiniTradeOverdraftLakhs()));
    };
    const ranks = { available: 0, open: 1, reluctant: 2, "highly-reluctant": 3 } as const;
    const strongestWillingness = (group: Player[]) => group.reduce((best, p) => {
      const current = getTeamTradeWillingness({ player: p, team: recipientTeam, players, season: currentSeason, currentInjured: injuredIds.has(p.id) });
      return ranks[current] > ranks[best] ? current : best;
    }, "available" as keyof typeof ranks);
    const aiValue = (group: Player[]) => calculateTradePackageValue(group.map((p) => calculateTeamTradeValue({ player: p, team: recipientTeam, players, season: currentSeason, auctionType, currentInjured: injuredIds.has(p.id) })));
    const aiRequestedValue = (group: Player[]) => calculateTradePackageValue(group.map((p) => requestedTradeValue(calculateTeamTradeValue({ player: p, team: recipientTeam, players, season: currentSeason, auctionType, currentInjured: injuredIds.has(p.id) }), p.id, clubListedIds)));
    const packages = (pool: Player[]) => {
      const result = pool.map((p) => [p]);
      for (let i = 0; i < pool.length; i += 1) for (let j = i + 1; j < pool.length; j += 1) result.push([pool[i], pool[j]]);
      for (let i = 0; i < pool.length; i += 1) for (let j = i + 1; j < pool.length; j += 1) for (let k = j + 1; k < pool.length; k += 1) result.push([pool[i], pool[j], pool[k]]);
      return result;
    };
    const passesFinalValidator = (offered: Player[], requested: Player[]) => onExecuteTrade({
      proposerTeamId: userTeamId,
      recipientTeamId: recipientTeam.id,
      offeredPlayerIds: offered.map((p) => p.id),
      requestedPlayerIds: requested.map((p) => p.id),
      salaries: Object.fromEntries(requested.map((p) => [p.id, getTradeSalaryBand(p, currentSeason).demand])),
      date: currentDate,
      finalDate,
      auctionType,
      explanation: "Trade Hub validation",
      validateOnly: true,
    });
    if (offeredIds.length > 0 && requestedIds.length === 0) {
      const offeredValue = aiValue(selectedPlayers(offeredIds));
      const bestReturn = packages(selectableRecipientPlayers)
        .filter((group) => legal(offeredIds, group.map((p) => p.id)) && isTradeBalanced({ offeredValue, requestedValue: aiRequestedValue(group), requestedWillingness: strongestWillingness(group), requestedPremium: getRequestedTradePremium(group) }))
        .sort((a, b) => aiValue(b) - aiValue(a)).find((group) => passesFinalValidator(selectedPlayers(offeredIds), group));
      if (!bestReturn) { setMessage("The opposing club has no legal acceptable offer for those players."); return; }
      setRequestedIds(bestReturn.map((p) => p.id));
      setSalaryInputs(Object.fromEntries(bestReturn.map((p) => [p.id, String(getTradeSalaryBand(p, currentSeason).demand)])));
      setMessage(`The club offers ${bestReturn.map((p) => displayPlayerName(p.name)).join(" + ")}. This deal meets its acceptance threshold.`);
      return;
    }
    if (requestedIds.length > 0 && offeredIds.length === 0) {
      const requested = selectedPlayers(requestedIds);
      const requestedValue = aiRequestedValue(requested);
      const willingness = strongestWillingness(requested);
      const minimumOffer = packages(selectableUserPlayers)
        .filter((group) => legal(group.map((p) => p.id), requestedIds) && isTradeBalanced({ offeredValue: aiValue(group), requestedValue, requestedWillingness: willingness, requestedPremium: getRequestedTradePremium(selectedPlayers(requestedIds)) }))
        .sort((a, b) => aiValue(a) - aiValue(b)).find((group) => passesFinalValidator(group, requested));
      if (!minimumOffer) { setMessage("No legal one-, two- or three-player package from your squad meets the club's demand."); return; }
      setOfferedIds(minimumOffer.map((p) => p.id));
      setMessage(`The club requires ${minimumOffer.map((p) => displayPlayerName(p.name)).join(" + ")}. This is its minimum acceptable package.`);
      return;
    }
    if (offeredIds.length === 0 || requestedIds.length === 0) { setMessage("Select at least one player before asking the club to complete a trade."); return; }
    const offeredBase = selectedPlayers(offeredIds);
    const requestedBase = selectedPlayers(requestedIds);
    const additions = (pool: Player[], slots: number): Player[][] => {
      const result: Player[][] = [[]];
      if (slots >= 1) pool.forEach((p) => result.push([p]));
      if (slots >= 2) for (let i = 0; i < pool.length; i += 1) for (let j = i + 1; j < pool.length; j += 1) result.push([pool[i], pool[j]]);
      return result;
    };
    const offeredAdditions = additions(selectableUserPlayers.filter((p) => !offeredIds.includes(p.id)), 3 - offeredIds.length);
    const requestedAdditions = additions(selectableRecipientPlayers.filter((p) => !requestedIds.includes(p.id)), 3 - requestedIds.length);
    const candidates: Array<{ offered: Player[]; requested: Player[]; surplus: number; additions: number }> = [];
    offeredAdditions.forEach((offeredExtra) => requestedAdditions.forEach((requestedExtra) => {
      const offered = [...offeredBase, ...offeredExtra];
      const requested = [...requestedBase, ...requestedExtra];
      const offeredValue = aiValue(offered);
      const requestedValue = aiRequestedValue(requested);
      const willingness = strongestWillingness(requested);
      if (!legal(offered.map((p) => p.id), requested.map((p) => p.id))) return;
      if (!isTradeBalanced({ offeredValue, requestedValue, requestedWillingness: willingness, requestedPremium: getRequestedTradePremium(requested) })) return;
      candidates.push({ offered, requested, surplus: offeredValue - requestedValue, additions: offeredExtra.length + requestedExtra.length });
    }));
    const best = candidates.sort((a, b) => a.additions - b.additions || a.surplus - b.surplus).find((candidate) => passesFinalValidator(candidate.offered, candidate.requested));
    if (!best) { setMessage("No legal combination of additional players can make this trade acceptable within the three-player limits."); return; }
    setOfferedIds(best.offered.map((p) => p.id));
    setRequestedIds(best.requested.map((p) => p.id));
    setSalaryInputs(Object.fromEntries(best.requested.map((p) => [p.id, String(getTradeSalaryBand(p, currentSeason).demand)])));
    setMessage(best.additions === 0 ? "This trade already meets the AI threshold and can be proposed directly." : `Trade balanced by adding ${[...best.offered.slice(offeredBase.length), ...best.requested.slice(requestedBase.length)].map((p) => displayPlayerName(p.name)).join(" + ")}.`);
  };

  const playerCard = (player: Player, selected: boolean, onToggle: () => void, team: Team) => {
    const willingness = team.id !== userTeamId
      ? getTeamTradeWillingness({ player, team, players, season: currentSeason, currentInjured: injuredIds.has(player.id) })
      : null;
    return (
      <TradeActionCard
        key={player.id}
        label={`Select ${player.name} for trade`}
        onClick={onToggle}
        className={`w-full min-w-0 border p-2 text-left transition-colors ${selected ? "border-accent bg-accent/10" : "border-border bg-bg hover:border-accent/50"}`}
      >
        <div className="flex min-w-0 items-start justify-between gap-1">
          <span className="min-w-0 break-words text-[10px] font-semibold leading-tight text-text-primary">{playerName(player, displayPlayerName(player.name))}</span>
        </div>
        {willingness && (
          <div className="mt-1 font-space-mono text-[8px] font-bold uppercase leading-tight text-accent">
            {willingness.replace("-", " ")}
          </div>
        )}
        <div className="mt-1 break-words font-space-mono text-[7px] uppercase leading-tight text-text-secondary">
          {player.role} · CA {Math.max(player.currentBatting, player.currentBowling)} · PA {Math.max(player.potentialBatting, player.potentialBowling)}
        </div>
      </TradeActionCard>
    );
  };

  const recommendedTrades = useMemo(() => {
    if (!userTeam || !open) return [];
    const suggestions: Array<{ team: Team; offered: Player; requested: Player; surplus: number; score: number; preferred: boolean }> = [];
    Object.values(teams).filter((team) => team.id !== userTeamId).forEach((team) => {
      const targetPool = team.squad.map((id) => players[id]).filter((p): p is Player => Boolean(p) && !tradedIds.has(p.id));
      const valueForTeam = (player: Player) => calculateTeamTradeValue({ player, team, players, season: currentSeason, auctionType, currentInjured: injuredIds.has(player.id) });
      const targets = targetPool.map(requested => ({
        requested,
        outgoingValue: calculateTradePackageValue([requestedTradeValue(valueForTeam(requested), requested.id, clubListedIds)]),
        willingness: getTeamTradeWillingness({ player: requested, team, players, season: currentSeason, currentInjured: injuredIds.has(requested.id) }),
      }));
      selectableUserPlayers.forEach(offered => {
        const incomingValue = calculateTradePackageValue([valueForTeam(offered)]);
        targets.forEach(({ requested, outgoingValue, willingness }) => {
        if (!isTradeBalanced({ offeredValue: incomingValue, requestedValue: outgoingValue, requestedWillingness: willingness, requestedPremium: getRequestedTradePremium([requested]) })) return;
        if (overseasCountAfter(userTeam, [offered.id], [requested.id]) > getTradeOverseasLimit(userTeam, players) || overseasCountAfter(team, [requested.id], [offered.id]) > getTradeOverseasLimit(team, players)) return;
        const userPurse = userTeam.remainingPurse + contractSalary(offered.id) - getTradeSalaryBand(requested, currentSeason).demand;
        const aiPurse = team.remainingPurse + contractSalary(requested.id) - contractSalary(offered.id);
        if (auctionType === "mini" && (userPurse < -getMiniTradeOverdraftLakhs() || aiPurse < -getMiniTradeOverdraftLakhs())) return;

        const remainingDepth = userTeam.squad.filter((id) => id !== offered.id && players[id]?.role === requested.role).length;
        const roleNeed = Math.max(0, 5 - remainingDepth) * 4;
        const score = Math.max(requested.currentBatting, requested.currentBowling) * 0.8 + roleNeed * 0.2;
        suggestions.push({ team, offered, requested, surplus: incomingValue - outgoingValue, score, preferred: clubTradeLabels?.[offered.id] === "trade_block" });
        });
      });
    });
    suggestions.sort((a, b) => Number(b.preferred) - Number(a.preferred) || b.score - a.score || a.surplus - b.surplus || a.offered.id.localeCompare(b.offered.id) || a.requested.id.localeCompare(b.requested.id));
    const best: typeof suggestions = [];
    for (const deal of suggestions) {
      const { team, offered, requested } = deal;
      if (onExecuteTrade({ proposerTeamId: userTeamId, recipientTeamId: team.id, offeredPlayerIds: [offered.id], requestedPlayerIds: [requested.id], salaries: { [requested.id]: getTradeSalaryBand(requested, currentSeason).demand }, date: currentDate, finalDate, auctionType, validateOnly: true })) best.push(deal);
      if (best.length === 12) break;
    }
    return best;
  }, [auctionType, clubListedIds, clubTradeLabels, currentDate, currentSeason, finalDate, injuredIds, onExecuteTrade, open, players, teams, tradedIds, userTeam, userTeamId]);

  if (hubView === "hub") {
    const currentYear = Number(currentDate.slice(0, 4));
    const firstTradeYear = tradeRecords.reduce(
      (first, record) => Math.min(first, Number(record.date.slice(0, 4))),
      Math.min(INITIAL_ACTIVE_SEASON, currentYear),
    );
    const historyYear = Math.min(currentYear, Math.max(firstTradeYear, tradeHistoryYear ?? displayedWindowSeason));
    const historyTrades = tradeRecords.filter(record => record.date.startsWith(`${historyYear}-`) && record.date <= currentDate)
      .sort((a, b) => b.date.localeCompare(a.date));
    const completedTradePlayerNames = (ids: string[], collapse?: () => void) => ids.map((id, index) => {
      const player = tradeHistoryPlayers[id];
      return <Fragment key={id}>
        {index > 0 && " + "}
        {player ? playerName(player, player.name, () => {
          collapse?.();
          minipreview.openPlayerProfile(id);
        }) : displayPlayerName(id)}
      </Fragment>;
    });
    const tradeValue = (record: TradeRecord) => [...record.outgoingPlayerIds, ...record.incomingPlayerIds]
      .reduce((sum, id) => sum + (record.salaries?.[id] ?? getPlayerSeasonHistory(players[id]?.iplHistory, String(record.season))?.price ?? 0), 0);
    const ranked = [...displayedWindowTrades].sort((a, b) => tradeValue(b) - tradeValue(a) || b.date.localeCompare(a.date) || a.id.localeCompare(b.id));
    const featured = ranked.slice(0, 3);
    const featuredIds = new Set(featured.map((record) => record.id));
    const remaining = displayedWindowTrades.filter((record) => !featuredIds.has(record.id)).slice().reverse();
    const names = (ids: string[]) => ids.length ? completedTradePlayerNames(ids) : "—";
    const badge = (teamId: string) => {
      const team = teams[teamId];
      return <span className="inline-flex shrink-0 justify-center rounded-sm border border-border px-1.5 py-0.5 font-space-mono text-[9px] font-bold" style={team ? { backgroundColor: team.primaryColor, color: team.textColor ?? "#fff" } : undefined}>{team?.shortName ?? teamId}</span>;
    };
    return <div className="flex h-full min-h-0 flex-col overflow-hidden p-1">{minipreview.preview}
      <div className="grid min-h-0 flex-1 auto-rows-[minmax(18rem,auto)] gap-1 overflow-y-auto lg:grid-cols-[minmax(0,calc(50%+6px))_minmax(0,1fr)] lg:grid-rows-[minmax(0,calc(50%+10px))_minmax(0,1fr)] lg:overflow-hidden">
        <ExpandableProfileTile label="completed league trades" className="h-full min-h-[24rem] min-w-0 lg:min-h-0" expandedWidthMultiplier={1.65} expandedHeightMultiplier={1.6} expansionScale={1.15}>
          {(expanded, collapse) => expanded ? (
            <section aria-label="Completed league trade history" className="flex h-full min-h-0 flex-col overflow-hidden border-2 border-border bg-surface p-4">
              <h3 className="shrink-0 pr-6 font-anton text-[17px] uppercase text-text-primary">Completed league trades</h3>
              <div className="mt-2 flex shrink-0 flex-wrap items-center justify-between gap-2 border-y border-border py-2">
                <div role="group" aria-label="Trade history year" className="inline-flex items-stretch overflow-hidden rounded border border-border font-space-mono text-[10px] font-bold uppercase">
                  <button type="button" aria-label="Previous trade year" disabled={historyYear <= firstTradeYear} onClick={() => setTradeHistoryYear(historyYear - 1)} className="grid place-items-center px-2 hover:bg-accent/10 disabled:opacity-40"><ChevronLeft size={14} aria-hidden="true" /></button>
                  <select aria-label="Trade year" value={historyYear} onChange={event => setTradeHistoryYear(Number(event.target.value))} className="border-x border-border bg-bg px-2 py-1.5 text-text-primary">
                    {Array.from({ length: currentYear - firstTradeYear + 1 }, (_, index) => currentYear - index).map(year => (
                      <option key={year} value={year}>{year}</option>
                    ))}
                  </select>
                  <button type="button" aria-label="Next trade year" disabled={historyYear >= currentYear} onClick={() => setTradeHistoryYear(historyYear + 1)} className="grid place-items-center px-2 hover:bg-accent/10 disabled:opacity-40"><ChevronRight size={14} aria-hidden="true" /></button>
                </div>
                <span aria-live="polite" className="font-space-mono text-[9px] font-bold uppercase text-text-secondary">{historyTrades.length} {historyTrades.length === 1 ? "trade" : "trades"}</span>
              </div>
              <div key={historyYear} className="mt-2 min-h-0 flex-1 space-y-1.5 overflow-y-auto pr-1">
                {historyTrades.map(record => (
                  <article key={record.id} className="rounded border border-border bg-bg px-3 py-2">
                    <div className="mb-2 flex flex-wrap items-center gap-x-2 gap-y-1 border-b border-border/60 pb-1 font-space-mono text-[9px] font-bold text-text-secondary">
                      <time dateTime={record.date}>{tradeDate(record.date)}</time>
                    </div>
                    <div className="grid gap-2 text-xs sm:grid-cols-2 sm:divide-x sm:divide-border/60">
                      {([[record.fromTeamId, record.incomingPlayerIds], [record.toTeamId, record.outgoingPlayerIds]] as const).map(([teamId, ids]) => (
                        <div key={teamId} className="min-w-0 sm:[&:not(:first-child)]:pl-2">
                          {badge(teamId)} <span className="ml-1 text-text-secondary">{ids.length ? "receives" : "sends players"}</span>
                          {ids.length > 0 && <div className="mt-1 break-words font-semibold text-text-primary">{completedTradePlayerNames(ids, collapse)}</div>}
                        </div>
                      ))}
                    </div>
                  </article>
                ))}
                {!historyTrades.length && <p className="px-1 py-2 text-xs text-text-secondary">No completed trades recorded for {historyYear}.</p>}
              </div>
            </section>
          ) : <section className="flex h-full min-h-0 flex-col overflow-hidden border-2 border-border bg-surface p-4">
          <div className="flex shrink-0 items-center justify-between gap-3 border-b border-border pb-3 pr-5"><h3 className="font-anton text-[17px] uppercase text-text-primary">Completed league trades <span className="font-space-mono text-[10px] font-bold text-text-secondary">· {displayedWindowSeason} window</span></h3><span className="font-space-mono text-[9px] font-bold uppercase text-text-secondary">{displayedWindowTrades.length} {displayedWindowTrades.length === 1 ? "trade" : "trades"}</span></div>
          {featured.length === 0 ? <p className="mt-3 text-xs text-text-secondary">No trades have been completed yet.</p> : <>
            <div className="mt-3 grid shrink-0 grid-cols-3 gap-2">
              {featured.map((record) => <article key={record.id} className="flex min-w-0 flex-col gap-2 rounded border border-border bg-bg p-2 text-text-primary">
                <div className="min-w-0">
                  <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-1">
                    <span className="flex min-w-0 flex-wrap items-center gap-x-1">
                      {badge(record.fromTeamId)}
                      <span className="font-space-mono text-[8px] uppercase text-text-secondary">{record.incomingPlayerIds.length ? "receives" : "sends"}</span>
                    </span>
                    <time className="whitespace-nowrap text-right font-space-mono text-[8px] font-bold text-text-secondary" dateTime={record.date}>{tradeDate(record.date)}</time>
                  </div>
                  {record.incomingPlayerIds.length > 0 && <div className="break-words text-xs font-semibold leading-snug">{names(record.incomingPlayerIds)}</div>}
                </div>
                <div className="min-w-0 border-t border-border/50 pt-1">{badge(record.toTeamId)} <span className="font-space-mono text-[8px] uppercase text-text-secondary">receives</span><div className="break-words text-xs font-semibold leading-snug">{names(record.outgoingPlayerIds)}</div></div>
              </article>)}
            </div>
            {remaining.length > 0 && <div className="mt-3 min-h-0 flex-1 overflow-y-auto" aria-label="Other completed trades"><div className="space-y-1.5 pr-1">{remaining.map((record) => <article key={record.id} className="flex items-center justify-between gap-2 rounded border border-border bg-bg px-2 py-1.5 text-xs text-text-primary">
              <div className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1">{badge(record.fromTeamId)} {record.incomingPlayerIds.length > 0 && <span>receives <strong>{names(record.incomingPlayerIds)}</strong></span>}<span aria-hidden="true" className="text-accent">{record.incomingPlayerIds.length ? "⇄" : "→"}</span>{badge(record.toTeamId)} <span>receives <strong>{names(record.outgoingPlayerIds)}</strong></span></div>
              <time className="shrink-0 whitespace-nowrap font-space-mono text-[8px] text-text-secondary" dateTime={record.date}>{tradeDate(record.date)}</time>
            </article>)}</div></div>}
          </>}
        </section>}
        </ExpandableProfileTile>
        <section aria-label="Recommended trades" className="flex min-h-0 flex-col overflow-hidden border-2 border-border bg-surface p-3">
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-2">
            <h3 className="font-anton text-[17px] uppercase text-text-primary">Recommended trades</h3>
            <div className="flex items-center gap-2">
              {recommendedTrades.length > 4 && <div className="flex items-center gap-1 font-space-mono text-[9px] text-text-secondary">
                <button type="button" aria-label="Previous recommended trades" disabled={recommendedPage <= 0} onClick={() => setRecommendedPage(Math.max(0, Math.min(recommendedPage, Math.ceil(recommendedTrades.length / 4) - 1) - 1))} className="rounded border border-border px-2 py-1 text-text-primary hover:border-accent disabled:opacity-30">‹</button>
                <span aria-live="polite">{Math.min(recommendedPage, Math.ceil(recommendedTrades.length / 4) - 1) + 1}/{Math.ceil(recommendedTrades.length / 4)}</span>
                <button type="button" aria-label="Next recommended trades" disabled={recommendedPage >= Math.ceil(recommendedTrades.length / 4) - 1} onClick={() => setRecommendedPage(Math.min(Math.ceil(recommendedTrades.length / 4) - 1, recommendedPage + 1))} className="rounded border border-border px-2 py-1 text-text-primary hover:border-accent disabled:opacity-30">›</button>
              </div>}
              <button type="button" onClick={() => setHubView("builder")} className="border border-accent bg-accent px-3 py-2 font-space-mono text-[9px] font-bold uppercase text-white">Open trade builder</button>
            </div>
          </div>
          {recommendedTrades.length === 0 ? <p className="mt-3 text-xs text-text-secondary">No suitable recommendations are available right now.</p> : <div className="mt-2 grid min-h-0 flex-1 grid-cols-2 grid-rows-2 gap-2">
            {recommendedTrades.slice(Math.min(recommendedPage, Math.ceil(recommendedTrades.length / 4) - 1) * 4, (Math.min(recommendedPage, Math.ceil(recommendedTrades.length / 4) - 1) + 1) * 4).map((deal) => <TradeActionCard key={`${deal.team.id}-${deal.offered.id}-${deal.requested.id}`} label={`Trade ${deal.offered.name} for ${deal.requested.name}`} onClick={() => { setRecipientTeamId(deal.team.id); setOfferedIds([deal.offered.id]); setRequestedIds([deal.requested.id]); setSalaryInputs({ [deal.requested.id]: String(getTradeSalaryBand(deal.requested, currentSeason).demand) }); setHubView("builder"); }} className="flex min-h-0 min-w-0 flex-col justify-center gap-1 rounded border border-border bg-bg px-2.5 py-1.5 text-left transition-colors hover:border-accent focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent">
              <div className="flex min-w-0 items-center gap-1.5"><span className="shrink-0 font-space-mono text-[9px] font-bold uppercase text-text-secondary">Send</span><span className="min-w-0 truncate text-xs font-semibold text-text-primary" title={deal.offered.name}>{playerName(deal.offered)}</span></div>
              <div className="flex min-w-0 items-center gap-1.5"><span className="shrink-0 font-space-mono text-[9px] font-bold uppercase text-accent">Receive</span><span className="min-w-0 truncate text-xs font-semibold text-text-primary" title={deal.requested.name}>{playerName(deal.requested)}</span></div>
              <div className="min-w-0 truncate font-space-mono text-[9px] leading-tight text-text-secondary" title={`${deal.requested.age} years old · ${deal.requested.role} · ${tradePlayerDetails(deal.requested)}`}>{deal.requested.age}yo · {deal.requested.role} · {tradePlayerDetails(deal.requested).replace(`${deal.requested.name} (${deal.requested.age}yo `, "").replace(/\)$/, "")}</div>
              <div className="flex items-center gap-1.5 font-space-mono text-[9px] font-bold uppercase text-text-secondary">{badge(deal.team.id)} interested{deal.preferred && <span className="text-accent">· Your trade block</span>}</div>
            </TradeActionCard>)}
          </div>}
        </section>
          <section aria-label="Trade block" className="flex min-h-0 flex-col overflow-hidden border-2 border-border bg-surface p-3">
            <div className="flex shrink-0 items-center justify-between gap-3">
              <h3 className="font-anton text-[17px] uppercase text-text-primary">Trade block</h3>
              <span className="font-space-mono text-[9px] uppercase text-text-secondary">{showingTradeWatchlist ? `${nearestTradeablePlayers.length} to watch` : `${externalTradeablePlayers.length} available`}</span>
            </div>
            {userTeam?.captainReview?.replace && <p className="mt-2 text-xs text-text-secondary">{userTeam.captainReview.reason} Consider a leadership change or a trade for an established captain. Your appointment remains your decision.</p>}
            <div className="relative mt-2 flex min-h-0 flex-1 items-stretch">
              {displayedTradeablePlayers.length === 0 ? <p className="text-xs text-text-secondary">No eligible stars to monitor yet.</p> : (() => {
                const index = Math.min(tradeBlockIndex, displayedTradeablePlayers.length - 1);
                const entry = displayedTradeablePlayers[index];
                const player = players[entry.playerId];
                const team = teams[entry.teamId];
                const salary = contractSalary(player.id);
                const demand = getTradeSalaryBand(player, currentSeason).demand;
                return <>
                  <button type="button" aria-label="Previous trade block player" disabled={displayedTradeablePlayers.length < 2} onClick={() => setTradeBlockIndex((index + displayedTradeablePlayers.length - 1) % displayedTradeablePlayers.length)} className="absolute left-0 top-1/2 z-10 -translate-y-1/2 bg-transparent px-1 py-3 text-4xl font-light leading-none text-text-primary opacity-25 transition-opacity hover:opacity-100 focus-visible:opacity-100 focus-visible:outline focus-visible:outline-1 focus-visible:outline-accent disabled:opacity-10"><svg aria-hidden="true" width="14" height="48" viewBox="0 0 14 48" fill="none"><path d="M12 2L2 24L12 46" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg></button>
                  <TradeBlockPlayerCard key={entry.playerId} player={player} team={team} userTeam={userTeam} players={players} entry={entry} watchlist={showingTradeWatchlist} stats={currentSeasonStats[player.id]} season={currentSeason} salary={salary} demand={demand} index={index} count={displayedTradeablePlayers.length} renderPlayerName={playerName} onTrade={() => {
                    setRecipientTeamId(entry.teamId);
                    setOfferedIds([]);
                    setRequestedIds([player.id]);
                    setSalaryInputs({ [player.id]: String(demand) });
                    setMessage(null); setCounterOffer(null); setCounterOptions([]); setCounterIndex(0);
                    setLeagueOffers(null); setContractNegotiationOpen(false); setHubView("builder");
                  }} />
                  <button type="button" aria-label="Next trade block player" disabled={displayedTradeablePlayers.length < 2} onClick={() => setTradeBlockIndex((index + 1) % displayedTradeablePlayers.length)} className="absolute right-0 top-1/2 z-10 -translate-y-1/2 bg-transparent px-1 py-3 text-4xl font-light leading-none text-text-primary opacity-25 transition-opacity hover:opacity-100 focus-visible:opacity-100 focus-visible:outline focus-visible:outline-1 focus-visible:outline-accent disabled:opacity-10"><svg aria-hidden="true" width="14" height="48" viewBox="0 0 14 48" fill="none"><path d="M2 2L12 24L2 46" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg></button>
                </>;
              })()}
            </div>
          </section>
          <section aria-label="Your club trade selections" className="flex min-h-0 flex-col overflow-hidden border-2 border-border bg-surface p-4">
            <div className="flex shrink-0 items-center justify-between gap-3">
              <h3 className="font-anton text-[17px] uppercase text-text-primary">Your club · trade selections</h3>
              <span className="font-space-mono text-[9px] uppercase text-text-secondary">{userTeam?.shortName}</span>
            </div>
            {clubPicker ? (() => {
              const candidates = (userTeam?.squad ?? []).map((id) => players[id]).filter((player): player is Player => Boolean(player) && !legendIds.has(player.id) && !clubTradeLabels?.[player.id] && player.name.toLocaleLowerCase().includes(clubPickerSearch.trim().toLocaleLowerCase())).sort((a, b) => Math.max(b.currentBatting, b.currentBowling) - Math.max(a.currentBatting, a.currentBowling) || a.name.localeCompare(b.name));
              const pageCount = Math.max(1, Math.ceil(candidates.length / 6));
              const page = Math.min(clubPickerPage, pageCount - 1);
              return <div className="mt-2 flex min-h-0 flex-1 flex-col gap-2">
                <div className="flex shrink-0 items-center gap-2"><button type="button" onClick={() => setClubPicker(null)} className="rounded border border-border px-2 py-1 font-space-mono text-[9px] font-bold text-text-primary hover:border-accent">← Back</button><span className="font-space-mono text-[9px] font-bold uppercase text-text-secondary">Add to {clubPicker === "untradeable" ? "untradeable" : "trade block"}</span><input autoFocus aria-label="Search squad players" placeholder="Search players" value={clubPickerSearch} onChange={(event) => { setClubPickerSearch(event.target.value); setClubPickerPage(0); }} className="ml-auto min-w-0 max-w-44 rounded border border-border bg-bg px-2 py-1 text-xs text-text-primary" /></div>
                <div className="grid min-h-0 flex-1 grid-cols-2 grid-rows-3 gap-1.5">{candidates.slice(page * 6, page * 6 + 6).map((player) => <TradeActionCard label={`Add ${player.name} to ${clubPicker}`} key={player.id} onClick={() => { setClubTradeLabel(userTeamId, player.id, clubPicker); setClubPicker(null); }} className="min-w-0 rounded border border-border bg-bg px-2 text-left text-[11px] font-semibold leading-tight text-text-primary hover:border-accent hover:bg-accent/10"><span className="block truncate">{playerName(player)}</span><span className="block font-space-mono text-[9px] text-text-secondary">{player.age}yo · {Math.max(player.currentBatting, player.currentBowling)} rated</span></TradeActionCard>)}{candidates.length === 0 && <p className="col-span-2 text-xs text-text-secondary">No matching unselected players.</p>}</div>
                <div className="flex shrink-0 items-center justify-end gap-2 font-space-mono text-[9px] text-text-secondary"><button type="button" disabled={page === 0} onClick={() => setClubPickerPage(page - 1)} className="rounded border border-border px-2 py-1 disabled:opacity-40">Previous</button><span>{page + 1} / {pageCount}</span><button type="button" disabled={page + 1 >= pageCount} onClick={() => setClubPickerPage(page + 1)} className="rounded border border-border px-2 py-1 disabled:opacity-40">Next</button></div>
              </div>;
            })() : <div className="mt-2 grid min-h-0 flex-1 grid-cols-2 gap-3">
              {([ { label: "untradeable", title: "Untradeable", limit: 5 }, { label: "trade_block", title: "Trade block", limit: 3 } ] as const).map(({ label, title, limit }) => {
                const squad = (userTeam?.squad ?? []).map((id) => players[id]).filter((player): player is Player => Boolean(player));
                const selected = squad.filter((player) => clubTradeLabels?.[player.id] === label);
                return <div key={label} className="flex min-h-0 min-w-0 flex-col">
                  <div className="flex shrink-0 items-center justify-between gap-2 border-b border-border pb-1 font-space-mono text-[10px] font-bold uppercase text-text-primary"><span>{title} <span className="text-text-secondary">{selected.length}/{limit}</span></span><button type="button" disabled={selected.length >= limit} onClick={() => { setClubPicker(label); setClubPickerSearch(""); setClubPickerPage(0); }} className="rounded border border-accent/60 px-2 py-0.5 text-accent transition-colors enabled:hover:border-accent enabled:hover:ring-1 enabled:hover:ring-accent enabled:hover:bg-accent/10 focus-visible:ring-1 focus-visible:ring-accent disabled:cursor-not-allowed disabled:opacity-40" aria-label={`Add player to ${title}`}>+ Add</button></div>
                  <div className="mt-1 grid min-h-0 flex-1 grid-rows-5 gap-1">
                    {selected.map((player) => <div key={player.id} className="flex min-h-0 items-center justify-between gap-1 rounded border border-border bg-bg px-2"><span className="min-w-0 truncate text-[11px] font-semibold text-text-primary" title={tradePlayerDetails(player)}>{playerName(player)} <span className="font-space-mono text-[9px] text-text-secondary">{Math.max(player.currentBatting, player.currentBowling)}</span></span><button type="button" aria-label={`Remove ${player.name} from ${title}`} onClick={() => setClubTradeLabel(userTeamId, player.id, null)} className="shrink-0 px-1 text-sm text-text-secondary hover:text-danger">×</button></div>)}
                    {Array.from({ length: limit - selected.length }, (_, index) => <div key={`empty-${index}`} className="flex min-h-0 items-center rounded border border-dashed border-border/40 px-2 font-space-mono text-[8px] uppercase text-text-secondary/60">Empty slot</div>)}
                  </div>
                </div>;
              })}
            </div>}
          </section>
      </div>
    </div>;
  }

  return (
    <div className="flex h-full min-h-0 flex-col gap-4 overflow-hidden">{minipreview.preview}
      <header className="hidden">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="font-space-mono text-[8px] font-bold uppercase tracking-[0.18em] text-accent">Scouting · Trade Window</p>
            <h2 className="mt-1 font-anton text-[18px] uppercase text-text-primary">Trade Hub</h2>
            <p className="mt-1 text-[10px] text-text-secondary">Construct a balanced 1–3 player swap. All requirements are shown centrally.</p>
          </div>
          <span className={`border px-2 py-1 font-space-mono text-[8px] font-bold uppercase ${open ? "border-success/40 bg-success/10 text-success" : "border-border text-text-secondary"}`}>
            {open ? "Window open" : "Window closed"}
          </span>
        </div>
        {!open && <p className="mt-2 border border-border bg-bg px-2 py-1 text-[10px] text-text-secondary">Opens seven days after the final and closes on 31 October.</p>}
      </header>

      <div className="shrink-0"><button type="button" onClick={() => setHubView("hub")} className="border border-border px-2 py-1 font-space-mono text-[8px] font-bold uppercase text-text-secondary hover:border-accent hover:text-accent">← Trade Hub</button></div>

      {!open && <div className="shrink-0 border-2 border-warning bg-warning/15 px-4 py-3 text-center shadow-sm" role="status"><div className="font-anton text-[18px] uppercase text-text-primary">Trade window closed</div><p className="mt-1 font-space-mono text-[9px] font-bold uppercase text-text-secondary">{beforeTradeWindow && tradeWindow ? `The trade window opens on ${formatDisplayDate(tradeWindow.startsOn)}. Trade configurations are locked until then.` : "The trade window is shut. No further trade configurations can be made this season."}</p></div>}

      <div className={`grid min-h-0 flex-1 grid-cols-1 gap-3 overflow-hidden lg:grid-cols-[minmax(170px,0.62fr)_minmax(0,2.6fr)_minmax(170px,0.62fr)] ${open ? "" : "pointer-events-none select-none opacity-40"}`} aria-disabled={!open}>
        <section data-tour="trade-your-players" className="flex min-h-0 flex-col overflow-hidden border border-border bg-surface p-2.5">
          <div className="flex shrink-0 items-center justify-between gap-2"><h3 className="font-anton text-[16px] uppercase text-text-primary">Your players</h3>{offeredIds.length > 0 && <button type="button" onClick={() => setOfferedIds([])} className="border border-border px-1.5 py-1 font-space-mono text-[7px] font-bold uppercase text-text-secondary hover:border-accent hover:text-accent">Clear selections</button>}</div>
          <p className="mb-3 shrink-0 font-space-mono text-[8px] uppercase text-text-secondary">Select up to three to offer</p>
          <div className="min-h-0 space-y-2 overflow-y-auto px-1">{selectableUserPlayers.map((player) => playerCard(player, offeredIds.includes(player.id), () => toggle(player.id, offeredIds, setOfferedIds), userTeam))}</div>
        </section>

        <section className="flex min-h-0 flex-col gap-3 overflow-hidden border-2 border-accent/50 bg-surface p-4 shadow-sm">
          {auctionType === "mega" && [...offeredIds, ...requestedIds].some((id) => players[id] && Math.max(players[id].currentBatting, players[id].currentBowling) >= 86) && <p className="shrink-0 border border-warning px-2 py-1 text-xs text-text-primary">Superstars rated 86 or higher acquired in this trade must be retained at the upcoming mega auction. The trade must fit each club’s retention limits.</p>}
          {message && <div className="shrink-0 border border-accent/30 bg-accent/10 px-2 py-1 text-[10px] text-text-primary">{message}</div>}
          {counterOffer && <div className="shrink-0 border-2 border-warning/60 bg-warning/10 px-2 py-2 text-[10px] font-semibold text-text-primary"><span className="font-space-mono text-[8px] font-bold uppercase text-warning">Theoretical club counteroffer {counterOptions.length ? `${counterIndex + 1}/${counterOptions.length}` : ""}</span>{counterOptions.length > 0 && <div className="mt-2 flex items-center gap-2"><div className="flex flex-wrap gap-2">{selectedPlayers(offeredIds).map((p) => <div key={p.id} className="flex h-16 w-16 items-center justify-center border border-accent bg-accent/10 p-1 text-center text-[8px]">{playerName(p)}</div>)}</div><span className="text-lg text-warning">⇄</span><div className="flex flex-wrap gap-2">{counterOptions[counterIndex].map((id) => <div key={id} className="flex h-16 w-16 items-center justify-center border border-warning bg-warning/10 p-1 text-center text-[8px]">{players[id] ? playerName(players[id]) : id}</div>)}</div></div>}<div className="mt-2 text-text-primary">{counterOffer.replace("Club counteroffer: ", "")}</div>{counterOptions.length > 0 && <div className="mt-2 flex gap-2"><button type="button" className="border border-border px-2 py-1 font-space-mono text-[8px] uppercase" onClick={() => { const next = (counterIndex + 1) % counterOptions.length; setCounterIndex(next); setCounterOffer(`Club counteroffer: ${counterOptions[next].map((id) => players[id]?.name).join(" + ")}. This player exchange is within the club's acceptable valuation range.`); }}>Next offer</button><button type="button" className="border border-accent bg-accent px-2 py-1 font-space-mono text-[8px] uppercase text-white" onClick={() => { setRequestedIds(counterOptions[counterIndex]); setCounterOffer(null); }}>Use this deal</button></div>}</div>}
          <button data-tour="trade-balance" type="button" onClick={recipientTeam ? balanceTrade : findLeagueTrades} disabled={!open || (recipientTeam ? offeredIds.length === 0 && requestedIds.length === 0 : offeredIds.length === 0)} className="shrink-0 border border-warning/70 bg-warning/10 px-3 py-2 font-space-mono text-[9px] font-bold uppercase text-text-primary disabled:opacity-40">{!recipientTeam ? "Find me a trade" : offeredIds.length > 0 && requestedIds.length === 0 ? "What can you offer?" : requestedIds.length > 0 && offeredIds.length === 0 ? "What would it take?" : "Balance this trade"}</button>
          {leagueOffers !== null && !recipientTeam && <div className="flex min-h-0 flex-1 flex-col">
            <div className="flex shrink-0 items-center justify-between gap-2 font-space-mono text-[9px] font-bold uppercase text-text-secondary"><span>{leagueOffers.length} possible {leagueOffers.length === 1 ? "offer" : "offers"}</span><button type="button" onClick={() => setLeagueOffers(null)} className="border border-border px-2 py-1 hover:border-accent">Close</button></div>
            <div className="mt-1 shrink-0 text-xs text-text-secondary">Offering {playerNames(offeredIds, true)}</div>
            <div className="mt-2 min-h-0 flex-1 space-y-1 overflow-y-auto">
              {leagueOffers.length === 0 ? <p className="text-xs text-text-secondary">No suitable offers found for the selected players.</p> : leagueOffers.map((offer) => <TradeActionCard key={`${offer.teamId}:${offer.playerIds.join(":")}`} label={`Use offer from ${teams[offer.teamId]?.name ?? offer.teamId}`} className="w-full border border-border bg-bg p-2 text-left hover:border-accent" onClick={() => {
                setRecipientTeamId(offer.teamId);
                setRequestedIds(offer.playerIds);
                setSalaryInputs(Object.fromEntries(offer.playerIds.map((id) => [id, String(getTradeSalaryBand(players[id], currentSeason).demand)])));
                setCounterOffer(null);
                setLeagueOffers(null);
                setMessage("Trade loaded. Review the proposal before submitting.");
              }}><span className="font-space-mono text-[9px] font-bold uppercase text-accent">{teams[offer.teamId]?.shortName ?? offer.teamId}</span><span className="ml-2 text-xs font-semibold text-text-primary">{playerNames(offer.playerIds, true)}</span></TradeActionCard>)}
            </div>
          </div>}
          <div data-tour="trade-package" className={`min-h-0 flex-1 overflow-y-auto flex flex-wrap items-center justify-center content-start gap-2 ${leagueOffers !== null && !recipientTeam ? "hidden" : ""}`}>
            {requestedIds.length === 0 && <p className="py-6 text-center text-xs text-text-secondary">Select players from both columns to construct the swap.</p>}
            {offeredIds.length > 0 && <div className="flex flex-wrap items-center justify-center gap-2">{selectedPlayers(offeredIds).map((player) => <div key={player.id} className="flex h-24 w-24 flex-col justify-between border-2 p-2 text-center" style={{ borderColor: recipientTeam?.secondaryColor ?? "#888", backgroundColor: `${recipientTeam?.primaryColor ?? "#888"}22` }}><span className="break-words text-[10px] font-bold leading-tight text-text-primary">{playerName(player)}</span><span className="font-space-mono text-[8px] uppercase text-text-secondary">To {recipientTeam?.shortName ?? "target"}</span></div>)}<span className="text-xl font-bold text-accent">⇄</span></div>}
            {requestedIds.map((id) => {
              const player = players[id];
              return <div key={id} className="flex h-24 w-24 flex-col justify-between border-2 p-2 text-center text-xs" style={{ borderColor: userTeam?.secondaryColor ?? "#888", backgroundColor: userTeam?.primaryColor ?? "#555", color: "#fff" }}><div className="break-words text-[10px] font-bold leading-tight text-white">{player ? playerName(player) : id}</div><span className="font-space-mono text-[8px] uppercase text-white/80">To {userTeam?.shortName}</span></div>;
            })}
          </div>
          <div data-tour="trade-patience" className="shrink-0 border border-border bg-bg p-2">
            <div className="flex items-center justify-between font-space-mono text-[8px] font-bold uppercase text-text-secondary"><span>Negotiation patience</span><span>{patience}/4</span></div>
            <div className="mt-1 h-1.5 bg-border"><div className={`h-full ${patience <= 1 ? "bg-red-500" : "bg-accent"}`} style={{ width: `${patience * 25}%` }} /></div>
            {negotiationCoolingDown && <p className="mt-1.5 font-space-mono text-[8px] font-bold uppercase text-red-600">Talks reopen {formatDisplayDate(cooldownEndsOn)}</p>}
          </div>
          <div data-tour="trade-requirements" className="shrink-0 grid grid-cols-1 gap-1.5 text-[9px] xl:grid-cols-2">
            {[
              ["Your requirements", yourRequirements],
              ["Target team requirements", targetRequirements.length ? targetRequirements : ["Choose a target team to calculate requirements."]],
            ].map(([title, items]) => {
              const rows = items as string[];
              const blocked = rows.some((item) => item.includes("✕"));
              const awaiting = rows.length === 1 && rows[0].startsWith("Choose");
              return <div key={title as string} className={`border p-2 ${blocked ? "border-red-500/70 bg-red-500/10" : awaiting ? "border-border bg-bg" : "border-success/60 bg-success/10"}`}>
                <div className={`flex items-center justify-between font-space-mono text-[8px] font-bold uppercase ${blocked ? "text-red-600" : awaiting ? "text-text-secondary" : "text-success"}`}><span>{title as string}</span><span className="rounded px-1 py-0.5 text-[7px]">{blocked ? "BLOCKED" : awaiting ? "WAITING" : "CLEARED"}</span></div>
                <div className="mt-1 grid gap-1">{rows.map((item) => <div key={item} className={`border px-1.5 py-1 font-space-mono text-[8px] font-semibold ${item.includes("✕") ? "border-red-500/40 bg-red-500/15 text-red-700" : "border-success/30 bg-white/40 text-text-primary"}`}>{item}</div>)}</div>
              </div>;
            })}
          </div>
          <button data-tour="trade-submit" type="button" disabled={!open} onClick={submit} className="shrink-0 border border-accent bg-accent px-3 py-2 font-space-mono text-[9px] font-bold uppercase text-white disabled:cursor-not-allowed disabled:opacity-40">Submit trade proposal</button>
        </section>

        <section data-tour="trade-target-players" className="flex min-h-0 flex-col overflow-hidden border border-border bg-surface p-2.5">
          <div className="flex shrink-0 items-center gap-1"><select value={recipientTeamId} onChange={(event) => { setRecipientTeamId(event.target.value); setRequestedIds([]); setLeagueOffers(null); }} className="min-w-0 flex-1 border border-accent/60 bg-bg px-2 py-2 font-space-mono text-[9px] uppercase text-text-primary">
            <option value="">Choose team to trade with</option>
            {Object.values(teams).filter((team) => team.id !== userTeamId).map((team) => <option key={team.id} value={team.id}>{team.name}</option>)}
          </select>{requestedIds.length > 0 && <button type="button" onClick={() => setRequestedIds([])} className="shrink-0 border border-border px-1.5 py-2 font-space-mono text-[7px] font-bold uppercase text-text-secondary hover:border-accent hover:text-accent">Clear</button>}</div>
          <div className="min-h-0 space-y-2 overflow-y-auto px-1">{recipientTeam ? selectableRecipientPlayers.map((player) => playerCard(player, requestedIds.includes(player.id), () => toggle(player.id, requestedIds, setRequestedIds), recipientTeam)) : <p className="py-6 text-center text-xs text-text-secondary">Choose a team first.</p>}</div>
        </section>
      </div>

      {contractNegotiationOpen && recipientTeam && <div className="fixed inset-0 z-[120] flex items-center justify-center bg-black/65 p-4"><div className="w-full max-w-md border-2 border-accent bg-surface p-5 shadow-2xl"><h3 className="font-anton text-xl uppercase text-text-primary">Contract negotiation</h3><p className="mt-1 text-xs text-text-secondary">The clubs have agreed the trade. Each player has a fixed demand and may allow one or more auction-ladder steps below it.</p><div className="mt-4 space-y-3">{requestedIds.filter((id) => getTradeSalaryBand(players[id], currentSeason).demand !== contractSalary(id)).map((id) => { const player = players[id]; const band = getTradeSalaryBand(player, currentSeason); const options = getTradeSalaryOptions(player, currentSeason); return <div key={id} className="border border-border bg-bg p-3"><div className="font-semibold text-text-primary">{playerName(player)}</div><div className="mt-1 font-space-mono text-[8px] uppercase text-text-secondary">Current {money(contractSalary(id))} · Requested {money(band.demand)}{band.minimum < band.demand ? ` · Negotiable to ${money(band.minimum)}` : " · Non-negotiable"}</div><select value={salaryInputs[id] ?? String(band.demand)} onChange={(event) => setSalaryInputs({ ...salaryInputs, [id]: event.target.value })} className="mt-2 w-full border border-border bg-surface px-2 py-2 font-space-mono text-[10px] text-text-primary">{options.map((amount) => <option key={amount} value={amount}>{money(amount)}</option>)}</select></div>; })}</div><div className="mt-4 flex justify-end gap-2"><button type="button" onClick={() => setContractNegotiationOpen(false)} className="border border-border px-3 py-2 font-space-mono text-[9px] uppercase text-text-primary">Cancel</button><button type="button" onClick={() => { const completed = onExecuteTrade({ proposerTeamId: userTeamId, recipientTeamId: recipientTeam.id, offeredPlayerIds: offeredIds, requestedPlayerIds: requestedIds, salaries: Object.fromEntries(requestedIds.map((id) => [id, Number(salaryInputs[id] ?? getTradeSalaryBand(players[id], currentSeason).demand)])), date: currentDate, finalDate, auctionType, explanation: `User proposal: ${recipientTeam.shortName} squad adjustment` }); if (completed) { setContractNegotiationOpen(false); setMessage("Trade and player contracts completed."); setOfferedIds([]); setRequestedIds([]); setSalaryInputs({}); setPatience(4); } else setMessage("Contract terms were rejected or the negotiated salary broke a trade requirement."); }} className="border border-accent bg-accent px-3 py-2 font-space-mono text-[9px] font-bold uppercase text-white">Agree terms and complete trade</button></div></div></div>}
      {showGuide && <TradeHubGuidedTour onClose={() => setShowGuide(false)} />}
    </div>
  );
}
