import { useEffect, useId, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { CalendarDays, Clock3 } from "lucide-react";
import { addDaysToDateKey, dateKeyToLocalDate } from "@/lib/logic/careerCalendar";
import { formatLongDisplayDate, formatLongDatesInText } from "@/lib/logic/displayDate";
import { useGameStore } from "@/lib/store/gameStore";
import { seasonWindow } from "@/lib/logic/seasonAvailabilityReview";
import { getIplAvailability, iplAvailabilityWindow, isIplAuctionWithdrawn } from "@/lib/logic/matchAvailability";

export function MatchAvailabilityMarker({ playerId, season, date, auction = false, details = false }: {
  playerId: string;
  season: number;
  date?: string;
  auction?: boolean;
  details?: boolean;
}) {
  const periods = useGameStore(state => state.availabilityPeriods);
  const tooltipId = useId();
  const [position, setPosition] = useState<CSSProperties | null>(null);
  useEffect(() => {
    if (!position) return;
    const close = () => setPosition(null);
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") close();
    };
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("resize", close);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [position]);
  const period = getIplAvailability(playerId, season, date, periods);
  if (!period) return null;
  const iplSeason = auction ? seasonWindow(season) : undefined;
  const seasonStart = iplSeason?.opener;
  const availableFrom = seasonStart && period.status === "confirmed" && period.endsOn
    && (!period.startsOn || period.startsOn <= seasonStart) && period.endsOn >= seasonStart
    ? addDaysToDateKey(period.endsOn, 1)
    : undefined;
  const availableUntil = iplSeason && period.status === "confirmed" && period.startsOn
    && period.startsOn > iplSeason.opener && period.startsOn <= iplSeason.final
    && (!period.endsOn || period.endsOn >= iplSeason.final)
    ? addDaysToDateKey(period.startsOn, -1)
    : undefined;
  const label = period.reason === "Banned until 2028 auction" ? period.reason
    : period.status === "restricted" ? "Available with restrictions"
    : period.status === "provisional" ? (auction && period.reason === "International duty" ? "Call-up risk" : "Provisional")
    : auction && isIplAuctionWithdrawn(playerId, season, periods) ? "Withdrawn"
    : availableFrom ? "Late arrival"
    : availableUntil ? "Early departure"
    : auction && period.startsOn && period.endsOn ? "Partial absence"
    : "Unavailable";
  const formatAvailabilityDate = (dateKey: string) => formatLongDisplayDate(dateKeyToLocalDate(dateKey), {
    includeYear: !dateKey.startsWith(`${season}-`),
  }).replace(" ", " of ");
  const windowLabel = availableFrom ? `Will be available from the ${formatAvailabilityDate(availableFrom)}`
    : availableUntil ? `Won't be available after the ${formatAvailabilityDate(availableUntil)}`
    : formatLongDatesInText(iplAvailabilityWindow(period));
  const description = label === period.reason ? windowLabel : `${period.reason} · ${windowLabel}`;
  const show = (anchor: HTMLElement) => {
    const bounds = anchor.getBoundingClientRect();
    const above = bounds.bottom + 200 > window.innerHeight && bounds.top > window.innerHeight - bounds.bottom;
    setPosition({
      left: Math.max(8, Math.min(bounds.left, window.innerWidth - 328)),
      ...(above ? { bottom: window.innerHeight - bounds.top + 8 } : { top: bounds.bottom + 8 }),
    });
  };
  return (
    <span
      tabIndex={details ? undefined : 0}
      aria-describedby={position ? tooltipId : undefined}
      onPointerEnter={event => show(event.currentTarget)}
      onPointerLeave={event => { if (document.activeElement !== event.currentTarget) setPosition(null); }}
      onFocus={event => show(event.currentTarget)}
      onBlur={() => setPosition(null)}
      className={`inline-flex items-center gap-1 rounded-sm border px-1.5 py-0.5 font-space-mono text-[9px] font-bold leading-tight ${details ? "flex-wrap" : "shrink-0 whitespace-nowrap"} ${period.status === "confirmed" ? "border-danger/40 bg-danger/10 text-danger" : "border-warning/40 bg-warning/10 text-warning"}`}
    >
      {label}
      {details && <span className="font-normal text-text-secondary">· {description}{period.detail && ` · ${period.detail}`}</span>}
      {position && createPortal(
        <div id={tooltipId} role="tooltip" style={position} className="pointer-events-none fixed z-[10000] w-[300px] max-w-[calc(100vw_-_16px)] overflow-hidden rounded-lg border border-border bg-surface font-barlow text-text-primary shadow-xl">
          <div className={`flex items-center gap-2.5 border-b px-3.5 py-2.5 ${period.status === "confirmed" ? "border-danger/25 bg-danger/10 text-danger" : "border-warning/25 bg-warning/10 text-warning"}`}>
            <Clock3 aria-hidden="true" size={16} className="shrink-0" />
            <span className="text-sm font-bold">{label}</span>
          </div>
          <div className="space-y-2.5 px-3.5 py-3">
            {label !== period.reason && <div className="text-base font-bold leading-tight">{period.reason}</div>}
            <div className="flex items-start gap-2 rounded-md border border-border/60 bg-bg px-2.5 py-2 text-xs font-semibold leading-snug text-text-secondary">
              <CalendarDays aria-hidden="true" size={14} className="shrink-0 text-accent" />
              <span>{windowLabel}</span>
            </div>
            {period.detail && <p className="text-xs leading-relaxed text-text-secondary">{period.detail}</p>}
          </div>
        </div>,
        document.body,
      )}
    </span>
  );
}
