/** Missing weather metadata belongs to legacy full-length scorecards; do not
 * mistake an early all-out or a quick chase for a shortened allocation. */
export interface RecordMatchWeatherSource {
  simulation?: { conditions?: { weather?: {
    kind?: string; rainDelayMinutes?: number; firstInningsOvers?: number; secondInningsOvers?: number;
    dlsApplied?: boolean; originalTarget?: number; revisedTarget?: number;
  } } };
}

export function isUninterruptedTwentyOverMatch(match: RecordMatchWeatherSource): boolean {
  const weather = match.simulation?.conditions?.weather;
  return !weather || ((!weather.kind || weather.kind === "clear") && !(weather.rainDelayMinutes! > 0)
    && !(weather.firstInningsOvers! < 20) && !(weather.secondInningsOvers! < 20)
    && !weather.dlsApplied && !(weather.originalTarget != null && weather.revisedTarget != null && weather.originalTarget !== weather.revisedTarget));
}

export function requiresFullLengthMinorRecord(id: string): boolean {
  return ["largest-victory-balls", "largest-victory-runs", "narrowest-victory-runs", "lowest-score-defended", "lowest-team-score-final"].includes(id)
    || id.startsWith("lowest-score-") || id.startsWith("lowest-defended-totals-")
    || id.startsWith("powerplay-") || id.startsWith("death-overs-");
}
