import type { SelectionPerformance } from "./internationalCareerStatus";

interface SelectionInnings {
  batting: Array<{ id: string; runs?: number }>;
  bowling: Array<{ id: string; wickets?: number }>;
}

interface SelectionFixture {
  played?: boolean;
  date?: string;
  matchNumber?: number;
  simulation?: {
    innings?: SelectionInnings[];
    lineups?: Record<string, { startingXI?: string[]; finalXI?: string[] }>;
  };
  scorecard?: { inningsA: SelectionInnings; inningsB: SelectionInnings };
}

const performanceByFixtures = new WeakMap<readonly SelectionFixture[], { season: number; result: Record<string, SelectionPerformance> }>();

export function buildInternationalSelectionPerformance(matches: readonly SelectionFixture[], season: number): Record<string, SelectionPerformance> {
    const cached = performanceByFixtures.get(matches);
    if (cached?.season === season) return cached.result;
    const result: Record<string, SelectionPerformance> = {};
    const fixtures = [...matches].filter((fixture) => fixture.played && (!fixture.date || Number(fixture.date.slice(0, 4)) === season))
      .sort((a, b) => (b.date ?? "").localeCompare(a.date ?? "") || (b.matchNumber ?? 0) - (a.matchNumber ?? 0));
    fixtures.forEach((fixture) => {
      const innings = fixture.simulation?.innings ?? (fixture.scorecard ? [fixture.scorecard.inningsA, fixture.scorecard.inningsB] : []);
      const match = new Map<string, { runs: number; wickets: number }>();
      innings.forEach((entry) => {
        entry.batting.forEach((batting) => { const row = match.get(batting.id) ?? { runs: 0, wickets: 0 }; row.runs += batting.runs ?? 0; match.set(batting.id, row); });
        entry.bowling.forEach((bowling) => { const row = match.get(bowling.id) ?? { runs: 0, wickets: 0 }; row.wickets += bowling.wickets ?? 0; match.set(bowling.id, row); });
      });
      Object.values(fixture.simulation?.lineups ?? {}).forEach((lineup) => (lineup.finalXI ?? lineup.startingXI ?? []).forEach((id) => {
        if (!match.has(id)) match.set(id, { runs: 0, wickets: 0 });
      }));
      match.forEach((value, id) => {
        const row = result[id] ?? { matches: 0, runs: 0, wickets: 0, recent: [] };
        row.matches += 1; row.runs += value.runs; row.wickets += value.wickets;
        if (row.recent.length < 5) row.recent.push(value);
        result[id] = row;
      });
    });
    performanceByFixtures.set(matches, { season, result });
    return result;
}
