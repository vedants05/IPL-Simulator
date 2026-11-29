import type { IPLStats } from "../types";

// IPL scorecards through 2025, cross-checked against the IPL 2026 auction list.
// The old roster held a partial aggregate of three matches and 16 runs.
const karnSharmaCareer = {
  matches: 90, innings: 40, battingDismissals: 26, runs: 352, battingBalls: 295,
  fours: 20, sixes: 17, highScore: 39,
  bowlingInnings: 87, bowlingBalls: 1585, bowlingRunsConceded: 2215,
  wickets: 83, bestBowlingWickets: 4, bestBowlingRuns: 16, fourWickets: 2, catches: 23, runOuts: 2,
};

export function correctIplCareerStats<T extends { id: string; iplStats: IPLStats }>(player: T): T {
  if (player.id !== "karn-sharma" || player.iplStats.matches >= karnSharmaCareer.matches) return player;
  const stats = player.iplStats;
  const legacy = stats.matches >= 3;
  const matches = karnSharmaCareer.matches + Math.max(0, stats.matches - 3);
  const innings = karnSharmaCareer.innings + Math.max(0, (stats.innings ?? 0) - (legacy ? 3 : 0));
  const dismissals = karnSharmaCareer.battingDismissals +
    Math.max(0, (stats.battingDismissals ?? ((stats.innings ?? 0) - (stats.notOuts ?? 0))) - (legacy ? 3 : 0));
  const runs = karnSharmaCareer.runs + Math.max(0, stats.runs - (legacy ? 16 : 0));
  const battingBalls = karnSharmaCareer.battingBalls +
    Math.max(0, (stats.battingBalls ?? stats.ballsFaced ?? 0) - (legacy ? 25 : 0));
  const wickets = karnSharmaCareer.wickets + stats.wickets;
  const bowlingBalls = karnSharmaCareer.bowlingBalls + (stats.bowlingBalls ?? 0);
  const bowlingRuns = karnSharmaCareer.bowlingRunsConceded + (stats.bowlingRunsConceded ?? stats.runsConceded ?? 0);
  const savedBestWickets = stats.bestBowlingWickets ?? 0;
  const savedBestRuns = stats.bestBowlingRuns ?? Infinity;
  const betterSavedBest = savedBestWickets > karnSharmaCareer.bestBowlingWickets ||
    (savedBestWickets === karnSharmaCareer.bestBowlingWickets && savedBestRuns < karnSharmaCareer.bestBowlingRuns);
  const bestBowlingWickets = betterSavedBest ? savedBestWickets : karnSharmaCareer.bestBowlingWickets;
  const bestBowlingRuns = betterSavedBest ? savedBestRuns : karnSharmaCareer.bestBowlingRuns;
  return {
    ...player,
    iplStats: {
      ...stats,
      matches, innings, runs, battingBalls, battingDismissals: dismissals,
      ballsFaced: battingBalls, notOuts: innings - dismissals,
      battingAverage: runs / dismissals, strikeRate: runs * 100 / battingBalls,
      highScore: Math.max(karnSharmaCareer.highScore, stats.highScore ?? 0),
      fours: karnSharmaCareer.fours + Math.max(0, (stats.fours ?? 0) - (legacy ? 1 : 0)),
      sixes: karnSharmaCareer.sixes + (stats.sixes ?? 0),
      wickets, bowlingBalls, bowlingRunsConceded: bowlingRuns, runsConceded: bowlingRuns,
      bowlingInnings: karnSharmaCareer.bowlingInnings + (stats.bowlingInnings ?? 0),
      bowlingAverage: bowlingRuns / wickets, economy: bowlingRuns * 6 / bowlingBalls,
      bestBowlingWickets, bestBowlingRuns, bestBowlingFigures: `${bestBowlingWickets}/${bestBowlingRuns}`,
      fourWickets: karnSharmaCareer.fourWickets + (stats.fourWickets ?? 0),
      catches: karnSharmaCareer.catches + (stats.catches ?? 0),
      runOuts: karnSharmaCareer.runOuts + (stats.runOuts ?? 0),
    },
  };
}
