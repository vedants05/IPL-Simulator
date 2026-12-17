import type { Player, TradeRecord } from "../types";

// IPL media advisories, June 23 through December 9, 2026. Fees are in lakh.
type Transfer = readonly [playerId: string, salary: number];
type OpeningDeal = {
  date: string;
  from: string;
  to: string;
  outgoing: readonly Transfer[];
  incoming: readonly Transfer[];
};

const OPENING_DEALS: readonly OpeningDeal[] = [
  // Keep Kuldeep's announced trade fee when applying the 2027 retention list.
  { date: "2026-06-23", from: "LSG", to: "DC",
    outgoing: [["rishabh-pant", 1500]], incoming: [["kuldeep-yadav", 1350]] },
  { date: "2026-10-14", from: "DC", to: "SRH",
    outgoing: [["t-natarajan", 500]], incoming: [["zeeshan-ansari", 40]] },
  { date: "2026-11-05", from: "SRH", to: "CSK",
    outgoing: [["liam-livingstone", 600], ["jack-edwards", 300]], incoming: [["khaleel-ahmed", 480], ["nathan-ellis", 200]] },
  { date: "2026-11-11", from: "MI", to: "PBKS",
    outgoing: [["hardik-pandya", 1800]], incoming: [["arshdeep-singh", 1800]] },
  { date: "2026-11-17", from: "SRH", to: "GT",
    outgoing: [["harshal-patel", 400]], incoming: [] },
  { date: "2026-11-17", from: "LSG", to: "RR",
    outgoing: [["mohammed-shami", 800], ["manimaran-siddharth", 75]], incoming: [["sam-curran", 240]] },
  { date: "2026-12-09", from: "PBKS", to: "GT",
    outgoing: [["suryansh-shedge", 100]], incoming: [["gurnoor-singh-brar", 130]] },
];

const openingContracts = new Map(OPENING_DEALS.flatMap(({ from, to, outgoing, incoming }) => [
  ...outgoing.map(([id, price]) => [id, { teamId: to, price }] as const),
  ...incoming.map(([id, price]) => [id, { teamId: from, price }] as const),
]));

export function applyOpeningTrades(players: Player[]): Player[] {
  return players.map(player => {
    const contract = openingContracts.get(player.id);
    return contract ? {
      ...player,
      currentTeamId: contract.teamId,
      openingContractSeason: 2027,
      openingContractPrice: contract.price,
    } : player;
  });
}

export function buildOpeningTradeRecords(players: Readonly<Record<string, Player>>): TradeRecord[] {
  return OPENING_DEALS.flatMap(({ date, from, to, outgoing, incoming }) => {
    const transfers = [...outgoing, ...incoming];
    if (!transfers.every(([id]) => players[id])) return [];
    return [{
      id: `opening:${date}:${from}:${to}`,
      season: 2027,
      date,
      fromTeamId: from,
      toTeamId: to,
      outgoingPlayerIds: outgoing.map(([id]) => id),
      incomingPlayerIds: incoming.map(([id]) => id),
      salaries: Object.fromEntries(transfers),
      source: "opening",
    }];
  });
}
