/** Consecutive legal deliveries by the same bowler can span overs. */
export function countBowlingHatTricks(deliveries: readonly {
  bowlerId?: string;
  isLegal: boolean;
  wicket?: { bowlerCredited: boolean };
}[]): Record<string, number> {
  const streaks = new Map<string, number>();
  const counts: Record<string, number> = {};
  for (const delivery of deliveries) {
    const id = delivery.bowlerId;
    if (!id || !delivery.isLegal) continue;
    const streak = delivery.wicket?.bowlerCredited ? (streaks.get(id) ?? 0) + 1 : 0;
    if (streak >= 3) counts[id] = (counts[id] ?? 0) + 1;
    streaks.set(id, streak);
  }
  return counts;
}
