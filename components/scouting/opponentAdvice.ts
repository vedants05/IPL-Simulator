import type { Player } from "@/lib/types";
import type { TeamTactics } from "@/lib/logic/teamTactics";
import { assessBowlerMatchup } from "@/lib/logic/oppositionBowlerMatchup";
import type { playerReturns } from "./opponentStats";

type Totals = ReturnType<typeof playerReturns>;
export type Advice = {
  key: string;
  title: string;
  reason: string;
  active: boolean;
  apply: (base: TeamTactics) => TeamTactics;
  undo: (base: TeamTactics) => TeamTactics;
};

// Only touch the specified opponent's instruction. Undo must preserve later changes.
function patch<T>(map: Record<string,T> | undefined, id: string, value: T | undefined) {
  const result = {...map};
  if (value === undefined) delete result[id];
  else result[id] = value;
  return result;
}

export function opponentAdvice(batters: Player[], attack: Player[], ourBowlers: Player[],
  ourBatters: Player[], totals: Totals, tactics: TeamTactics, favoursSpin: boolean, quality: number) {
  const rows: Advice[] = [];
  const used = new Set<string>();
  const options = batters.slice(0, 6).flatMap((batter,index) => ourBowlers
    .filter(b => b.bowlingUsage !== "emergency" && b.bowlingUsage !== "part_time")
    .map(b => {
      const fit = assessBowlerMatchup(b, batter, index + 1);
      const surface = favoursSpin && b.bowlingStyle === "Spinner" ? 3 : 0;
      return {batter, b, fit, score: fit.score + surface};
    })).sort((a,b) => b.score-a.score);
  for (const {batter,b,fit,score} of options) {
    if (rows.length === 2 || score < (quality >= 75 ? 55 : 59)) break;
    const key = "pair:"+batter.id;
    const old = tactics.oppositionTargetBowlers?.[batter.id];
    if (used.has(b.id) || rows.some(r=>r.key===key) || (old && old!==b.id)) continue;
    const reason = fit.reasons.find(r=>/Good fit|Exploits|Reliable|Consistent|advantage over|compares well|different new-ball|turns away|Handles/.test(r));
    if (!reason) continue;
    used.add(b.id);
    const change = (value?:string) => (base:TeamTactics) => ({
      ...base, oppositionTargetBowlers:patch(base.oppositionTargetBowlers,batter.id,value)
    });
    rows.push({key,title:"Prefer "+b.name+" against "+batter.name, reason,
      active:old===b.id,apply:change(b.id),undo:change(old)});
  }

  // Compare their attack with our actual top order. Short spells carry little weight.
  const risks = attack.filter(b=>b.bowlingUsage!=="part_time").map(b=>{
    const stats=totals.get(b.id);
    const econ=stats && stats.bowled>=60 ? stats.conceded*6/stats.bowled : null;
    const danger=ourBatters.length ? ourBatters.reduce((sum,x,i)=>sum+assessBowlerMatchup(b,x,i+1).score,0)/ourBatters.length : 50;
    const score=danger+(econ===null?0:Math.max(-6,Math.min(6,(8.6-econ)*3)));
    return {b,econ,score};
  }).sort((a,b)=>b.score-a.score);
  for(const risk of [risks[0],risks.at(-1)]){
    if(!risk || ourBatters.length<3)continue;
    const {b,econ,score}=risk;
    const target=score>=55?"rotate":score<=44?"boundary":null;
    if(!target || rows.some(r=>r.key==="bat:"+b.id))continue;
    const old=tactics.bowlerBattingInstructions?.[b.id];
    if(old && (old.approach!=="normal" || !["follow",target].includes(old.overs[0])))continue;
    const change=(value:typeof old)=>(base:TeamTactics)=>({
      ...base,bowlerBattingInstructions:patch(base.bowlerBattingInstructions,b.id,value)
    });
    const overs=old?.overs.slice()??["follow","follow","follow","follow"];
    overs[0]=target;
    rows.push({key:"bat:"+b.id, title:(target==="rotate"?"Rotate strike":"Look for boundaries")+" in "+b.name+"’s first over",
      reason:(econ!==null?econ.toFixed(2)+" runs per over · ":"")+(target==="rotate"?"Higher risk for our top order":"Favourable scoring matchup"),
      active:old?.overs[0]===target,apply:change({approach:"normal",overs}),undo:change(old)});
  }
  for(const x of batters.slice(0,7)){
    const stat=totals.get(x.id);
    if(!stat || stat.balls<60)continue;
    const sr=Math.round(100*stat.runs/stat.balls);
    const field=sr>=155?"defensive":sr<=110?"attacking":null;
    const old=tactics.oppositionApproaches?.[x.id];
    if(!field || (old && old!=="neutral" && old!==field))continue;
    const change=(value:typeof old)=>(base:TeamTactics)=>({
      ...base,oppositionApproaches:patch(base.oppositionApproaches,x.id,value)
    });
    rows.push({key:"field:"+x.id,title:(field==="defensive"?"Protect boundaries":"Bring catchers in")+" against "+x.name,
      reason:"Strike rate "+sr+" across "+stat.balls+" balls",active:old===field,apply:change(field),undo:change(old)});
  }
  return rows;
}
