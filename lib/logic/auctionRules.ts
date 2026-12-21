import { auctionDraw } from "./auctionRandom";
import { Player, Team, AuctionSet } from "@/lib/types";
import { domesticBattingNeeds, getAuctionBowlingRating, getAuctionRating, getRawAuctionPotential, getRawAuctionRating } from "./auctionMarket";
import { getPlayerSeasonHistory } from "./playerHistory";

import { getCappedRetentionSlabsForCount, worldRules } from "./worldRules";

export { getCappedRetentionSlabsForCount };

export const getTotalPurseLakhs = () => worldRules().megaAuctionPurseLakhs;
export const getMaxAuctionTargets = () => worldRules().maxAuctionTargets;
export const getUncappedRetentionCost = () => worldRules().uncappedRetentionCostLakhs;
export const getMaxCappedRetentions = () => worldRules().maxCappedRetentions;
export const getMaxUncappedRetentions = () => worldRules().maxUncappedRetentions;
export const getMaxTotalRetentions = () => worldRules().maxTotalRetentions;

function isPlayerCapped(player: Player): boolean {
  return player.isCapped || player.nationality === "Overseas";
}

export function getPlayerRetentionCost(
  playerId: string,
  alreadyRetained: string[],
  players: Record<string, Player>
): number {
  const player = players[playerId];
  if (!player) return 0;
  if (!isPlayerCapped(player)) return getUncappedRetentionCost();

  const retainedList = alreadyRetained.includes(playerId)
    ? alreadyRetained
    : [...alreadyRetained, playerId];

  const cappedPlayers = retainedList
    .filter((id) => {
      const p = players[id];
      return p && isPlayerCapped(p);
    })
    .map((id) => players[id])
    .sort((a, b) => {
      const rA = getAuctionRating(a);
      const rB = getAuctionRating(b);
      if (rB !== rA) return rB - rA;
      return a.id.localeCompare(b.id);
    });

  const slabs = getCappedRetentionSlabsForCount(cappedPlayers.length);
  const idx = cappedPlayers.findIndex((p) => p.id === playerId);
  if (idx === -1) return 0;
  return slabs[idx] ?? 0;
}

export function calculateTotalRetentionCost(
  retainedIds: string[],
  players: Record<string, Player>
): number {
  const cappedPlayers = retainedIds
    .filter((id) => {
      const p = players[id];
      return p && isPlayerCapped(p);
    })
    .map((id) => players[id])
    .sort((a, b) => {
      const rA = getAuctionRating(a);
      const rB = getAuctionRating(b);
      if (rB !== rA) return rB - rA;
      return a.id.localeCompare(b.id);
    });

  const slabs = getCappedRetentionSlabsForCount(cappedPlayers.length);
  
  let total = 0;
  cappedPlayers.forEach((p, idx) => {
    total += slabs[idx] ?? 0;
  });

  const uncappedCount = retainedIds.length - cappedPlayers.length;
  total += uncappedCount * getUncappedRetentionCost();

  return total;
}

export function getNextBidAmount(currentBid: number): number {
  if (currentBid < 100) return currentBid + 5;
  if (currentBid < 200) return currentBid + 10;
  if (currentBid < 500) return currentBid + 20;
  return currentBid + 25;
}

export function roundDownToLegalBid(basePrice: number, requestedAmount: number): number {
  // A 125L lot visits 135, 145, ..., 195, 205. Rounding from zero
  // would produce ceilings the auctioneer will never call.
  let bid = basePrice;
  for (const end of [100, 200, 500, Infinity]) {
    if (bid >= end) continue;
    const step = getNextBidAmount(bid) - bid;
    const steps = Math.min(Math.ceil((end - bid) / step), Math.floor((requestedAmount - bid) / step));
    if (steps <= 0) break;
    bid += steps * step;
    if (bid < end) break;
  }
  return bid;
}

export function formatPrice(lakhs: number): string {
  if (lakhs >= 100) {
    const crore = lakhs / 100;
    return `₹${crore % 1 === 0 ? crore.toFixed(0) : crore.toFixed(2)} Cr`;
  }
  return `₹${lakhs}L`;
}

function shuffleArray<T>(array: T[]): T[] {
  const arr = [...array];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function getRating(p: Player): number {
  return getAuctionRating(p);
}

function getRoleGroup(p: Player): "WK" | "BAT" | "AR" | "PACE" | "SPIN" {
  const isFullTime = (p.isWicketkeeper || p.role === "WK-Batsman") && !p.isPartTimeWk;
  if (isFullTime) {
    return "WK";
  }
  if (p.role === "All-Rounder") {
    return "AR";
  }
  if (p.role === "Pace Bowler") {
    return "PACE";
  }
  if (p.role === "Spin Bowler") {
    return "SPIN";
  }
  return "BAT";
}

export function buildAuctionSets(players: Player[], isAccelerated = false, seed?: string, mega = false): AuctionSet[] {
  const drawOrder = (pool: Player[]) => {
    if (!seed) return shuffleArray(pool);
    return pool.map(player => ({ player, draw: auctionDraw(seed, "order", player.id) }))
      .sort((a,b) => a.draw - b.draw || a.player.id.localeCompare(b.player.id))
      .map(item => item.player);
  };
  if (isAccelerated) {
    return [
      {
        id: "accelerated",
        name: "Accelerated Auction",
        playerIds: drawOrder(players).map((p) => p.id),
        currentIndex: 0,
        isCompleted: false,
      },
    ];
  }

  // Only unretained players enter the mega auction sets
  const playerPool = players.filter((p) => !p.isRetained);

  // Quality score for set-tiering: current ability dominates, ceiling and
  // reputation pull genuinely promising / marquee names into earlier sets
  const qualityScore = (p: Player): number => {
    const rating = mega ? getRawAuctionRating(p) : getRating(p);
    const pot = Math.max(p.potentialBatting || 0, p.potentialBowling || 0);
    const rep = p.reputation ?? 5;
    // In a rebuild the first role sets consume much of the league budget.
    // Keep upside and reputation as tie breakers without a rating cliff.
    if (mega) return rating + Math.min(2, Math.max(0, pot - rating) * .15) + rep * .2;
    const repWeight = rating > 78 ? 0.25 : 1.2;
    const indianBowlerPriority = p.nationality === "Indian" && (p.role === "Pace Bowler" || p.role === "Spin Bowler") && rating >= 77;
    const repBoost = rating <= 76 ? 0 : rep * repWeight;
    return rating + Math.max(0, pot - rating) * 0.35 + repBoost + (indianBowlerPriority ? (rating >= 80 ? 4.0 : 2.5) : 0);
  };

  // Rank a pool by quality and slice into tiers of 10 (A = best 10, B = next
  // 10, …). A trailing tier of < 4 players merges into the previous one.
  const buildTiers = (pool: Player[], maxPerSet = 10, minSetSize = 4): Player[][] => {
    if (pool.length === 0) return [];
    const sorted = [...pool].sort((a, b) => qualityScore(b) - qualityScore(a));
    const chunks: Player[][] = [];
    for (let i = 0; i < sorted.length; i += maxPerSet) {
      chunks.push(sorted.slice(i, i + maxPerSet));
    }
    if (chunks.length > 1 && chunks[chunks.length - 1].length < minSetSize) {
      const lastChunk = chunks.pop()!;
      chunks[chunks.length - 1].push(...lastChunk);
    }
    return chunks;
  };

  const marqueeEligible = playerPool.map((player) => {
    const ability = getRawAuctionRating(player);
    const reputation = player.reputation ?? 5;
    const potential = getRawAuctionPotential(player);
    const highUpside = reputation >= 8 && potential >= 86;
    const upsideBonus = highUpside ? Math.min(6, Math.max(0, potential - ability) * 0.5) : 0;
    const score = mega ? ability + reputation * .35 + upsideBonus * .25 : ability + reputation * 2 + upsideBonus;
    return { player, ability, reputation, highUpside, score };
  })
    .filter(({ player, ability, reputation, highUpside }) => {
      if (ability >= 81 || (reputation >= 8 && ability >= 78) || (highUpside && ability >= 75)) return true;
      // A breakout international can be featured early in some auctions.
      // The draw is independent of any club's interest and later bids.
      if (!seed || !player.isCapped || ability < 78 || reputation < 6 || player.age > 26) return false;
      const upside = getRawAuctionPotential(player) - ability;
      return auctionDraw(seed, "marquee", player.id) < Math.max(0, Math.min(.7, (upside - 3) / 10));
    })
    .sort((a, b) => b.score - a.score || b.ability - a.ability || a.player.id.localeCompare(b.player.id))
    .slice(0, 30)
    .map(({ player }) => player);
  const marqueeIds = new Set(marqueeEligible.map((p) => p.id));
  // Call the rest of the established first-team pool before depth lots
  // consume the last affordable squad and overseas vacancies.
  const priority = playerPool.filter(p=>!marqueeIds.has(p.id) &&
    (p.role==="All-Rounder" ? Math.max(p.currentBatting,p.currentBowling) : getRawAuctionRating(p))>=80);
  for (const p of priority.sort((a,b)=>getRawAuctionRating(b)-getRawAuctionRating(a))) {
    marqueeIds.add(p.id);
    marqueeEligible.push(p);
  }
  const nonMarquee = playerPool.filter((p) => !marqueeIds.has(p.id));
  const regularNonMarquee = nonMarquee;

  const rawSets: Array<{ id: string; name: string; pool: Player[] }> = [];

  const marqueeTiers: Player[][] = [];
  for (let i = 0; i < marqueeEligible.length; i += 10) {
    marqueeTiers.push(marqueeEligible.slice(i, i + 10));
  }
  marqueeTiers.forEach((chunk, i) => {
    rawSets.push({
      id: marqueeTiers.length === 1 ? "marquee" : `marquee_${i + 1}`,
      name: marqueeTiers.length === 1 ? "Marquee" : `Marquee Set ${String.fromCharCode(65 + i)}`,
      pool: drawOrder(chunk),
    });
  });

  // 2. Capped then uncapped, in round-robin tier order: every category's
  // Set A first (best 10 of each role), then every Set B, then C, … so the
  // auction's quality — and the money — tapers evenly instead of one role's
  // full pool draining budgets before another role has even started.
  const ROLE_ORDER = [
    { code: "BAT" as const, title: "Batters" },
    { code: "AR" as const, title: "All-Rounders" },
    { code: "WK" as const, title: "Wicketkeepers" },
    { code: "PACE" as const, title: "Fast Bowlers" },
    { code: "SPIN" as const, title: "Spinners" },
  ];

  const addRoundRobinTiers = (
    pool: Player[],
    prefix: "capped" | "uncapped",
    startTier = 0,
    endTier = Number.POSITIVE_INFINITY
  ) => {
    const byRole: Record<string, Player[]> = { BAT: [], AR: [], WK: [], PACE: [], SPIN: [] };
    pool.forEach((p) => byRole[getRoleGroup(p)].push(p));

    const tiersByRole: Record<string, Player[][]> = {};
    let maxTiers = 0;
    ROLE_ORDER.forEach(({ code }) => {
      tiersByRole[code] = buildTiers(byRole[code]);
      maxTiers = Math.max(maxTiers, tiersByRole[code].length);
    });

    const titleCase = prefix === "capped" ? "Capped" : "Uncapped";
    for (let tier = startTier; tier < Math.min(maxTiers, endTier); tier++) {
      ROLE_ORDER.forEach(({ code, title }) => {
        const chunk = tiersByRole[code][tier];
        if (!chunk) return; // this role ran out of tiers — skip
        const single = tiersByRole[code].length === 1;
        rawSets.push({
          id: single ? `${prefix}_${code.toLowerCase()}` : `${prefix}_${code.toLowerCase()}_${tier + 1}`,
          name: single
            ? `${titleCase} ${title}`
            : `${titleCase} ${title} Set ${String.fromCharCode(65 + tier)}`,
          pool: drawOrder(chunk),
        });
      });
    }
  };

  const cappedNonMarquee = regularNonMarquee.filter((p) => p.isCapped);
  addRoundRobinTiers(cappedNonMarquee, "capped", 0, 1);
  addRoundRobinTiers(cappedNonMarquee, "capped", 1);
  addRoundRobinTiers(regularNonMarquee.filter((p) => !p.isCapped), "uncapped");

  // Format each set name with explicit Set Number (e.g. Set 1: Marquee Set A)
  return rawSets.map((s, i) => ({
    id: s.id,
    name: `Set ${i + 1}: ${s.name}`,
    playerIds: s.pool.map((p) => p.id),
    currentIndex: 0,
    isCompleted: false,
  }));
}

const isKeeper = (p: Player) => !!(p.isWicketkeeper || p.isPartTimeWk || p.role === "WK-Batsman");
const isFullTimeKeeper = (p: Player) => !!((p.isWicketkeeper || p.role === "WK-Batsman") && !p.isPartTimeWk);
const isSpinBowlingPlayer = (p: Player) => p.role === "Spin Bowler" || /spin|orthodox/i.test(p.bowlingStyle ?? "");

export function canTeamBidOnPlayer(
  team: Team,
  player: Player,
  allPlayers?: Record<string, Player>,
  enforceAllRounderLimit = true
): { canBid: boolean; reason?: string } {
  if (team.squad.length >= team.maxSquadSize) {
    return { canBid: false, reason: "Squad is full (25/25)" };
  }

  if (player.nationality === "Overseas" && team.overseasPlayersCurrent >= team.overseasPlayersMax) {
    return { canBid: false, reason: "Overseas cap reached (8/8)" };
  }

  return { canBid: true };
}

/** Amount in lakhs that must stay available after bidding on this lot.
 * Use the same calculation for the AI ceiling and for the live bid gate.
 * A domestic keeper can also fill one of the specialist batting places. */
export function reserveForSquad(
  team: Team, squad: Player[], mode: "planned" | "accelerated-5-plus-5", purchase?: Player,
): number {
  const after = purchase && !team.squad.includes(purchase.id) ? [...squad, purchase] : squad;
  const domestic = domesticBattingNeeds(after);
  const localSlots = mode === "planned" ? domestic.specialists
    : purchase ? Math.max(domestic.starters, domestic.core) : 0;
  const bowlers = after.filter(p => p.role === "Pace Bowler" || p.role === "Spin Bowler").length;
  const batters = after.filter(p => p.role === "Batsman" || p.role === "WK-Batsman").length;
  const battingSlots = Math.max(5 - batters, after.some(isKeeper) ? 0 : 1, localSlots);
  const roles = Math.max(0, 5 - bowlers) + battingSlots;
  const minimum = (team.minSquadSize ?? 18) - team.squad.length - 1;
  return Math.max(0, minimum, roles - (purchase ? 0 : 1)) * 50;
}

export function canTeamAffordBid(
  team: Team,
  bidAmount: number,
  players?: Record<string, Player>,
  compositionMode: "original" | "accelerated-5-plus-5" | "planned" = "original",
  purchase?: Player
): boolean {
  // Reserve 50 lakh per remaining place. Count overlapping positions once.
  const minSquad = team.minSquadSize ?? 18;
  let slotsNeeded = Math.max(0, minSquad - team.squad.length - 1);
  if (players) {
    const squadPlayers = team.squad.map(id => players[id]).filter(Boolean);
    if (compositionMode !== "original") {
      return team.remainingPurse - bidAmount >= reserveForSquad(team, squadPlayers, compositionMode, purchase);
    }
    if (purchase && !team.squad.includes(purchase.id)) squadPlayers.push(purchase);
    const buying = purchase ? 1 : 0;
    const domesticNeeds = domesticBattingNeeds(squadPlayers);
    const bowlersCount = squadPlayers.filter(p => p.role === "Pace Bowler" || p.role === "Spin Bowler").length;
    const keepersCount = squadPlayers.filter(isKeeper).length;

    const fullTimeKeepersCount = squadPlayers.filter(isFullTimeKeeper).length;
    const spinnersCount = squadPlayers.filter(p => p.role === "Spin Bowler").length;
    const qualitySpinOptionsCount = squadPlayers.filter(p => isSpinBowlingPlayer(p) && getAuctionBowlingRating(p) > 74).length;
    
    const indianBowlersCount = squadPlayers.filter(p => p.nationality === "Indian" && (p.role === "Pace Bowler" || p.role === "Spin Bowler")).length;

    const needsBowlers = Math.max(0, 5 - bowlersCount);
    const needsKeepers = keepersCount < 2 ? 2 - keepersCount : 0;
    const needsFullTimeKeeper = fullTimeKeepersCount < 1 ? 1 : 0;
    const needsSpinners = Math.max(0, 2 - spinnersCount);
    const needsQualitySpinOptions = Math.max(0, 2 - qualitySpinOptionsCount);
    const needsIndianBowlers = Math.max(0, 4 - indianBowlersCount);
    const totalIndianBattersSlotsNeeded = Math.max(domesticNeeds.starters, domesticNeeds.core);
    const bowlerSlotsNeeded = Math.max(needsBowlers, needsSpinners, needsQualitySpinOptions, needsIndianBowlers);
    const batterKeeperSlotsNeeded = Math.max(needsKeepers, needsFullTimeKeeper, totalIndianBattersSlotsNeeded);

    const roleSlotsNeeded = bowlerSlotsNeeded + batterKeeperSlotsNeeded;
    slotsNeeded = Math.max(0, minSquad - team.squad.length - 1, roleSlotsNeeded - (1 - buying));
  }
  return team.remainingPurse - bidAmount >= slotsNeeded * 50;
}

export function getSquadConstraintWarnings(team: Team, players: Record<string, Player>): string[] {
  const warnings: string[] = [];
  const squadPlayers = team.squad.map((id) => players[id]).filter(Boolean);

  const wks = squadPlayers.filter(isKeeper).length;
  if (wks < 2) {
    warnings.push(`Need at least 2 wicket-keepers (have ${wks})`);
  }
  const fullTimeWks = squadPlayers.filter(isFullTimeKeeper).length;
  if (fullTimeWks < 1) {
    warnings.push("Need at least 1 out-and-out wicketkeeper");
  }

  const bowlersCount = squadPlayers.filter(p => p.role === "Pace Bowler" || p.role === "Spin Bowler").length;
  if (bowlersCount < 5) {
    warnings.push(`Need at least 5 specialist bowlers (have ${bowlersCount})`);
  }

  const spinnersCount = squadPlayers.filter(p => p.role === "Spin Bowler").length;
  if (spinnersCount < 2) {
    warnings.push(`Need at least 2 specialist spinners (have ${spinnersCount})`);
  }

  const indianBowlersCount = squadPlayers.filter(p => p.nationality === "Indian" && (p.role === "Pace Bowler" || p.role === "Spin Bowler")).length;
  if (indianBowlersCount < 4) {
    warnings.push(`Need at least 4 Indian out-and-out bowlers (have ${indianBowlersCount})`);
  }

  const batting = domesticBattingNeeds(squadPlayers);
  if (batting.starters > 0) {
    warnings.push(`Need at least 5 Indian batters/WKs rated >74 (have ${5 - batting.starters})`);
  }
  if (batting.core > 0) {
    warnings.push(`Need at least 3 Indian batters/WKs rated >77 (have ${3 - batting.core})`);
  }

  if (team.squad.length < team.minSquadSize) {
    warnings.push(`Squad too small (${team.squad.length}/${team.minSquadSize} minimum)`);
  }

  return warnings;
}

export function findRTMEligibleTeam(
  player: Player,
  teams: Record<string, Team>,
  winnerTeamId: string,
  requiredPurse?: number,
  auctionSeason?: number,
  players?: Record<string, Player>,
): string | null {
  const latestRecordedSeason = Math.max(
    ...player.iplHistory
      .map((entry) => Number(entry.season))
      .filter(Number.isFinite),
  );
  const resolvedAuctionSeason = auctionSeason ?? latestRecordedSeason + 1;
  const previousSeason = getPlayerSeasonHistory(player.iplHistory, String(resolvedAuctionSeason - 1));
  if (!previousSeason || previousSeason.teamId === "UNSOLD" || previousSeason.teamId === winnerTeamId) return null;
  const team = teams[previousSeason.teamId];
  if (!team) return null;
  if (team.rtmCardsUsed >= team.rtmCardsTotal) return null;
  const protectedIds = new Set(team.retainedPlayers);
  for (const id of team.squad) {
    if (players?.[id]?.iplHistory.some(h => h.season === String(resolvedAuctionSeason) && h.isRtm && h.teamId === team.id)) protectedIds.add(id);
  }
  const capped = isPlayerCapped(player);
  const limit = capped ? getMaxCappedRetentions() : getMaxUncappedRetentions();
  if (Array.from(protectedIds).filter(id => !players?.[id] || isPlayerCapped(players[id]) === capped).length >= limit) return null;
  if (player.nationality === "Overseas" && team.overseasPlayersCurrent >= team.overseasPlayersMax) return null;
  if (team.squad.length >= team.maxSquadSize) return null;
  if (requiredPurse !== undefined && team.remainingPurse < requiredPurse) return null;
  if (requiredPurse !== undefined) {
    const reserve = Math.max(0, team.minSquadSize - team.squad.length - 1) * 50;
    if (team.remainingPurse - requiredPurse < reserve) return null;
  }
  return previousSeason.teamId;
}
