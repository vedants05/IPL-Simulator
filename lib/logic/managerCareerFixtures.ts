export interface ManagerFixture {
  id: string;
  teamA: string;
  teamB: string;
  played: boolean;
  winner?: string;
  scoreA?: { runs: number; wickets: number };
  scoreB?: { runs: number; wickets: number };
}

interface ManagerFixtureArchive {
  season: number;
  fixtures: unknown[];
  timelineFixtures?: unknown[];
}

export function managerCareerFixtures(
  archives: readonly ManagerFixtureArchive[],
  currentSeason: number,
  fixtures: readonly ManagerFixture[],
  teamId: string,
): ManagerFixture[] {
  const completed = new Map<string, ManagerFixture>();
  const add = (season: number, matches: readonly ManagerFixture[]) => {
    for (const match of matches) {
      if (match.played && (match.teamA === teamId || match.teamB === teamId)) {
        completed.set(`${season}:${match.id}`, match);
      }
    }
  };
  for (const archive of archives) {
    add(archive.season, archive.fixtures as ManagerFixture[]);
    add(archive.season, (archive.timelineFixtures ?? []) as ManagerFixture[]);
  }
  add(currentSeason, fixtures);
  return Array.from(completed.values());
}
