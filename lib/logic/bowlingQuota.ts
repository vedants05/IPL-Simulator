export function bowlingQuota(inningsOvers: number, ballsByBowler: ReadonlyMap<string, number>) {
  const base = inningsOvers < 10 ? 2 : Math.min(4, Math.floor(inningsOvers / 5));
  const extra = inningsOvers >= 10 && inningsOvers < 20 ? inningsOvers % 5 : 0;
  const used = extra ? Array.from(ballsByBowler.values()).filter(balls => balls > base * 6).length : 0;
  const remainingExtra = Math.max(0, extra - used);
  const oversUsed = (id: string) => Math.ceil((ballsByBowler.get(id) ?? 0) / 6);
  const remaining = (id: string) => Math.max(0, base + Number(remainingExtra > 0) - oversUsed(id));

  return { base, remaining, remainingExtra, oversUsed };
}

export function canCompleteQuotaRotation(
  oversLeft: number,
  previousId: string,
  bowlerIds: readonly string[],
  quota: ReturnType<typeof bowlingQuota>,
): boolean {
  let baseCapacity = 0;
  let extraCapacity = 0;
  for (const id of bowlerIds) {
    const spacingLimit = Math.floor((oversLeft + Number(id !== previousId)) / 2);
    const used = quota.oversUsed(id) + Number(id === previousId);
    const available = Math.max(0, quota.base - used);
    baseCapacity += Math.min(available, spacingLimit);
    if (used <= quota.base && spacingLimit > available) extraCapacity++;
  }
  const extraLeft = quota.remainingExtra - Number(quota.oversUsed(previousId) === quota.base);
  return baseCapacity + Math.min(extraCapacity, Math.max(0, extraLeft)) >= oversLeft;
}
