import type { Player, Team } from "@/lib/types";
import type { ReactNode } from "react";
import type { TradeAvailability } from "@/lib/logic/tradeAvailability";

export interface TradeBlockSeasonStats {
  matches?: number; runs?: number; balls?: number; wickets?: number; runsConceded?: number; oversBowled?: number;
}
const ability = (p: Player) => Math.max(p.currentBatting, p.currentBowling);
const money = (value: number) => `₹${(value / 100).toFixed(2)} Cr`;
const labelStyle = "font-space-mono text-[8px] font-bold uppercase leading-none tracking-wide text-text-secondary";

export default function TradeBlockPlayerCard({ player, team, userTeam, players, entry, watchlist, stats, season, salary, demand, index, count, onTrade, renderPlayerName }: {
  player: Player; team?: Team; userTeam?: Team; players: Record<string, Player>; entry: TradeAvailability;
  watchlist: boolean; stats?: TradeBlockSeasonStats; season: number; salary: number; demand: number;
  index: number; count: number; onTrade: () => void;
  renderPlayerName: (player: Player) => ReactNode;
}) {
  const bowling = player.role === "Pace Bowler" || player.role === "Spin Bowler";
  const current = ability(player);
  const potential = Math.max(player.potentialBatting, player.potentialBowling);
  const options = (userTeam?.squad ?? []).map(id => players[id]).filter((p): p is Player => Boolean(p) && p.role === player.role).sort((a, b) => ability(b) - ability(a));
  const difference = options.length ? current - ability(options[0]) : null;
  const overs = stats?.oversBowled ?? 0;
  const balls = Math.floor(overs) * 6 + Math.round((overs % 1) * 10);
  const hasStats = Boolean(stats && (stats.matches ?? 0) > 0);
  const figures = [
    { label: "Matches", value: hasStats ? stats!.matches : "—" },
    { label: bowling ? "Wickets" : "Runs", value: hasStats ? bowling ? stats!.wickets ?? 0 : stats!.runs ?? 0 : "—" },
    { label: bowling ? "Economy" : "Strike rate", value: bowling ? balls ? ((stats?.runsConceded ?? 0) * 6 / balls).toFixed(2) : "—" : stats?.balls ? ((stats.runs ?? 0) / stats.balls * 100).toFixed(1) : "—" },
    { label: bowling ? "Runs" : "Wickets", value: hasStats ? bowling ? stats!.runs ?? 0 : stats!.wickets ?? 0 : "—" },
  ];
  const depthTargets = [{ role: "Batsman", title: "Batters", target: 5 }, { role: "WK-Batsman", title: "Keepers", target: 2 }, { role: "All-Rounder", title: "All-rounders", target: 3 }, { role: "Pace Bowler", title: "Pace", target: 4 }, { role: "Spin Bowler", title: "Spin", target: 3 }];
  const needs = depthTargets.map(need => ({ ...need, count: (team?.squad ?? []).filter(id => players[id]?.role === need.role).length }))
    .filter(need => need.count < need.target).sort((a, b) => (b.target - b.count) - (a.target - a.count)).slice(0, 2);
  const overseas = (userTeam?.squad ?? []).filter(id => players[id]?.nationality === "Overseas").length;
  return <article className="flex min-h-0 min-w-0 flex-1 flex-col gap-1.5 px-5 py-0.5">
    <header className="flex shrink-0 items-start justify-between gap-3">
      <div className="min-w-0">
        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1"><span className="rounded-sm border border-border px-1.5 py-0.5 font-space-mono text-xs font-bold leading-[16.5px]" style={{ backgroundColor: team?.primaryColor, color: team?.textColor ?? "#fff" }}>{team?.shortName ?? entry.teamId}</span><h4 className="text-[22px] font-extrabold leading-5 text-text-primary">{renderPlayerName(player)}</h4><span className="text-[13px] leading-[13.75px] text-text-secondary">{player.age} years old · {player.role} · {player.country || (player.nationality === "Indian" ? "India" : "Country unknown")}{player.role === "All-Rounder" ? ` · BAT ${player.currentBatting} / BOWL ${player.currentBowling}` : ""}</span></div>
      </div>
      <div className="flex shrink-0 items-center gap-2"><div className="border-r border-border/50 pr-2 text-right"><div className="font-anton text-3xl leading-none text-accent">{current}</div><div className={labelStyle}>{player.role === "All-Rounder" ? "CA" : bowling ? "BOWL" : "BAT"} · PA {potential}</div></div><span className="font-space-mono text-[8px] text-text-secondary">{index + 1}/{count}</span></div>
    </header>
    <div className="shrink-0 border-l-2 border-accent bg-accent/5 px-2 py-1 leading-tight"><span className="mr-1.5 font-space-mono text-[8px] font-bold uppercase text-accent">{watchlist ? "Watching" : entry.kind === "club" ? "Club seeking trade" : "Player wants move"}</span><span className="text-[10px] leading-tight text-text-primary">{entry.reason}</span></div>
    <div className="grid min-h-0 flex-1 grid-cols-2 gap-3">
      <section className="flex min-w-0 flex-col gap-1.5">
        <div className="flex items-center justify-between"><h5 className={labelStyle}>{season} performance</h5>{!hasStats && <span className="text-[8px] text-text-secondary">No recorded stats</span>}</div>
        <div className="grid grid-cols-4 gap-1">{figures.map(figure => <div key={figure.label} className="rounded border border-border/30 bg-bg/40 px-1.5 py-1"><div className="font-anton text-lg leading-none text-text-primary">{figure.value}</div><div className="mt-1 font-space-mono text-[7px] uppercase leading-none text-text-secondary">{figure.label}</div></div>)}</div>
        <div className="mt-auto border-t border-border/40 pt-1.5"><h5 className={labelStyle}>{team?.shortName} needs · squad depth</h5><div className="mt-1 flex flex-wrap gap-1 leading-tight">{needs.length ? needs.map(need => <span key={need.role} className="rounded-sm border border-accent/30 bg-accent/5 px-1.5 py-0.5 text-[9px] font-semibold text-text-primary">{need.title} <span className="text-accent">{need.count}/{need.target}</span></span>) : <span className="text-[9px] text-text-secondary">No clear shortage</span>}</div></div>
      </section>
      <section className="flex min-w-0 flex-col gap-1 border-l border-border/40 pl-3">
        <div className="flex items-center justify-between gap-1"><h5 className={labelStyle}>Your options · same role</h5><span className={`text-[8px] font-bold ${difference !== null && difference > 0 ? "text-success" : "text-text-secondary"}`}>{difference === null ? "New option" : difference > 0 ? `+${difference} upgrade` : difference === 0 ? "Level with best" : `${difference} vs best`}</span></div>
        <div className="flex flex-1 flex-col justify-evenly gap-1 leading-tight">{options.length ? options.slice(0, 3).map(option => <div key={option.id} className="grid grid-cols-[minmax(0,1fr)_3rem_1.25rem] items-center gap-1.5"><span className="truncate text-[10px] font-semibold text-text-primary" title={option.name}>{renderPlayerName(option)}</span><div className="h-1 rounded bg-border/25"><div className="h-full rounded bg-accent/70" style={{ width: `${Math.min(100, ability(option))}%` }} /></div><strong className="text-right font-space-mono text-[10px] text-text-primary">{ability(option)}</strong></div>) : <p className="text-[10px] text-text-secondary">No player in this role.</p>}</div>
        <div className="flex flex-wrap justify-between gap-x-2 gap-y-0.5 border-t border-border/40 pt-1.5 font-space-mono text-[8px] leading-tight text-text-secondary"><span>Captaincy <b className="text-text-primary">{player.captaincy ?? "—"}</b></span><span>{options.length} in role · {overseas}/{userTeam?.overseasPlayersMax ?? 8} overseas</span></div>
      </section>
    </div>
    <footer className="mt-1 flex shrink-0 items-end justify-between gap-2 border-t border-border/50 pt-2 leading-tight">
      <div className="flex flex-wrap gap-x-4 gap-y-1"><div><div className={labelStyle}>Current salary</div><b className="text-xs text-text-primary">{money(salary)}</b></div><div><div className={labelStyle}>Expected salary</div><b className="text-xs text-text-primary">{money(demand)}</b></div><div><div className={labelStyle}>Trade terms</div><span className="text-[9px] text-text-secondary">{!watchlist && entry.kind === "club" ? "Club asking value −8%" : "Strong return required"}</span></div></div>
      <button type="button" onClick={onTrade} className="shrink-0 rounded border border-accent bg-accent px-2.5 py-2 font-space-mono text-[9px] font-bold uppercase text-white hover:bg-accent/85">Trade for this player</button>
    </footer>
  </article>;
}
