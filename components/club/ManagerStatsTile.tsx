import { memo } from "react";
import type { Team } from "@/lib/types";

import type { ManagerFixture } from "@/lib/logic/managerCareerFixtures";

export default memo(function ManagerStatsTile({ fixtures, teams, teamId }: {
  fixtures: ManagerFixture[];
  teams: Record<string, Team>;
  teamId: string;
}) {
  const matches = fixtures.filter((fixture) => fixture.played && (fixture.teamA === teamId || fixture.teamB === teamId));
  const wins = matches.filter((fixture) => fixture.winner === teamId).length;
  const losses = matches.filter((fixture) => fixture.winner && fixture.winner !== teamId).length;
  const decided = wins + losses;
  const ownScores = matches.map((fixture) => fixture.teamA === teamId ? fixture.scoreA : fixture.scoreB).filter((score): score is NonNullable<typeof score> => Boolean(score));
  const opposingScores = matches.map((fixture) => fixture.teamA === teamId ? fixture.scoreB : fixture.scoreA).filter((score): score is NonNullable<typeof score> => Boolean(score));
  const stats = [
    ["Matches", matches.length.toLocaleString()],
    ["Wins", wins.toLocaleString()],
    ["Losses", losses.toLocaleString()],
    ["Win rate", decided ? `${(wins / decided * 100).toFixed(1)}%` : "—"],
    ["Runs scored", ownScores.reduce((sum, score) => sum + score.runs, 0).toLocaleString()],
    ["Wickets taken", opposingScores.reduce((sum, score) => sum + score.wickets, 0).toLocaleString()],
    ["200+ scores", ownScores.filter((score) => score.runs >= 200).length.toLocaleString()],
    ["Opponents all out", opposingScores.filter((score) => score.wickets >= 10).length.toLocaleString()],
    ["Highest score", ownScores.length ? Math.max(...ownScores.map((score) => score.runs)).toLocaleString() : "—"],
    ["Runs conceded", opposingScores.reduce((sum, score) => sum + score.runs, 0).toLocaleString()],
  ];
  const records = new Map<string, { games: number; won: number; lost: number }>();
  for (const match of matches) {
    const opponent = match.teamA === teamId ? match.teamB : match.teamA;
    const record = records.get(opponent) ?? { games: 0, won: 0, lost: 0 };
    record.games++;
    if (match.winner === teamId) record.won++;
    else if (match.winner) record.lost++;
    records.set(opponent, record);
  }
  const opponents = Object.values(teams).filter((team) => team.id !== teamId).map((team) => {
    const { games, won, lost } = records.get(team.id) ?? { games: 0, won: 0, lost: 0 };
    return { team, games, won, lost, rate: won + lost ? `${(won / (won + lost) * 100).toFixed(1)}%` : "—" };
  }).sort((a, b) => a.team.shortName.localeCompare(b.team.shortName));

  return <section className="min-w-0 border-2 border-border bg-surface p-2 shadow-sm" aria-label="Manager stats">
    <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-border pb-0.5">
      <h3 className="font-anton text-base uppercase text-text-primary">Manager stats</h3>
      <span className="font-space-mono text-[9px] font-bold uppercase text-text-secondary">Career totals</span>
    </div>
    <dl className="mt-1 grid grid-cols-2 gap-x-2 sm:grid-cols-5 md:grid-cols-2 xl:grid-cols-5">
      {stats.map(([label, value]) => <div key={label} className="flex min-w-0 items-baseline justify-between gap-1 border-b border-border/40 py-0.5">
        <dt className="truncate font-space-mono text-[8px] font-bold uppercase text-text-secondary" title={label}>{label}</dt>
        <dd className="shrink-0 font-anton text-sm leading-none text-text-primary">{value}</dd>
      </div>)}
    </dl>
    <div className="mt-1 flex items-baseline justify-between gap-2 border-b border-border/70 pb-0.5">
      <h4 className="font-space-mono text-[10px] font-bold uppercase text-text-primary">Record against each team</h4>
      <span className="font-space-mono text-[8px] uppercase text-text-secondary">Wins / decided matches</span>
    </div>
    <div className="mt-0.5 grid grid-cols-2 gap-x-2 sm:grid-cols-3 md:grid-cols-2 xl:grid-cols-3">
      {opponents.map(({ team, games, won, lost, rate }) => <div key={team.id} className="flex min-w-0 items-center gap-1.5 border-b border-border/40 py-0.5" title={`${team.name}: ${won} wins, ${lost} losses, ${games} played`}>
        <span className="rounded px-1 py-0.5 font-space-mono text-[9px] font-bold" style={{ backgroundColor: team.primaryColor, color: team.textColor ?? "#fff" }}>{team.shortName}</span>
        <span className="font-anton text-sm leading-none text-text-primary">{rate}</span><span className="ml-auto truncate font-space-mono text-[8px] text-text-secondary">{won}W {lost}L · {games}P</span>
      </div>)}
    </div>
  </section>;
});
