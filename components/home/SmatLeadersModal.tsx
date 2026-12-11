"use client";

import { useEffect, useMemo } from "react";
import { Trophy, X } from "lucide-react";
import TournamentLeaderboardModal from "@/components/season/TournamentLeaderboardModal";
import type { TournamentPlayerStat } from "@/components/season/TournamentStatsDashboard";
import { SMAT_TEAMS, type SmatSeason, type SmatSquadPlayer } from "@/lib/logic/smat";

const teams = Object.fromEntries(SMAT_TEAMS.map((team) => [team.id, {
  id: team.id, name: team.name, shortName: team.shortName,
}]));

function buildLeaderboards(season: SmatSeason, players: SmatSquadPlayer[]) {
  const rows = new Map<string, TournamentPlayerStat>();
  for (const player of players) {
    const stats = season.playerStats[player.id];
    if (!stats?.matches) continue;
    const bowlingBalls = stats.bowlingBalls ?? 0;
    rows.set(player.id, {
      id: player.id, name: player.name, teamId: player.teamId, matches: stats.matches,
      runs: stats.runs, wickets: stats.wickets, balls: stats.balls ?? 0, dismissals: stats.dismissals,
      runsConceded: stats.runsConceded ?? 0,
      oversBowled: Math.floor(bowlingBalls / 6) + bowlingBalls % 6 / 10,
    });
  }
  const matches = season.fixtures.filter((match) => match.played);
  const completeCards = matches.every((match) => Boolean(match.scorecard));
  const completeDetail = matches.every((match) => match.scorecard?.inningsA.battersUsed !== undefined
    && match.scorecard?.inningsB.battersUsed !== undefined);
  for (const match of matches) {
    if (!match.scorecard || !completeCards) continue;
    for (const innings of [match.scorecard.inningsA, match.scorecard.inningsB]) {
      innings.batting.forEach((batter, index) => {
        const row = rows.get(batter.playerId);
        if (!row || (innings.battersUsed !== undefined && index >= innings.battersUsed)) return;
        row.highestScore = Math.max(row.highestScore ?? 0, batter.runs);
        if (!completeDetail) return;
        row.battingInnings = (row.battingInnings ?? 0) + 1;
        row.fours = (row.fours ?? 0) + (batter.fours ?? 0);
        row.sixes = (row.sixes ?? 0) + (batter.sixes ?? 0);
      });
      for (const bowler of innings.bowling) {
        const row = rows.get(bowler.playerId);
        if (!row) continue;
        if (completeDetail) row.maidens = (row.maidens ?? 0) + (bowler.maidens ?? 0);
        const [bestWickets, bestRuns] = row.bestBowling?.split("/").map(Number) ?? [-1, Infinity];
        if (bowler.wickets > bestWickets || (bowler.wickets === bestWickets && bowler.runs < bestRuns)) {
          row.bestBowling = `${bowler.wickets}/${bowler.runs}`;
        }
      }
    }
  }
  const economy = (row: TournamentPlayerStat) => {
    const balls = season.playerStats[row.id].bowlingBalls ?? 0;
    return balls ? row.runsConceded * 6 / balls : Infinity;
  };
  const playersWithStats = Array.from(rows.values());
  return {
    batting: playersWithStats.filter((row) => row.balls || row.runs || row.battingInnings)
      .sort((a, b) => b.runs - a.runs || b.runs / Math.max(1, b.balls) - a.runs / Math.max(1, a.balls) || a.name.localeCompare(b.name)),
    bowling: playersWithStats.filter((row) => row.oversBowled || row.wickets || row.runsConceded)
      .sort((a, b) => b.wickets - a.wickets || economy(a) - economy(b) || a.name.localeCompare(b.name)),
  };
}

export default function SmatLeadersModal({ season, players, onClose, onOpenPlayer }: {
  season: SmatSeason;
  players: SmatSquadPlayer[];
  onClose: () => void;
  onOpenPlayer: (id: string) => void;
}) {
  const { batting, bowling } = useMemo(() => buildLeaderboards(season, players), [season, players]);
  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-[115] grid place-items-center bg-black/75 p-2 backdrop-blur-sm sm:p-5" onMouseDown={onClose}>
      <div role="dialog" aria-modal="true" aria-labelledby="smat-leaders-title" className="flex h-[92vh] w-full max-w-[100rem] min-w-0 flex-col overflow-hidden rounded-xl border-2 border-border bg-surface text-text-primary shadow-2xl" onMouseDown={(event) => event.stopPropagation()}>
        <header className="flex shrink-0 items-center justify-between gap-3 border-b-2 border-border px-4 py-2.5">
          <h2 id="smat-leaders-title" className="flex items-center gap-2 font-anton text-xl uppercase"><Trophy size={18} className="text-accent" />Tournament Leaders</h2>
          <button type="button" autoFocus onClick={onClose} aria-label="Close tournament leaders" className="grid size-8 place-items-center rounded-lg border border-border hover:text-accent"><X size={16} /></button>
        </header>
        <div className="grid min-h-0 flex-1 gap-3 overflow-y-auto p-3 xl:grid-cols-2 xl:grid-rows-[minmax(0,1fr)] xl:overflow-hidden">
          <div className="grid h-[28rem] min-h-0 min-w-0 xl:h-full">
            <TournamentLeaderboardModal embedded isOpen type="orange" season={season.season} players={batting} teams={teams} onClose={onClose} onOpenPlayer={onOpenPlayer} />
          </div>
          <div className="grid h-[28rem] min-h-0 min-w-0 xl:h-full">
            <TournamentLeaderboardModal embedded isOpen type="purple" season={season.season} players={bowling} teams={teams} onClose={onClose} onOpenPlayer={onOpenPlayer} />
          </div>
        </div>
      </div>
    </div>
  );
}
