import type { IPLHistoryEntry, Player, TradeRecord } from "@/lib/types";
import type { InjuryReplacementRecord } from "./injuryReplacements";

/** Restore known contracts while preserving saved seasons and match records. */
export function correctBenStokesIplHistory<T extends { id: string; iplHistory: IPLHistoryEntry[] }>(player: T): T {
  if (player.id !== "ben-stokes") return player;
  const contracts = [
    { season: "2023", teamId: "CSK", price: 1625 },
    ...["2021", "2020", "2019", "2018"].map(season => ({ season, teamId: "RR", price: 1250 })),
    { season: "2017", teamId: "RPS", price: 1450 },
  ];
  const history = [...(player.iplHistory ?? [])];
  for (const contract of contracts) {
    const index = history.findIndex(entry => String(entry.season) === contract.season);
    if (index < 0) history.push(contract);
    else if (history[index].teamId === "UNSOLD" || !history[index].teamId) {
      history[index] = { ...history[index], ...contract };
    } else if (history[index].teamId === contract.teamId && !history[index].price) {
      history[index] = { ...history[index], price: contract.price };
    }
  }
  return { ...player, iplHistory: history.sort((a,b) => Number(b.season) - Number(a.season)) };
}

export function getInjuryReplacementHistoryNote(
  entry: IPLHistoryEntry,
  replacementPlayerId: string,
  records: readonly InjuryReplacementRecord[],
  players: Record<string, Player>,
  retiredPlayers: Record<string, { name: string }>,
): string | undefined {
  if (!entry.isInjuryReplacement) return undefined;
  const record = records.find(item =>
    item.replacementPlayerId === replacementPlayerId
    && item.season === Number(entry.season)
    && item.teamId === entry.teamId
    && (!entry.replacementInjuryId || item.injuryId === entry.replacementInjuryId));
  const injuredId = entry.replacedPlayerId ?? record?.injuredPlayerId;
  const name = (injuredId ? players[injuredId]?.name ?? retiredPlayers[injuredId]?.name : undefined)
    ?? record?.injuredPlayerName;
  return name ? `He was picked as an injury replacement for ${name}.` : "He was picked as an injury replacement.";
}

interface SaleWithBids {
  teamId: string;
  bids: Array<{ teamId: string }>;
}

export function wasPlayerAcquiredViaRtm(sale: SaleWithBids): boolean {
  const finalBidderTeamId = sale.bids[0]?.teamId;
  return Boolean(finalBidderTeamId && finalBidderTeamId !== sale.teamId);
}

function shouldReplaceHistoryEntry(existing: IPLHistoryEntry, candidate: IPLHistoryEntry): boolean {
  const existingHasContract = existing.teamId !== "UNSOLD" && existing.price > 0;
  const candidateHasContract = candidate.teamId !== "UNSOLD" && candidate.price > 0;

  if (candidateHasContract !== existingHasContract) return candidateHasContract;
  return true;
}

export function mergePlayerIplHistory(
  databaseHistory: IPLHistoryEntry[] = [],
  savedHistory: IPLHistoryEntry[] = [],
): IPLHistoryEntry[] {
  const historyBySeason = new Map<string, IPLHistoryEntry>();

  [...databaseHistory, ...savedHistory].forEach((entry) => {
    const existing = historyBySeason.get(entry.season);
    if (!existing || shouldReplaceHistoryEntry(existing, entry)) {
      historyBySeason.set(entry.season, { ...entry });
    }
  });

  return Array.from(historyBySeason.values());
}

export function upsertPlayerIplHistory(
  history: IPLHistoryEntry[] = [],
  entry: IPLHistoryEntry,
): IPLHistoryEntry[] {
  return [
    ...history.filter((existing) => existing.season !== entry.season),
    { ...entry },
  ];
}

export function upsertPlayerContractHistory(
  history: IPLHistoryEntry[] = [],
  contract: IPLHistoryEntry,
): IPLHistoryEntry[] {
  const existing = getPlayerSeasonHistory(history, contract.season);
  return upsertPlayerIplHistory(history, {
    ...existing,
    ...contract,
    // Live auction and roster rows do not carry archived match totals.
    // Retain them when refreshing the contract for the same season.
    seasonStats: contract.seasonStats ?? existing?.seasonStats,
  });
}

export function getPlayerSeasonHistory(
  history: IPLHistoryEntry[] = [],
  season: string,
): IPLHistoryEntry | undefined {
  return mergePlayerIplHistory([], history).find((entry) => entry.season === season);
}

export function buildPlayerTeamHistoryTimeline(
  history: readonly IPLHistoryEntry[],
  playerId: string,
  tradeRecords: readonly TradeRecord[],
) {
  const seasons = history.filter(entry => entry.teamId && entry.teamId !== "UNSOLD").map(entry => ({
    kind: "season" as const,
    date: `${entry.season}-01-01`,
    entry,
  }));
  const trades = tradeRecords.flatMap(trade => {
    const outgoing = trade.outgoingPlayerIds.includes(playerId);
    if (!outgoing && !trade.incomingPlayerIds.includes(playerId)) return [];
    return [{
      kind: "trade" as const,
      date: trade.date,
      id: trade.id,
      fromTeamId: outgoing ? trade.fromTeamId : trade.toTeamId,
      toTeamId: outgoing ? trade.toTeamId : trade.fromTeamId,
      exchangeIds: outgoing ? trade.incomingPlayerIds : trade.outgoingPlayerIds,
    }];
  });
  // A trade's calendar date places it between the IPL seasons it separates.
  return [...seasons, ...trades].sort((a, b) => b.date.localeCompare(a.date));
}

/** Rebuild the three Team History figures from archived IPL match rows. */
export function summarizeIplSeasonMatchLogs(logs: unknown): Pick<NonNullable<IPLHistoryEntry["seasonStats"]>, "matches" | "runs" | "wickets"> | undefined {
  if (!Array.isArray(logs)) return undefined;
  const matchIds = new Set<string>();
  let runs = 0;
  let wickets = 0;
  for (const log of logs) {
    if (!log || typeof log !== "object") continue;
    const row = log as { id?: unknown; batting?: unknown; bowling?: unknown };
    if (typeof row.id !== "string" || !row.id || matchIds.has(row.id)) continue;
    matchIds.add(row.id);
    if (typeof row.batting === "string") runs += Number(row.batting.match(/^(\d+)\s*\(/)?.[1] ?? 0);
    if (typeof row.bowling === "string") wickets += Number(row.bowling.match(/^(\d+)\s*\//)?.[1] ?? 0);
  }
  return matchIds.size > 0 ? { matches: matchIds.size, runs, wickets } : undefined;
}

/** Count one player's IPL appearances and figures from the supplied IPL fixtures. */
export function summarizeIplPlayerFixtures(
  fixtures: readonly {
    id: string;
    played?: boolean;
    date?: string;
    teamA?: string;
    teamB?: string;
    simulation?: {
      lineups?: Record<string, { startingXI?: readonly string[]; finalXI?: readonly string[] }>;
      innings?: readonly {
        battingTeamId?: string;
        bowlingTeamId?: string;
        batting: readonly { id: string; runs?: number }[];
        bowling: readonly { id: string; wickets?: number }[];
      }[];
    };
    scorecard?: {
      inningsA: { batting: readonly { id: string; runs?: number }[]; bowling: readonly { id: string; wickets?: number }[] };
      inningsB: { batting: readonly { id: string; runs?: number }[]; bowling: readonly { id: string; wickets?: number }[] };
    };
  }[] | undefined,
  playerId: string,
  options?: { season?: number; teamIds?: ReadonlySet<string>; clubId?: string },
): Pick<NonNullable<IPLHistoryEntry["seasonStats"]>, "matches" | "runs" | "wickets"> | undefined {
  if (!fixtures) return undefined;
  const matchIds = new Set<string>();
  let runs = 0;
  let wickets = 0;
  for (const fixture of fixtures) {
    if (!fixture.played || matchIds.has(fixture.id)) continue;
    if (options?.season && fixture.date && Number(fixture.date.slice(0, 4)) !== options.season) continue;
    if (options?.teamIds && (!fixture.teamA || !fixture.teamB || !options.teamIds.has(fixture.teamA) || !options.teamIds.has(fixture.teamB))) continue;
    const club = options?.clubId;
    if (club && fixture.teamA !== club && fixture.teamB !== club) continue;
    const scorecard = fixture.scorecard;
    const innings = fixture.simulation?.innings ?? (scorecard ? [
      { ...scorecard.inningsA, battingTeamId: fixture.teamA, bowlingTeamId: fixture.teamB },
      { ...scorecard.inningsB, battingTeamId: fixture.teamB, bowlingTeamId: fixture.teamA },
    ] : []);
    const batting = innings.flatMap(entry => !club || entry.battingTeamId === club ? entry.batting : [])
      .filter(entry => entry.id === playerId);
    const bowling = innings.flatMap(entry => !club || entry.bowlingTeamId === club ? entry.bowling : [])
      .filter(entry => entry.id === playerId);
    const inLineup = Object.entries(fixture.simulation?.lineups ?? {}).some(([teamId, lineup]) => (
      (!club || teamId === club) && (lineup.startingXI?.includes(playerId) || lineup.finalXI?.includes(playerId))
    ));
    if (batting.length === 0 && bowling.length === 0 && !inLineup) continue;
    matchIds.add(fixture.id);
    runs += batting.reduce((total, entry) => total + (entry.runs ?? 0), 0);
    wickets += bowling.reduce((total, entry) => total + (entry.wickets ?? 0), 0);
  }
  return matchIds.size > 0 ? { matches: matchIds.size, runs, wickets } : undefined;
}

export function protectCompletedSeasonTeamsFromTrades(
  history: IPLHistoryEntry[] = [],
  playerId: string,
  tradeRecords: TradeRecord[] = [],
): IPLHistoryEntry[] {
  return history.map((entry) => {
    const trade = tradeRecords.find((record) => (
      record.source !== "opening"
      && String(record.season) === String(entry.season)
      && (record.outgoingPlayerIds.includes(playerId) || record.incomingPlayerIds.includes(playerId))
    ));
    if (!trade) return entry;

    const previousTeamId = trade.outgoingPlayerIds.includes(playerId)
      ? trade.fromTeamId
      : trade.toTeamId;
    return entry.teamId === previousTeamId ? entry : { ...entry, teamId: previousTeamId };
  });
}

/** Older saves cleared the trade ledger but kept transfer markers on player histories. */
export function recoverHistoricalTrades(
  records: readonly TradeRecord[],
  players: Record<string, Pick<Player, "iplHistory">>,
  beforeSeason: number,
): TradeRecord[] {
  const known = new Set(records.map(record => record.id.replace(/^trade:/, "")));
  const recovered = new Map<string, TradeRecord>();
  for (const [playerId, player] of Object.entries(players)) {
    for (const entry of player.iplHistory ?? []) {
      const { tradeId, tradedFromTeamId: from, tradedToTeamId: to } = entry;
      const match = tradeId && /^trade-(\d{4})-\d+-(\d{4}-\d{2}-\d{2})$/.exec(tradeId);
      if (!tradeId || !match || known.has(tradeId) || match[1] !== String(entry.season)
        || Number(match[1]) >= beforeSeason || !from || !to || from === to) continue;
      let record = recovered.get(tradeId);
      if (!record) {
        record = { id: `trade:${tradeId}`, season: Number(match[1]), date: match[2], fromTeamId: from, toTeamId: to,
          outgoingPlayerIds: [], incomingPlayerIds: [], salaries: {} };
        recovered.set(tradeId, record);
      }
      const side = from === record.fromTeamId && to === record.toTeamId ? record.outgoingPlayerIds
        : from === record.toTeamId && to === record.fromTeamId ? record.incomingPlayerIds : undefined;
      if (side && !side.includes(playerId)) side.push(playerId);
    }
  }
  return [...records, ...Array.from(recovered.values()).filter(record => record.incomingPlayerIds.length && record.outgoingPlayerIds.length)]
    .sort((a, b) => a.date.localeCompare(b.date));
}
