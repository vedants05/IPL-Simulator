"use client";
import { formatDisplayDate, formatLongDisplayDate } from "@/lib/logic/displayDate";
import { useEffect, useMemo, useRef, useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight, History, Maximize2, Medal, Shield, Table2, Trophy, Users } from "lucide-react";
import { ensureSmatFixtureScorecard, SMAT_TEAMS, type SmatCareerState, type SmatFixture, type SmatInningsScorecard, type SmatSquadPlayer, type SmatStanding } from "@/lib/logic/smat";
import { smatMatchVenues } from "@/lib/data/smatVenues";
import type { InternationalCareerState } from "@/lib/logic/international";

import SmatSquads from "./SmatSquads";
import SmatLeadersModal from "./SmatLeadersModal";

type View="home"|"matches"|"tables"|"squads"|"history";
const teams=new Map(SMAT_TEAMS.map(t=>[t.id,t]));
const name=(id?:string)=>id?teams.get(id)?.name??id:"TBC";
const short=(id?:string)=>id?teams.get(id)?.shortName??id:"TBC";

const score=(m:SmatFixture,k:"A"|"B")=>{const s=k==="A"?m.scoreA:m.scoreB;return s?`${s.runs}/${s.wickets}`:"—"};
const stage=(m:SmatFixture)=>m.stage==="final"?"Elite Final":m.stage==="plate-final"?"Plate Final":m.stage==="super-league"?`Super League ${m.group.slice(1)}`:m.group==="Plate"?"Plate League":`Elite Group ${m.group}`;
const overs = (balls: number) => `${Math.floor(balls / 6)}.${balls % 6}`;

function SmatScorecard({ match, onClose }: { match: SmatFixture; onClose: () => void }) {
  const venue = smatMatchVenues.venue(match.venueId);
  const pitch = smatMatchVenues.pitch(match.pitchId);
  const innings: Array<[string, "A" | "B", SmatInningsScorecard]> = match.scorecard ? [
    [match.teamA, "A", match.scorecard.inningsA],
    [match.teamB, "B", match.scorecard.inningsB],
  ] : [];
  if (match.battingFirst === match.teamB) innings.reverse();
  return (
    <div className="fixed inset-0 z-[101] grid place-items-center bg-black/75 p-4" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label="SMAT scorecard" className="max-h-[92vh] w-full max-w-5xl overflow-y-auto rounded-xl bg-surface p-5" onClick={(event) => event.stopPropagation()}>
        <div className="flex items-start justify-between gap-3">
          <div>
            {venue && <p className="mb-1 text-xs text-text-secondary">{venue.name}, {venue.location}{pitch && ` · ${pitch.label}`} · {venue.straightMetres} m straight / {venue.wideMetres} m square</p>}
            <h3 className="font-anton text-xl uppercase">{name(match.teamA)} {score(match, "A")} · {name(match.teamB)} {score(match, "B")}</h3>
            {match.winner && <p className="mt-1 text-xs text-text-secondary">{name(match.winner)} won{match.wonInSuperOver ? " in a Super Over" : ""}</p>}
          </div>
          <button type="button" onClick={onClose} className="rounded border border-border px-2 py-1 text-xs">Close</button>
        </div>
        {innings.length === 0 && <p className="mt-4 text-sm text-text-secondary">Only the result was saved for this match.</p>}
        <div className="mt-4 grid gap-5 lg:grid-cols-2">
          {innings.map(([id, side, card]) => {
            const detailed = card.battersUsed !== undefined;
            const battingColumns = detailed ? "grid-cols-[minmax(0,1fr)_2.5rem_2rem_1.5rem_1.5rem_3rem]" : "grid-cols-[minmax(0,1fr)_2.5rem_2rem_3rem]";
            return (
              <section key={id} className="min-w-0">
                <h4 className="font-anton uppercase">{name(id)} batting</h4>
                <div className={`grid ${battingColumns} border-b border-border py-1 text-center font-space-mono text-[9px] font-bold`}>
                  <span className="text-left">Batter</span><span>R</span><span>B</span>
                  {detailed && <><span>4s</span><span>6s</span></>}<span>SR</span>
                </div>
                {card.batting.map((row, index) => {
                  if (detailed && index >= card.battersUsed!) return (
                    <div key={row.playerId} className="flex justify-between gap-2 border-b border-border/50 py-0.5 text-[10px] text-text-secondary">
                      <span>{row.name}</span><span className="shrink-0">Did not bat</span>
                    </div>
                  );
                  return (
                    <div key={row.playerId} className={`grid ${battingColumns} border-b border-border/50 py-0.5 text-center text-[10px] tabular-nums`}>
                      <span className="truncate text-left" title={row.name}>{row.name}</span>
                      <b>{row.runs}{detailed && !row.dismissed && <span title="Not out">*</span>}</b><span>{row.balls}</span>
                      {detailed && <><span>{row.fours ?? 0}</span><span>{row.sixes ?? 0}</span></>}
                      <span>{row.balls ? (row.runs * 100 / row.balls).toFixed(1) : "—"}</span>
                    </div>
                  );
                })}
                <div className="flex justify-between gap-2 border-b border-border py-1 text-[10px] font-bold">
                  <span>{detailed ? `Extras ${card.extras ?? 0} · * Not out` : "Total"}</span>
                  <span>{score(match, side)}{card.balls !== undefined ? ` (${overs(card.balls)} ov)` : ""}</span>
                </div>
                <h4 className="mt-3 font-anton uppercase">{name(side === "A" ? match.teamB : match.teamA)} bowling</h4>
                <div className="grid grid-cols-[minmax(0,1fr)_2rem_1.5rem_2rem_2rem_3rem] border-b border-border py-1 text-center font-space-mono text-[9px] font-bold">
                  <span className="text-left">Bowler</span><span>O</span><span>M</span><span>R</span><span>W</span><span>Econ</span>
                </div>
                {!card.bowling?.length && <p className="py-1 text-xs text-text-secondary">Bowling figures unavailable for this innings.</p>}
                {card.bowling?.map((row) => (
                  <div key={row.playerId} className="grid grid-cols-[minmax(0,1fr)_2rem_1.5rem_2rem_2rem_3rem] border-b border-border/50 py-0.5 text-center text-[10px] tabular-nums">
                    <span className="truncate text-left" title={row.name}>{row.name}</span><span>{overs(row.balls)}</span>
                    <span>{detailed ? row.maidens ?? 0 : "—"}</span><span>{row.runs}</span><b>{row.wickets}</b>
                    <span>{row.balls ? (row.runs * 6 / row.balls).toFixed(2) : "—"}</span>
                  </div>
                ))}
              </section>
            );
          })}
        </div>
      </div>
    </div>
  );
}

const tournamentGroups = [
  { id: "A", title: "Elite Group A" },
  { id: "B", title: "Elite Group B" },
  { id: "C", title: "Elite Group C" },
  { id: "D", title: "Elite Group D" },
  { id: "S1", title: "Super League 1" },
  { id: "S2", title: "Super League 2" },
  { id: "Plate", title: "Plate Division" },
  { id: "finals", title: "Finals" },
] as const;

function matchGroup(match: SmatFixture) {
  return match.stage === "final" || match.stage === "plate-final" ? "finals" : match.group;
}

const matchRowHeight = 48;
const matchFilterClass = "min-w-0 rounded border border-border bg-surface px-2 py-1.5 text-[11px] text-text-primary";
const matchColumns = "grid-cols-[minmax(0,1.15fr)_minmax(0,1.6fr)_minmax(0,1fr)] md:grid-cols-[minmax(0,1fr)_minmax(0,1.8fr)_minmax(0,1.8fr)_minmax(0,1.4fr)_minmax(0,0.85fr)]";

function TournamentMatches({ fixtures, onOpenMatch }: {
  fixtures: SmatFixture[];
  onOpenMatch: (match: SmatFixture) => void;
}) {
  const [group, setGroup] = useState("all");
  const [team, setTeam] = useState("all");
  const [status, setStatus] = useState("all");
  const [date, setDate] = useState("all");
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(1);
  const listBody = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const body = listBody.current;
    if (!body) return;
    const measurePage = () => {
      setPageSize(Math.max(1, Math.floor(body.clientHeight / matchRowHeight)));
    };
    measurePage();
    const observer = new ResizeObserver(measurePage);
    observer.observe(body);
    return () => observer.disconnect();
  }, []);

  const groupOptions = [{ id: "all", title: "All groups" }, ...tournamentGroups];
  const groupMatches = fixtures.filter(match => group === "all" || matchGroup(match) === group);
  const availableTeams = new Set(groupMatches.flatMap(match => [match.teamA, match.teamB]));
  const selectedTeam = availableTeams.has(team) ? team : "all";
  const matchingTeamAndStatus = groupMatches.filter(match =>
    (selectedTeam === "all" || match.teamA === selectedTeam || match.teamB === selectedTeam)
    && (status === "all" || match.played === (status === "results")),
  );
  const dates = Array.from(new Set(matchingTeamAndStatus.map(match => match.date))).sort();
  const selectedDate = dates.includes(date) ? date : "all";
  const matches = matchingTeamAndStatus.filter(match => selectedDate === "all" || match.date === selectedDate)
    .sort((a, b) => Number(a.played) - Number(b.played) || (a.played ? b.date.localeCompare(a.date) : a.date.localeCompare(b.date)));
  const pageCount = Math.max(1, Math.ceil(matches.length / pageSize));
  const currentPage = Math.min(page, pageCount - 1);
  const first = currentPage * pageSize;

  function changeGroup(id: string) {
    setGroup(id);
    if (team !== "all" && !fixtures.some(match => (id === "all" || matchGroup(match) === id) && (match.teamA === team || match.teamB === team))) setTeam("all");
    resetPageAndDate();
  }

  function resetPageAndDate() {
    setDate("all");
    setPage(0);
  }

  return (
    <section className="mx-auto flex h-full min-h-0 max-w-[1500px] flex-col gap-2" aria-label="Matches and results">
      <div className="flex shrink-0 items-stretch gap-2">
        <div className="hidden min-w-0 flex-1 grid-cols-9 overflow-hidden rounded border border-border bg-surface lg:grid" role="group" aria-label="Match group or stage">
          {groupOptions.map(({ id, title }) => (
            <button key={id} type="button" aria-pressed={group === id} onClick={() => changeGroup(id)} className="border-r border-border px-1 py-1.5 text-center font-space-mono text-[10px] font-bold uppercase leading-tight last:border-r-0 hover:bg-accent/10 aria-pressed:bg-accent aria-pressed:text-[var(--on-accent)]">{title}</button>
          ))}
        </div>
        <div className="grid flex-1 grid-cols-2 gap-1.5 sm:grid-cols-4 lg:flex lg:flex-none" role="group" aria-label="Match filters">
          <select aria-label="Match group or stage" className={`${matchFilterClass} lg:hidden`} value={group} onChange={event => changeGroup(event.target.value)}>
            {groupOptions.map(({ id, title }) => <option key={id} value={id}>{title}</option>)}
          </select>
          <select aria-label="Filter matches by team" className={`${matchFilterClass} lg:w-32`} value={selectedTeam} onChange={event => { setTeam(event.target.value); resetPageAndDate(); }}>
            <option value="all">All teams</option>
            {SMAT_TEAMS.filter(option => availableTeams.has(option.id)).map(option => <option key={option.id} value={option.id}>{option.name}</option>)}
          </select>
          <select aria-label="Filter matches by status" className={matchFilterClass} value={status} onChange={event => { setStatus(event.target.value); resetPageAndDate(); }}>
            <option value="all">All statuses</option>
            <option value="upcoming">Upcoming</option>
            <option value="results">Results</option>
          </select>
          <select aria-label="Filter matches by date" className={matchFilterClass} value={selectedDate} onChange={event => { setDate(event.target.value); setPage(0); }}>
            <option value="all">All dates</option>
            {dates.map(day => <option key={day} value={day}>{formatDisplayDate(day)}</option>)}
          </select>
        </div>
      </div>
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-lg border border-border bg-surface">
        <div className={`grid shrink-0 ${matchColumns} gap-2 border-b border-border bg-bg/60 px-3 py-1.5 font-space-mono text-[9px] font-bold uppercase text-text-secondary`} aria-hidden="true">
          <span>Date / Stage</span><span>Teams</span><span className="hidden md:block">Venue / Pitch</span><span className="hidden md:block">Result</span><span className="text-right">Match</span>
        </div>
        <div ref={listBody} className="grid min-h-0 flex-1 auto-rows-fr overflow-hidden">
          {matches.slice(first, first + pageSize).map(match => {
            const result = match.winner ? `${name(match.winner)} won${match.wonInSuperOver ? " · Super Over" : ""}` : "No result";
            const venue = smatMatchVenues.venue(match.venueId);
            const pitch = smatMatchVenues.pitch(match.pitchId);
            return (
              <div key={match.id} className={`grid min-h-0 ${matchColumns} items-center gap-2 border-b border-border/60 px-3 text-[11px] leading-tight last:border-b-0`}>
                <div className="min-w-0">
                  <div className="font-space-mono font-bold">{formatDisplayDate(match.date)}</div>
                  <div className="truncate text-[10px] text-text-secondary">
                    {stage(match)}{venue && <span className="md:hidden" title={`${venue.name}${pitch ? ` · ${pitch.label}` : ""}`}> · {venue.name}</span>}
                  </div>
                </div>
                <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] gap-x-2 md:max-w-sm">
                  {(["A", "B"] as const).map(side => {
                    const id = side === "A" ? match.teamA : match.teamB;
                    return <div key={side} className="contents">
                      <span title={name(id)} className={`truncate ${match.winner === id ? "font-bold" : ""}`}>{name(id)}</span>
                      {match.played && <span className="text-right font-space-mono font-semibold">{score(match, side)}</span>}
                      {!match.played && <span aria-hidden="true" />}
                    </div>;
                  })}
                </div>
                <div className="hidden min-w-0 md:block">
                  <div className="truncate" title={venue && `${venue.name}, ${venue.location}`}>{venue?.name ?? "—"}</div>
                  {pitch && <div className="truncate text-[10px] text-text-secondary" title={pitch.label}>{pitch.label}</div>}
                </div>
                <span className={`hidden truncate md:block ${match.winner ? "font-semibold text-success" : "text-text-secondary"}`}>{match.played ? result : "Scheduled"}</span>
                {match.played ? (
                  <button type="button" onClick={() => onOpenMatch(match)} aria-label={`Scorecard for ${name(match.teamA)} vs ${name(match.teamB)}, ${formatDisplayDate(match.date)}`} className="inline-flex items-center gap-0.5 justify-self-end rounded border border-border px-1.5 py-1 text-[10px] font-semibold text-accent hover:border-accent focus-visible:outline-accent">
                    Scorecard <ChevronRight size={11} aria-hidden="true" />
                  </button>
                ) : <span className="justify-self-end text-[10px] text-text-secondary">Upcoming</span>}
              </div>
            );
          })}
          {!matches.length && <p className="grid h-full place-items-center px-3 text-center text-xs text-text-secondary">{groupMatches.length ? "No matches meet these filters." : "Fixtures for this stage are pending."}</p>}
        </div>
        <footer className="flex shrink-0 items-center justify-between gap-2 border-t border-border bg-bg/60 px-3 py-1.5 text-[10px]">
          <span aria-live="polite">{matches.length ? `${first + 1}–${Math.min(first + pageSize, matches.length)} of ${matches.length} matches` : "0 matches"}</span>
          {pageCount > 1 && <div className="flex items-center gap-1" aria-label="Match pages">
            <button type="button" aria-label="Previous match page" disabled={currentPage === 0} onClick={() => setPage(currentPage - 1)} className="rounded border border-border p-1 hover:border-accent disabled:opacity-40"><ChevronLeft size={13} /></button>
            <select aria-label="Match page" className="rounded border border-border bg-surface px-1 py-1" value={currentPage} onChange={event => setPage(Number(event.target.value))}>
              {Array.from({ length: pageCount }, (_, index) => <option key={index} value={index}>{index + 1} / {pageCount}</option>)}
            </select>
            <button type="button" aria-label="Next match page" disabled={currentPage === pageCount - 1} onClick={() => setPage(currentPage + 1)} className="rounded border border-border p-1 hover:border-accent disabled:opacity-40"><ChevronRight size={13} /></button>
          </div>}
        </footer>
      </div>
    </section>
  );
}

function Table({rows,small=false,limit}:{rows:SmatStanding[];small?:boolean;limit?:number}){return <div className={`overflow-hidden rounded-lg border border-border bg-surface ${small ? "flex flex-1 flex-col" : ""}`}><div className={`grid grid-cols-[1.25rem_minmax(0,1fr)_1.5rem_1.5rem_2rem_3rem] bg-bg px-2 ${small ? "py-0.5" : "py-2"} font-space-mono text-[7px] font-bold uppercase text-text-secondary`}><span>#</span><span>Team</span><span>P</span><span>W</span><span>Pts</span><span>NRR</span></div>{rows.slice(0, limit ?? rows.length).map((r,i)=><div key={r.teamId} className={`grid grid-cols-[1.25rem_minmax(0,1fr)_1.5rem_1.5rem_2rem_3rem] border-t border-border/60 px-2 ${small ? "flex-1 items-center py-0.5" : "py-2"} text-[9px] ${i<2?"bg-accent/[.04]":""}`}><b className="text-accent">{i+1}</b><span className="truncate font-semibold">{name(r.teamId)}</span><span>{r.played}</span><span>{r.won}</span><b>{r.points}</b><span>{r.nrr>0?"+":""}{r.nrr.toFixed(3)}</span></div>)}</div>}
function Match({m,open,compact=false}:{m:SmatFixture;open:()=>void;compact?:boolean}){return <button disabled={!m.played} onClick={open} className={`w-full rounded-lg border border-border bg-surface ${compact ? "p-2" : "p-3"} text-left enabled:hover:border-accent`}><div className="flex justify-between font-space-mono text-[7px] font-bold uppercase text-text-secondary"><span>{formatDisplayDate(m.date)}</span><span className="text-accent">{stage(m)}</span></div><div className={`grid grid-cols-[1fr_auto] gap-1 text-[10px] ${compact ? "mt-1" : "mt-3"}`}><span className={m.winner===m.teamA?"font-bold":"text-text-secondary"}>{name(m.teamA)}</span><b>{score(m,"A")}</b><span className={m.winner===m.teamB?"font-bold":"text-text-secondary"}>{name(m.teamB)}</span><b>{score(m,"B")}</b></div>{m.played&&<div className={`flex justify-end border-t border-border font-space-mono text-[7px] uppercase text-accent ${compact ? "mt-1 pt-1" : "mt-2 pt-2"}`}>Scorecard <ChevronRight size={10}/></div>}</button>}
const Metric=({n,label,compact=false}:{n:number|string;label:string;compact?:boolean})=><div className={`rounded-lg border border-border bg-bg/60 text-center ${compact ? "px-1 py-0.5" : "p-3"}`}><div className={compact ? "font-anton text-[20px] leading-tight" : "font-anton text-[23px]"}>{n}</div><div className="font-space-mono text-[7px] uppercase leading-tight text-text-secondary">{label}</div></div>;

export default function SmatPage({career,onOpenFullPlayer,international,currentDate}:{career:SmatCareerState;onOpenFullPlayer?:(id:string)=>void;international?:InternationalCareerState|null;currentDate:string}){
 const [view,setView]=useState<View>("home"),[selectedMatch,setSelectedMatchRaw]=useState<SmatFixture|null>(null),[selectedPlayer,setSelectedPlayer]=useState<SmatSquadPlayer|null>(null),[historySeason,setHistorySeason]=useState<number|null>(career.history[0]?.season??null);
 const [showLeaders, setShowLeaders] = useState(false);
 const qualificationGrid = useRef<HTMLDivElement>(null);
 const [qualificationRows, setQualificationRows] = useState(6);
 const season=career.activeSeason,players=useMemo(()=>season?Object.values(season.squads).flat():[],[season]),byId=useMemo(()=>new Map(players.map(p=>[p.id,p])),[players]);
 useEffect(() => {
   const grid = qualificationGrid.current;
   if (!grid) return;
   const updateRows = () => {
     // Reserve room for the group label, table header and borders.
     setQualificationRows(Math.max(1, Math.min(6, Math.floor((grid.clientHeight - 32) / 18))));
   };
   updateRows();
   const observer = new ResizeObserver(updateRows);
   observer.observe(grid);
   return () => observer.disconnect();
 }, [view, Boolean(season)]);
 const leaders=useMemo(()=>season?Object.entries(season.playerStats).map(([id,s])=>({p:byId.get(id),s})).filter(x=>x.p):[],[season,byId]);
 const runs=[...leaders].sort((a,b)=>b.s.runs-a.s.runs),wickets=[...leaders].sort((a,b)=>b.s.wickets-a.s.wickets);
 const played=season?.fixtures.filter(m=>m.played).sort((a,b)=>b.date.localeCompare(a.date))??[],upcoming=season?.fixtures.filter(m=>!m.played).sort((a,b)=>a.date.localeCompare(b.date))??[];
 const archive=career.history.find(a=>a.season===historySeason)??career.history[0];
 const openPlayer=(p:SmatSquadPlayer)=>{if(p.fullPlayerId&&onOpenFullPlayer)onOpenFullPlayer(p.fullPlayerId);else setSelectedPlayer(p)};
 const setSelectedMatch=(m:SmatFixture|null)=>setSelectedMatchRaw(m&&season?ensureSmatFixtureScorecard(m,season.squads,season.season):null);
 const nav:Array<[View,string,typeof Trophy]>=[["home","Overview",Trophy],["matches","All Matches",CalendarDays],["tables","Full Tables",Table2],["squads","All Squads",Users],["history","History",History]];
 return <div className="flex h-full min-h-0 flex-col overflow-hidden bg-bg"><header className="grid shrink-0 justify-items-start gap-0.5 bg-[var(--auction-status-bg)] px-4 py-2 text-white">
   <h2 className="font-anton text-base uppercase leading-none">Syed Mushtaq Ali Trophy</h2>
   <p className="font-space-mono text-[9px] uppercase text-white/70">38 teams · Elite and Plate · {season?.season ?? "Awaiting schedule"}</p>
   <p className="text-[10px] font-semibold leading-tight">
    {season ? `${formatLongDisplayDate(new Date(`${season.startsOn}T00:00:00`))} – ${formatLongDisplayDate(new Date(`${season.endsOn}T00:00:00`))}` : "Tournament dates pending"}
   </p>
  </header><nav className="flex shrink-0 border-b border-border bg-surface px-6">{nav.map(([id,label,Icon])=><button key={id} onClick={()=>setView(id)} className={`flex items-center gap-2 border-b-2 px-4 py-3 font-space-mono text-[8px] font-bold uppercase ${view===id?"border-accent text-accent":"border-transparent text-text-secondary"}`}><Icon size={13}/>{label}</button>)}</nav><main className={`min-h-0 flex-1 ${view === "home" ? "overflow-hidden p-2" : view === "squads" || view === "matches" ? "overflow-hidden p-2 md:p-3" : view === "tables" ? "overflow-y-auto p-2 md:p-3" : "overflow-y-auto p-5"}`}>
 {!season?<div className="grid h-full place-items-center text-sm text-text-secondary">SMAT will appear when the retention date is confirmed.</div>:view==="home"?<div className="mx-auto grid h-full min-h-0 max-w-[1500px] grid-cols-12 grid-rows-[auto_auto_minmax(0,1fr)] gap-2"><section className="rounded-xl border-2 border-accent/40 bg-surface px-3 py-2 col-span-7"><p className="font-space-mono text-[7px] font-bold uppercase tracking-wider text-accent">Tournament centre</p><div className="flex justify-between"><div><h3 className="mt-0.5 font-anton text-[24px] uppercase leading-tight">{season.completed?`${name(career.history.find(a=>a.season===season.season)?.champion)} are champions`:upcoming[0]?`Next matches · ${formatDisplayDate(upcoming[0].date)}`:"Tournament complete"}</h3><p className="mt-1 max-w-xl text-[10px] leading-tight text-text-secondary">Four Elite groups feed two Super League groups and the final. Plate promotion and Elite relegation apply next season.</p></div><Trophy className="text-accent"/></div><div className="mt-1.5 grid grid-cols-4 gap-2"><Metric compact n={played.length} label="Played"/><Metric compact n={upcoming.length} label="Remaining"/><Metric compact n={runs[0]?.s.runs??0} label="Top runs"/><Metric compact n={wickets[0]?.s.wickets??0} label="Top wickets"/></div></section><section className="rounded-xl border border-border bg-surface px-3 py-2 col-span-5"><h3 className="font-anton text-[19px] uppercase leading-tight">Competition structure</h3><div className="mt-1.5 grid grid-cols-3 gap-2 text-center"><Metric compact n="4×8" label="Elite groups"/><Metric compact n="2×4" label="Super League"/><Metric compact n="6" label="Plate teams"/></div><div className="mt-1 space-y-0.5 text-[9px] leading-tight text-text-secondary"><p>112 Elite group matches · top two from each group advance.</p><p>12 Super League matches · group winners reach the final.</p><p>15 Plate matches plus Plate final · 141 matches overall.</p></div></section><section className="rounded-xl border border-border bg-surface px-3 py-2 col-span-7"><div className="flex justify-between"><h3 className="font-anton text-[19px] uppercase">{upcoming.length?"Upcoming matches":"Latest results"}</h3><button onClick={()=>setView("matches")} className="text-[8px] uppercase text-accent">All matches</button></div><div className="mt-1.5 grid grid-cols-3 gap-2">{(upcoming.length?upcoming:played).slice(0,3).map(m=><Match key={m.id} m={m} compact open={()=>m.played&&setSelectedMatch(m)}/>)}</div></section><section className="rounded-xl border border-border bg-surface px-3 py-2 col-span-5"><div className="flex items-center justify-between gap-2"><h3 className="font-anton text-[19px] uppercase">Tournament leaders</h3><button type="button" aria-label="Expand tournament leaders" aria-haspopup="dialog" title="Expand tournament leaders" onClick={()=>setShowLeaders(true)} className="grid size-6 place-items-center rounded border border-border text-accent hover:bg-accent/10"><Maximize2 size={13}/></button></div><div className="mt-1.5 grid grid-cols-2 gap-2">{[["Runs",runs,"runs"],["Wickets",wickets,"wickets"]].map(([label,list,key]:any)=><div key={label}><p className="font-space-mono text-[7px] uppercase text-accent">{label}</p>{list.slice(0,5).map((x:any,i:number)=><button key={x.p.id} onClick={()=>openPlayer(x.p)} className="grid w-full grid-cols-[1rem_1fr_auto] gap-2 border-b border-border py-0.5 text-left text-[9px]"><span>{i+1}</span><span className="truncate">{x.p.name}<small className="ml-1 text-text-secondary">{short(x.p.teamId)}</small></span><b>{x.s[key]}</b></button>)}</div>)}</div></section><section className="col-span-12 flex min-h-0 flex-col rounded-xl border border-border bg-surface px-3 py-2"><div className="flex justify-between"><h3 className="font-anton text-[19px] uppercase">Qualification picture</h3><button onClick={()=>setView("tables")} className="text-[8px] uppercase text-accent">Full tables</button></div><div ref={qualificationGrid} className="mt-1.5 grid min-h-0 flex-1 grid-cols-4 gap-2">{["A","B","C","D"].map(g=><div key={g} className="flex min-h-0 min-w-0 flex-col"><p className="mb-1 shrink-0 font-space-mono text-[7px] uppercase text-accent">Elite Group {g}</p><Table rows={season.tables[g]??[]} small limit={qualificationRows}/></div>)}</div></section></div>
 :view==="matches"?<TournamentMatches key={season.season} fixtures={season.fixtures} onOpenMatch={setSelectedMatch}/>
 :view==="tables"?<TournamentTables season={season} onOpenMatch={setSelectedMatch}/>
 :view==="squads"?<SmatSquads season={season} international={international} currentDate={currentDate} onOpenPlayer={openPlayer} onOpenMatch={setSelectedMatch}/>
 :<div className="mx-auto max-w-[1300px]"><Title icon={History} text="SMAT History"/><div className="mt-4 flex gap-2">{career.history.map(a=><button key={a.season} onClick={()=>setHistorySeason(a.season)} className={`rounded border px-4 py-2 ${archive?.season===a.season?"border-accent bg-accent text-white":"border-border"}`}>{a.season}</button>)}</div>{archive&&<div className="mt-5 grid gap-4 md:grid-cols-3"><HistoryCard label="Champions" value={name(archive.champion)}/><HistoryCard label="Leading runs" value={`${archive.leadingRunScorer?.name??"—"} · ${archive.leadingRunScorer?.value??0}`}/><HistoryCard label="Leading wickets" value={`${archive.leadingWicketTaker?.name??"—"} · ${archive.leadingWicketTaker?.value??0}`}/><HistoryCard label="Plate champion" value={name(archive.plateChampion)}/><HistoryCard label="Promoted" value={archive.promoted.map(name).join(", ")}/><HistoryCard label="Relegated" value={archive.relegated.map(name).join(", ")}/></div>}</div>}
 </main>{showLeaders && season && <SmatLeadersModal season={season} players={players} onClose={() => setShowLeaders(false)} onOpenPlayer={(id) => {
   const player = byId.get(id);
   if (player) {
     setShowLeaders(false);
     openPlayer(player);
   }
 }}/>}{selectedPlayer&&<div className="fixed inset-0 z-[100] grid place-items-center bg-black/70 p-6" onClick={()=>setSelectedPlayer(null)}><div className="w-full max-w-md rounded-xl bg-surface p-5" onClick={e=>e.stopPropagation()}><p className="text-[8px] uppercase text-accent">{name(selectedPlayer.teamId)}</p><h3 className="font-anton text-2xl uppercase">{selectedPlayer.name}</h3><div className="mt-4 grid grid-cols-4 gap-2"><Metric n={selectedPlayer.age} label="Age"/><Metric n={selectedPlayer.batting} label="Bat"/><Metric n={selectedPlayer.bowling} label="Bowl"/><Metric n={selectedPlayer.potential} label="Potential"/></div><p className="mt-4 text-[10px]">{selectedPlayer.role}</p></div></div>}{selectedMatch && <SmatScorecard match={selectedMatch} onClose={() => setSelectedMatch(null)} />}</div>;
}
function Title({icon:Icon,text}:{icon:typeof Trophy;text:string}){return <div className="flex items-center gap-3 border-b border-border pb-4"><span className="grid size-10 place-items-center rounded bg-[var(--ink)] text-bg"><Icon size={18}/></span><h3 className="font-anton text-[23px] uppercase">{text}</h3></div>}
function HistoryCard({label,value}:{label:string;value:string}){return <section className="rounded-xl border border-border bg-surface p-5"><Medal className="text-accent" size={18}/><p className="mt-4 text-[8px] uppercase text-text-secondary">{label}</p><h3 className="mt-1 font-anton text-xl uppercase">{value||"—"}</h3></section>}
function TournamentTables({ season, onOpenMatch }: {
  season: NonNullable<SmatCareerState["activeSeason"]>;
  onOpenMatch: (match: SmatFixture) => void;
}) {
  const [selectedGroup, setSelectedGroup] = useState("A");
  const finals = season.fixtures.filter(match => match.stage === "final" || match.stage === "plate-final");

  return (
    <section className="mx-auto flex min-h-full max-w-[1500px] flex-col gap-3">
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-2">
        <h3 className="flex items-center gap-2 font-anton text-xl uppercase"><Table2 size={17} aria-hidden="true" />Tournament Progression</h3>
        <label className="flex items-center gap-2 text-xs lg:hidden">
          View
          <select className="rounded border border-border bg-surface p-1" value={selectedGroup} onChange={event => setSelectedGroup(event.target.value)}>
            {tournamentGroups.map(group => <option key={group.id} value={group.id}>{group.title}</option>)}
          </select>
        </label>
      </header>
      <div className="grid flex-1 gap-3 lg:grid-cols-4 lg:grid-rows-[minmax(min-content,1fr)_minmax(min-content,0.85fr)]">
        {tournamentGroups.map(({ id, title }) => {
          const rows = id === "finals" ? [] : season.tables[id] ?? [];
          return (
            <section key={id} className={`${id === selectedGroup ? "flex" : "hidden"} min-w-0 flex-col gap-1.5 rounded-xl border border-border bg-surface p-2 lg:flex`}>
              <h4 className="font-anton text-[16px] uppercase leading-tight">{title}</h4>
              {id === "finals" && finals.length > 0 ? (
                <div className="grid gap-1.5">{finals.map(match => <Match key={match.id} m={match} compact open={() => onOpenMatch(match)} />)}</div>
              ) : rows.length > 0 ? (
                <Table rows={rows} small />
              ) : (
                <p className="rounded border border-dashed border-border px-2 py-3 text-center text-[10px] text-text-secondary">Awaiting qualification</p>
              )}
            </section>
          );
        })}
      </div>
    </section>
  );
}
