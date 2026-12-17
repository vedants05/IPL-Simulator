"use client";

import { useState,useMemo,type ReactNode } from "react";
import { opponentAdvice, type Advice } from "./opponentAdvice";
import Link from "next/link";
import type { Match } from "@/app/game/overview/page";
import type { Team,Player } from "@/lib/types";
import { venueRainProbability,getPlayableBowlingOptions,type MatchGroundConditions } from "@/lib/logic/matchSimulation";
import { buildAiMatchLineups } from "@/lib/logic/aiLineupSelector";
import { projectedOppositionBowlers } from "@/lib/logic/oppositionBowlingLineup";
import type { TeamTactics } from "@/lib/logic/teamTactics";
import { getHomeStadium } from "@/lib/data/pitchCurator";
import { formatDisplayDate as date } from "@/lib/logic/displayDate";
import { archivedResults,opponentInningsProfile,playerReturns,type SeasonRecords,involves,mean,other,outcome,record,score } from "./opponentStats";

type Scenario="battingFirst"|"bowlingFirst";
interface Props {
  teams:Record<string,Team>; players:Record<string,Player>; own:string; next:string|null;
  fixtures:Match[]; archives:SeasonRecords[]; season:number; announced:boolean; retired:Record<string,{name:string}>;
  standings:{teamId:string;points:number}[];
  staff:{primaryRole:string;currentAbility:number;fullName:string}[];
  available:(id:string,date?:string)=>Player[];
  ground:(m:Match)=>MatchGroundConditions|null;
  captain:(id:string)=>string|null|undefined;
  openScore:(m:Match)=>void; openPlayer:(id:string)=>void;
  tactics:TeamTactics; save:(value:TeamTactics)=>void;
  mine:Record<Scenario,string[]>;
}
const action="rounded border border-border px-3 py-1.5 font-space-mono text-xs font-bold uppercase hover:bg-accent hover:text-black";
function Card({title,children,style=""}:{title:ReactNode;children:ReactNode;style?:string}){
  return <section className={"flex min-h-0 min-w-0 flex-col rounded-lg border border-border bg-surface px-4 py-3 "+style}>
    <h3 className="mb-2 shrink-0 border-b border-border pb-1.5 font-anton text-base uppercase">{title}</h3>
    <div className="min-h-0 flex-1 overflow-auto">{children}</div>
  </section>
}
function Row({label,children}:{label:ReactNode;children:ReactNode}){
  return <div className="flex items-center justify-between gap-3 border-b border-border/15 py-1.5 last:border-0"><span className="text-text-secondary">{label}</span><strong className="text-right tabular-nums">{children}</strong></div>
}
const chronological=(a:Match,b:Match)=>(a.date??"").localeCompare(b.date??"")||a.matchNumber-b.matchNumber;
const first=(m:Match)=>m.simulation?.battingFirstTeamId??m.battingFirstTeamId;
const firstScore=(m:Match)=>first(m)?score(m,first(m)!)?.runs:undefined;
const byDate=(m:Match)=>m.date?date(m.date):"Date pending";

export default function OpponentReport(p:Props){
  const {teams,players,own,fixtures,next,tactics,save}=p;
  const options=Object.values(teams).filter(t=>t.id!==own).sort((a,b)=>a.name.localeCompare(b.name));
  const [choice,choose]=useState("");
  const [scenario,setScenario]=useState<Scenario>("battingFirst");
  const id=choice||next||options[0]?.id;
  const team=teams[id];
  const fixture=p.announced?fixtures.filter(m=>!m.played&&involves(m,id)&&involves(m,own)).sort(chronological)[0]:undefined;
  const ground=fixture?p.ground(fixture):null;
  const pitch=ground?.pitch;
  const spin=/spin|turn/i.test(pitch?.favours.join(" ")??"");
  const range=ground?.adjustedExpectedScore;
  const par=range?range.min+"–"+range.max:"Pending";
  const squad=(team?.squad??[]).map(x=>players[x]).filter(Boolean);
  const available=p.available(id,fixture?.date);
  const missing=squad.filter(x=>!available.includes(x));
  const captain=p.captain(id);
  const analyst=p.staff.find(s=>/analyst/i.test(s.primaryRole))??p.staff.find(s=>/head coach/i.test(s.primaryRole));
  const quality=analyst?.currentAbility??45;
  const recent=useMemo(()=>fixtures.filter(m=>m.played&&involves(m,id)).sort(chronological),[fixtures,id]);
  const games=recent;
  const [accepted,setAccepted]=useState<Record<string,Advice>>({});
  const archived=useMemo(()=>archivedResults(p.archives,p.season,players,id,p.retired),[p.archives,p.season,players,id,p.retired]);
  const past=archived.filter(m=>m.played&&involves(m,id)).sort(chronological);
  const sample=games.length>=5?games:[...past.slice(-14),...games].slice(-14);
  const last=sample.slice(-5);

  const returns=useMemo(()=>playerReturns(sample,id),[games,archived,id]);
  const lastFive=useMemo(()=>playerReturns(last,id),[games,archived,id]);

  const poolKey=available.map(x=>x.id).join(",");
  const prediction=useMemo(()=>{
    if(available.length<11)return null;
    const pool=available.map(x=>{
      const form=lastFive.get(x.id)?.appearances??0;
      const fit=pitch && x.bowlingStyle && pitch.favours.some(f=>f.toLowerCase().includes(x.bowlingStyle==="Spinner"?"spin":"pace"))?3:0;
      const bonus=Math.min(3,form)*.65;
      const uncertainty=((Array.from(x.id).reduce((n,c)=>(n*31+c.charCodeAt(0))%101,p.season)%101)-50)*(100-quality)/500;
      return {...x,currentBatting:x.currentBatting+bonus+uncertainty,currentBowling:x.currentBowling+bonus+fit+uncertainty};
    });
    return buildAiMatchLineups(pool,{captainId:captain});
  },[poolKey,players,captain,pitch?.id,games,quality,lastFive]);
  const plan=prediction?.[scenario==="battingFirst"?"bowlingFirst":"battingFirst"];
  const list=(ids:string[])=>ids.map(x=>players[x]).filter(Boolean);
  const xi=list(plan?.startingXI??[]);
  const attack=plan?projectedOppositionBowlers(scenario==="battingFirst"?{...plan,impactPlayerId:null}:plan,players):[];

  const ourPool=p.available(own,fixture?.date);

  const venue=ground?.stadiumName??team?.homeGround;
  const venueId=ground?.stadiumId??getHomeStadium(id)?.id;
  const atVenue=(m:Match)=>m.stadiumId&&venueId?m.stadiumId===venueId:(m.simulation?.conditions?.stadiumName??teams[m.teamA]?.homeGround)===venue;
  const atGround=[...archived,...fixtures].filter(m=>m.played&&atVenue(m)).sort(chronological);
  const rank=p.standings.findIndex(x=>x.teamId===id);
  const name=(key?:string|null)=>key?players[key]?.name??p.retired[key]?.name??"Pending":"Pending";
  const scope=games.length>=5?"This season":past.length?"Recent · incl. prior seasons":games.length?"This season":"Squad projection";
  const lineup=xi.length?xi:available;
  const batters=list(prediction?.battingFirst.startingXI??[]);
  const theirAttack=prediction?projectedOppositionBowlers(prediction.battingFirst,players):attack;
  const ourTop=list(p.mine.battingFirst).filter(x=>ourPool.includes(x)).slice(0,6);
  const bowlingUnit=getPlayableBowlingOptions(list(p.mine.bowlingFirst).filter(x=>ourPool.includes(x)));
  const advice=opponentAdvice(batters,theirAttack,bowlingUnit,ourTop,returns,tactics,spin,quality);
  const [page,setPage]=useState(0);
  const pageSize=3;
  const pageCount=Math.max(1,Math.ceil(advice.length/pageSize));
  const currentPage=Math.min(page,pageCount-1);
  const visibleAdvice=advice.slice(currentPage*pageSize,(currentPage+1)*pageSize);
  const recentRecord=record(sample,id);
  const inningsProfile=opponentInningsProfile(sample,id);
  const inningsSplits=[
    { label:"Batting first", stats:inningsProfile.setting, average:"Average total", benchmark:"Lowest total defended" },
    { label:"Chasing", stats:inningsProfile.chasing, average:"Average target faced", benchmark:"Highest target chased" },
  ];
  const groundPar=mean(atGround.map(firstScore));
  const form=last.map(m=>outcome(m,id));
  const confidence=games.length>=5&&quality>=75?"High":sample.length>=2?"Moderate":"Low";
  const incoming=plan?.impactPlayerId ? players[plan.impactPlayerId] : undefined;
  const chasing=scenario==="battingFirst";
  const candidates=Array.from(new Set([...lineup,...(incoming?[incoming]:[])]));
  const battingGroup=chasing&&incoming?candidates.filter(x=>x.id!==plan?.likelyOutgoingPlayerId):lineup;
  const [bestBat,...otherBats]=[...battingGroup].sort((a,b)=>
    (returns.get(b.id)?.runs??0)-(returns.get(a.id)?.runs??0)||b.currentBatting-a.currentBatting).slice(0,3);
  const [bestBall,...otherBowlers]=[...attack].sort((a,b)=>
    (returns.get(b.id)?.wickets??0)-(returns.get(a.id)?.wickets??0)||b.currentBowling-a.currentBowling).slice(0,3);
  const formPoints=(x:Player)=>{
    const recent=lastFive.get(x.id);
    return recent?recent.runs+24*recent.wickets:0;
  };
  const [hot,...otherForm]=candidates.filter(x=>formPoints(x)>0).sort((a,b)=>formPoints(b)-formPoints(a)).slice(0,3);
  const runs=bestBat&&returns.get(bestBat.id);
  const wickets=bestBall&&returns.get(bestBall.id);
  const streak=hot&&lastFive.get(hot.id);
  const leftHanders=battingGroup.slice(0,6).filter(player=>player.battingStyle==="Left-hand").length;
  const paceOptions=attack.filter(player=>player.bowlingStyle==="Pacer").length;
  const spinOptions=attack.filter(player=>player.bowlingStyle==="Spinner").length;
  const threats=[
    {label:"Batting",player:bestBat,others:otherBats,color:"border-amber-600",detail:runs?.balls?
      runs.runs+" runs · "+Math.round(100*runs.runs/runs.balls)+" SR":bestBat?.battingStyle},
    {label:"Bowling",player:bestBall,others:otherBowlers,color:"border-sky-600",detail:wickets?.bowled?
      wickets.wickets+" wkts · "+(6*wickets.conceded/wickets.bowled).toFixed(2)+" econ":bestBall?.bowlingStyle},
    {label:"In form",player:hot,others:otherForm,color:"border-emerald-600",detail:streak?
      streak.runs+" runs · "+streak.wickets+" wkts":"Awaiting results"}
  ];
  const title="font-space-mono text-[11px] font-bold uppercase tracking-wide";
  const profile=(x:Player)=><button onClick={()=>p.openPlayer(x.id)} className="truncate text-left font-bold hover:text-accent">{x.name}</button>;
  if(!team)return <p>No opposition squad available.</p>;
  return <div className="flex h-full min-h-0 flex-col text-xs text-text-primary">
    <header className="flex shrink-0 flex-wrap items-center gap-4 bg-[#12372e] px-4 py-3 text-white">
      <b style={{background:team.primaryColor,color:team.textColor??"white"}} className="rounded border border-white/30 p-3 font-anton text-lg">{team.shortName}</b>
      <div>
        <Link href={"/game/teams/"+id} className="font-anton text-xl uppercase hover:underline">{team.name} ↗</Link>
        <p>{rank>=0&&games.length?"#"+(rank+1)+" · "+p.standings[rank].points+" pts · ":""}Captain · {name(captain??plan?.captainId)}</p>
      </div>
      <div className="ml-auto text-right">
        <b className={title}>{fixture?(fixture.teamA===own?"Home":"Away")+" · "+byDate(fixture)+" "+(fixture.time??""):"Preliminary report"}</b>
        <p>{fixture?venue:"No fixture announced"}</p>
      </div>
      <select aria-label="Scout opponent" className="rounded border border-white/40 bg-[#12372e] p-2" value={id} onChange={e=>{choose(e.target.value===next?"":e.target.value);setPage(0)}}>
        {options.map(t=><option key={t.id} value={t.id}>{t.name}{t.id===next?" · Next":""}</option>)}
      </select>
    </header>

    <div className="grid min-h-0 flex-1 gap-3 overflow-auto p-3 lg:grid-cols-[1fr_1fr_1.2fr] lg:grid-rows-[minmax(520px,1fr)]">
      <Card title={xi.length?"Predicted XI":"Available players"}>
        <div className="flex h-full flex-col">
          <div className="mb-2 flex items-center justify-between gap-2">
            <span className={title+" text-text-secondary"}>{confidence} confidence</span>
            <button className={action} onClick={()=>setScenario(scenario==="battingFirst"?"bowlingFirst":"battingFirst")}>
              {team.shortName} {scenario==="battingFirst"?"bowl":"bat"} first ⇄
            </button>
          </div>
          <div className="grid flex-1 auto-rows-fr">
            {lineup.map((x,i)=><div key={x.id} className="grid grid-cols-[1.5rem_minmax(0,1fr)_auto_auto] items-center gap-1 border-b border-border/20 py-1.5">
              <span className="font-space-mono text-text-secondary">{i+1}</span>{profile(x)}
              <span className={title+" text-accent"}>{x.id===plan?.captainId?"C ":null}{x.nationality==="Overseas"?"OS":""}</span>
              <span className="text-text-secondary">{x.role}</span>
            </div>)}
          </div>
          <div className="mt-2 rounded border border-border/30 bg-black/[.035] px-3 py-2">
            <div className={title+" mb-1 flex justify-between gap-1"}>
              <span>Impact sub</span>
              <span className="text-accent">{incoming?(chasing?
                "Chase"+(plan?.impactBattingPosition?" · No. "+plan.impactBattingPosition:""):
                "Defend · "+(incoming.bowlingStyle??incoming.role)):"No planned swap"}</span>
            </div>
            {incoming&&<div className="grid grid-cols-2 gap-2">
              <div className="flex min-w-0 items-center gap-1"><b className="text-emerald-700">↑ IN</b>{profile(incoming)}</div>
              <div className="flex min-w-0 items-center gap-1"><b className="shrink-0 text-danger">↓ OUT</b>
                {plan?.likelyOutgoingPlayerId&&players[plan.likelyOutgoingPlayerId]?profile(players[plan.likelyOutgoingPlayerId]):"Undecided"}
              </div>
            </div>}
          </div>
          <Row label="Bowling options">{attack.filter(x=>x.bowlingStyle==="Pacer").length} pace · {attack.filter(x=>x.bowlingStyle==="Spinner").length} spin</Row>
          <Row label="Squad availability">{available.length} fit & available{missing.length?" · Out — "+missing.map(x=>x.name).join(", "):""}</Row>
        </div>
      </Card>

      <div className="grid min-h-0 gap-3 lg:grid-rows-[minmax(10rem,0.884fr)_minmax(11rem,1.116fr)_minmax(10rem,1fr)]">
        <Card title="Opponent form">
          <div className="flex flex-wrap items-center justify-between gap-2"><span className={title}>{scope}</span>
            <div className="flex gap-1">{form.map((result,i)=><button key={i} disabled={!last[i].scorecard&&!last[i].simulation} onClick={()=>p.openScore(last[i])} title={byDate(last[i])+" vs "+other(last[i],id)} className={"rounded px-2 py-1 font-bold text-white "+(result==="W"?"bg-emerald-700":result==="L"?"bg-red-700":"bg-zinc-500")}>{result}</button>)}</div>
          </div>
          <Row label="Record">{sample.length?recentRecord:available.length+" available"}</Row>
          {sample.length?<><Row label="Average scored · conceded">{mean(sample.map(m=>score(m,id)?.runs))??"—"} · {mean(sample.map(m=>score(m,other(m,id))?.runs))??"—"}</Row>
          </>:<p>Form will build as results arrive. The XI and tactics use squad profiles.</p>}
        </Card>
        <Card title="Key threats" style="lg:-mt-1.5">
          <div className="grid h-full grid-rows-3 gap-1.5">
            {threats.map(({label,player,others,color,detail})=>(
              <div key={label} className={"flex min-w-0 flex-col justify-center rounded-r border-l-[3px] bg-black/[.035] px-3 leading-tight "+color}>
                <span className={title+" text-text-secondary"}>{label}{label==="In form"&&last.length?" · Last "+last.length:""}</span>
                <div className="flex items-center justify-between gap-2">
                  {player?profile(player):<span>{detail??"Selection pending"}</span>}
                  {player&&<b className="shrink-0 tabular-nums">{detail}</b>}
                </div>
                {others.length>0&&<div className="flex items-center gap-2 text-[11px] text-text-secondary">
                  <span className="shrink-0">Also watch</span>
                  {others.map(x=><button key={x.id} title={x.name} onClick={()=>p.openPlayer(x.id)}
                    className="truncate font-medium hover:text-accent hover:underline [&+button]:border-l [&+button]:border-border/40 [&+button]:pl-2">{x.name}</button>)}
                </div>}
              </div>
            ))}
          </div>
        </Card>
        <Card title={ground?"Match conditions":"Opponent home ground"}>
          <div className="flex h-full flex-col justify-between gap-1.5">
            <div className="flex items-center justify-between gap-2 rounded bg-[#12372e] px-3 py-2 text-white">
              <div><b>{venue}</b><p className="text-white/80">{pitch?.name??team.city}</p></div>
              <div className="shrink-0 text-right">
                <div className={title+" text-amber-300"}>{range?"Expected score":"Avg first innings"}</div>
                <div className="font-anton text-xl leading-tight">{range?par:groundPar??"—"}</div>
              </div>
            </div>
            {ground?<><div className="grid grid-cols-3 divide-x divide-border/30 text-center">
              {["Straight","Square","Rain risk"].map((label,i)=><div key={label}>
                <div className={title+" text-text-secondary"}>{label}</div>
                <b>{[ground.boundaries.straightMetres+" m",ground.boundaries.wideMetres+" m",Math.round(venueRainProbability(ground.stadiumId,fixture?.date)*100)+"%"][i]}</b>
              </div>)}
            </div><p className="text-center leading-tight">{pitch?.characteristics[0]}</p></>:
            <Row label={team.shortName+" ground record"}>{record(atGround,id)}</Row>}
          </div>
        </Card>
      </div>

      <div className="grid min-h-0 gap-3 grid-rows-[16rem_auto_auto] lg:grid-rows-[16rem_205px_minmax(0,1fr)]">
        <Card title={
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span>Opposition tactics</span>
            <span className={title+" mr-auto text-accent"}>{analyst?.fullName??"Scouting team"} · vs {team.shortName}</span>
            {pageCount>1&&<span className="flex items-center gap-2 font-space-mono text-xs font-bold">
              <button aria-label="Previous tactics" disabled={!currentPage} onClick={()=>setPage(currentPage-1)}
                className="size-6 rounded border border-border enabled:hover:bg-accent disabled:opacity-30">←</button>
              <span aria-live="polite">{currentPage+1} / {pageCount}</span>
              <button aria-label="Next tactics" disabled={currentPage===pageCount-1} onClick={()=>setPage(currentPage+1)}
                className="size-6 rounded border border-border enabled:hover:bg-accent disabled:opacity-30">→</button>
            </span>}
          </span>
        }>
          <div className="grid h-full grid-rows-[repeat(3,minmax(3.5rem,1fr))] gap-2">
          {visibleAdvice.map(row=>{
            const key=id+":"+row.key;
            const previous=accepted[key];
            const undo=row.active&&previous?.title===row.title;
            return <div key={key} className={"flex items-center justify-between gap-3 rounded border p-2.5 "+(row.active?"border-emerald-600 bg-emerald-600/10":"border-border/40 bg-black/[.025]")}>
              <div><b>{row.title}</b><p className="mt-1 text-text-secondary">{row.reason}</p></div>
              <button className={"shrink-0 rounded px-3 py-2 font-bold "+(row.active?"text-emerald-700":"bg-accent text-black hover:brightness-110")}
                disabled={row.active&&!undo} aria-label={(undo?"Undo ":row.active?"Active ":"Apply ")+row.title}
                onClick={()=>{
                  save(undo?previous.undo(tactics):row.apply(tactics));
                  setAccepted(old=>{
                    const updated={...old};
                    if(undo)delete updated[key];else updated[key]=row;
                    return updated;
                  });
                }}>{undo?"Undo":row.active?"Active":"✓"}</button>
            </div>
          })}
          {!advice.length&&<p className="py-3">{!xi.length?"Waiting for the opposition squad.":!ourTop.length&&!bowlingUnit.length?"Select your XI to unlock matchup advice.":"No clear improvement over your current instructions."}</p>}
          </div>
        </Card>
        <Card title="Setting a target vs chasing" style="lg:-mt-[5px] lg:h-[210px] lg:self-start">
          <div className="grid h-full gap-2 sm:grid-cols-2">
            {inningsSplits.map(({label,stats,average,benchmark})=>(
              <div key={label} className="flex min-w-0 flex-col justify-center rounded border border-border/25 bg-black/[.035] px-3 py-2.5">
                <div className={title+" text-accent"}>{label}</div>
                {stats.played?(
                  <>
                    <div className="mt-1 flex items-baseline gap-2">
                      <b className="font-anton text-xl tabular-nums">{Math.round(100*stats.won/stats.played)}%</b>
                      <span className="text-text-secondary">{stats.won} of {stats.played} won</span>
                    </div>
                    <div aria-hidden="true" className="mb-2 mt-1 h-1.5 overflow-hidden rounded-full bg-border/20">
                      <div className="h-full rounded-full bg-accent" style={{width:(100*stats.won/stats.played)+"%"}} />
                    </div>
                    <Row label={average}>{stats.average??"—"}</Row>
                    <Row label={benchmark}>{stats.benchmark??"—"}</Row>
                  </>
                ):<p className="mt-2 text-text-secondary">No recorded results in this innings order.</p>}
              </div>
            ))}
          </div>
        </Card>
        <Card title="Scouting notes" style="lg:-mt-1">
          <div className="grid h-full grid-cols-3 gap-2">
            <div className="flex min-w-0 flex-col justify-center rounded border-l-2 border-amber-600 bg-black/[.035] px-2.5 py-1.5">
              <span className={title+" text-text-secondary"}>Top order</span>
              <b className="mt-1 text-text-primary">{battingGroup.length ? `${leftHanders} left-handed` : "Awaiting XI"}</b>
              <span className="text-text-secondary">{battingGroup.length ? `of projected top ${Math.min(6,battingGroup.length)}` : "Batting order pending"}</span>
            </div>
            <div className="flex min-w-0 flex-col justify-center rounded border-l-2 border-sky-600 bg-black/[.035] px-2.5 py-1.5">
              <span className={title+" text-text-secondary"}>Attack</span>
              <b className="mt-1 text-text-primary">{attack.length ? `${paceOptions} pace · ${spinOptions} spin` : "Awaiting XI"}</b>
              <span className="text-text-secondary">Projected options</span>
            </div>
            <div className="flex min-w-0 flex-col justify-center rounded border-l-2 border-emerald-600 bg-black/[.035] px-2.5 py-1.5">
              <span className={title+" text-text-secondary"}>Availability</span>
              <b className="mt-1 text-text-primary">{missing.length ? `${missing.length} unavailable` : "Full squad"}</b>
              <span className="truncate text-text-secondary">{missing.length ? missing.slice(0,2).map(player=>player.name).join(", ")+(missing.length>2?` +${missing.length-2}`:"") : "No absences reported"}</span>
            </div>
          </div>
        </Card>
      </div>
    </div>
  </div>;
}
