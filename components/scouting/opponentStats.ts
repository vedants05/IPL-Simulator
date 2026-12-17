import type { Match } from "@/app/game/overview/page";
import type { Player } from "@/lib/types";


export const involves = (m: Match, id: string) => m.teamA === id || m.teamB === id;
export const score = (m: Match, id: string) => m.teamA === id ? m.scoreA : m.scoreB;
export const other = (m: Match, id: string) => m.teamA === id ? m.teamB : m.teamA;
export const outcome = (m: Match, id: string) => m.winner === id ? "W" : m.winner === other(m,id) ? "L" : "–";
export const mean = (values: (number|undefined)[]) => {
  const valid = values.filter((v): v is number => typeof v === "number");
  return valid.length ? Math.round(valid.reduce((a,b)=>a+b,0)/valid.length) : null;
};
export function record(matches: Match[], id: string) {
  const games = matches.filter(m=>involves(m,id));
  return games.length ? games.filter(m=>m.winner===id).length+"W · "+games.filter(m=>outcome(m,id)==="L").length+"L" : "—";
}

export function opponentInningsProfile(matches: readonly Match[], teamId: string) {
  const setting: { runs: number; won: boolean }[] = [];
  const chasing: { runs: number; won: boolean }[] = [];

  for (const match of matches) {
    const firstTeam = match.simulation?.battingFirstTeamId ?? match.battingFirstTeamId;
    if (!match.played || !involves(match, teamId) || !firstTeam || !involves(match, firstTeam)) continue;
    if (match.winner !== match.teamA && match.winner !== match.teamB) continue;

    const weather = match.simulation?.conditions?.weather;
    const result = match.simulation?.resultText ?? match.archivedResultText ?? "";
    if (match.simulation?.superOver || /super over|dls|rain affected/i.test(result)) continue;
    if (weather && (weather.firstInningsOvers < 20 || weather.secondInningsOvers < 20)) continue;

    const firstInningsRuns = score(match, firstTeam)?.runs;
    if (firstInningsRuns === undefined || !Number.isFinite(firstInningsRuns)) continue;
    const won = match.winner === teamId;
    if (firstTeam === teamId) setting.push({ runs: firstInningsRuns, won });
    else chasing.push({ runs: firstInningsRuns + 1, won });
  }

  const defendedTotals = setting.filter(match => match.won).map(match => match.runs);
  const chasedTargets = chasing.filter(match => match.won).map(match => match.runs);

  return {
    setting: {
      played: setting.length,
      won: defendedTotals.length,
      average: mean(setting.map(match => match.runs)),
      benchmark: defendedTotals.length ? Math.min(...defendedTotals) : null,
    },
    chasing: {
      played: chasing.length,
      won: chasedTargets.length,
      average: mean(chasing.map(match => match.runs)),
      benchmark: chasedTargets.length ? Math.max(...chasedTargets) : null,
    },
  };
}
export interface SeasonRecords {
  season:number;
  fixtures:unknown[];
  timelineFixtures?:unknown[];
  playerMatchLogs?:Record<string,unknown[]>;
}
type Log={id:string;date:string;opponentId:string;batting:string;bowling:string};
export function archivedResults(archives:SeasonRecords[],season:number,players:Record<string,Player>,team:string,retired:Record<string,{name:string}>){
  return archives.filter(a=>a.season<season).flatMap(a=>{
    const matches=(a.timelineFixtures?.length?a.timelineFixtures:a.fixtures) as Match[];
    const missing=new Set(matches.filter(m=>!m.scorecard&&involves(m,team)).map(m=>m.id));
    const byId=new Map(matches.map(m=>[m.id,{...m}]));
    for(const [id,logs] of Object.entries(a.playerMatchLogs??{})){
      for(const log of logs as Log[]){
        const m=byId.get(log.id);
        if(!m||!missing.has(log.id)||!involves(m,log.opponentId))continue;
        m.scorecard??={inningsA:{batting:[],bowling:[],extras:0},inningsB:{batting:[],bowling:[],extras:0}};
        const {inningsA,inningsB}=m.scorecard;
        const [bat,bowl]=log.opponentId===m.teamB?[inningsA,inningsB]:[inningsB,inningsA];
        const name=players[id]?.name??retired[id]?.name??id;
        const b=/^(\d+) \((\d+)\)/.exec(log.batting);
        const w=/^(\d+)\/(\d+) \(([\d.]+)\)/.exec(log.bowling);
        bat.batting.push({id,name,runs:Number(b?.[1]??0),balls:Number(b?.[2]??0),didNotBat:!b});
        if(w)bowl.bowling.push({id,name,wickets:+w[1],runsConceded:+w[2],overs:+w[3]});
      }
    }
    for(const m of Array.from(byId.values())){
      if(!m.scorecard||!missing.has(m.id))continue;
      for(const [card,total] of [[m.scorecard.inningsA,m.scoreA],[m.scorecard.inningsB,m.scoreB]] as const){
        card.extras=Math.max(0,(total?.runs??0)-card.batting.reduce((sum,b)=>sum+(b.runs??0),0));
      }
    }
    return Array.from(byId.values());
  });
}
export function playerReturns(matches:Match[],id:string){
  const totals=new Map<string,{name:string;runs:number;wickets:number;balls:number;conceded:number;bowled:number;appearances:number}>();
  for(const m of matches){
    const seen=new Set<string>();
    const entry=(x:{id:string;name:string})=>{
      const row=totals.get(x.id)??{name:x.name,runs:0,wickets:0,balls:0,conceded:0,bowled:0,appearances:0};
      if(!seen.has(x.id))row.appearances++;
      seen.add(x.id);totals.set(x.id,row);return row;
    };
    const [a,b]=[m.scorecard?.inningsA,m.scorecard?.inningsB];
    for(const x of m.simulation?.innings.find(i=>i.battingTeamId===id)?.batting??(id===m.teamA?a:b)?.batting??[]){
      const row=entry(x);row.runs+=x.runs??0;row.balls+=x.balls??0;
    }
    for(const x of m.simulation?.innings.find(i=>i.bowlingTeamId===id)?.bowling??(id===m.teamA?b:a)?.bowling??[]){
      const row=entry(x);row.wickets+=x.wickets??0;row.conceded+=x.runsConceded??0;
      const overs=x.overs??0;row.bowled+=Math.floor(overs)*6+Math.round(overs%1*10);
    }
  }
  return totals;
}
