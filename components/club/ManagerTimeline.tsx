"use client";

import { useEffect, useId, useRef, useState, type CSSProperties } from "react";
import { ArrowLeft, ArrowRight, ArrowLeftRight, CalendarDays, Flag, Medal, Star, Trophy, Users, Zap } from "lucide-react";
import ExpandableProfileTile from "@/components/player/ExpandableProfileTile";
import { dateKeyToLocalDate } from "@/lib/logic/careerCalendar";
import { formatLongDisplayDate } from "@/lib/logic/displayDate";
import type { ManagerTimelineEvent } from "@/lib/logic/managerTimeline";

function eventStyle(id: string) {
  if (id.startsWith("award:")) return { colour: "#d5a54f", Icon: Medal };
  if (id.startsWith("season:")) return { colour: "#d5a54f", Icon: Trophy };
  if (id.startsWith("trade:") || id.startsWith("signing:")) return { colour: "#60b8a2", Icon: ArrowLeftRight };
  if (id.startsWith("coach:") || id.startsWith("captain:") || id.startsWith("manager-captain:")) return { colour: "#a88bdb", Icon: Users };
  if (id.startsWith("match:")) return { colour: "#64acd4", Icon: Zap };
  return { colour: "var(--accent)", Icon: Flag };
}

const scrollButton = "grid size-8 shrink-0 place-items-center rounded border border-border bg-bg/70 text-text-primary transition-colors hover:enabled:border-accent hover:enabled:text-accent disabled:opacity-35";

function TimelineContent({ events, expanded }: { events: ManagerTimelineEvent[]; expanded: boolean }) {
  const track = useRef<HTMLDivElement>(null);
  const headingId = useId();
  const visible = expanded ? events : events.slice(-3);
  const seasons = Array.from(new Set(events.map((event) => event.season)));
  const groups = new Map<number, Array<{ event: ManagerTimelineEvent; index: number }>>();
  visible.forEach((event, index) => {
    const group = groups.get(event.season) ?? [];
    group.push({ event, index });
    groups.set(event.season, group);
  });
  const [scroll, setScroll] = useState({ position: 0, max: 0 });
  const measureScroll = () => {
    const list = track.current;
    if (!list) return;
    const max = Math.max(0, list.scrollWidth - list.clientWidth);
    const position = Math.min(max, Math.max(0, Math.round(list.scrollLeft)));
    setScroll((previous) => previous.position === position && previous.max === max ? previous : { position, max });
  };
  useEffect(() => {
    const list = track.current;
    if (!expanded || !list) return;
    const observer = new ResizeObserver(measureScroll);
    observer.observe(list);
    if (list.firstElementChild) observer.observe(list.firstElementChild);
    measureScroll();
    return () => observer.disconnect();
  }, [expanded, events.length]);

  const move = (direction: number) => {
    const list = track.current;
    if (!list) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    list.scrollBy({ left: direction * list.clientWidth * 0.75, behavior: reduced ? "auto" : "smooth" });
  };

  return <section className="flex h-full min-w-0 flex-col border-2 border-border bg-surface px-3 py-2 shadow-sm" aria-labelledby={headingId}>
    <div className="flex shrink-0 flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b border-border pb-1 pr-8">
      <h3 id={headingId} className="font-anton text-base uppercase text-text-primary">Manager timeline</h3>
      {expanded && <div className="flex items-center gap-1.5">
        <CalendarDays size={13} className="text-accent" aria-hidden="true" />
        <select defaultValue="" aria-label="Jump to season" className="mr-1 rounded border border-border bg-bg px-1.5 py-0.5 font-space-mono text-[10px] text-text-primary" onChange={(event) => {
          const list = track.current;
          const first = list?.querySelector<HTMLElement>(`[data-season="${Number(event.target.value)}"]`);
          if (list && first) list.scrollLeft = first.offsetLeft;
          event.target.value = "";
        }}>
          <option value="" disabled>Jump to season</option>
          {seasons.map((season) => <option key={season} value={season}>{season}</option>)}
        </select>
      </div>}
      {!expanded && visible.length > 0 && <span className="font-space-mono text-[9px] font-bold uppercase text-text-secondary">Recent milestones</span>}
    </div>
    {visible.length ? <div
      ref={track}
      tabIndex={0}
      role="region"
      aria-label={expanded ? "Career milestones, scroll horizontally" : "Recent career milestones"}
      onScroll={expanded ? measureScroll : undefined}
      className={`mt-1.5 min-h-0 flex-1 overflow-x-auto overflow-y-hidden rounded-md bg-[radial-gradient(ellipse_at_center,color-mix(in_srgb,var(--accent)_8%,var(--background)),var(--background))] ${expanded ? "[scrollbar-width:none] [&::-webkit-scrollbar]:hidden" : "snap-x"}`}
    >
      <ol className="relative flex h-full w-max min-w-full items-stretch before:pointer-events-none before:absolute before:inset-x-0 before:top-1/2 before:h-px before:bg-border">
        {Array.from(groups, ([season, group]) => <li key={season} data-season={season}
          className={`relative flex shrink-0 ${expanded ? "snap-start [&+li]:before:absolute [&+li]:before:inset-y-0 [&+li]:before:left-0 [&+li]:before:w-px [&+li]:before:bg-accent/40" : "grow"}`}
          style={expanded ? undefined : { flexGrow: group.length }}>
          {expanded && <div className="pointer-events-none absolute inset-x-0 top-2 z-20 px-2">
            <span className="sticky left-2 block w-fit rounded-full border border-accent/40 bg-surface px-2.5 py-0.5 font-space-mono text-xs font-bold text-accent shadow-md">{season}</span>
          </div>}
          <ol className="flex h-full grow items-stretch">
        {group.map(({ event, index }, groupIndex) => {
          const above = index % 2 === 0;
          const { colour, Icon } = eventStyle(event.id);
          return <li key={event.id}
            style={{ "--event-colour": colour } as CSSProperties}
            className={`relative grid min-w-0 shrink-0 snap-start grid-rows-[minmax(0,1fr)_1.25rem_minmax(0,1fr)] px-2 ${expanded ? "w-[clamp(270px,30vw,420px)] py-8" : "w-48 sm:flex-1 sm:basis-52"}`}>
            <div className={`relative z-10 min-h-0 overflow-clip rounded-md border shadow-sm ${event.championship ? "border-[#9c763b] bg-[#f6e8ca] text-[#342519] [background-image:repeating-linear-gradient(0deg,transparent_0px,transparent_3px,#6b472109_4px)]" : "border-border border-l-[3px] border-l-[var(--event-colour)] bg-[color-mix(in_srgb,var(--event-colour)_10%,var(--surface))]"} ${above ? "row-start-1 self-end" : "row-start-3 self-start"} ${expanded ? "min-h-[100px] px-3 py-3" : "max-h-full px-2 py-0.5"}`}>
              <Icon aria-hidden="true" size={expanded ? 100 : 48} className={`pointer-events-none absolute -bottom-4 -right-2 -rotate-12 ${event.championship ? "text-[#946527]/20" : "text-[color:var(--event-colour)] opacity-[0.12]"}`} />
              {event.championship && expanded && <div className="relative mb-1.5 flex items-center justify-between gap-2 border-b-2 border-double border-[#9c763b] pb-1">
                <span className="font-serif text-[11px] font-bold uppercase tracking-wider">Championship edition</span>
                <span className="font-space-mono text-[9px]">{event.season}</span>
              </div>}
              <div className="relative flex items-center gap-2">
                <span className={`grid shrink-0 place-items-center rounded ${event.championship ? "bg-[#dfc28b] text-[#69461e]" : "bg-bg/80 text-[color:var(--event-colour)]"} ${expanded ? "size-7" : "size-5"}`}><Icon size={expanded ? 15 : 12} aria-hidden="true" /></span>
                <div className="min-w-0">
                  {event.date && <time className={`block font-space-mono text-[8px] font-bold uppercase leading-tight ${event.championship ? "text-[#69461e]" : "text-text-secondary"}`} dateTime={event.date}>{formatLongDisplayDate(dateKeyToLocalDate(event.date), { month: "short", includeYear: false })}</time>}
                  <p className={`font-bold leading-tight ${event.championship ? "font-serif uppercase" : "text-text-primary"} ${expanded ? "text-sm" : "truncate text-xs"}`} title={expanded ? undefined : event.title}>{event.title}</p>
                </div>
              </div>
              {expanded && event.result && <p className={`relative mt-2 border-t pt-1.5 text-xs font-semibold leading-snug ${event.championship ? "border-[#9c763b]/60 font-serif" : "border-border/60 text-text-primary"}`}>{event.result}</p>}
              {expanded && event.detail && <p className={`relative mt-1.5 text-xs leading-snug ${event.championship ? "font-serif text-[#69461e]" : "text-text-secondary"}`}>{event.detail}</p>}
              {expanded && event.highlight && <p className={`relative mt-1.5 flex items-start gap-1.5 rounded px-1.5 py-1 text-[10px] font-semibold leading-tight ${event.championship ? "bg-[#dfc28b]/60" : "bg-bg/55 text-text-primary"}`}><Star size={11} className={`shrink-0 ${event.championship ? "text-[#69461e]" : "text-[color:var(--event-colour)]"}`} aria-hidden="true" />{event.highlight}</p>}
            </div>
            <div className="relative row-start-2">
              <span aria-hidden="true" className={`absolute left-1/2 h-1/2 w-px -translate-x-1/2 bg-[var(--event-colour)] ${above ? "top-0" : "bottom-0"}`} />
              <span aria-hidden="true" className="absolute left-1/2 top-1/2 z-10 size-2 -translate-x-1/2 -translate-y-1/2 rounded-full border border-bg bg-[var(--event-colour)] ring-2 ring-border" />
              {!expanded && groupIndex === 0 && <span className="absolute left-0 top-1/2 z-10 -translate-y-1/2 rounded-full border border-border bg-surface px-1.5 font-space-mono text-[8px] font-bold text-text-primary">{event.season}</span>}
            </div>
          </li>;
        })}
          </ol>
        </li>)}
      </ol>
    </div> : <p className="mt-2 text-xs text-text-secondary">Career milestones will appear here.</p>}
    {expanded && scroll.max > 0 && <div className="mt-2 flex shrink-0 items-center gap-2 rounded border border-border bg-bg/60 px-2 py-1">
      <button type="button" className={scrollButton} onClick={() => move(-1)} disabled={scroll.position <= 0} aria-label="Scroll timeline left"><ArrowLeft size={13} aria-hidden="true" /></button>
      <input type="range" min={0} max={scroll.max} step={1} value={scroll.position} aria-label="Timeline scroll position"
        className="h-8 min-w-0 flex-1 cursor-ew-resize appearance-none rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent [&::-webkit-slider-runnable-track]:h-2.5 [&::-webkit-slider-runnable-track]:rounded-full [&::-webkit-slider-runnable-track]:bg-surface2 [&::-webkit-slider-thumb]:-mt-1.5 [&::-webkit-slider-thumb]:h-[22px] [&::-webkit-slider-thumb]:w-10 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-bg [&::-webkit-slider-thumb]:bg-accent [&::-moz-range-track]:h-2.5 [&::-moz-range-track]:rounded-full [&::-moz-range-track]:bg-surface2 [&::-moz-range-thumb]:h-[18px] [&::-moz-range-thumb]:w-9 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-2 [&::-moz-range-thumb]:border-bg [&::-moz-range-thumb]:bg-accent"
        onChange={(event) => {
          const position = Number(event.currentTarget.value);
          if (track.current) track.current.scrollLeft = position;
          setScroll((previous) => ({ ...previous, position }));
        }} />
      <button type="button" className={scrollButton} onClick={() => move(1)} disabled={scroll.position >= scroll.max} aria-label="Scroll timeline right"><ArrowRight size={13} aria-hidden="true" /></button>
    </div>}
  </section>;
}

export default function ManagerTimeline({ events }: { events: ManagerTimelineEvent[] }) {
  return <div className="h-36 min-w-0 md:col-span-2 md:h-full">
    <ExpandableProfileTile label="manager timeline" fillViewport>
      {(expanded) => <TimelineContent events={events} expanded={expanded} />}
    </ExpandableProfileTile>
  </div>;
}
