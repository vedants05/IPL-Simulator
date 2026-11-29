interface SeasonPlayerStats {
  name?: string;
  teamId?: string;
  matches?: number;
  runs?: number;
  wickets?: number;
  highestScore?: number;
  bestBowling?: string;
  catches?: number;
}

export default function ManagerNotablePlayers({ teamId, seasons }: {
  teamId: string;
  seasons: Array<Record<string, unknown>>;
}) {
  const totals = new Map<string, { name: string; matches: number; runs: number; wickets: number; highestScore: number; bestBowlingWickets: number; bestBowlingRuns: number; catches: number }>();
  for (const season of seasons) {
    for (const [id, raw] of Object.entries(season)) {
      const stats = raw as SeasonPlayerStats;
      if (!stats || stats.teamId !== teamId) continue;
      const existing = totals.get(id) ?? { name: stats.name ?? id, matches: 0, runs: 0, wickets: 0, highestScore: 0, bestBowlingWickets: 0, bestBowlingRuns: Infinity, catches: 0 };
      existing.matches += stats.matches ?? 0;
      existing.runs += stats.runs ?? 0;
      existing.wickets += stats.wickets ?? 0;
      existing.highestScore = Math.max(existing.highestScore, stats.highestScore ?? 0);
      const figures = typeof stats.bestBowling === "string" ? /^(\d+)\s*\/\s*(\d+)$/.exec(stats.bestBowling.trim()) : null;
      if (figures) {
        const wickets = Number(figures[1]);
        const runs = Number(figures[2]);
        if (wickets > existing.bestBowlingWickets || (wickets === existing.bestBowlingWickets && runs < existing.bestBowlingRuns)) {
          existing.bestBowlingWickets = wickets;
          existing.bestBowlingRuns = runs;
        }
      }
      existing.catches += stats.catches ?? 0;
      totals.set(id, existing);
    }
  }
  const players = Array.from(totals.values());
  const leaders = ([
    ["Most appearances", "matches", "matches"],
    ["Leading run-scorer", "runs", "runs"],
    ["Leading wicket-taker", "wickets", "wickets"],
    ["Highest individual score", "highestScore", "runs"],
    ["Best bowling performance", "bestBowlingWickets", ""],
    ["Most catches", "catches", "catches"],
  ] as const).map(([label, field, unit]) => {
    const leader = [...players].filter((player) => player[field] > 0).sort((a, b) => b[field] - a[field] || (field === "bestBowlingWickets" ? a.bestBowlingRuns - b.bestBowlingRuns : 0) || a.name.localeCompare(b.name))[0];
    return { label, leader, field, unit };
  });

  return <section className="min-w-0 border-2 border-border bg-surface p-2 shadow-sm" aria-label="Notable players">
    <div className="flex items-baseline justify-between gap-2 border-b border-border pb-0.5">
      <h3 className="font-anton text-base uppercase text-text-primary">Notable players</h3>
      <span className="font-space-mono text-[9px] font-bold uppercase text-text-secondary">Career totals</span>
    </div>
    <div className="mt-1 grid gap-1 sm:grid-cols-3">
      {leaders.map(({ label, leader, field, unit }) => <div key={field} className="min-w-0 rounded border border-border/60 bg-bg/50 px-2 py-1.5">
        <p className="font-space-mono text-[8px] font-bold uppercase text-text-secondary">{label}</p>
        <p className="truncate text-xs font-bold text-text-primary" title={leader?.name}>{leader?.name ?? "—"}</p>
        <p className="font-anton text-sm text-accent">{leader ? field === "bestBowlingWickets" ? `${leader.bestBowlingWickets}/${leader.bestBowlingRuns}` : `${leader[field].toLocaleString()} ${unit}` : "—"}</p>
      </div>)}
    </div>
  </section>;
}
