/** A missing secondary attribute has no directional effect on a match. */
export function attributeSignal(value: number | undefined): number {
  return value !== undefined && Number.isFinite(value)
    ? Math.max(-1, Math.min(1, (value - 50) / 50))
    : 0;
}

/** Consistency narrows the spread of good and bad days without raising their mean. */
export function consistencyMultiplier(value: number | undefined): number {
  return 1 - 0.45 * attributeSignal(value);
}
