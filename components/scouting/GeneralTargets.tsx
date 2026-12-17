import { useLayoutEffect, useMemo, useRef, useState } from "react";
import type { Player } from "@/lib/types";
import { getAuctionRating } from "@/lib/logic/auctionMarket";
import s from "./AuctionPlan.module.css";
import type { ScoutingReport } from "@/lib/logic/scoutingAssignments";

const filters = ["Saved", "Scouted", "Shortlisted"] as const;

export default function GeneralTargets({ pool, players, shortlist, reports, saved, open, onChange }: {
  pool: Player[]; players: Record<string, Player>; shortlist: string[];
  reports: ScoutingReport[]; saved: string[];
  open: (id: string) => void; onChange: (ids: string[]) => void;
}) {
  const [filter, setFilter] = useState<(typeof filters)[number]>("Saved");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(0);
  const available = new Set(pool.map(player => player.id));
  const marked = new Set(shortlist);
  const targets = new Set(saved);
  const scouted = useMemo(() => {
    const best = new Map<string, ScoutingReport>();
    for (const report of reports) {
      if (report.confidence > (best.get(report.playerId)?.confidence ?? -1)) best.set(report.playerId, report);
    }
    return best;
  }, [reports]);
  const list = (filter === "Saved" ? saved.flatMap(id => players[id] ?? []) : pool)
    .filter(player => (filter !== "Scouted" || scouted.has(player.id)) && (filter !== "Shortlisted" || marked.has(player.id)))
    .filter(player => (player.name + " " + player.role).toLowerCase().includes(query.trim().toLowerCase()))
    .sort((a, b) => getAuctionRating(b) - getAuctionRating(a) || a.name.localeCompare(b.name));
  const listRef = useRef<HTMLDivElement>(null);
  const [pageSize, setPageSize] = useState(1);
  useLayoutEffect(() => {
    const element = listRef.current;
    if (!element) return;
    const measure = () => {
      const rowHeight = parseFloat(getComputedStyle(element).getPropertyValue("--general-row-height"));
      if (rowHeight > 0) setPageSize(Math.max(1, Math.floor(element.clientHeight / rowHeight)));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  const currentPage = Math.min(page, Math.max(0, Math.ceil(list.length / pageSize) - 1));

  return <div className={s.generalTargets}>
    <div className={s.generalControls}>
      <input aria-label="Find a general target" placeholder="Search name or role…" value={query}
        onChange={event => { setQuery(event.target.value); setPage(0); }} />
      <div className={s.targetMode} role="group" aria-label="Filter general targets">
        {filters.map(option => <button key={option} type="button" aria-pressed={filter === option}
          onClick={() => { setFilter(option); setPage(0); }}>{option}</button>)}
      </div>
      <small>{saved.length} saved</small>
      {list.length > pageSize && <small className={s.generalPagination} aria-label="General Targets pages">
        <button aria-label="Previous targets" disabled={!currentPage} onClick={() => setPage(currentPage - 1)}>←</button>
        {currentPage + 1}/{Math.ceil(list.length / pageSize)}
        <button aria-label="Next targets" disabled={(currentPage + 1) * pageSize >= list.length} onClick={() => setPage(currentPage + 1)}>→</button>
      </small>}
    </div>
    {filter === "Scouted" && <div className={s.scoutedHeader}>
      <span>Player</span><span>Role</span>
      <div className={s.scoutedDetails}><span>Ability</span><span>Potential</span><span>Confidence</span></div>
      <span aria-hidden="true">Target</span>
    </div>}
    <div className={s.generalList} ref={listRef}>
      {list.slice(currentPage * pageSize, (currentPage + 1) * pageSize).map(player => <div className={s.generalRow} key={player.id}>
        <button className={s.generalName} onClick={() => open(player.id)}>{player.name}</button>
        <span>{player.role}</span>
        {filter === "Scouted" && scouted.has(player.id) ? (() => {
          const report = scouted.get(player.id)!;
          return <div className={s.scoutedDetails} tabIndex={0} data-game-tooltip={report.summary}>
            <span><b>{report.currentAbilityRange.join("–")}</b></span>
            <span><b>{report.potentialRange.join("–")}</b></span>
            <span><b>{Math.round(report.confidence)}%</b>{marked.has(player.id) && <b className={s.scoutedShortlist} aria-label="Shortlisted"> ★</b>}</span>
          </div>;
        })() : <div className={s.generalBadges}>
          {scouted.has(player.id) && <b>Scouted</b>}
          {marked.has(player.id) && <b>Shortlisted</b>}
          {!available.has(player.id) && <b>Unavailable</b>}
        </div>}
        <button onClick={() => onChange(targets.has(player.id)
          ? saved.filter(id => id !== player.id) : [...saved, player.id])}>
          {targets.has(player.id) ? "Remove" : "+ Add target"}
        </button>
      </div>)}
      {!list.length && <p>{filter === "Saved" && !query ? "Add targets from Scouted or Shortlisted." : "No matching players."}</p>}
    </div>
  </div>;
}
