import type { AuctionState, Team } from "@/lib/types";

export type Pick = { id: string; bid: string };
export type Slot = { role: string; priority: string; origin: string; picks: Pick[] };
export type Draft = { kept: string[]; slots: Slot[]; generalTargets?: string[] };

export function readDraft(key: string): Draft | null {
  try {
    const data = JSON.parse(localStorage.getItem(key) ?? "null");
    return Array.isArray(data?.kept) && Array.isArray(data?.slots) ? data : null;
  } catch { return null; }
}

export const draftKey = (save: string, team: string, year: number) =>
  "auction-plan:v1:" + JSON.stringify([save, team, year]);

export const limit = (pick: Pick) => Math.round(Number(pick.bid) * 100) || 0;
export const allocation = (picks: Pick[]) => Math.max(0, ...picks.map(limit));

export function liveAdvice(draft: Draft, auction: AuctionState, team: Team) {
  const current = auction.currentPlayer?.id;
  if (!current) return;
  const sold = new Set(auction.soldPlayerIds);
  const pool = new Set(auction.allPlayerIds);
  let reserve = 0;
  let advice;
  for (const slot of draft.slots) {
    if (slot.picks.some(p => team.squad.includes(p.id))) continue;
    const remaining = slot.picks.filter(p => p.id === current || (pool.has(p.id) && !sold.has(p.id) && !auction.unsoldPlayerIds.includes(p.id)));
    const target = remaining.find(p => p.id === current);
    if (target) advice = { role: slot.role, priority: slot.priority, rank: remaining.indexOf(target), max: limit(target) };
    else reserve += allocation(remaining);
  }
  return advice && { ...advice, reserve };
}
