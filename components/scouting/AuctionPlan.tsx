"use client";
import { useMemo, useState } from "react";
import { AlertTriangle } from "lucide-react";
import type { AuctionState, AuctionType, Player, Team } from "@/lib/types";
import { useGameStore } from "@/lib/store/gameStore";
import { getAuctionRating } from "@/lib/logic/auctionMarket";
import { getMaxCappedRetentions, getMaxUncappedRetentions, getMaxTotalRetentions, getPlayerRetentionCost, getTotalPurseLakhs, calculateTotalRetentionCost } from "@/lib/logic/auctionRules";
import { getMiniAuctionContractPrice, getMiniAuctionPurseLakhs, getMiniRetentionDeduction, evaluateMiniAuctionRetention, getOfficialMiniAuctionKeeps, selectAIMiniAuctionKeeps, validateMiniAuctionRetentions } from "@/lib/logic/miniAuctionRetention";
import { decideAIRetentions } from "@/lib/logic/auctionEngine";
import { estimateAuctionValue } from "@/lib/logic/auctionValueEstimate";
import { isIplAuctionWithdrawn } from "@/lib/logic/matchAvailability";
import { allocation, draftKey, limit, readDraft, type Draft, type Slot } from "@/lib/logic/auctionDraft";
import s from "./AuctionPlan.module.css";
import { recruitmentFit } from "./recruitmentFit";
import ProjectedXI from "./ProjectedXI";
import GeneralTargets from "./GeneralTargets";
import MiniScouting from "./MiniScouting";
import type { SmatCareerState } from "@/lib/logic/smat";
import type { InternationalCareerState } from "@/lib/logic/international";
import type { ScoutingReport } from "@/lib/logic/scoutingAssignments";
import { auctionBidderFit } from "./auctionBidderFit";
import { findStaffByRole, getTeamStaffContracts } from "@/lib/logic/coachingStrategyImpact";

const roleGroups = [
  { label: "Batters", roles: ["Any batter", "Opener", "Top order", "Middle order", "Finisher", "Anchor"] },
  { label: "Wicketkeepers", roles: ["Wicketkeeper", "WK opener", "WK middle order", "WK finisher"] },
  { label: "All-rounders", roles: ["Batting all-rounder", "Bowling all-rounder", "Opening all-rounder", "Finishing all-rounder", "Pace all-rounder", "Spin all-rounder"] },
  { label: "Pace bowlers", roles: ["Powerplay pace", "Middle overs pace", "Death bowler", "Express pace", "Fast bowler", "Fast-medium bowler", "Medium pacer"] },
  { label: "Spin bowlers", roles: ["Any spinner", "Finger spin", "Wrist spin"] },
  { label: "Squad needs", roles: ["Prospect", "Squad depth"] },
];
const priorities = ["Essential", "Important", "Optional", "Future"];
const blank = () => ({id:"", bid:""});
const position = (role:string):Slot => ({role, priority:"Essential", origin:"Any", picks:[blank(),blank(),blank()]});
const cr = (n:number) => "₹" + (n/100).toFixed(2);
const capped = (p:Player) => p.isCapped || p.nationality === "Overseas";
type Props = {
  team: Team; teams: Record<string, Team>; players: Record<string, Player>;
  saveId:string; year:number; type:AuctionType; shortlist:string[];
  auction:AuctionState|null; season:number; open:(id:string)=>void;
  reports: ScoutingReport[];
  smat: SmatCareerState;
  international: InternationalCareerState | null;
  toggle: (id: string) => void;
};

export default function AuctionPlan({team,teams,players,saveId,year,type,shortlist,auction,season,open,reports,smat,international,toggle}:Props) {
  const periods = useGameStore(state=>state.availabilityPeriods);
  const staff = useGameStore(state => state.careerStaff);
  const mega = type==="mega";
  const key = draftKey(saveId,team.id,year);
  const pool = useMemo(()=>Object.values(players).filter(p=>!p.isIplRetired && !isIplAuctionWithdrawn(p.id,year,periods))
    .sort((a,b)=>Number(shortlist.includes(b.id))-Number(shortlist.includes(a.id)) || a.name.localeCompare(b.name)),[players,periods,year,shortlist]);
  const squad = pool.filter(p=>team.squad.includes(p.id)).sort((a,b)=>getAuctionRating(b)-getAuctionRating(a));
  const eligible = squad.filter(p=>p.currentTeamId===team.id && (mega || (!p.setForRelease && getMiniAuctionContractPrice(p,team.id,year)>0))).map(p=>p.id);
  const [draft,setDraft] = useState<Draft>(()=>readDraft(key) ?? {
    kept:mega ? [] : eligible, slots:["Opener","Death bowler","Finisher"].map(position)
  });
  const [failed,setFailed]=useState(false);
  const [page,setPage]=useState(0);
  const [showGeneral, setShowGeneral] = useState(false);
  const [confirmRemoval, setConfirmRemoval] = useState<number | null>(null);
  const kept = draft.kept.filter(id=>eligible.includes(id));
  const slots = draft.slots;
  const active = slots.filter(slot=>slot.picks.some(p=>p.id));
  function save(next:Draft) {
    const updated = { ...draft, ...next };
    setDraft(updated);
    try { localStorage.setItem(key,JSON.stringify(updated)); setFailed(false); }
    catch { setFailed(true); }
  }
  function update(i:number, patch:Partial<Slot>) {
    save({kept,slots:slots.map((slot,j)=>i===j?{...slot,...patch}:slot)});
  }
  function removePosition(index: number) {
    save({ kept, slots: slots.filter((_, i) => i !== index) });
    setPage(Math.max(0, Math.min(page, Math.floor((slots.length - 2) / 3))));
    setConfirmRemoval(null);
  }
  const count = kept.filter(id=>capped(players[id])).length;
  const cap = mega ? getTotalPurseLakhs() : getMiniAuctionPurseLakhs(team,year)-getMiniRetentionDeduction(team,year);
  const cost = (id:string)=>mega?getPlayerRetentionCost(id,kept,players):getMiniAuctionContractPrice(players[id],team.id,year);
  const spend = mega?calculateTotalRetentionCost(kept,players):kept.reduce((sum,id)=>sum+cost(id),0);
  const purse = cap-spend;
  const allocated = active.reduce((sum,slot)=>sum+allocation(slot.picks),0);
  const size = kept.length+active.length;
  const overseas = kept.filter(id=>players[id].nationality==="Overseas").length +
    active.filter(slot=>slot.picks.some(p=>players[p.id]?.nationality==="Overseas")).length;
  const reserve = Math.max(0,team.minSquadSize-size)*50;
  const left = purse-allocated-reserve;
  const chosen = slots.flatMap(slot=>slot.picks.map(p=>p.id)).filter(Boolean);
  function autoSelectRetentions() {
    const { injuryHistory, activeInjuries } = useGameStore.getState();
    const draftTeam = {
      ...team,
      squad: eligible.filter(id => !chosen.includes(id)),
      retainedPlayers: [],
      remainingPurse: cap,
      spentAmount: 0,
    };
    const resetPlayers = { ...players };
    for (const id of team.retainedPlayers) {
      if (players[id]) resetPlayers[id] = { ...players[id], isRetained: false, retainedByTeamId: null };
    }
    const selected = mega
      ? decideAIRetentions(draftTeam, resetPlayers, year)
      : getOfficialMiniAuctionKeeps(draftTeam, year, players)
        ?? selectAIMiniAuctionKeeps(draftTeam, players, year, periods, [...injuryHistory, ...Object.values(activeInjuries)]);
    const keptIds = selected.filter(id => draftTeam.squad.includes(id));
    if (!mega && !validateMiniAuctionRetentions({ team, keptIds, players, season: year }).valid) return;
    save({ kept: keptIds, slots });
  }
  const liveAuction = auction?.season === year && auction.phase === "live" ? auction : null;
  const forecastKeeps = useMemo(() => {
    if (liveAuction) return new Set<string>();
    const { injuryHistory, activeInjuries } = useGameStore.getState();
    return new Set(Object.values(teams).filter(club => club.id !== team.id).flatMap(club => mega
      ? (auction?.season === year && auction.phase === "retention" && club.retainedPlayers.length > 0
        ? club.retainedPlayers
        : decideAIRetentions({ ...club, totalPurse: getTotalPurseLakhs() }, players, year))
      : getOfficialMiniAuctionKeeps(club, year, players)
        ?? selectAIMiniAuctionKeeps(club, players, year, periods, [...injuryHistory, ...Object.values(activeInjuries)])));
  }, [liveAuction, auction?.season, auction?.phase, teams, team.id, mega, players, year, periods]);
  const retainedSquad = kept.map(id => players[id]);
  const isDepthSigning = (candidate: Player) => {
    const keeper = (player: Player) => player.role === "WK-Batsman" || player.isWicketkeeper;
    const rank = getAuctionRating(candidate);
    const better = retainedSquad.filter(player => getAuctionRating(player) > rank);
    if (keeper(candidate) && !better.some(keeper)) return false;
    if (candidate.isOpener) return retainedSquad.filter(player =>
      player.isOpener && player.currentBatting > candidate.currentBatting).length >= 2;
    return better.filter(player => keeper(candidate) ? keeper(player) : player.role === candidate.role).length >= 1;
  };
  const auctionPool = pool.filter(p=>!kept.includes(p.id)
    && (liveAuction
      ? liveAuction.allPlayerIds.includes(p.id) && !liveAuction.soldPlayerIds.includes(p.id)
      : !p.currentTeamId || p.currentTeamId === team.id || !forecastKeeps.has(p.id)));
  const candidates = auctionPool.filter(player => !chosen.includes(player.id));
  const scouted = useMemo(() => new Set(reports.map(report => report.playerId)), [reports]);
  const leadingLots = auctionPool.map(player => ({
    player, ...estimateAuctionValue(player, players, teams, auction, season),
  })).sort((a,b) => b.anchor - a.anchor || b.high - a.high).slice(0, 3);
  const rivals = Object.values(teams).filter(club => club.id !== team.id).map(club => {
    const roster = club.squad.filter(id => liveAuction || forecastKeeps.has(id)).map(id => players[id]).filter(Boolean);
    const purse = liveAuction ? club.remainingPurse : mega
      ? getTotalPurseLakhs() - calculateTotalRetentionCost(roster.map(player => player.id), players)
      : getMiniAuctionPurseLakhs(club, year) - getMiniRetentionDeduction(club, year)
        - roster.reduce((total, player) => total + getMiniAuctionContractPrice(player, club.id, year), 0);
    const coaches = getTeamStaffContracts(club.id, staff).filter(contract =>
      contract.endSeason == null || contract.endSeason >= year);
    const coach = findStaffByRole(coaches, "head_coach") ?? findStaffByRole(coaches, "coach");
    return { club, roster, purse, coach };
  });
  const prices = useMemo(()=>new Map(chosen.filter(id=>players[id]).map(id=>{
    const p=players[id], club=teams[p.currentTeamId??""];
    const risk = !mega && club && club.id!==team.id && evaluateMiniAuctionRetention(p,club,players,year).shouldKeep;
    return [id,{...estimateAuctionValue(p,players,teams,auction,season),risk}];
  })),[players,teams,auction,season,team.id,year,mega,JSON.stringify(chosen)]);
  const warnings = [
    left<0 && "Budget short by "+cr(-left)+" Cr",
    size>team.maxSquadSize && "Too many squad places planned",
    overseas>team.overseasPlayersMax && "Overseas limit at risk",
    chosen.some(id=>!pool.some(p=>p.id===id)) && "Unavailable target — replace",
    active.some(slot=>slot.picks.some(p=>limit(p)>0 && limit(p)<(prices.get(p.id)?.low??0))) && "Bid below estimate",
    Array.from(prices.values()).some(p=>p.risk) && "Likely retention marked †",
  ].filter(Boolean);
  const pages=Math.max(1,Math.ceil(slots.length/3));
  return <div className={s.plan}>
    <header><div><b>{year} {type} auction</b><div>{failed?"Draft could not be saved":"Local draft · No bids or releases"}</div></div>
      {[["Cap",cap],["Retentions",spend],["Projected purse",purse],["Max bids",allocated],["Squad reserve",reserve],["Free budget",left]].map(([label,n])=>
        <div key={label}>{label}<b className={Number(n)<0?"text-danger":""}>{cr(Number(n))} Cr</b></div>)}
    </header>
    <section>
      <div className={s.retentionHeader}>
        <h3>Retentions</h3>
        <div className={s.retentionActions}>
          <button type="button" onClick={autoSelectRetentions}>Auto-select</button>
          <button type="button" onClick={()=>save({kept:[],slots})}>Clear</button>
        </div>
      </div>
      <div className={s.line}>
        <span>{mega?count+" capped · "+(kept.length-count)+" uncapped":"Keep at contract price"}</span>
        <small>{kept.length} / {mega?getMaxTotalRetentions():team.maxSquadSize}</small>
      </div>
      <div className={s.roster}>{squad.map(p=>{
        const checked=kept.includes(p.id);
        const blocked=!eligible.includes(p.id)||chosen.includes(p.id)|| (mega&&(kept.length>=getMaxTotalRetentions()||(capped(p)?count>=getMaxCappedRetentions():kept.length-count>=getMaxUncappedRetentions())));
        return <label key={p.id} data-game-tooltip={p.name+" · "+p.role}>
          <input type="checkbox" checked={checked} disabled={!checked&&blocked} onChange={()=>save({kept:checked?kept.filter(id=>id!==p.id):[...kept,p.id],slots})}/>
          <span>{p.name}</span>
          <strong>{!checked&&blocked?"—":cr(cost(p.id))}</strong>
        </label>;
      })}</div>
    </section>
    <section className={s.marketForecast}>
      <h3>Highest projected prices</h3>
      {leadingLots.length ? <div className={s.marketLots}>{leadingLots.map(({player, low, high, anchor}) => {
        const bidders = rivals.flatMap(({club, roster, purse, coach}) => {
          const reserve = Math.max(0, club.minSquadSize - roster.length - 1) * 50;
          const overseasFull = player.nationality === "Overseas"
            && roster.filter(member => member.nationality === "Overseas").length >= club.overseasPlayersMax;
          if (overseasFull || roster.length >= club.maxSquadSize || purse - reserve < low) return [];
          const fit = auctionBidderFit(player, roster, club, coach, year);
          const affordability = Math.min(1, (purse - reserve) / Math.max(1, anchor));
          return [{ club, score: fit.score + 6 * affordability + 3 * affordability * club.dna.commitmentToTargets / 100, reason: fit.reason }];
        }).sort((a,b) => b.score - a.score).slice(0, 4);
        return <div key={player.id}>
          <button onClick={() => open(player.id)}>{player.name}</button>
          <strong>{cr(low)}–{(high / 100).toFixed(2)} Cr</strong>
          <div className={s.bidderBadges} role="group" aria-label="Likely bidders">
            {bidders.length ? bidders.map(({club, reason}) =>
              <span key={club.id} data-game-tooltip={club.name + " · " + reason} aria-label={club.name + " · " + reason} tabIndex={0}
                className="inline-flex items-center rounded-[2px] px-1.5 py-0.5 text-[10px] font-bold leading-none"
                style={{backgroundColor: club.primaryColor, color: club.secondaryColor}}>{club.shortName}</span>
            ) : <small>No likely bidders</small>}
          </div>
        </div>;
      })}</div> : <p>No eligible players to forecast.</p>}
    </section>
    <section className={s.recruitment}>
      <h3>Recruitment board
        <span className={s.targetMode} role="group" aria-label="Recruitment Board view">
          <button type="button" aria-pressed={!showGeneral}
            onClick={() => { setShowGeneral(false); setConfirmRemoval(null); }}>Role Targets</button>
          <button type="button" aria-pressed={showGeneral}
            onClick={() => { setShowGeneral(true); setConfirmRemoval(null); }}>General Targets</button>
        </span>
        <button style={{ visibility: showGeneral ? "hidden" : undefined }}
          disabled={showGeneral || slots.length>=team.maxSquadSize} onClick={()=>{save({kept,slots:[...slots,position("Squad depth")]});setPage(Math.floor(slots.length/3))}}>+ Position</button>
        <small className={s.boardPagination} hidden={showGeneral || pages<=1}><button disabled={!page} onClick={()=>setPage(page-1)}>←</button> {page+1}/{pages} <button disabled={page+1>=pages} onClick={()=>setPage(page+1)}>→</button></small>
      </h3>
      {showGeneral ? <GeneralTargets pool={auctionPool} players={players} shortlist={shortlist} reports={reports}
        saved={draft.generalTargets ?? []} open={open}
        onChange={generalTargets => save({ kept, slots, generalTargets })} /> : <div className={s.board}>
      {slots.slice(page*3,page*3+3).map((slot,index)=>{
        const i=page*3+index;
        const positionBudget = Math.max(0, left + allocation(slot.picks)
          + (slot.picks.some(pick => pick.id) ? 0 : Math.min(50, reserve)));
        const move=(to:number)=>{
          const next=[...slots];
          [next[i],next[to]]=[next[to],next[i]];
          save({kept,slots:next}); setPage(Math.floor(to/3));
        };
        return <article key={i}>
          <div className={s.tools}><strong>#{i+1}</strong>
            <select aria-label="Position" value={slot.role} onChange={e=>update(i,{role:e.target.value})}>
              {roleGroups.map(group => <optgroup key={group.label} label={group.label}>
                {group.roles.map(role => <option key={role}>{role}</option>)}
              </optgroup>)}
            </select>
            <select aria-label="Priority" value={slot.priority} onChange={e=>update(i,{priority:e.target.value})}>{priorities.map(r=><option key={r}>{r}</option>)}</select>
            <select aria-label="Eligibility" value={slot.origin} onChange={e=>update(i,{origin:e.target.value})}>{["Any","Indian","Overseas"].map(r=><option key={r} disabled={slot.picks.some(p=>players[p.id]&&r!=="Any"&&players[p.id].nationality!==r)}>{r}</option>)}</select>
            <button data-game-tooltip="Move up" aria-label="Move up" disabled={!i} onClick={()=>move(i-1)}>↑</button>
            <button data-game-tooltip="Move down" aria-label="Move down" disabled={i===slots.length-1} onClick={()=>move(i+1)}>↓</button>
            <div className={s.removePosition} onKeyDown={event => { if (event.key === "Escape") setConfirmRemoval(null); }}>
              <button data-game-tooltip={confirmRemoval === i ? undefined : "Remove position"} aria-label="Remove position"
                onClick={() => {
                  if (slot.picks.some(pick => pick.id)) setConfirmRemoval(i);
                  else removePosition(i);
                }}>×</button>
              {confirmRemoval === i && <>
                <div className="fixed inset-0 z-40 cursor-default" onClick={() => setConfirmRemoval(null)} />
                <div role="dialog" aria-label="Remove position" className={s.confirmation}>
                  <div className="flex items-center gap-1 font-bold uppercase tracking-wider text-danger"><AlertTriangle size={12}/> Remove position?</div>
                  <p>Remove {slot.role.toLowerCase()} and its targets from your auction plan?</p>
                  <div className="flex gap-2">
                    <button onClick={() => removePosition(i)}>Confirm</button>
                    <button autoFocus onClick={() => setConfirmRemoval(null)}>Cancel</button>
                  </div>
                </div>
              </>}
            </div>
          </div>
          {slot.picks.map((pick,j)=>{
            const p=players[pick.id], value=prices.get(pick.id);
            const set=(id:string,bid:string)=>{
              const picks=slot.picks.map((old,k)=>k===j?{id,bid}:old);
              update(i,{picks:[...picks.filter(x=>x.id),...picks.filter(x=>!x.id)]});
            };
            return <div className={s.row} key={j}>
              <button disabled={!j||!p} data-game-tooltip={j && p ? "Promote to primary" : undefined} onClick={()=>update(i,{picks:[pick,...slot.picks.filter((_,k)=>k!==j)]})}>{j?"↑ Backup "+j:"★ Primary"}</button>
              <PlayerChoice player={p} selected={pick.id} options={candidates.filter(candidate =>
                (slot.origin === "Any" || candidate.nationality === slot.origin)
                && (slot.role !== "Squad depth" || isDepthSigning(candidate)))}
                role={slot.role} shortlist={shortlist} scouted={scouted} select={id=>set(id,"")}
                budget={positionBudget}
                cheaperThan={j === 1 ? limit(slot.picks[0]) || prices.get(slot.picks[0].id)?.anchor : undefined}
                market={candidate => {
                  const { low, high, anchor } = estimateAuctionValue(candidate, players, teams, auction, season);
                  return { low, high, anchor, confirmed: Boolean(liveAuction), availability: !candidate.currentTeamId ? "Unattached" : liveAuction ? "In auction pool" : "Likely release" };
                }}/>
              <button disabled={!p} data-game-tooltip={p ? "View player and estimated value" : undefined} onClick={()=>open(pick.id)}>{value?cr(value.low)+"–"+(value.high/100).toFixed(2)+(value.risk?" †":""):"Estimate"}</button>
              <input type="number" aria-label={"Max bid for "+(p?.name??slot.role)} min="0" step=".05" placeholder="Max bid" disabled={!p} value={pick.bid} onChange={e=>{if(+e.target.value>=0&&+e.target.value<=cap/100)set(pick.id,e.target.value)}}/>
              <button data-game-tooltip="Clear target" aria-label="Clear target" disabled={!pick.id} onClick={()=>set("","")}>×</button>
            </div>;
          })}
        </article>;
      })}
      </div>}
    </section>

    <ProjectedXI retained={retainedSquad} targets={slots.map(slot => slot.picks[0]?.id)
      .filter(id => id && auctionPool.some(player => player.id === id)).map(id => players[id])}
      backups={slots.flatMap(slot => slot.picks.slice(1)
        .filter(pick => auctionPool.some(player => player.id === pick.id))
        .map(pick => ({ player: players[pick.id], primaryId: slot.picks[0]?.id, role: slot.role })))}
      overseasLimit={Math.min(4, team.overseasPlayersMax)} />
    <div className={s.rightColumn}>
    <section className={s.allocation}>
      <h3>Allocation <small>₹ Cr</small></h3>
      <div className={s.allocationRows}>
        <div className={s.line}>Retained <strong>{cr(spend)}</strong></div>
        {priorities.map(priority => {
          const amount = active.filter(slot => slot.priority === priority)
            .reduce((sum, slot) => sum + allocation(slot.picks), 0);
          return amount > 0 && <div key={priority} className={s.line}>{priority}<strong>{cr(amount)}</strong></div>;
        })}
        <div className={s.line}>Squad reserve <strong>{cr(reserve)}</strong></div>
      </div>
      <h3>Plan check</h3>
      <div className={s.line}>Projected squad <strong>{size}/{team.maxSquadSize}</strong></div>
      <div className={s.line}>Max overseas <strong>{overseas}/{team.overseasPlayersMax}</strong></div>
      <div className="mt-2 text-accent">{warnings.length?warnings.map(w=><div key={String(w)}>! {w}</div>):"✓ Within limits"}</div>
    </section>
    <MiniScouting pool={auctionPool.filter(player => player.currentTeamId !== team.id)}
      teams={teams} smat={smat} international={international} shortlist={shortlist} open={open} toggle={toggle} />
    </div>
  </div>;
}

function PlayerChoice({player,selected,options,shortlist,scouted,select,role,budget,cheaperThan,market}:{
  player?:Player;selected:string;options:Player[];shortlist:string[];select:(id:string)=>void;
  role:string;budget:number;cheaperThan?:number;
  scouted: ReadonlySet<string>;
  market:(player:Player)=>{low:number;high:number;anchor:number;availability:string;confirmed:boolean};
}) {
  const [query,setQuery]=useState("");
  const [offset,setOffset]=useState(0);
  const [show,setShow]=useState(false);
  const [searchAll,setSearchAll]=useState(false);
  const roleMatches = show ? options.flatMap(player => {
    if (!(player.name+" "+player.role+" "+player.nationality).toLowerCase().includes(query.trim().toLowerCase())) return [];
    const fit = recruitmentFit(player, role);
    return fit ? [{ player, ...fit }] : [];
  }) : [];
  const matches = roleMatches.map(({ player }) => player).sort((a, b) =>
    getAuctionRating(b) - getAuctionRating(a) || a.name.localeCompare(b.name),
  );
  const recommendations = searchAll ? [] : [...roleMatches].sort((a,b) => b.rating - a.rating).slice(0, 50).map(option => {
    const value = market(option.player);
    const affordable = value.anchor <= budget;
    const cheaper = cheaperThan !== undefined && value.anchor < cheaperThan;
    const score = option.rating
      + (affordable ? 8 : -Math.min(20, (value.anchor - budget) / 100))
      + (cheaper ? 20 : 0) + (shortlist.includes(option.player.id) ? 2 : 0);
    return { ...option, ...value, affordable, cheaper, score };
  }).sort((a,b) => b.score - a.score);
  const confirmed = recommendations.filter(option => option.confirmed).slice(0, 3);
  const potential = recommendations.filter(option => !option.confirmed).slice(0, confirmed.length ? 2 : 3);
  return <div className={s.choice} onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget))setShow(false)}} onKeyDown={e=>{if(e.key==="Escape")setShow(false)}}>
    <input aria-label="Search players" placeholder="Search players…" value={show?query:player?.name??(selected?"Unavailable":"")}
      onFocus={e=>{if(!show){setQuery("");setOffset(0);setSearchAll(false);setShow(true);e.target.select()}}}
      onClick={()=>{if(!show){setQuery("");setOffset(0);setSearchAll(false);setShow(true)}}}
      onChange={e=>{setQuery(e.target.value);setOffset(0);setShow(true)}}/>
    {show&&<div className={s.menu}>
      <div className={s.menuHeader}>
        <strong>{searchAll ? role + " matches" : role + " recommendations"}</strong>
        <button type="button" onClick={()=>{setSearchAll(!searchAll);setOffset(0)}}>{searchAll ? "Recommended" : "Search all"}</button>
      </div>
      {searchAll && matches.length > 5 && <div className={s.menuHeader}>
        <button aria-label="Previous players" disabled={!offset} onClick={()=>setOffset(offset-5)}>←</button>
        {offset+1}–{Math.min(offset+5,matches.length)} of {matches.length}
        <button aria-label="Next players" disabled={offset+5>=matches.length} onClick={()=>setOffset(offset+5)}>→</button>
      </div>}
      {!(searchAll ? matches.length : recommendations.length) && <p className="p-1">No matching players</p>}
      {searchAll ? matches.slice(offset,offset+5).map(p=><button key={p.id} onClick={()=>{select(p.id);setShow(false)}}>{p.name} · {p.nationality==="Overseas"?"OS":"IND"}{scouted.has(p.id) && " · Scouted"}{shortlist.includes(p.id) && " · Shortlisted"}</button>)
        : [{ label: "Confirmed available", options: confirmed }, { label: "Potential options", options: potential }].flatMap(group => [
          <div key={group.label} className="px-1 pt-1 text-[10px] font-semibold text-text-secondary">
            {group.label}{!group.options.length && group.label === "Confirmed available" ? " · None yet" : ""}
          </div>,
          ...group.options.map(({player,reason,low,high,availability,affordable,cheaper})=>
          <button key={player.id} onClick={()=>{select(player.id);setShow(false)}}>
            <span className={s.suggestion}><strong>{shortlist.includes(player.id)?"★ ":""}{player.name}</strong><b>{cr(low)}–{(high/100).toFixed(2)} Cr</b></span>
            <span>{reason} · {availability}{!affordable ? " · Above budget" : cheaper ? " · Cheaper than primary" : ""}{scouted.has(player.id) && " · Scouted"}{shortlist.includes(player.id) && " · Shortlisted"}</span>
          </button>),
        ])}
    </div>}
  </div>;
}
