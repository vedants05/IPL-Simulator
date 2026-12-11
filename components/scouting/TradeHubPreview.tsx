import { ArrowLeftRight, ArrowUpRight, ChevronRight, HeartHandshake } from "lucide-react";
import { dateKeyToLocalDate } from "@/lib/logic/careerCalendar";
import { formatLongDisplayDate } from "@/lib/logic/displayDate";
import type { TradeAvailability } from "@/lib/logic/tradeAvailability";
import type { Player, Team, TradeRecord } from "@/lib/types";

interface TradeHubPreviewProps {
  open: boolean;
  windowDate?: string;
  opensLater: boolean;
  recentTrades: TradeRecord[];
  tradeCount: number;
  tradeSeason: number;
  tradeBlock: TradeAvailability[];
  tradeBlockCount: number;
  showingWatchlist: boolean;
  club: Team | undefined;
  clubTradeBlock: Player[];
  players: Record<string, Player>;
  teams: Record<string, Team>;
  onOpen: () => void;
}

const panelClass = "flex min-h-0 min-w-0 flex-col rounded-lg border border-border/70 league-overview-divider bg-bg/70 shadow-sm";
const panelHeaderClass = "flex shrink-0 flex-wrap items-center justify-between gap-x-2 gap-y-1 border-b border-border/60 league-overview-divider px-2.5 py-1.5 font-space-mono text-[9px] font-bold uppercase leading-tight";
const rowClass = "min-w-0 flex-1 items-center gap-2 border-b border-border/50 league-overview-divider px-2.5 py-1 last:border-b-0";
const nameClass = "truncate text-xs font-bold leading-tight text-text-primary";
const metaClass = "truncate font-space-mono text-[8px] uppercase leading-tight text-text-secondary";

function TradeClubBadge({ team, fallback }: { team?: Team; fallback?: string }) {
  return (
    <span
      className="inline-flex min-w-6 shrink-0 items-center justify-center rounded px-1 py-0.5 font-space-mono text-[8px] font-bold leading-tight"
      style={team && { backgroundColor: team.primaryColor, color: team.textColor ?? "#fff" }}
      title={team?.name}
    >
      {team?.shortName ?? fallback}
    </span>
  );
}

export default function TradeHubPreview({
  open, windowDate, opensLater, recentTrades, tradeCount, tradeSeason, tradeBlock, tradeBlockCount,
  showingWatchlist, club, clubTradeBlock, players, teams, onOpen,
}: TradeHubPreviewProps) {
  return (
    <button
      type="button"
      onClick={onOpen}
      className="group relative col-span-1 flex min-h-[18rem] min-w-0 flex-col overflow-hidden rounded-xl border-2 border-border bg-surface p-4 text-left shadow-sm transition-colors hover:border-accent focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent xl:col-span-7 xl:col-start-1 xl:row-span-10 xl:row-start-1 xl:min-h-0"
    >
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-bl from-accent/10 via-transparent to-transparent" />
      <div className="relative flex shrink-0 items-center justify-between gap-2 border-b border-border pb-2">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-accent/10 text-accent"><HeartHandshake size={17} aria-hidden="true" /></span>
          <div>
            <p className="font-space-mono text-[8px] font-bold uppercase tracking-[0.18em] text-text-secondary">League transactions</p>
            <h3 className="mt-0.5 font-anton text-lg uppercase leading-none text-text-primary">Trade Hub</h3>
          </div>
        </div>
        <ArrowUpRight size={15} aria-hidden="true" className="shrink-0 text-accent" />
      </div>

      <div className="relative my-2 flex shrink-0 flex-wrap items-center justify-between gap-x-3 gap-y-1 font-space-mono text-[9px] font-bold uppercase leading-tight">
        <span className={`inline-flex items-center gap-1.5 ${open ? "text-success" : "text-text-secondary"}`}>
          <span className="size-1.5 rounded-full bg-current" aria-hidden="true" />
          Trade window {open ? "open" : "closed"}
        </span>
        {windowDate && <span className="text-text-secondary">{open ? "Closes" : opensLater ? "Opens" : "Closed"} <time dateTime={windowDate}>{formatLongDisplayDate(dateKeyToLocalDate(windowDate))}</time></span>}
      </div>

      <div className="relative grid min-h-0 flex-1 grid-cols-1 gap-2 sm:grid-cols-[minmax(0,1.675fr)_minmax(0,1fr)_minmax(0,0.775fr)]">
        <div className={panelClass}>
          <div className={panelHeaderClass}>
            <span className="text-text-primary">Recent trades</span>
            <span className="text-text-secondary">{tradeCount} in {tradeSeason}</span>
          </div>
          {recentTrades.length ? recentTrades.map((trade) => {
            const renderNames = (ids: readonly string[], alignment: string) => (
              <div className={`min-w-0 ${alignment}`}>
                {ids.map(id => {
                  const name = players[id]?.name ?? id;
                  return <span key={id} className={`block ${nameClass} ${ids.length > 1 ? "!leading-none" : ""}`} title={name}>{name}</span>;
                })}
              </div>
            );
            return (
              <div key={trade.id} className={`${rowClass} grid min-h-0 grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] gap-1.5`}>
                <div className="flex min-w-0 items-center gap-1.5">
                  <TradeClubBadge team={teams[trade.fromTeamId]} fallback={trade.fromTeamId} />
                  {renderNames(trade.incomingPlayerIds, "text-left")}
                </div>
                {trade.incomingPlayerIds.length > 0 ? <ArrowLeftRight size={11} aria-hidden="true" className="text-accent" />
                  : <span aria-hidden="true" className="text-accent">→</span>}
                <div className="flex min-w-0 items-center justify-end gap-1.5">
                  {renderNames(trade.outgoingPlayerIds, "text-right")}
                  <TradeClubBadge team={teams[trade.toTeamId]} fallback={trade.toTeamId} />
                </div>
              </div>
            );
          }) : <p className="px-2.5 py-2 text-xs text-text-secondary">No completed trades for {tradeSeason}.</p>}
        </div>

        <div className={panelClass}>
          <div className={panelHeaderClass}>
            <span className="text-text-primary">{showingWatchlist ? "Players to watch" : "Trade block"}</span>
            {tradeBlockCount > 0 && <span className="text-accent">{tradeBlockCount} {showingWatchlist ? "to watch" : "available"}</span>}
          </div>
          {tradeBlock.length ? tradeBlock.map((entry) => {
            const name = players[entry.playerId]?.name ?? entry.playerId;
            return (
              <div className={`flex ${rowClass}`} key={entry.playerId} title={entry.reason}>
                <TradeClubBadge team={teams[entry.teamId]} fallback={entry.teamId} />
                <div className="min-w-0 flex-1">
                  <p className={nameClass}>{name}</p>
                  <p className={metaClass}>{showingWatchlist ? players[entry.playerId]?.role : entry.kind === "club" ? "Club seeking trade" : "Player wants move"}</p>
                </div>
                <span className="font-anton text-sm leading-none text-accent">{entry.rating}</span>
              </div>
            );
          }) : <p className="px-2.5 py-2 text-xs text-text-secondary">No players currently listed.</p>}
        </div>

        <div className={panelClass}>
          <div className={panelHeaderClass}>
            <span className="text-text-primary">Your trade block</span>
            <span className="inline-flex items-center gap-1.5 text-text-secondary">
              {club && <TradeClubBadge team={club} />}
              {clubTradeBlock.length}/3
            </span>
          </div>
          {clubTradeBlock.length ? clubTradeBlock.map((player) => (
            <div className={`flex ${rowClass}`} key={player.id}>
              <div className="min-w-0 flex-1">
                <p className={nameClass} title={player.name}>{player.name}</p>
                <p className={metaClass}>{player.role}</p>
              </div>
              <span className="font-anton text-sm leading-none text-accent">{Math.max(player.currentBatting, player.currentBowling)}</span>
            </div>
          )) : <p className="px-2.5 py-2 text-xs text-text-secondary">No players listed by your club.</p>}
        </div>
      </div>

      <span className="relative mt-2 inline-flex shrink-0 items-center gap-1 font-space-mono text-[8px] font-bold uppercase tracking-wider text-accent">
        Open Trade Hub <ChevronRight size={12} aria-hidden="true" className="transition-transform group-hover:translate-x-0.5" />
      </span>
    </button>
  );
}
