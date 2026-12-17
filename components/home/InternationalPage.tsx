"use client";
import dynamic from "next/dynamic";
import { isT20IRetiredOn, t20iRetirementDescription } from "@/lib/logic/internationalRetirements";
import { internationalMilestonesForSeason } from "@/lib/data/internationalMilestones";
import { internationalMatchVenues, worldCupHosts } from "@/lib/data/internationalVenues";
import { formatDisplayDate } from "@/lib/logic/displayDate";
import { useEffect, useMemo, useRef, useState } from "react";
import { Activity, ArrowDown, ArrowUp, BarChart3, CalendarDays, ChevronLeft, ChevronRight, Globe2, History, ListOrdered, MapPin, Search, Trophy, Users } from "lucide-react";
import { getInternationalLeaders,INTERNATIONAL_TEAMS,internationalProfileName,internationalProgrammePreview,internationalRankingMovement,internationalTeamName,orderedInternationalRankings,type InternationalCareerState,type InternationalFixture,type InternationalPlayerProfile,type InternationalPlayerStats,type InternationalSeries } from "@/lib/logic/international";
import { useGameStore } from "@/lib/store/gameStore";
import type { CareerStaffContract } from "@/lib/logic/staffContracts";

const InternationalTeamMap = dynamic(() => import("./InternationalTeamMap"), { ssr: false });

type View="overview"|"fixtures"|"teams"|"rankings"|"stats"|"worldcup"|"history"|"events";
const VIEWS = [
  ["overview", "Overview", Globe2],
  ["fixtures", "Fixtures", CalendarDays],
  ["events", "Events", Activity],
  ["teams", "Teams", Users],
  ["rankings", "Rankings", ListOrdered],
  ["stats", "Stats", BarChart3],
  ["worldcup", "World Cup", Trophy],
  ["history", "History", History],
] as const;
const CORE=new Set(["IND","AUS","ENG","SA","NZ","WI","SL"]);
const bowler=(p?:InternationalPlayerProfile)=>p?.role==="Pace Bowler"||p?.role==="Spin Bowler"||p?.role==="All-Rounder";
const team=(id:string)=>INTERNATIONAL_TEAMS.find(t=>t.id===id);
const score=(s?:[number,number])=>s?`${s[0]}/${s[1]}`:"—";
const overs=(b:number)=>`${Math.floor(b/6)}.${b%6}`;
function fixtureConditions(fixture: InternationalFixture, showBoundaries = false) {
  const pitch = internationalMatchVenues.pitch(fixture.pitchId);
  const venue = showBoundaries && internationalMatchVenues.venue(fixture.venueId);
  return [
    fixture.venue,
    pitch?.label,
    venue && `${venue.straightMetres} m straight / ${venue.wideMetres} m square`,
  ].filter(Boolean).join(" · ");
}

function t20iMatchLabel(matchNumber: number) {
  const lastTwo = matchNumber % 100;
  const suffix = lastTwo >= 11 && lastTwo <= 13 ? "th" : ({ 1: "st", 2: "nd", 3: "rd" } as Record<number, string>)[matchNumber % 10] ?? "th";
  return `${matchNumber}${suffix} T20I`;
}

export default function InternationalPage({career,onOpenFullPlayer}:{career:InternationalCareerState;onOpenFullPlayer?:(id:string)=>void}){
 const [view,setView]=useState<View>("overview"),[teamId,setTeamId]=useState<string|null>(null),[match,setMatch]=useState<InternationalFixture|null>(null),[light,setLight]=useState<string|null>(null),[query,setQuery]=useState("");
 const currentDate=useGameStore(state=>state.currentDate);
 const preview=useMemo(()=>internationalProgrammePreview(career.season+1),[career.season]);
 const programmeCareer=useMemo<InternationalCareerState>(()=>({...career,series:[...career.series,...preview.series],fixtures:[...career.fixtures,...preview.fixtures]}),[career,preview]);
 const played=useMemo(()=>career.fixtures.filter(f=>f.played).sort((a,b)=>b.date.localeCompare(a.date)),[career.fixtures]);
 const upcoming=useMemo(()=>programmeCareer.fixtures.filter(f=>!f.played).sort((a,b)=>a.date.localeCompare(b.date)),[programmeCareer.fixtures]);
 const leaders=useMemo(()=>getInternationalLeaders(career),[career]);
 const openPlayer=(id:string)=>{const p=career.profiles[id];if(p?.fullPlayerId&&onOpenFullPlayer)onOpenFullPlayer(p.fullPlayerId);else if(p)setLight(id)};
 const nav=(v:View)=>{setView(v);setTeamId(null)};
 const showTeamMap = !query && view === "teams" && !teamId;
 return <div className="flex h-full min-h-0 w-full min-w-0 flex-col overflow-hidden bg-bg">
  <header className="grid shrink-0 justify-items-start gap-0.5 bg-[var(--auction-status-bg)] px-4 py-2 text-white">
   <h2 className="font-anton text-base uppercase leading-none">International Cricket</h2>
   <p className="font-space-mono text-[9px] uppercase text-white/70">{INTERNATIONAL_TEAMS.length} teams · T20 internationals · {career.season}</p>
   <p className="text-[10px] font-semibold leading-tight">Bilateral series and ICC Men’s T20 World Cup</p>
  </header>
  <div className="flex shrink-0 flex-wrap items-center justify-between gap-x-4 border-b border-border bg-surface px-3 md:px-6">
   <nav aria-label="International pages" className="flex min-w-0 flex-wrap">
    {VIEWS.map(([v,label,Icon])=>(
     <button key={v} type="button" onClick={()=>{nav(v);setQuery("")}} aria-pressed={!query&&view===v}
      className={`flex items-center gap-2 whitespace-nowrap border-b-2 px-3 py-2 font-space-mono text-[8px] font-bold uppercase hover:text-accent md:px-4 md:py-3 ${!query&&view===v?"border-accent text-accent":"border-transparent text-text-secondary"}`}>
      <Icon size={13} aria-hidden="true" />{label}
     </button>
    ))}
   </nav>
   <label className="relative my-1 w-full shrink-0 sm:w-44">
    <Search aria-hidden="true" className="pointer-events-none absolute left-2.5 top-2 text-text-secondary" size={12}/>
    <input type="search" aria-label="Search international teams or players" value={query} onChange={e=>setQuery(e.target.value)}
     placeholder="Search teams or players" className="h-7 w-full rounded border border-border bg-bg pl-7 pr-2 text-[9px] outline-none focus:border-accent"/>
   </label>
  </div>
  <main className={`mx-auto min-h-0 w-full min-w-0 flex-1 ${showTeamMap ? "" : "max-w-[1500px] p-2 md:p-3"} ${!query&&view==="overview"?"overflow-y-auto":"overflow-hidden"}`}>{query?<SearchView q={query} career={career} team={id=>{setTeamId(id);setView("teams");setQuery("")}} player={openPlayer}/>:view==="overview"?<Overview career={programmeCareer} played={played} upcoming={upcoming} remaining={career.fixtures.length-played.length} leaders={leaders} match={setMatch} nav={nav} team={id=>{setTeamId(id);setView("teams")}} player={openPlayer}/>:view==="events"?<InternationalEvents date={currentDate}/>:view==="fixtures"?<Fixtures career={programmeCareer} match={setMatch}/>:view==="teams"?<Teams career={programmeCareer} selectedId={teamId} select={setTeamId} player={openPlayer} match={setMatch}/>:view==="rankings"?<Rankings career={career} select={id=>{setTeamId(id);setView("teams")}}/>:view==="stats"?<Stats career={career} player={openPlayer}/>:view==="worldcup"?<WorldCup career={career} match={setMatch}/>:<Archive career={career}/>}</main>
  {match&&<Scorecard fixture={match} career={career} close={()=>setMatch(null)} player={openPlayer}/>} {light&&<LightProfile p={career.profiles[light]} s={career.careerStats[light]} close={()=>setLight(null)}/>} 
 </div>
}

function InternationalEvents({ date }: { date: string }) {
  const year = Number(date.slice(0, 4));
  const end = `${year + 7}${date.endsWith("-02-29") ? "-02-28" : date.slice(4)}`;
  const ongoing = internationalMilestonesForSeason(year - 1).filter(event => (event.endsOn ?? event.startsOn) >= date);
  const calendar = Array.from({ length: 8 }, (_, offset) => {
    const calendarYear = year + offset;
    const events = internationalMilestonesForSeason(calendarYear)
      .filter(event => (event.endsOn ?? event.startsOn) >= date && event.startsOn <= end);
    return { year: calendarYear, events: offset === 0 ? [...ongoing, ...events] : events };
  }).filter(entry => entry.events.length);

  return (
    <section className="flex h-full min-h-0 flex-col gap-2">
      <header className="flex shrink-0 flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b border-border pb-1.5">
        <h2 className="font-anton text-base uppercase leading-tight">Upcoming international events</h2>
        <span className="font-space-mono text-[9px] font-bold text-text-secondary">{formatDisplayDate(date)} – {formatDisplayDate(end)}</span>
      </header>
      <div className="grid min-h-0 flex-1 auto-rows-[minmax(min-content,1fr)] gap-2 overflow-y-auto sm:grid-cols-2 xl:grid-cols-12">
        {calendar.map((entry, index) => (
          <article key={entry.year} className={`flex min-w-0 flex-col overflow-hidden rounded-xl border border-border bg-surface ${calendar.length % 2 && index === calendar.length - 1 ? "sm:col-span-2" : ""} ${calendar.length === 7 && index >= 4 ? "xl:col-span-4" : "xl:col-span-3"}`}>
            <h3 className="flex shrink-0 items-center justify-between gap-2 border-b border-border bg-bg/60 px-3 py-1.5 font-anton text-lg">
              {entry.year}<CalendarDays size={15} className="text-accent" aria-hidden="true" />
            </h3>
            <div className="flex flex-1 flex-col">
              {entry.events.map(event => (
                <div key={event.name + event.startsOn} className="flex flex-1 flex-col justify-center gap-0.5 border-b border-border/50 px-3 py-1.5 last:border-b-0">
                  <div className="flex flex-wrap items-center justify-between gap-x-2">
                    <h4 className="font-anton text-sm uppercase leading-tight">{event.name}</h4>
                    <span className="font-space-mono text-[8px] font-bold uppercase text-accent">{event.format}</span>
                  </div>
                  <p className="flex flex-wrap items-center gap-x-2 text-[10px] text-text-secondary">
                    <span>{event.window}</span>{event.projected && <span className="font-space-mono text-[8px] uppercase">Projected dates</span>}
                  </p>
                  <p className="flex items-start gap-1.5 text-[10px] font-bold leading-tight">
                    <MapPin size={12} className="shrink-0 text-accent" aria-hidden="true" />{event.hosts.join(" · ") || "Host to be confirmed"}
                  </p>
                </div>
              ))}
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
function Panel({children,className=""}:{children:React.ReactNode;className?:string}){return <section className={`rounded-xl border border-border bg-surface ${className}`}>{children}</section>}
function Title({over,title,action}:{over?:string;title:string;action?:React.ReactNode}){return <div className="flex items-end justify-between gap-3"><div>{over&&<p className="font-space-mono text-[7px] font-bold uppercase text-accent">{over}</p>}<h2 className="font-anton text-xl uppercase">{title}</h2></div>{action}</div>}
function Metric({v,l}:{v:string|number;l:string}){return <div className="rounded-lg border border-border bg-bg p-3"><b className="font-anton text-xl">{v}</b><p className="font-space-mono text-[6px] uppercase text-text-secondary">{l}</p></div>}
function Empty({children}:{children:React.ReactNode}){return <div className="grid min-h-24 place-items-center rounded-lg border border-dashed border-border bg-bg text-[10px] text-text-secondary">{children}</div>}
function Pager({page,pages,setPage}:{page:number;pages:number;setPage:(page:number)=>void}){if(pages<=1)return null;return <div className="flex shrink-0 items-center justify-end gap-2"><button type="button" aria-label="Previous page" disabled={page===0} onClick={()=>setPage(Math.max(0,page-1))} className="grid size-7 place-items-center rounded border border-border disabled:opacity-30"><ChevronLeft size={13}/></button><span className="font-space-mono text-[7px] font-bold uppercase">{page+1} / {pages}</span><button type="button" aria-label="Next page" disabled={page>=pages-1} onClick={()=>setPage(Math.min(pages-1,page+1))} className="grid size-7 place-items-center rounded border border-border disabled:opacity-30"><ChevronRight size={13}/></button></div>}

interface OverviewProps {
  career: InternationalCareerState;
  played: InternationalFixture[];
  upcoming: InternationalFixture[];
  remaining: number;
  leaders: ReturnType<typeof getInternationalLeaders>;
  match: (fixture: InternationalFixture) => void;
  nav: (view: View) => void;
  team: (id: string) => void;
  player: (id: string) => void;
}

function Overview({ career, played, upcoming, remaining, leaders, match, nav, team: openTeam, player }: OverviewProps) {
  const next = upcoming[0];
  const rankings = orderedInternationalRankings(career.rankings).slice(0, 10);
  const movement = useMemo(() => internationalRankingMovement(career), [career]);
  const activeSeries = career.series.filter(series => !series.completed).slice(0, 2);
  const batting = leaders.batting.slice(0, 4);
  const bowling = leaders.bowling.filter(([id]) => bowler(career.profiles[id])).slice(0, 4);

  return (
    <div className="grid min-h-full grid-cols-12 gap-2 lg:grid-rows-[auto_auto_minmax(min-content,1fr)]">
      <Panel className="col-span-12 border-2 border-accent/40 px-3 py-2 lg:col-span-7">
        <Title over="International centre" title={next ? `Next match · ${formatDisplayDate(next.date)}` : "Programme complete"} />
        {next && (
          <div className="mt-1.5">
            <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3">
              <button type="button" className="min-w-0 truncate text-right font-anton text-xl uppercase hover:text-accent" onClick={() => openTeam(next.teamA)}>
                {internationalTeamName(next.teamA)}
              </button>
              <span className="font-space-mono text-[9px] text-text-secondary">VS</span>
              <button type="button" className="min-w-0 truncate text-left font-anton text-xl uppercase hover:text-accent" onClick={() => openTeam(next.teamB)}>
                {internationalTeamName(next.teamB)}
              </button>
            </div>
            <p className="mt-0.5 text-center text-[10px] text-text-secondary">{next.stage === "bilateral" ? t20iMatchLabel(next.matchNumber) : `${next.matchNumber} T20I`} · {next.venue}</p>
          </div>
        )}
        <dl className="mt-1.5 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {[
            { label: "Played", value: played.length },
            { label: "Remaining", value: remaining },
            { label: "Top runs", value: batting[0]?.[1].runs ?? 0 },
            { label: "Top wickets", value: bowling[0]?.[1].wickets ?? 0 },
          ].map(({ label, value }) => (
            <div key={label} className="flex flex-col-reverse rounded-lg border border-border bg-bg/60 px-1 py-0.5 text-center">
              <dt className="font-space-mono text-[7px] uppercase leading-tight text-text-secondary">{label}</dt>
              <dd className="font-anton text-xl leading-tight">{value}</dd>
            </div>
          ))}
        </dl>
      </Panel>

      <Panel className="col-span-12 flex flex-col px-3 py-2 lg:col-span-5">
        <Title title="Active series" action={<OverviewLink label="All fixtures" onClick={() => nav("fixtures")} />} />
        {activeSeries.length ? (
          <div className="mt-1.5 grid flex-1 grid-cols-1 gap-2 sm:grid-cols-2">
            {activeSeries.map(series => <SeriesCard key={series.id} s={series} career={career} />)}
          </div>
        ) : <p className="mt-2 text-[10px] text-text-secondary">No active series.</p>}
      </Panel>

      <Panel className="col-span-12 px-3 py-2 lg:col-span-7">
        <Title title="Latest results" action={<OverviewLink label="All fixtures" onClick={() => nav("fixtures")} />} />
        {played.length ? (
          <div className="mt-1.5 grid grid-cols-1 gap-2 sm:grid-cols-3">
            {played.slice(0, 3).map(fixture => <MatchCard key={fixture.id} f={fixture} click={() => match(fixture)} compact />)}
          </div>
        ) : <p className="mt-2 text-[10px] text-text-secondary">No results this season.</p>}
      </Panel>

      <Panel className="col-span-12 px-3 py-2 lg:col-span-5">
        <Title title="Season leaders" action={<OverviewLink label="All stats" onClick={() => nav("stats")} />} />
        {batting.length || bowling.length ? (
          <div className="mt-1.5 grid grid-cols-2 gap-2">
            <Leaders title="Runs" rows={batting} career={career} player={player} compact />
            <Leaders title="Wickets" rows={bowling} career={career} player={player} bowl compact />
          </div>
        ) : <p className="mt-2 text-[10px] text-text-secondary">No player stats this season.</p>}
      </Panel>

      <Panel className="col-span-12 flex flex-col px-3 py-2">
        <Title title="T20I rankings" action={<OverviewLink label="Full rankings" onClick={() => nav("rankings")} />} />
        {rankings.length ? (
          <div className="mt-1.5 grid flex-1 grid-cols-1 gap-2 sm:grid-cols-2">
            {[rankings.slice(0, 5), rankings.slice(5)].filter(rows => rows.length > 0).map((rows, column) => (
              <div key={rows[0][0]} className="grid auto-rows-fr overflow-hidden rounded-lg border border-border bg-bg/60">
                {rows.map(([id, rating], row) => (
                  <button key={id} type="button" onClick={() => openTeam(id)} className="grid w-full grid-cols-[1.75rem_minmax(0,1fr)_auto] items-center border-b border-border/60 px-2 py-0.5 text-left text-[10px] last:border-b-0 hover:bg-accent/10">
                    <span className="font-space-mono text-[8px] text-text-secondary">#{column * 5 + row + 1}</span>
                    <span className="flex min-w-0 items-center gap-1.5 pr-2">
                      <b className="truncate">{internationalTeamName(id)}</b>
                      <RankingMovement change={movement[id]} />
                    </span>
                    <b className="font-space-mono text-accent">{rating.toFixed(1)}</b>
                  </button>
                ))}
              </div>
            ))}
          </div>
        ) : <p className="mt-2 text-[10px] text-text-secondary">No team rankings available.</p>}
      </Panel>
    </div>
  );
}

function OverviewLink({ label, onClick }: { label: string; onClick: () => void }) {
  return <button type="button" onClick={onClick} className="shrink-0 font-space-mono text-[8px] font-bold uppercase text-accent hover:underline">{label}</button>;
}

function Hero({id,right,click}:{id:string;right?:boolean;click:()=>void}){return <button onClick={click} className={right?"min-w-0 text-right":"min-w-0 text-left"}><small className="text-text-secondary">{team(id)?.shortName??id}</small><h2 className="truncate font-anton text-2xl uppercase sm:text-4xl">{internationalTeamName(id)}</h2></button>}
function SeriesCard({ s, career }: { s: InternationalSeries; career: InternationalCareerState }) {
  return (
    <div className="flex min-w-0 flex-col justify-center rounded-lg border border-border bg-bg/60 p-2">
      <p className="font-space-mono text-[7px] uppercase text-accent">{s.matchCount}-match series</p>
      <div className="mt-1 grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-1.5 text-[10px] leading-tight">
        <b>{internationalTeamName(s.hostCountry)}</b>
        <strong className="whitespace-nowrap font-anton text-lg">{s.homeWins}–{s.awayWins}</strong>
        <b className="text-right">{internationalTeamName(s.touringCountry)}</b>
      </div>
      <div className="mt-2 flex gap-1" aria-hidden="true">
        {s.fixtureIds.map(id => {
          const fixture = career.fixtures.find(entry => entry.id === id);
          return <span key={id} className={`h-1 flex-1 rounded ${!fixture?.played ? "bg-text-secondary/25" : fixture.winner === s.hostCountry ? "bg-accent" : "bg-text-secondary"}`} />;
        })}
      </div>
    </div>
  );
}

function MatchCard({ f, click, compact = false }: { f: InternationalFixture; click: () => void; compact?: boolean }) {
  return (
    <button type="button" onClick={click} disabled={!f.played} className={`min-w-0 rounded-lg border border-border bg-bg/60 text-left hover:border-accent disabled:hover:border-border ${compact ? "p-2" : "p-3"}`}>
      <div className="flex justify-between gap-1 font-space-mono text-[8px] uppercase text-text-secondary">
        <span>{formatDisplayDate(f.date)}</span><span className="text-right text-accent">{f.stage.replaceAll("-", " ")}</span>
      </div>
      {([[f.teamA, f.scoreA], [f.teamB, f.scoreB]] as const).map(([id, innings]) => (
        <div key={id} className={`flex justify-between gap-2 text-[10px] ${compact ? "mt-1" : "mt-2"} ${f.winner === id ? "font-bold" : ""}`}>
          <span className="truncate">{internationalTeamName(id)}</span><span>{score(innings)}</span>
        </div>
      ))}
      {compact && <div className="mt-1.5 border-t border-border pt-1 text-right font-space-mono text-[8px] uppercase text-accent">Scorecard ›</div>}
    </button>
  );
}

function Leaders({ title, rows, career, player, bowl = false, compact = false }: {
  title: string;
  rows: Array<[string, InternationalPlayerStats]>;
  career: InternationalCareerState;
  player: (id: string) => void;
  bowl?: boolean;
  compact?: boolean;
}) {
  return (
    <div className="min-w-0">
      <p className={`font-space-mono text-[7px] uppercase ${compact ? "text-accent" : "text-text-secondary"}`}>{title}</p>
      {rows.map(([id, stats], index) => (
        <button type="button" key={id} onClick={() => player(id)} className={`grid w-full grid-cols-[1rem_minmax(0,1fr)_auto] gap-1 border-b border-border/70 text-left text-[9px] hover:bg-accent/10 ${compact ? "py-0.5" : "py-2"}`}>
          <span>{index + 1}</span><b className="truncate">{internationalProfileName(career, id)}</b><b className="text-accent">{bowl ? stats.wickets : stats.runs}</b>
        </button>
      ))}
    </div>
  );
}


const TABLE_HEADER = "border-b border-border bg-bg/65 font-space-mono text-[8px] font-bold uppercase text-text-secondary";
const FILTER_SELECT = "h-8 rounded border border-border bg-surface px-2 text-[10px] text-text-primary";
const SUBPAGE_TOOLBAR = "flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-border pb-2";

const TABLE_HEADER_HEIGHT = 32;

function useTablePageSize(rowHeight: number, splitAt = Infinity) {
  const viewport = useRef<HTMLDivElement>(null);
  const [layout, setLayout] = useState({ size: 1, columns: 1 });

  useEffect(() => {
    const pane = viewport.current;
    if (!pane) return;
    const measure = () => {
      const columns = pane.clientWidth >= splitAt ? 2 : 1;
      const size = Math.max(1, Math.floor((pane.clientHeight - TABLE_HEADER_HEIGHT) / rowHeight)) * columns;
      setLayout(previous => previous.size === size && previous.columns === columns ? previous : { size, columns });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(pane);
    return () => observer.disconnect();
  }, [rowHeight, splitAt]);

  return { viewport, ...layout };
}

const FIXTURE_COLUMNS = "grid grid-cols-[1.1fr_1.4fr_1fr_5rem] items-center gap-3 px-3";

function Fixtures({ career, match }: { career: InternationalCareerState; match: (fixture: InternationalFixture) => void }) {
  const [mode, setMode] = useState<"fixtures" | "series">("fixtures");
  const [country, setCountry] = useState("all");
  const [status, setStatus] = useState("all");
  const [selectedSeries, setSelectedSeries] = useState("all");
  const [openSeriesId, setOpenSeriesId] = useState<string | null>(null);
  const [page, setPage] = useState(0);
  const { viewport, size } = useTablePageSize(48);
  const seriesById = new Map(career.series.map(series => [series.id, series]));
  const fixturesBySeries = new Map<string, InternationalFixture[]>();
  for (const fixture of career.fixtures) {
    const fixtures = fixturesBySeries.get(fixture.seriesId);
    if (fixtures) fixtures.push(fixture);
    else fixturesBySeries.set(fixture.seriesId, [fixture]);
  }
  const openSeries = openSeriesId ? seriesById.get(openSeriesId) : undefined;
  const seriesView = mode === "series" && !openSeries;
  const availableSeries = career.series.filter(series => country === "all" || series.hostCountry === country || series.touringCountry === country);
  const filteredSeries = availableSeries.filter(series =>
    status === "all" || series.completed === (status === "completed")
  );
  const filteredFixtures = openSeries
    ? fixturesBySeries.get(openSeries.id) ?? []
    : career.fixtures.filter(fixture =>
        seriesById.has(fixture.seriesId)
        && (selectedSeries === "all" || fixture.seriesId === selectedSeries)
        && (country === "all" || fixture.teamA === country || fixture.teamB === country)
        && (status === "all" || fixture.played === (status === "completed"))
      );
  const total = seriesView ? filteredSeries.length : filteredFixtures.length;
  const pages = Math.max(1, Math.ceil(total / size));
  const safePage = openSeries ? 0 : Math.min(page, pages - 1);
  const start = safePage * size;
  const displayed = openSeries ? filteredFixtures : filteredFixtures.slice(start, start + size);

  return (
    <div className="flex h-full min-h-0 flex-col gap-2">
      <header className={SUBPAGE_TOOLBAR}>
        {openSeries ? (
          <>
            <div className="flex flex-wrap items-center gap-3">
              <button type="button" onClick={() => setOpenSeriesId(null)} className="inline-flex items-center gap-1 rounded border border-border bg-surface px-2 py-1.5 text-[9px] font-bold hover:border-accent">
                <ChevronLeft size={13} aria-hidden="true" />All series
              </button>
              <Title over={seriesDates(filteredFixtures)} title={seriesName(openSeries)} />
            </div>
            <p className="font-space-mono text-[10px] font-bold">{openSeries.matchCount} T20Is · {seriesResult(openSeries, filteredFixtures)}</p>
          </>
        ) : (
          <>
            <Title over={`${career.season} programme`} title="Fixtures and series" />
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex overflow-hidden rounded border border-border bg-surface" role="group" aria-label="Programme view">
                {(["fixtures", "series"] as const).map(value => (
                  <F key={value} a={mode === value} click={() => { setMode(value); setPage(0); }}>{value}</F>
                ))}
              </div>
              <div className="flex overflow-hidden rounded border border-border bg-surface" role="group" aria-label="Programme status">
                {["All", "Upcoming", "Completed"].map(label => (
                  <F key={label} a={status === label.toLowerCase()} click={() => { setStatus(label.toLowerCase()); setPage(0); }}>{label}</F>
                ))}
              </div>
              <select aria-label="Filter programme by team" value={country} onChange={event => { setCountry(event.target.value); setSelectedSeries("all"); setPage(0); }} className={FILTER_SELECT}>
                <option value="all">All teams</option>
                {INTERNATIONAL_TEAMS.map(team => <option key={team.id} value={team.id}>{team.name}</option>)}
              </select>
              {!seriesView && (
                <select aria-label="Filter fixtures by series" value={selectedSeries} onChange={event => { setSelectedSeries(event.target.value); setPage(0); }} className={`${FILTER_SELECT} max-w-full`}>
                  <option value="all">All series</option>
                  {availableSeries.map(series => <option key={series.id} value={series.id}>{series.season} · {series.touringCountry} tour of {series.hostCountry}</option>)}
                </select>
              )}
            </div>
          </>
        )}
      </header>
      <Panel className="flex min-h-0 flex-1 flex-col overflow-hidden">
        <div ref={viewport} className="min-h-0 flex-1 overflow-auto">
          <div className="flex min-h-full min-w-[36rem] flex-col">
            <div className={`${FIXTURE_COLUMNS} ${TABLE_HEADER} h-[32px] shrink-0`}>
              <span>{seriesView ? "Dates" : "Date / series"}</span><span>{seriesView ? "Tour" : "Teams / venue"}</span><span>{seriesView ? "Series result" : "Result"}</span><span className="text-right">{seriesView ? "Series" : "Match"}</span>
            </div>
            {seriesView
              ? filteredSeries.slice(start, start + size).map(series => {
                const fixtures = fixturesBySeries.get(series.id) ?? [];
                return (
                  <button key={series.id} type="button" onClick={() => setOpenSeriesId(series.id)} className={`${FIXTURE_COLUMNS} min-h-[48px] flex-1 border-b border-border/50 py-1 text-left text-[10px] last:border-b-0 hover:bg-accent/10`}>
                    <span className="font-space-mono font-bold">{seriesDates(fixtures)}</span>
                    <span><strong className="block">{seriesName(series)}</strong><span className="text-text-secondary">{fixtures.filter(fixture => fixture.played).length}/{series.matchCount} T20Is played</span></span>
                    <span className="font-bold text-accent">{seriesResult(series, fixtures)}</span>
                    <span className="text-right font-bold text-accent">View series ›</span>
                  </button>
                );
              })
              : displayed.map(fixture => <FixtureRow key={fixture.id} fixture={fixture} series={seriesById.get(fixture.seriesId)!} onMatch={match} />)}
            {!total && <p className="p-5 text-center text-[10px] text-text-secondary">{openSeries ? "No matches are scheduled for this series." : "No results match those filters."}</p>}
          </div>
        </div>
        {!openSeries && (
          <div className="flex shrink-0 items-center justify-between gap-2 border-t border-border px-3 py-1.5">
            <span className="font-space-mono text-[9px] text-text-secondary">{total ? `${start + 1}–${Math.min(start + size, total)} of ${total} ${mode}` : `0 ${mode}`}</span>
            <Pager page={safePage} pages={pages} setPage={setPage} />
          </div>
        )}
      </Panel>
    </div>
  );
}

function seriesName(series: InternationalSeries) {
  return `${internationalTeamName(series.touringCountry)} tour of ${internationalTeamName(series.hostCountry)}${series.developmentTeamId ? " · Development series" : ""}`;
}

function seriesDates(fixtures: InternationalFixture[]) {
  if (!fixtures.length) return "Dates pending";
  const dates = fixtures.map(fixture => fixture.date).sort();
  return dates[0] === dates.at(-1) ? formatDisplayDate(dates[0]) : `${formatDisplayDate(dates[0])} – ${formatDisplayDate(dates.at(-1))}`;
}

function seriesResult(series: InternationalSeries, fixtures: InternationalFixture[]) {
  const { awayWins, homeWins } = series;
  const tally = `${awayWins}–${homeWins}`;
  if (!series.completed) return fixtures.some(fixture => fixture.played) ? `In progress · ${tally}` : "Scheduled";
  if (awayWins === homeWins) return `Drawn · ${tally}`;
  return `${internationalTeamName(awayWins > homeWins ? series.touringCountry : series.hostCountry)} won · ${tally}`;
}

function FixtureRow({ fixture, series, onMatch }: {
  fixture: InternationalFixture;
  series: InternationalSeries;
  onMatch: (fixture: InternationalFixture) => void;
}) {
  return (
    <div className={`${FIXTURE_COLUMNS} min-h-[48px] flex-1 border-b border-border/50 py-1 text-[10px] last:border-b-0`}>
      <div>
        <p className="font-space-mono font-bold">{formatDisplayDate(fixture.date)}</p>
        <p className="text-text-secondary">{seriesName(series)} · {series.awayWins}–{series.homeWins}</p>
      </div>
      <div>
        <p className="font-bold">{internationalTeamName(fixture.teamA)} vs {internationalTeamName(fixture.teamB)}</p>
        <p className="text-text-secondary">{t20iMatchLabel(fixture.matchNumber)} · {fixtureConditions(fixture)}</p>
      </div>
      <div>
        <p className={fixture.played ? "font-bold text-accent" : "text-text-secondary"}>{fixture.played ? (fixture.winner ? `${internationalTeamName(fixture.winner)} won` : "No winner") : "Scheduled"}</p>
        {fixture.played && <p className="font-space-mono text-text-secondary">{score(fixture.scoreA)} · {score(fixture.scoreB)}</p>}
      </div>
      <div className="text-right">
        {fixture.played && <button type="button" className="rounded border border-border px-2 py-0.5 font-bold text-accent hover:border-accent" onClick={() => onMatch(fixture)}>Scorecard ›</button>}
      </div>
    </div>
  );
}


function Teams({ career, selectedId, select, player, match }: {
  career: InternationalCareerState;
  selectedId: string | null;
  select: (id: string | null) => void;
  player: OpenInternationalPlayer;
  match: (fixture: InternationalFixture) => void;
}) {
  const [pendingId, setPendingId] = useState("");
  const teams = INTERNATIONAL_TEAMS.filter(team => career.teams[team.id]).sort((a, b) => a.name.localeCompare(b.name));
  const activeId = career.teams[pendingId] ? pendingId : "";

  if (selectedId && career.teams[selectedId]) {
    return <Country key={selectedId} career={career} id={selectedId} back={() => { setPendingId(selectedId); select(null); }} player={player} match={match} />;
  }

  return (
    <section aria-label="International team map" className="relative grid h-full min-h-0 min-w-0 grid-rows-[minmax(0,1fr)_auto] lg:grid-cols-[minmax(0,3fr)_minmax(16rem,1fr)] lg:grid-rows-1">
      <div className="absolute right-3 top-3 z-10 flex max-w-[calc(100%-1.5rem)] flex-wrap items-center justify-end gap-2 rounded-lg border border-border bg-surface p-1.5 shadow-sm">
        <select aria-label="Select a national team" value={activeId} onChange={event => setPendingId(event.target.value)} className={`${FILTER_SELECT} max-w-full`}>
          <option value="">Choose a team</option>
          {teams.map(team => <option key={team.id} value={team.id}>{team.name}</option>)}
        </select>
        <button type="button" disabled={!activeId} onClick={() => select(activeId)} className="inline-flex h-8 items-center gap-1.5 rounded border border-accent bg-accent px-3 font-space-mono text-[9px] font-bold uppercase text-black enabled:hover:brightness-110 disabled:opacity-40">
          Open team <ChevronRight size={13} aria-hidden="true" />
        </button>
      </div>
      <div className="relative min-h-0 min-w-0">
        <InternationalTeamMap teams={teams} selectedId={activeId || null} select={setPendingId} />
        <footer className="pointer-events-none absolute inset-x-3 bottom-2 flex flex-wrap items-center justify-between gap-2 font-space-mono text-[8px] text-text-secondary">
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1"><span className="size-2 rounded-sm bg-text-primary" aria-hidden="true" />Playable team</span>
            <span className="inline-flex items-center gap-1"><span className="size-2 rounded-sm bg-accent" aria-hidden="true" />Selected team</span>
          </div>
          <span>Geography · SVG Maps · CC BY 4.0</span>
        </footer>
      </div>
      {activeId && <div className="min-w-0 px-3 pb-3 lg:self-center lg:pl-0 lg:pr-3"><NationalTeamPreview career={career} id={activeId} /></div>}
    </section>
  );
}

function NationalTeamPreview({ career, id }: { career: InternationalCareerState; id: string }) {
  const team = career.teams[id];
  const headCoach = useGameStore(state => Object.values(state.careerStaff.contracts).find(contract =>
    contract.status === "contracted" && contract.nationalTeamId === id && contract.nationalFormat === "t20" && contract.roles.includes("head_coach")));
  const ranking = orderedInternationalRankings(career.rankings).findIndex(([country]) => country === id) + 1;
  const fixtures = career.fixtures.filter(fixture => fixture.teamA === id || fixture.teamB === id);
  const next = fixtures.filter(fixture => !fixture.played).sort((a, b) => a.date.localeCompare(b.date))[0];
  const played = fixtures.filter(fixture => fixture.played).sort((a, b) => b.date.localeCompare(a.date));
  const latest = played[0];
  const wins = played.filter(fixture => fixture.winner === id).length;
  const losses = played.filter(fixture => fixture.winner && fixture.winner !== id).length;
  const opponent = (fixture: InternationalFixture) => internationalTeamName(fixture.teamA === id ? fixture.teamB : fixture.teamA);

  return (
    <aside aria-label="National team preview" aria-live="polite" className="min-w-0 overflow-hidden rounded-xl border border-border bg-surface">
      <header className="flex items-center justify-between gap-2 bg-[var(--auction-status-bg)] px-3 py-2 text-white">
        <h2 className="truncate font-anton text-xl uppercase">{internationalTeamName(id)}</h2>
        {ranking > 0 && <span className="shrink-0 font-space-mono text-[9px] font-bold">#{ranking} · {career.rankings[id].toFixed(1)}</span>}
      </header>
      <dl className="grid grid-cols-2 gap-x-3 gap-y-2 px-3 py-2.5">
        {[
          ["Head coach", headCoach?.fullName ?? "Vacant"],
          ["Squad", `${team.squad.length} players`],
          ["Captain", internationalProfileName(career, team.captainId)],
          ["Vice-captain", team.viceCaptainId ? internationalProfileName(career, team.viceCaptainId) : "—"],
        ].map(([label, value]) => (
          <div key={label} className="min-w-0">
            <dt className="text-[9px] text-text-secondary">{label}</dt>
            <dd className="truncate text-[11px] font-bold" title={value}>{value}</dd>
          </div>
        ))}
      </dl>
      <section className="border-t border-border px-3 py-2.5">
        <h3 className="font-space-mono text-[8px] font-bold uppercase text-accent">Season record</h3>
        <dl className="mt-1.5 grid grid-cols-3 gap-1.5">
          {[["Played", played.length], ["Won", wins], ["Lost", losses]].map(([label, total]) => (
            <div key={label} className="flex flex-col-reverse rounded border border-border/60 bg-bg/50 px-2 py-1">
              <dt className="font-space-mono text-[8px] uppercase text-text-secondary">{label}</dt>
              <dd className="font-anton text-base leading-tight">{total}</dd>
            </div>
          ))}
        </dl>
        {!!played.length && <div className="mt-2 flex flex-wrap items-center gap-1.5">
          <span className="mr-0.5 font-space-mono text-[8px] uppercase text-text-secondary">Recent form</span>
          {played.slice(0, 5).reverse().map(fixture => {
            const outcome = fixture.winner === id ? "Won" : fixture.winner ? "Lost" : "No result";
            const label = `${outcome} vs ${opponent(fixture)} · ${formatDisplayDate(fixture.date)}`;
            return <span key={fixture.id} title={label} className={`grid size-5 place-items-center rounded border border-current font-space-mono text-[8px] font-bold ${outcome === "Won" ? "text-success" : outcome === "Lost" ? "text-danger" : "text-text-secondary"}`}>
              <span className="sr-only">{label}</span><span aria-hidden="true">{outcome === "No result" ? "–" : outcome[0]}</span>
            </span>;
          })}
        </div>}
      </section>
      <div className="grid grid-cols-2 border-t border-border lg:grid-cols-1 lg:divide-y lg:divide-border/50">
        <div className="min-w-0 px-3 py-2">
          <h3 className="font-space-mono text-[8px] font-bold uppercase text-accent">Next fixture</h3>
          {next ? <div className="mt-0.5 text-[10px]"><p><strong>vs {opponent(next)}</strong><span className="ml-1.5 text-text-secondary">{formatDisplayDate(next.date)}</span></p><p className="truncate text-text-secondary" title={next.venue}>{next.venue}</p></div>
            : <p className="mt-0.5 text-[10px] text-text-secondary">No fixture scheduled</p>}
        </div>
        <div className="min-w-0 px-3 py-2">
          <h3 className="font-space-mono text-[8px] font-bold uppercase text-accent">Latest result</h3>
          {latest ? <div className="mt-0.5 text-[10px]">
            <p><strong>{latest.winner === id ? "Won" : latest.winner ? "Lost" : "No winner"} vs {opponent(latest)}</strong><span className="ml-1.5 text-text-secondary">{formatDisplayDate(latest.date)}</span></p>
            <p className="font-space-mono text-[9px] text-text-secondary">{score(latest.teamA === id ? latest.scoreA : latest.scoreB)} · {score(latest.teamA === id ? latest.scoreB : latest.scoreA)}</p>
          </div> : <p className="mt-0.5 text-[10px] text-text-secondary">No results this season</p>}
        </div>
      </div>
    </aside>
  );
}


const COUNTRY_TABS = [
  ["squad", "Squad"], ["xi", "Playing XI"], ["fixtures", "Fixtures"], ["stats", "Stats"], ["staff", "Staff"],
] as const;

type CountryTab = typeof COUNTRY_TABS[number][0];
type CountryState = InternationalCareerState["teams"][string];
type OpenInternationalPlayer = (id: string) => void;

function Country({ career, id, back, player, match }: {
  career: InternationalCareerState;
  id: string;
  back: () => void;
  player: OpenInternationalPlayer;
  match: (fixture: InternationalFixture) => void;
}) {
  const staffContracts = useGameStore(state => state.careerStaff.contracts);
  const [tab, setTab] = useState<CountryTab>("squad");
  const nationalStaff = Object.values(staffContracts).filter(contract =>
    contract.status === "contracted" && contract.nationalTeamId === id && contract.nationalFormat === "t20");
  const headCoach = nationalStaff.find(contract => contract.roles.includes("head_coach"));
  const team = career.teams[id];
  const rank = orderedInternationalRankings(career.rankings).findIndex(([country]) => country === id) + 1;
  if (!team) return <Empty>National programme unavailable.</Empty>;

  return (
    <div className="flex h-full min-h-0 flex-col gap-2">
      <Panel className="shrink-0 overflow-hidden">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 bg-[var(--auction-status-bg)] px-3 py-2 text-white">
          <button type="button" onClick={back} className="flex shrink-0 items-center gap-1 text-[9px] font-bold uppercase text-white/80 hover:text-white">
            <ChevronLeft size={13} aria-hidden="true" />Team map
          </button>
          <div className="min-w-0 flex-1">
            {rank > 0 && <p className="font-space-mono text-[9px] text-white/80">Rank #{rank} · {career.rankings[id].toFixed(1)}</p>}
            <h2 className="truncate font-anton text-xl uppercase leading-tight">{internationalTeamName(id)}</h2>
          </div>
          <div className="grid w-full grid-cols-3 gap-1.5 sm:w-auto">
            <LeaderBox l="Head coach" n={headCoach?.fullName ?? "Vacant"} />
            <LeaderBox l="Captain" n={internationalProfileName(career, team.captainId)} />
            <LeaderBox l="Vice-captain" n={team.viceCaptainId ? internationalProfileName(career, team.viceCaptainId) : "—"} />
          </div>
        </div>
        <nav aria-label="National team pages" className="grid grid-cols-5">
          {COUNTRY_TABS.map(([id, label]) => (
            <button key={id} type="button" aria-pressed={tab === id} onClick={() => setTab(id)}
              className={`min-w-0 border-b-2 px-1 py-1.5 font-space-mono text-[9px] font-bold uppercase leading-tight hover:text-accent ${tab === id ? "border-accent text-accent" : "border-transparent text-text-secondary"}`}>
              {label}
            </button>
          ))}
        </nav>
      </Panel>
      <div className="min-h-0 flex-1 overflow-hidden">
        {tab === "squad" && <Squad career={career} team={team} player={player} />}
        {tab === "xi" && <XI career={career} team={team} player={player} />}
        {tab === "fixtures" && <CountryFixtures matches={career.fixtures.filter(fixture => fixture.teamA === id || fixture.teamB === id)} openMatch={match} />}
        {tab === "stats" && <CountryStats id={id} career={career} player={player} />}
        {tab === "staff" && <NationalStaffPanel staff={nationalStaff} />}
      </div>
    </div>
  );
}

function LeaderBox({ l, n }: { l: string; n: string }) {
  return (
    <div className="min-w-0 rounded border border-white/15 bg-white/10 px-2 py-1 leading-tight sm:w-36">
      <p className="text-[8px] text-white/70">{l}</p>
      <p className="truncate text-[10px] font-bold" title={n}>{n}</p>
    </div>
  );
}

interface CountryTableProps<T> {
  title: string;
  headings: string[];
  columns: string;
  rows: T[];
  rowKey: (row: T) => string;
  renderRow: (row: T, index: number) => React.ReactNode;
  onSelect?: (row: T) => void;
  empty: string;
  splitAt?: number;
  rowHeight?: 32 | 48;
}

function CountryTable<T>({ title, headings, columns, rows, rowKey, renderRow, onSelect, empty, splitAt, rowHeight = 32 }: CountryTableProps<T>) {
  const [page, setPage] = useState(0);
  const { viewport, size, columns: tableCount } = useTablePageSize(rowHeight, splitAt);
  const pages = Math.max(1, Math.ceil(rows.length / size));
  const safePage = Math.min(page, pages - 1);
  const start = safePage * size;
  const visible = rows.slice(start, start + size);
  const split = tableCount === 2 && visible.length > 1;
  const half = Math.ceil(visible.length / 2);
  const tables = split ? [visible.slice(0, half), visible.slice(half)] : [visible];

  return (
    <section aria-label={title} className="flex h-full min-h-0 min-w-0 flex-col overflow-hidden rounded-xl border border-border bg-surface">
      <header className="flex h-9 shrink-0 items-center justify-between gap-2 border-b border-border px-3">
        <h3 className="truncate font-anton text-base uppercase">{title}</h3>
        <Pager page={safePage} pages={pages} setPage={setPage} />
      </header>
      <div ref={viewport} className={`grid min-h-0 flex-1 ${split ? "grid-cols-2 divide-x divide-border" : "grid-cols-1"}`}>
        {tables.map((entries, table) => (
          <div key={table} className="flex min-h-0 min-w-0 flex-col">
            <div className={`${columns} ${TABLE_HEADER} grid h-[32px] shrink-0 items-center gap-2 px-3`}>
              {headings.map(heading => <span key={heading} className="truncate">{heading}</span>)}
            </div>
            {entries.map((row, index) => {
              const children = renderRow(row, start + index + (table === 1 ? half : 0));
              const className = `${columns} grid max-h-16 w-full flex-1 items-center gap-2 border-b border-border/50 px-3 text-left text-[10px] leading-tight last:border-b-0 ${rowHeight === 48 ? "min-h-[48px]" : "min-h-[32px]"}`;
              return onSelect
                ? <button key={rowKey(row)} type="button" onClick={() => onSelect(row)} className={`${className} hover:bg-accent/10`}>{children}</button>
                : <div key={rowKey(row)} className={className}>{children}</div>;
            })}
            {!entries.length && <p className="grid flex-1 place-items-center p-2 text-center text-[10px] text-text-secondary">{empty}</p>}
          </div>
        ))}
      </div>
    </section>
  );
}

function squadGroup(profile: InternationalPlayerProfile) {
  if (profile.role === "Batsman" || profile.role === "WK-Batsman") return profile.isOpener ? 0 : 1;
  if (profile.role === "All-Rounder") return 2;
  return profile.role === "Pace Bowler" ? 3 : 4;
}

const SQUAD_GROUPS = ["Opener", "Top / middle order", "All-rounder", "Pace bowler", "Spin bowler"];

function Squad({ career, team, player }: { career: InternationalCareerState; team: CountryState; player: OpenInternationalPlayer }) {
  const date = useGameStore(state => state.currentDate);
  const squad = team.squad.map(id => career.profiles[id]).filter(Boolean).sort((a, b) => squadGroup(a) - squadGroup(b));
  return (
    <CountryTable title="National squad" headings={["Player", "Group", "Season"]} columns="grid-cols-[minmax(0,1.4fr)_minmax(0,.65fr)_7rem]" splitAt={820}
      rows={squad} rowKey={profile => profile.id} onSelect={profile => player(profile.id)} empty="No players in the squad."
      renderRow={profile => {
        const stats = career.seasonStats[profile.id];
        const status = isT20IRetiredOn(profile, date) ? "T20I retired" : profile.id === team.captainId ? "Captain" : team.pendingDebuts[profile.id] ? "Debut pending" : "";
        return (
          <>
            <span className="min-w-0">
              <span className="flex items-center gap-1.5">
                <strong className="truncate" title={profile.name}>{profile.name}</strong>
                {status && <span className="shrink-0 rounded bg-accent/10 px-1 text-[8px] uppercase text-accent">{status}</span>}
                {team.injuryReplacementIds?.includes(profile.id) && <span className="shrink-0 rounded bg-accent/10 px-1 text-[8px] uppercase text-accent">Injury replacement</span>}
              </span>
              <span className="block truncate text-[9px] text-text-secondary">{profile.role} · Age {profile.age} · Bats {profile.battingPositions?.join("/") || "lower order"}</span>
            </span>
            <span className="truncate text-text-secondary">{SQUAD_GROUPS[squadGroup(profile)]}</span>
            <strong className="whitespace-nowrap font-space-mono text-[9px]">{stats?.runs ?? 0} R · {stats?.wickets ?? 0} W</strong>
          </>
        );
      }} />
  );
}

const BOWLING_PHASES = [
  ["New ball", "powerplayBowling"], ["Middle overs", "middleOversBowling"], ["Death overs", "deathBowling"],
] as const;

function XI({ career, team, player }: { career: InternationalCareerState; team: CountryState; player: OpenInternationalPlayer }) {
  const xi = team.preferredXI.flatMap((id, index) => career.profiles[id] ? [{ profile: career.profiles[id], position: index + 1 }] : []);
  const bowlers = xi.map(row => row.profile).filter(bowler);
  const phaseOptions = BOWLING_PHASES.flatMap(([phase, attribute]) => [...bowlers]
    .sort((a, b) => (b[attribute] ?? 50) - (a[attribute] ?? 50))
    .slice(0, 2).map(profile => ({ phase, profile })));
  return (
    <div className="grid h-full min-h-0 grid-rows-[minmax(0,3fr)_minmax(0,2fr)] gap-2 md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] md:grid-rows-1">
      <CountryTable title="Preferred playing XI" headings={["#", "Player", "Position", "Bat", "Bowl"]} columns="grid-cols-[1.5rem_minmax(0,1fr)_minmax(0,.6fr)_2.5rem_2.5rem]"
        rows={xi} rowKey={row => row.profile.id} onSelect={row => player(row.profile.id)} empty="No lineup selected."
        renderRow={({ profile, position }) => (
          <>
            <span className="font-space-mono text-text-secondary">{position}</span>
            <strong className="truncate" title={profile.name}>{profile.name}{profile.id === team.captainId ? " (c)" : ""}</strong>
            <span className="truncate text-text-secondary">{position <= 2 ? "Opener" : position === 3 ? "No. 3" : position <= 6 ? "Middle order" : bowler(profile) ? "Bowler" : "All-rounder"}</span>
            <strong className="font-space-mono">{profile.batting}</strong><strong className="font-space-mono">{profile.bowling}</strong>
          </>
        )} />
      <CountryTable title="Bowling roles" headings={["Phase", "Player"]} columns="grid-cols-[minmax(0,.7fr)_minmax(0,1fr)]"
        rows={phaseOptions} rowKey={row => `${row.phase}:${row.profile.id}`} onSelect={row => player(row.profile.id)} empty="No bowling options selected."
        renderRow={({ phase, profile }) => <><span className="truncate text-text-secondary">{phase}</span><strong className="truncate" title={profile.name}>{profile.name}</strong></>} />
    </div>
  );
}

function CountryFixtures({ matches, openMatch }: { matches: InternationalFixture[]; openMatch: (match: InternationalFixture) => void }) {
  return (
    <CountryTable title="Fixtures" headings={["Date / stage", "Teams / venue", "Result", "Match"]} columns="grid-cols-[minmax(0,.65fr)_minmax(0,1.8fr)_minmax(0,1fr)_4.75rem]"
      rows={matches} rowKey={fixture => fixture.id} rowHeight={48} empty="No fixtures scheduled."
      renderRow={fixture => (
        <>
          <span className="min-w-0">
            <strong className="block truncate font-space-mono">{formatDisplayDate(fixture.date)}</strong>
            <span className="block truncate capitalize text-text-secondary">{fixture.stage === "bilateral" ? t20iMatchLabel(fixture.matchNumber) : fixture.stage.replaceAll("-", " ")}</span>
          </span>
          <span className="min-w-0">
            <strong className="block truncate">{internationalTeamName(fixture.teamA)} vs {internationalTeamName(fixture.teamB)}</strong>
            <span className="block truncate text-text-secondary" title={fixtureConditions(fixture)}>{fixtureConditions(fixture)}</span>
          </span>
          <span className="min-w-0">
            <strong className="block truncate text-accent">{fixture.played ? (fixture.winner ? `${internationalTeamName(fixture.winner)} won` : "No winner") : "Scheduled"}</strong>
            {fixture.played && <span className="block truncate font-space-mono text-text-secondary">{score(fixture.scoreA)} · {score(fixture.scoreB)}</span>}
          </span>
          {fixture.played && <button type="button" className="rounded border border-border px-1 py-1 text-[9px] font-bold text-accent hover:border-accent" onClick={() => openMatch(fixture)}>Scorecard ›</button>}
        </>
      )} />
  );
}

function CountryStats({ id, career, player }: { id: string; career: InternationalCareerState; player: OpenInternationalPlayer }) {
  const rows = Object.entries(career.seasonStats).filter(([playerId]) => career.profiles[playerId]?.countryId === id);
  return (
    <div className="grid h-full min-h-0 grid-rows-2 gap-2 sm:grid-cols-2 sm:grid-rows-1">
      {(["Batting", "Bowling"] as const).map(title => {
        const bowling = title === "Bowling";
        const leaders = bowling
          ? rows.filter(([playerId]) => bowler(career.profiles[playerId])).sort((a, b) => b[1].wickets - a[1].wickets)
          : [...rows].sort((a, b) => b[1].runs - a[1].runs);
        return (
          <CountryTable key={title} title={title} headings={["#", "Player", bowling ? "Wickets" : "Runs"]} columns="grid-cols-[1.5rem_minmax(0,1fr)_3.5rem]"
            rows={leaders} rowKey={([playerId]) => playerId} onSelect={([playerId]) => player(playerId)} empty="No season statistics yet."
            renderRow={([playerId, stats], index) => <><span className="font-space-mono text-text-secondary">{index + 1}</span><strong className="truncate">{internationalProfileName(career, playerId)}</strong><strong className="font-space-mono text-accent">{bowling ? stats.wickets : stats.runs}</strong></>} />
        );
      })}
    </div>
  );
}

function NationalStaffPanel({ staff }: { staff: CareerStaffContract[] }) {
  const ordered = [...staff].sort((a, b) => Number(b.roles.includes("head_coach")) - Number(a.roles.includes("head_coach")) || a.primaryRole.localeCompare(b.primaryRole));
  return (
    <CountryTable title="National coaching staff" headings={["Name", "Roles", "Contract ends"]} columns="grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)_minmax(0,.45fr)]"
      rows={ordered} rowKey={contract => contract.staffId} empty="No national coaches are currently assigned."
      renderRow={contract => (
        <>
          <strong className="truncate" title={contract.fullName}>{contract.fullName}</strong>
          <span className="truncate capitalize text-accent" title={contract.roles.join(", ").replaceAll("_", " ")}>{contract.roles.join(" · ").replaceAll("_", " ")}</span>
          <span className="truncate capitalize text-text-secondary">{contract.endSeason ?? "Rolling"}</span>
        </>
      )} />
  );
}


function PRow({p,s,badge,click}:{p:InternationalPlayerProfile;s?:InternationalPlayerStats;badge?:string;click:()=>void}){
 const retired=isT20IRetiredOn(p,useGameStore(state=>state.currentDate));
 const positions=Array.isArray(p.battingPositions)?p.battingPositions:[];
 const status=retired?"T20I retired":badge;
 return <button onClick={click} className="grid w-full min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-2 border-b border-border/60 py-2.5 text-left last:border-b-0 hover:bg-accent/5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent">
  <div className="min-w-0"><b className="block truncate text-[11px]">{p.name}</b>{status&&<span className={`rounded px-1.5 text-[7px] uppercase ${retired?"bg-slate-500/15 text-text-secondary":"bg-accent/10 text-accent"}`}>{status}</span>}<p className="truncate text-[9px] text-text-secondary">{p.role} · Age {p.age} · Bats {positions.join("/")||"lower order"}</p></div>
  <span className="shrink-0 text-[9px] font-semibold text-text-primary">{s?.runs??0} R · {s?.wickets??0} W</span>
 </button>;
}

function Rankings({ career, select }: { career: InternationalCareerState; select: (id: string) => void }) {
  const [page, setPage] = useState(0);
  const rows = orderedInternationalRankings(career.rankings);
  const movement = useMemo(() => internationalRankingMovement(career), [career]);
  const { viewport, size } = useTablePageSize(33);
  const pages = Math.max(1, Math.ceil(rows.length / size));
  const safePage = Math.min(page, pages - 1);
  const start = safePage * size;
  const columns = "grid grid-cols-[3rem_minmax(0,1fr)_5rem_6rem] items-center gap-2 px-3";

  return (
    <div className="flex h-full min-h-0 flex-col gap-2">
      <header className={SUBPAGE_TOOLBAR}>
        <Title over="Results-based table" title="T20I rankings" />
        <Pager page={safePage} pages={pages} setPage={setPage} />
      </header>
      <Panel className="flex min-h-0 flex-1 flex-col overflow-hidden">
        <div ref={viewport} className="flex min-h-0 flex-1 flex-col overflow-y-auto">
          <div className={`${columns} ${TABLE_HEADER} h-[32px] shrink-0`}>
            <span>#</span><span>Team</span><span>Rating</span><span>Programme</span>
          </div>
          {rows.slice(start, start + size).map(([id, rating], index) => (
            <button key={id} type="button" onClick={() => select(id)} className={`${columns} min-h-[33px] w-full flex-1 border-b border-border/50 text-left text-[10px] last:border-b-0 hover:bg-accent/10`}>
              <b className="font-space-mono">{start + index + 1}</b>
              <span className="flex min-w-0 items-center gap-1.5">
                <b className="truncate">{internationalTeamName(id)}</b>
                <RankingMovement change={movement[id]} />
              </span>
              <b className="font-space-mono text-accent">{rating.toFixed(2)}</b>
              <span className="text-text-secondary">{CORE.has(id) ? "Database" : "Lightweight"}</span>
            </button>
          ))}
          {!rows.length && <p className="p-5 text-center text-[10px] text-text-secondary">No team rankings available.</p>}
        </div>
      </Panel>
    </div>
  );
}

function RankingMovement({ change }: { change?: number }) {
  if (!change) return null;
  const Arrow = change > 0 ? ArrowUp : ArrowDown;
  const count = Math.abs(change);
  const label = `${change > 0 ? "Up" : "Down"} ${count} ${count === 1 ? "place" : "places"} on the latest matchday`;
  return (
    <span title={label} className={`inline-flex shrink-0 items-center gap-0.5 font-space-mono text-[9px] font-bold ${change > 0 ? "text-success" : "text-danger"}`}>
      <span className="sr-only">{label}</span>
      <Arrow size={11} aria-hidden="true" />
      <span aria-hidden="true">{change > 0 ? `+${change}` : `−${count}`}</span>
    </span>
  );
}

function Stats({ career, player }: { career: InternationalCareerState; player: (id: string) => void }) {
  const [scope, setScope] = useState("season");
  const [discipline, setDiscipline] = useState("batting");
  const [country, setCountry] = useState("all");
  const [page, setPage] = useState(0);
  const source = scope === "season" ? career.seasonStats : career.careerStats;
  const bowling = discipline === "bowling";
  const rows = Object.entries(source)
    .filter(([id]) => (country === "all" || career.profiles[id]?.countryId === country) && (!bowling || bowler(career.profiles[id])))
    .sort((a, b) => bowling ? b[1].wickets - a[1].wickets : b[1].runs - a[1].runs);
  const { viewport, size } = useTablePageSize(29);
  const pages = Math.max(1, Math.ceil(rows.length / size));
  const safePage = Math.min(page, pages - 1);
  const start = safePage * size;

  return (
    <div className="flex h-full min-h-0 flex-col gap-2">
      <header className={SUBPAGE_TOOLBAR}>
        <Title over={scope === "season" ? `IPL ${career.season - 1} final → IPL ${career.season} final` : "All international matches"} title="International statistics" />
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex overflow-hidden rounded border border-border bg-surface" aria-label="Statistics period">
            {["season", "career"].map(value => <F key={value} a={scope === value} click={() => { setScope(value); setPage(0); }}>{value}</F>)}
          </div>
          <div className="flex overflow-hidden rounded border border-border bg-surface" aria-label="Discipline">
            {["batting", "bowling"].map(value => <F key={value} a={discipline === value} click={() => { setDiscipline(value); setPage(0); }}>{value}</F>)}
          </div>
          <select aria-label="Filter statistics by country" value={country} onChange={event => { setCountry(event.target.value); setPage(0); }} className={FILTER_SELECT}>
            <option value="all">All countries</option>
            {INTERNATIONAL_TEAMS.map(team => <option key={team.id} value={team.id}>{team.name}</option>)}
          </select>
          <Pager page={safePage} pages={pages} setPage={setPage} />
        </div>
      </header>
      <Panel className="flex min-h-0 flex-1 flex-col overflow-hidden">
        <div ref={viewport} className="min-h-0 flex-1 overflow-auto">
          {rows.length ? (
            <StatTable rows={rows.slice(start, start + size)} start={start} career={career} player={player} bowl={bowling} />
          ) : <p className="p-5 text-center text-[10px] text-text-secondary">No statistics match those filters.</p>}
        </div>
      </Panel>
    </div>
  );
}

function F({ a, click, children }: { a: boolean; click: () => void; children: React.ReactNode }) {
  return <button type="button" aria-pressed={a} onClick={click} className={`border-r border-border px-3 py-2 font-space-mono text-[8px] font-bold uppercase last:border-r-0 ${a ? "bg-accent text-black" : "text-text-primary hover:bg-accent/10"}`}>{children}</button>;
}

function StatTable({rows,start=0,career,player,bowl=false}:{rows:Array<[string,InternationalPlayerStats]>;start?:number;career:InternationalCareerState;player:(id:string)=>void;bowl?:boolean}){return <table className="h-full w-full min-w-[38rem] table-fixed text-[10px]"><thead className={TABLE_HEADER}><tr className="h-[32px]"><th className="w-10">#</th><th className="w-48 text-left">Player</th><th>Team</th><th>Role</th><th>Mat</th>{bowl?<><th>Overs</th><th>Wkts</th><th>Avg</th><th>Econ</th><th>Best</th></>:<><th>Inn</th><th>Runs</th><th>Avg</th><th>SR</th><th>HS</th></>}</tr></thead><tbody>{rows.map(([id,s],i)=>{const p=career.profiles[id],d=s.innings-s.notOuts;return <tr key={id} className="border-b border-border/50 text-center last:border-b-0 hover:bg-accent/5"><td>{start+i+1}</td><td className="h-[29px] truncate text-left"><button onClick={()=>player(id)} className="max-w-full truncate font-bold hover:text-accent">{p?.name}</button></td><td>{p?.countryId}</td><td className="truncate">{p?.role}</td><td>{s.matches}</td>{bowl?<><td>{overs(s.bowlingBalls)}</td><td className="font-bold text-accent">{s.wickets}</td><td>{s.wickets?(s.runsConceded/s.wickets).toFixed(2):"—"}</td><td>{s.bowlingBalls?(s.runsConceded*6/s.bowlingBalls).toFixed(2):"—"}</td><td>{s.bestBowlingWickets}/{s.bestBowlingRuns}</td></>:<><td>{s.innings}</td><td className="font-bold text-accent">{s.runs}</td><td>{d?(s.runs/d).toFixed(2):"—"}</td><td>{s.balls?(s.runs*100/s.balls).toFixed(2):"—"}</td><td>{s.highestScore}</td></>}</tr>})}</tbody></table>}
type WorldCupView="overview"|"groups"|"super-eight"|"knockouts";
function WorldCup({career,match}:{career:InternationalCareerState;match:(f:InternationalFixture)=>void}){
 const [section,setSection]=useState<WorldCupView>("overview"),[groupPage,setGroupPage]=useState(0),[superPage,setSuperPage]=useState(0),games=career.fixtures.filter(f=>f.stage!=="bilateral"),played=games.filter(f=>f.played),upcoming=games.filter(f=>!f.played).sort((a,b)=>a.date.localeCompare(b.date)),latest=[...played].sort((a,b)=>b.date.localeCompare(a.date))[0],final=games.find(f=>f.stage==="final"),nextWorldCup=career.season%2===0?career.season+2:career.season+1;
 useEffect(()=>{setGroupPage(0);setSuperPage(0)},[career.season]);
 if (!career.qualifiers.length) return <WorldCupLanding career={career} nextEdition={nextWorldCup} />;
 const sections:Array<[WorldCupView,string]>=[["overview","Overview"],["groups","Groups"],["super-eight","Super Eight"],["knockouts","Knockouts"]];
 const groupGames=games.filter(f=>f.stage==="world-cup-group"),superGames=games.filter(f=>f.stage==="super-eight"),knockouts=games.filter(f=>f.stage==="semi-final"||f.stage==="final");
 return <div className="flex h-full min-h-0 min-w-0 flex-col gap-3"><Panel className="shrink-0 overflow-hidden"><div className="flex flex-wrap items-center gap-4 px-4 py-2"><div className="grid size-8 shrink-0 place-items-center rounded-lg bg-accent text-white"><Trophy size={16}/></div><div className="min-w-0 flex-1"><p className="font-space-mono text-[6px] font-bold uppercase tracking-widest text-accent">International championship</p><h2 className="truncate font-anton text-xl uppercase">T20 World Cup {career.season}</h2></div><div className="flex shrink-0 gap-4 text-right text-[7px]"><div><span className="block text-text-secondary">Played</span><b>{played.length}/{games.length}</b></div><div><span className="block text-text-secondary">Teams</span><b>{career.qualifiers.length+CORE.size}</b></div>{final?.played&&<div><span className="block text-text-secondary">Champions</span><b className="text-accent">{internationalTeamName(final.winner!)}</b></div>}</div></div><nav className="flex flex-wrap border-t border-border bg-bg/50 px-2">{sections.map(([id,label])=><button key={id} onClick={()=>setSection(id)} aria-pressed={section===id} className={`whitespace-nowrap border-b-2 px-4 py-2 font-space-mono text-[8px] font-bold uppercase hover:text-accent ${section===id?"border-accent text-accent":"border-transparent text-text-secondary"}`}>{label}</button>)}</nav></Panel>
 <div className="min-h-0 flex-1 overflow-auto">{section==="overview"&&<WorldCupOverview career={career} games={games} upcoming={upcoming} latest={latest} final={final} match={match}/>}
 {section==="groups"&&<div className="flex min-h-full flex-col gap-2"><Pager page={groupPage} pages={4} setPage={setGroupPage}/><StagePanel name={`Group ${groupPage+1}`} fs={groupGames.filter(f=>f.seriesId.endsWith(`group:${groupPage+1}`))} match={match}/></div>}
 {section==="super-eight"&&<div className="flex min-h-full flex-col gap-2"><Pager page={superPage} pages={2} setPage={setSuperPage}/><StagePanel name={`Super Eight · Group ${superPage+1}`} fs={superGames.filter(f=>f.seriesId.endsWith(`super:${superPage+1}`))} match={match}/></div>}
 {section==="knockouts"&&<KnockoutBracket fs={knockouts} match={match}/>}</div></div>
}
function WorldCupLanding({ career, nextEdition }: { career: InternationalCareerState; nextEdition: number }) {
  const editions = Array.from({ length: 4 }, (_, index) => {
    const year = nextEdition + index * 2;
    const event = internationalMilestonesForSeason(year).find(entry => entry.name === "T20 World Cup");
    return { year, hosts: event?.hosts ?? worldCupHosts(year).map(internationalTeamName) };
  });
  const champions = [...career.history]
    .filter(entry => entry.worldCupChampion)
    .sort((a, b) => b.season - a.season)
    .slice(0, 5);
  const stages = [
    { name: "Group stage", format: "4 groups of 5", detail: "The top two in each group advance." },
    { name: "Super Eight", format: "2 groups of 4", detail: "The top two in each group reach the semi-finals." },
    { name: "Knockouts", format: "2 semi-finals and a final", detail: "The final decides the champion." },
  ];

  return (
    <div className="h-full overflow-y-auto">
      <div className="grid min-h-full min-w-0 gap-2 lg:grid-cols-12 lg:grid-rows-[minmax(min-content,1.2fr)_minmax(min-content,1fr)_auto]">
        <section className="relative isolate flex flex-col justify-between overflow-hidden rounded-xl border border-accent/40 bg-[var(--auction-status-bg)] p-4 text-white lg:col-span-8">
          <Trophy className="pointer-events-none absolute -right-3 top-1/2 -z-10 size-48 -translate-y-1/2 text-white/10 md:right-3 md:size-64" aria-hidden="true" />
          <div>
            <p className="font-space-mono text-[9px] font-bold uppercase tracking-widest text-white/70">Next edition</p>
            <h2 className="mt-1 font-anton text-3xl uppercase leading-tight md:text-5xl">{nextEdition} T20 World Cup</h2>
            <p className="mt-2 flex items-center gap-1.5 text-xs font-semibold text-white/90">
              <MapPin size={15} aria-hidden="true" />{editions[0].hosts.join(" · ")}
            </p>
          </div>
          <dl className="mt-4 grid max-w-xl grid-cols-3 gap-2">
            {[["Teams", 20], ["Matches", 55], ["Places in the draw", 13]].map(([label, value]) => (
              <div key={label} className="flex flex-col-reverse rounded border border-white/30 bg-white/10 px-2 py-1.5">
                <dt className="font-space-mono text-[8px] uppercase text-white/80">{label}</dt>
                <dd className="font-anton text-xl">{value}</dd>
              </div>
            ))}
          </dl>
        </section>

        <Panel className="flex min-w-0 flex-col px-3 py-2 lg:col-span-4 lg:row-span-2">
          <Title title="Recent champions" />
          {champions.length ? (
            <ol className="mt-2 flex flex-1 flex-col">
              {champions.map((entry, index) => (
                <li key={entry.season} className={`flex flex-1 items-center justify-between gap-2 border-b border-border/50 px-2 py-2 last:border-b-0 ${index === 0 ? "rounded bg-accent/10" : ""}`}>
                  <span className="font-space-mono text-[10px] text-text-secondary">{entry.season}</span>
                  <strong className="flex items-center gap-1.5 text-sm">
                    {internationalTeamName(entry.worldCupChampion!)}{index === 0 && <Trophy size={14} className="text-accent" aria-hidden="true" />}
                  </strong>
                </li>
              ))}
            </ol>
          ) : <p className="mt-2 text-xs text-text-secondary">No completed tournaments yet.</p>}
        </Panel>

        <Panel className="flex min-w-0 flex-col px-3 py-2 lg:col-span-8">
          <Title title="Road to the final" />
          <ol className="mt-2 grid flex-1 gap-2 sm:grid-cols-3">
            {stages.map((stage, index) => (
              <li key={stage.name} className="flex flex-col justify-center rounded-lg border border-border bg-bg/60 px-3 py-2">
                <span className="font-space-mono text-[8px] font-bold uppercase text-accent">Stage {index + 1}</span>
                <h3 className="mt-0.5 font-anton text-lg uppercase">{stage.name}</h3>
                <p className="text-[10px] font-bold">{stage.format}</p>
                <p className="mt-0.5 text-[10px] leading-tight text-text-secondary">{stage.detail}</p>
              </li>
            ))}
          </ol>
          <p className="mt-2 text-[10px] text-text-secondary">Seven core nations enter automatically. The remaining 13 teams are drawn when the season begins.</p>
        </Panel>

        <Panel className="px-3 py-2 lg:col-span-12">
          <Title title="Upcoming hosts" />
          <div className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {editions.map(edition => (
              <div key={edition.year} className="rounded-lg border border-border bg-bg/60 px-3 py-2">
                <h3 className="font-anton text-lg leading-tight">{edition.year}</h3>
                <p className="mt-0.5 text-[10px] font-bold">{edition.hosts.join(" · ")}</p>
              </div>
            ))}
          </div>
        </Panel>
      </div>
    </div>
  );
}


function WorldCupOverview({career,games,upcoming,latest,final,match}:{career:InternationalCareerState;games:InternationalFixture[];upcoming:InternationalFixture[];latest?:InternationalFixture;final?:InternationalFixture;match:(f:InternationalFixture)=>void}){const stages=[{name:"Group stage",fs:games.filter(f=>f.stage==="world-cup-group"),total:40},{name:"Super Eight",fs:games.filter(f=>f.stage==="super-eight"),total:12},{name:"Knockouts",fs:games.filter(f=>f.stage==="semi-final"||f.stage==="final"),total:3}],field=Array.from(new Set(games.flatMap(f=>[f.teamA,f.teamB]))),feature=upcoming[0]??final??latest;return <div className="grid min-h-full min-w-0 gap-3 xl:grid-cols-[minmax(0,1.35fr)_minmax(18rem,.65fr)]"><div className="space-y-3"><Panel className="relative overflow-hidden p-5"><div className="absolute inset-y-0 right-0 w-1/3 bg-gradient-to-l from-accent/10"/><p className="relative font-space-mono text-[7px] font-bold uppercase text-accent">{final?.played?"Tournament complete":feature?.played?"Latest result":"Up next"}</p>{feature?<><div className="relative mt-3 grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3"><Hero id={feature.teamA} right click={()=>{}}/><b className="grid size-10 place-items-center rounded-full border border-border bg-bg font-anton">{feature.played?score(feature.scoreA):"VS"}</b><Hero id={feature.teamB} click={()=>{}}/></div><p className="relative mt-3 text-center text-[8px] text-text-secondary">{formatDisplayDate(feature.date)} · {feature.stage.replaceAll("-"," ")} · {feature.venue}</p>{feature.played&&<button onClick={()=>match(feature)} className="relative mx-auto mt-3 block text-[8px] font-bold uppercase text-accent">{internationalTeamName(feature.winner!)} won · View scorecard</button>}</>:<Empty>Fixtures will appear when the tournament is drawn.</Empty>}</Panel><Panel className="px-3 py-2"><Title over="Road to the final" title="Tournament progress"/><div className="mt-3 grid gap-2 sm:grid-cols-3">{stages.map((stage,i)=>{const done=stage.fs.filter(f=>f.played).length,total=stage.fs.length||stage.total,pct=Math.min(100,Math.round(done/total*100));return <div key={stage.name} className="rounded-lg border border-border bg-bg p-3"><div className="flex justify-between text-[7px]"><b>{i+1}. {stage.name}</b><span>{done}/{total}</span></div><div className="mt-2 h-1.5 overflow-hidden rounded bg-border"><div className="h-full bg-accent" style={{width:`${pct}%`}}/></div><p className="mt-2 text-[6px] uppercase text-text-secondary">{done===total&&stage.fs.length?"Complete":stage.fs.length?"In progress":"Awaiting draw"}</p></div>})}</div></Panel><Panel className="px-3 py-2"><Title over="Schedule" title="Next matches"/>{upcoming.length?<div className="mt-2 grid gap-2 sm:grid-cols-2">{upcoming.slice(0,6).map(f=><WorldCupMatch key={f.id} f={f} click={()=>match(f)}/>)}</div>:<Empty>No remaining fixtures.</Empty>}</Panel></div><Panel className="min-w-0 px-3 py-2"><Title over="20-team field" title="Qualified teams"/><div className="mt-3"><p className="mb-2 text-[7px] font-bold uppercase text-text-secondary">Core nations</p><div className="grid gap-1.5 sm:grid-cols-2 xl:grid-cols-1 2xl:grid-cols-2">{field.filter(id=>CORE.has(id)).map(id=><WorldCupTeam key={id} id={id}/>)}</div><p className="mb-2 mt-4 text-[7px] font-bold uppercase text-text-secondary">Qualifiers</p><div className="grid gap-1.5 sm:grid-cols-2 xl:grid-cols-1 2xl:grid-cols-2">{field.filter(id=>!CORE.has(id)).map(id=><WorldCupTeam key={id} id={id}/>)}</div></div></Panel></div>}
function WorldCupTeam({id}:{id:string}){return <div className="flex min-w-0 items-center gap-2 rounded border border-border bg-bg px-2.5 py-2 text-[8px]"><b className="grid size-7 shrink-0 place-items-center rounded bg-[var(--ink)] font-anton text-white">{team(id)?.shortName??id}</b><span className="truncate font-bold">{internationalTeamName(id)}</span></div>}
function WorldCupMatch({f,click}:{f:InternationalFixture;click:()=>void}){return <button onClick={()=>f.played&&click()} disabled={!f.played} className="min-w-0 rounded-lg border border-border bg-bg/60 p-2 text-left enabled:hover:border-accent disabled:cursor-default"><div className="flex justify-between gap-2 text-[6px] uppercase text-text-secondary"><span>{formatDisplayDate(f.date)}</span><span className="truncate">{f.stage.replaceAll("-"," ")}</span></div><div className="mt-2 grid min-w-0 grid-cols-[minmax(0,1fr)_auto] gap-2 text-[8px]"><b className="truncate">{internationalTeamName(f.teamA)}</b><b>{f.played?score(f.scoreA):""}</b><b className="truncate">{internationalTeamName(f.teamB)}</b><b>{f.played?score(f.scoreB):""}</b></div><p className="mt-1 truncate text-[7px] text-text-secondary">{f.venue}</p>{f.played?<p className="mt-2 truncate text-[8px] font-bold text-accent">{internationalTeamName(f.winner!)} won · View scorecard</p>:<p className="mt-2 text-[8px] font-bold text-text-secondary">Scheduled</p>}</button>}
function Group({name,fs,embedded=false}:{name:string;fs:InternationalFixture[];embedded?:boolean}){const ids=Array.from(new Set(fs.flatMap(f=>[f.teamA,f.teamB]))),rows=ids.map(id=>{const played=fs.filter(f=>f.played&&(f.teamA===id||f.teamB===id)),won=played.filter(f=>f.winner===id).length;return{id,p:played.length,w:won,l:played.length-won,pts:won*2}}).sort((a,b)=>b.pts-a.pts||b.w-a.w),content=<><Title title={name}/>{rows.length?<div className="mt-2 min-w-0 overflow-hidden rounded-lg border border-border"><div className={`grid grid-cols-[minmax(0,1fr)_2rem_2rem_2rem_2.5rem] px-2 py-1 ${TABLE_HEADER}`}><span>Team</span><span>P</span><span>W</span><span>L</span><span>Pts</span></div>{rows.map((r,i)=><div key={r.id} className={`grid grid-cols-[minmax(0,1fr)_2rem_2rem_2rem_2.5rem] border-b border-border/50 px-2 py-1 text-[10px] last:border-b-0 ${i<2?"font-bold":""}`}><span className="truncate">{internationalTeamName(r.id)}</span><span>{r.p}</span><span>{r.w}</span><span>{r.l}</span><span className={i<2?"text-accent":""}>{r.pts}</span></div>)}</div>:<Empty>Stage not drawn yet.</Empty>}</>;return embedded?<div className="min-w-0">{content}</div>:<Panel className="min-w-0 px-3 py-2">{content}</Panel>}
function StagePanel({name,fs,match}:{name:string;fs:InternationalFixture[];match:(f:InternationalFixture)=>void}){return <Panel className="min-h-0 min-w-0 flex-1 overflow-auto p-4"><Group name={name} fs={fs} embedded/><div className="mt-3 grid min-w-0 gap-2 sm:grid-cols-2 xl:grid-cols-5">{fs.map(f=><WorldCupMatch key={f.id} f={f} click={()=>match(f)}/>)}</div>{!fs.length&&<p className="mt-3 text-[8px] text-text-secondary">This stage will be drawn after the previous round is complete.</p>}</Panel>}
function KnockoutBracket({fs,match}:{fs:InternationalFixture[];match:(f:InternationalFixture)=>void}){const semis=fs.filter(f=>f.stage==="semi-final"),final=fs.find(f=>f.stage==="final");return <Panel className="min-w-0 px-3 py-2"><Title over="Final four" title="Knockout bracket"/><div className="mt-4 grid min-w-0 items-center gap-3 lg:grid-cols-[minmax(0,1fr)_2rem_minmax(0,1fr)]"><div className="space-y-3">{semis.map((f,i)=><div key={f.id}><p className="mb-1 text-[6px] font-bold uppercase text-text-secondary">Semi-final {i+1}</p><WorldCupMatch f={f} click={()=>match(f)}/></div>)}{!semis.length&&<Empty>Semi-finals will be drawn after the Super Eight.</Empty>}</div><div className="hidden text-center text-xl text-border lg:block">→</div><div><p className="mb-1 text-[6px] font-bold uppercase text-accent">Final</p>{final?<WorldCupMatch f={final} click={()=>match(final)}/>:<Empty>Finalists to be decided.</Empty>}</div></div></Panel>}
function Archive({career}:{career:InternationalCareerState}){const seasons=[{season:career.season,series:career.series,fixtures:career.fixtures,seasonStats:career.seasonStats,profileNames:Object.fromEntries(Object.entries(career.profiles).map(([id,p])=>[id,p.name])),worldCupChampion:career.fixtures.find(f=>f.stage==="final"&&f.played)?.winner,active:true},...[...career.history].reverse().map(h=>({...h,active:false}))],[selected,setSelected]=useState(seasons[0]?.season??career.season),entry=seasons.find(h=>h.season===selected)??seasons[0];if(!entry)return <Empty>No international history is available.</Empty>;const completedSeries=entry.series.filter(s=>s.completed),results=entry.fixtures.filter(f=>f.played).sort((a,b)=>b.date.localeCompare(a.date)),batting=Object.entries(entry.seasonStats??{}).sort((a,b)=>b[1].runs-a[1].runs).slice(0,5),bowling=Object.entries(entry.seasonStats??{}).filter(([id])=>{const p=career.profiles[id];return !p||bowler(p)}).sort((a,b)=>b[1].wickets-a[1].wickets).slice(0,5),name=(id:string)=>entry.profileNames?.[id]??internationalProfileName(career,id),final=entry.fixtures.find(f=>f.stage==="final"&&f.played);return <div className="flex h-full min-h-0 min-w-0 flex-col gap-2"><header className={SUBPAGE_TOOLBAR}><Title over="Results archive" title="International history"/><div className="flex max-w-full flex-wrap gap-1" aria-label="Archive season">{seasons.map(h=><button key={`${h.season}-${h.active}`} type="button" onClick={()=>setSelected(h.season)} aria-pressed={entry.season===h.season} className={`flex items-center gap-1.5 rounded border border-border px-2 py-1.5 font-space-mono text-[8px] uppercase ${entry.season===h.season?"border-accent bg-accent text-black":"bg-surface hover:border-accent"}`}><b>{h.season}</b><span>{h.active?"Current":"Complete"}</span></button>)}</div></header><div className="min-h-0 flex-1 overflow-y-auto"><div className="grid min-h-full min-w-0 grid-rows-[auto_auto_minmax(min-content,1fr)] gap-2"><Panel className="px-3 py-2"><div className="flex items-center justify-between gap-3"><div className="shrink-0"><p className="font-space-mono text-[6px] font-bold uppercase text-accent">IPL {entry.season-1} final → IPL {entry.season} final</p><h2 className="font-anton text-xl uppercase">{entry.season} international year</h2></div>{entry.worldCupChampion&&<div className="flex min-w-0 flex-wrap items-baseline justify-end gap-x-2 gap-y-0.5 rounded border border-accent/30 bg-accent/10 px-2 py-1 text-right leading-tight"><span className="font-space-mono text-[8px] uppercase text-text-secondary">World champions</span><b className="text-[10px] text-accent">{internationalTeamName(entry.worldCupChampion)}</b>{final&&<span className="text-[9px] text-text-secondary">beat {internationalTeamName(final.winner===final.teamA?final.teamB:final.teamA)} · {score(final.scoreA)} to {score(final.scoreB)}</span>}</div>}</div></Panel><div className="grid min-h-0 min-w-0 gap-2 sm:grid-cols-2"><Panel className="min-w-0 px-3 py-2"><Title over="Completed tours" title="Series results"/><div className="mt-1 space-y-1">{completedSeries.slice(0,6).map(s=>{const winner=s.homeWins===s.awayWins?"Drawn":`${internationalTeamName(s.homeWins>s.awayWins?s.hostCountry:s.touringCountry)} won`;return <div key={s.id} className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] gap-2 border-b border-border/60 py-1.5 text-[7px]"><span className="truncate">{internationalTeamName(s.touringCountry)} at {internationalTeamName(s.hostCountry)}</span><b>{winner} {s.homeWins}–{s.awayWins}</b></div>})}{!completedSeries.length&&<p className="text-[8px] text-text-secondary">No completed series yet.</p>}</div></Panel><Panel className="min-w-0 px-3 py-2"><Title over="Year leaders" title="Top performers"/><div className="mt-2 grid grid-cols-2 gap-4"><ArchiveLeaders title="Runs" rows={batting} name={name}/><ArchiveLeaders title="Wickets" rows={bowling} name={name} bowl/></div></Panel></div><Panel className="flex min-w-0 flex-col px-3 py-2"><Title over="Scorecards" title="Latest results"/><div className="mt-2 grid min-w-0 flex-1 grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-6">{results.slice(0,6).map(f=><div key={f.id} className="flex min-w-0 flex-col justify-center rounded border border-border bg-bg p-2"><div className="flex justify-between text-[6px] uppercase text-text-secondary"><span>{formatDisplayDate(f.date)}</span><span>{f.stage.replaceAll("-"," ")}</span></div><div className="mt-1 flex justify-between gap-2 text-[7px]"><span className="truncate">{internationalTeamName(f.teamA)}</span><b>{score(f.scoreA)}</b></div><div className="flex justify-between gap-2 text-[7px]"><span className="truncate">{internationalTeamName(f.teamB)}</span><b>{score(f.scoreB)}</b></div><p className="mt-1 truncate text-[6px] font-bold text-accent">{internationalTeamName(f.winner!)} won</p></div>)}</div></Panel></div></div></div>}
function ArchiveLeaders({title,rows,name,bowl=false}:{title:string;rows:Array<[string,InternationalPlayerStats]>;name:(id:string)=>string;bowl?:boolean}){return <div className="min-w-0"><p className="text-[7px] font-bold uppercase text-text-secondary">{title}</p>{rows.map(([id,s],i)=><div key={id} className="grid grid-cols-[1rem_minmax(0,1fr)_auto] border-b border-border/60 py-2 text-[8px]"><span>{i+1}</span><b className="truncate">{name(id)}</b><b className="text-accent">{bowl?s.wickets:s.runs}</b></div>)}</div>}

function Scorecard({fixture,career,close,player}:{fixture:InternationalFixture;career:InternationalCareerState;close:()=>void;player:(id:string)=>void}){const [i,setI]=useState<0|1>(0),inn=fixture.scorecard?.[i];return <div className="fixed inset-0 z-[110] bg-black/70 p-3 backdrop-blur" onMouseDown={close}><div className="mx-auto flex max-h-full max-w-6xl flex-col overflow-hidden rounded-xl bg-surface" onMouseDown={e=>e.stopPropagation()}><header className="bg-[var(--ink)] p-5 text-white"><div className="flex justify-between"><div><small>{formatDisplayDate(fixture.date)} · {fixtureConditions(fixture, true)}</small><h2 className="font-anton text-2xl uppercase">{internationalTeamName(fixture.teamA)} v {internationalTeamName(fixture.teamB)}</h2><p className="text-[9px] text-bg/60">{fixture.winner?`${internationalTeamName(fixture.winner)} won${fixture.wonInSuperOver ? " in a Super Over" : ""}`:"Scheduled"} · POTM {fixture.playerOfTheMatchId?internationalProfileName(career,fixture.playerOfTheMatchId):"—"}</p></div><button onClick={close} className="text-2xl">×</button></div><div className="mt-4 grid grid-cols-2 gap-3">{[[fixture.teamA,fixture.scoreA],[fixture.teamB,fixture.scoreB]].map(([id,s])=><div key={String(id)} className="rounded border border-white/15 p-3"><span>{internationalTeamName(String(id))}</span><b className="float-right font-anton text-xl">{score(s as [number,number]|undefined)}</b></div>)}</div></header><div className="flex border-b border-border">{([0,1] as const).map(x=><button key={x} onClick={()=>setI(x)} className={`px-5 py-3 text-[8px] uppercase ${i===x?"border-b-2 border-accent text-accent":""}`}>{internationalTeamName(x?fixture.teamB:fixture.teamA)}</button>)}</div><div className="overflow-y-auto p-5">{inn?<div className="grid gap-6 xl:grid-cols-2"><div><CardBat rows={inn.batting} career={career} player={player}/>{inn.extras !== undefined && <p className="mt-2 text-xs text-text-secondary">Extras {inn.extras}</p>}</div><CardBowl rows={inn.bowling} career={career} player={player}/></div>:<Empty>No scorecard yet.</Empty>}</div></div></div>}
function CardBat({rows,career,player}:{rows:Array<[string,number,number,0|1]>;career:InternationalCareerState;player:(id:string)=>void}){return <div><Title title="Batting"/>{rows.map(([id,r,b,d],i)=><button key={id} onClick={()=>player(id)} className="grid w-full grid-cols-[2rem_1fr_3rem_3rem_4rem] border-b border-border/60 py-2 text-left text-[9px]"><span>{i+1}</span><b>{internationalProfileName(career,id)}{d?"":"*"}</b><span>{r}</span><span>{b}</span><span>{b?(r*100/b).toFixed(1):"—"}</span></button>)}</div>}
function CardBowl({rows,career,player}:{rows:Array<[string,number,number,number]>;career:InternationalCareerState;player:(id:string)=>void}){return <div><Title title="Bowling"/>{rows.map(([id,b,r,w])=><button key={id} onClick={()=>player(id)} className="grid w-full grid-cols-[1fr_6rem_3rem_3rem_4rem] border-b border-border/60 py-2 text-left text-[9px]"><b>{internationalProfileName(career,id)}</b><span>{career.profiles[id]?.role}</span><span>{overs(b)}</span><b>{w}</b><span>{b?(r*6/b).toFixed(2):"—"}</span></button>)}</div>}
function LightProfile({p,s,close}:{p:InternationalPlayerProfile;s?:InternationalPlayerStats;close:()=>void}){const retired=isT20IRetiredOn(p,useGameStore(state=>state.currentDate));return <div className="fixed inset-0 z-[120] grid place-items-center bg-black/70 p-5" onMouseDown={close}><Panel className="w-full max-w-xl p-6"><button onClick={close} className="float-right text-2xl">×</button><small className="uppercase text-accent">Lightweight international profile</small><div className="flex flex-wrap items-center gap-2"><h2 className="font-anton text-2xl uppercase">{p.name}</h2>{retired&&<span className="rounded border border-slate-400/40 bg-slate-500/15 px-2 py-1 font-space-mono text-[7px] font-bold uppercase text-text-secondary">T20I retired</span>}</div>{retired&&<p className="mt-2 text-[9px] text-text-secondary">{t20iRetirementDescription(p)}</p>}<p className="text-[9px] text-text-secondary">{internationalTeamName(p.countryId)} · {p.role} · Age {p.age}</p><div className="mt-5 grid grid-cols-4 gap-2"><Metric v={p.batting} l="Batting"/><Metric v={p.bowling} l="Bowling"/><Metric v={s?.runs??0} l="Runs"/><Metric v={s?.wickets??0} l="Wickets"/></div></Panel></div>}
function SearchView({q,career,team:openTeam,player}:{q:string;career:InternationalCareerState;team:(id:string)=>void;player:(id:string)=>void}){const [page,setPage]=useState(0),x=q.toLowerCase(),ts=INTERNATIONAL_TEAMS.filter(t=>t.name.toLowerCase().includes(x)),ps=Object.values(career.profiles).filter(p=>p.name.toLowerCase().includes(x)),size=12,pages=Math.max(1,Math.ceil(ps.length/size)),safePage=Math.min(page,pages-1);return <Panel className="flex h-full min-h-0 flex-col p-4"><div className="flex shrink-0 items-end justify-between"><Title over="Search" title={`Results for “${q}”`}/><Pager page={safePage} pages={pages} setPage={setPage}/></div><div className="mt-3 grid min-h-0 flex-1 grid-cols-[16rem_minmax(0,1fr)] gap-5"><div className="min-h-0 overflow-hidden"><Title title="Teams"/>{ts.slice(0,10).map(t=><button key={t.id} onClick={()=>openTeam(t.id)} className="flex w-full justify-between border-b border-border py-2 text-[9px]"><b>{t.name}</b><ChevronRight size={13}/></button>)}</div><div className="grid min-h-0 grid-cols-2 content-start gap-x-4"><div className="col-span-2"><Title title="Players"/></div>{ps.slice(safePage*size,safePage*size+size).map(p=><PRow key={p.id} p={p} s={career.seasonStats[p.id]} click={()=>player(p.id)}/>)}</div></div></Panel>}
