"use client";

import { useMemo, useState } from "react";
import { useDeveloperToolsEnabled } from "@/lib/logic/developerTools";
import { reviewPlan } from "@/lib/logic/auctionRecruitment";
import type { AuctionState, Player, Team } from "@/lib/types";

const money = (n: number) => "₹" + (n/100).toFixed(2) + " Cr";
type Props = {auction: AuctionState | null; teams: Team[]; players: Record<string, Player>; user: string};

export default function RecruitmentReview({auction,teams,players,user}: Props) {
  const enabled = useDeveloperToolsEnabled();
  const [selected,select] = useState(user);
  const boards = auction?.recruitment;
  const visible = enabled && auction?.phase === "completed";
  const sales = useMemo(()=>new Map((auction?.saleHistory ?? []).map(s=>[s.playerId,s])),[auction?.saleHistory]);
  const results = useMemo(()=>!visible || !boards ? [] : teams.filter(t=>boards[t.id]).map(team=>({
    team,plan:boards[team.id],...reviewPlan(boards[team.id],team,players,Array.from(sales.values()))
  })),[visible,boards,teams,players,sales]);
  const result = results.find(r=>r.team.id===selected) ?? results[0];
  if(!visible || !boards || !result) return null;
  const {financialReview,team,plan,rows,grade,score,valid,hits,targets,buys,prices} = result;
  const name = (id:string) => players[id]?.name ?? id;
  const outcome = (id:string) => {
    const s=sales.get(id);
    return !s ? "No sale" : (s.teamId===team.id ? "Signed" : s.teamId)+" · "+money(s.price);
  };
  const focus = plan.allOut ?? (plan.commitment && rows[0]?.options[0]);
  const specialist = plan.specialistTarget;
  const report = specialist && plan.assessments?.[specialist];
  const missed = targets.find(id=>!team.squad.includes(id));
  const premium = prices[prices.length-1];
  return <details className="mb-6 rounded-lg border-2 border-current bg-surface text-text">
    <summary className="cursor-pointer p-4 font-bold">Developer · Recruitment plans &amp; auction grades</summary>
    <div className="px-4 pb-5 text-sm space-y-4">
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
        {results.map(r=><button type="button" key={r.team.id} onClick={()=>select(r.team.id)}
          aria-pressed={r.team.id===team.id} className="flex justify-between items-center px-3 py-2 rounded border font-bold"
          style={r.team.id===team.id ? {background:team.primaryColor,color:team.secondaryColor} : undefined}>
          {r.team.shortName}<span className="text-lg">{r.grade}</span>
        </button>)}
      </div>
      <div>
        <h3 className="font-bold text-xl">{team.name} · {grade} {valid ? score+"/100" : "· Squad requirements missed"}</h3>
        <p>{money(plan.purse)} opening purse · {money(buys.reduce((sum,s)=>sum+s.price,0))} spent · {buys.length} signings · {hits}/{targets.length} {plan.userTargets ? "manager targets" : "first choices"} signed</p>
        {plan.finance && !plan.userTargets && <>
          <p>Planned {money(financialReview.planned ?? 0)} · Depth {money(plan.finance.depth)} · Flexible {money(plan.finance.flexible)} · Preferred squad {plan.finance.preferredSize}</p>
          <p>Remaining {money(financialReview.remaining)} · Signed below allocation by {money(financialReview.savings)} in total</p>
          <p>{financialReview.missed} first choices missed · {financialReview.alternatives} alternatives signed · Outstanding roles {financialReview.unresolved.join(", ") || "none"}</p>
        </>}
        {plan.strategy && <p>Recruitment strategy · {plan.strategy}</p>}
        {plan.scouting && <p>Staff judgement · Current ability {plan.scouting.ability}/20 · Potential {plan.scouting.potential}/20</p>}
        {plan.roleDemand && <p>Market demand · {Object.entries(plan.roleDemand).map(([role,change])=>
          role+" "+(change>0 ? "+" : "")+Math.round(change*100)+"%").join(" · ")}</p>}
        {specialist && report && <p>Specialist · {name(specialist)} · {report.specialty} · {report.alternatives} comparable options ·
          Market {["Overlooked","Underrated","Normal","Growing interest","Highly sought after","Breakout"][report.sentiment+2]} ·
          Club opinion {report.opinion>0 ? "+" : ""}{report.opinion} · Projected ability {report.projection} ·
          Specialist budget {money(report.bid ?? 0)} · {outcome(specialist)}</p>}
        {plan.userTargets && <p>Your opening targets · {Object.entries(plan.userTargets).map(([id,max])=>name(id)+" (max "+money(max)+") - "+outcome(id)).join(" / ") || "None set"}. The board shows the AI assessment of your squad.</p>}
        {focus && <p className="font-bold">{plan.commitment ?? "All-out"} target · {name(focus)} · {outcome(focus)} {plan.limit && "· initial ceiling "+money(plan.limit)}</p>}
      </div>
      <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
        {Object.entries(result.components).map(([label,points],i)=><div className="border rounded p-2" key={label}>
          {label} <strong>{points.toFixed(1)} / {[25,20,20,15,10,10][i]}</strong>
        </div>)}
      </div>
      <div className="grid md:grid-cols-2 gap-3">
        {[result.beforeXI,result.afterXI].map((xi,i)=><div className="rounded border p-3" key={i}>
          <strong>{i ? "Projected XI after" : "Opening XI"} · {xi.strength.toFixed(1)}</strong>
          <p>{xi.ids.map(name).join(", ")}{xi.ids.length<11 && " · "+(11-xi.ids.length)+" vacant"}</p>
        </div>)}
      </div>
      <div>
        <p>Best prospect · {result.bestProspect?.name ?? "None"} · First missed target · {missed ? name(missed) : "None"}</p>
        <p>Biggest saving · {prices[0]?.delta>0 ? name(prices[0].playerId)+" "+money(prices[0].delta) : "None measured"}</p>
        <p>Biggest premium · {premium?.delta<0 ? name(premium.playerId)+" "+money(-premium.delta) : "None measured"}</p>
        <p className="text-xs">Compared with the median of at least three other sales in the same role and nationality group within three ability points.</p>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead><tr>{["Priority","Before → goal","After","Budget","First choice","Alternatives in order"].map(h=><th key={h} className="p-2 whitespace-nowrap">{h}</th>)}</tr></thead>
          <tbody>{rows.map(n=><tr className="border-t align-top" key={n.role}>
            <th className="p-2">{n.role}</th><td className="p-2">{n.before || "Vacant"} → {n.desired}</td>
            <td className="p-2 font-bold">{n.after || "Vacant"}</td><td className="p-2 whitespace-nowrap">{money(n.budget)}</td>
            <td className="p-2">{name(n.options[0])}<br/>{outcome(n.options[0])}</td>
            <td className="p-2">{n.options.slice(1).map(id=><div key={id}>{name(id)} · {outcome(id)}</div>)}</td>
          </tr>)}</tbody>
        </table>
        {!rows.length && <p>No available upgrades identified.</p>}
      </div>
      <div><h4 className="font-bold">Prospects · scouting estimates</h4>
        {!plan.prospects.length && "None shortlisted"}
        {plan.prospects.map(p=><p key={p.id}>{name(p.id)} · {p.ceiling} potential · {money(p.limit)} limit · {outcome(p.id)}</p>)}
      </div>
      <div><h4 className="font-bold">Purchases</h4>{buys.map(s=>name(s.playerId)+" "+money(s.price)).join(" · ") || "None"}</div>
      <div>
        <h4 className="font-bold">Bidding wars across the league</h4>
        <p className="text-xs mb-2">At least two teams bid ₹5 Cr or more. Offers exclude RTM adjustments. Older saves may omit early bidders.</p>
        {Array.from(sales.values()).sort((a,b)=>b.price-a.price).map(sale=>{
          const bids = new Map<string,number>();
          for(const b of sale.bids ?? []) bids.set(b.teamId,Math.max(bids.get(b.teamId) ?? 0,b.amount));
          if(Array.from(bids.values()).filter(v=>v>=500).length<2) return null;
          return <details key={sale.playerId} className="border-t py-2">
            <summary className="cursor-pointer">{name(sale.playerId)} · {sale.teamId} · {money(sale.price)}</summary>
            {Array.from(bids).sort((a,b)=>b[1]-a[1]).map(([id,amount])=>{
              const board=boards[id];
              const need=board?.needs.find(n=>n.options.includes(sale.playerId));
              const prospect=board?.prospects.find(p=>p.id===sale.playerId);
              const main=(board?.allOut ?? board?.needs[0]?.options[0])===sale.playerId;
              const budget=board?.userTargets ? board.userTargets[sale.playerId] : (main ? board?.limit : undefined) ?? prospect?.limit ?? need?.budget;
              const priority=board?.userTargets ? "Manager" : main && board?.commitment ? board.commitment :
                prospect ? "Prospect" : need ? need.options[0]===sale.playerId ? "Primary" : "Alternative" : "Unplanned";
              return <p className="pl-4" key={id}>{id} · {priority} · planned {budget ? money(budget) : "—"} · final offer {money(amount)}</p>;
            })}
          </details>;
        })}
      </div>
      <p className="text-xs text-text-secondary">XI strength averages each player's strongest skill with vacancies scored zero. Missing the minimum, overspending or exceeding squad or overseas limits gives an F.</p>
    </div>
  </details>;
}

