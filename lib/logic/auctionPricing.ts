import type { Player, Team } from "../types";
import { paceExperience } from "./paceExperience";
import { priceMiniOptions } from "./miniAuctionValuation";
import { squadImpact } from "./auctionRecruitment";
import type { AuctionContext } from "./auctionEngine";
import { curve, forecastContribution, similarity } from "./auctionBenchmarks";
import { replacementEstimate } from "./auctionEconomics";
import { battingOptions, contractEvidence, developmentValue, missedOptions, preferredVacancy, recruitmentPlaces, tacticalDemand } from "./miniAuctionDemand";
import { getAuctionRating, getRawAuctionRating, isFullTimeKeeper, isIndianSpecialistBatter, isPlayerAuctionEligible } from "./auctionMarket";
import { auctionDraw } from "./auctionRandom";
import { canTeamBidOnPlayer, reserveForSquad } from "./auctionRules";
import { coverage, currentSkill, developmentPath, displacedTarget, priorityStillUseful, projectedRotation, quality, specialty, type Boards } from "./auctionRecruitment";
import { worldRules } from "./worldRules";

type Players = Record<string, Player>;
const clamp = (x:number, lo=0, hi=1) => Math.max(lo, Math.min(hi,x));

/** Public balances and vacancies only. No access to opponents' scouting or targets. */
function marketPressure(boards:Boards, team:Team, player:Player, players:Players, sold:string[], scale:number) {
  const balances = new Map<string, {cash:number; slots:number; overseas:number; required:number; cover:number}>();
  for (const [id, b] of Object.entries(boards)) {
    if (id === team.id || !b.finance) continue;
    const size = b.openingSquad?.length ?? 0;
    balances.set(id, {cash:b.purse, slots:b.finance.maximum-size,
      overseas:b.finance.overseas, required:b.finance.minimum-size,
      cover:(b.openingSquad??[]).reduce((s,key)=>s+(players[key]?.role===player.role ? curve((currentSkill(players[key])-currentSkill(player)+2)/2) : 0),0)});
  }
  for (const id of sold) {
    const p = players[id];
    const club = balances.get(p?.currentTeamId ?? "");
    if (!club) continue;
    club.cash -= p.iplHistory.at(-1)?.price ?? 0;
    club.slots--;
    if(p.role===player.role) club.cover+=curve((currentSkill(p)-currentSkill(player)+2)/2);
    club.required--;
    if (p.nationality === "Overseas") club.overseas--;
  }
  let money=0, slots=0, demand=0;
  for (const b of Array.from(balances.values())) {
    const free = b.cash - Math.max(0,b.required-1)*50;
    if (b.slots<=0 || free<player.basePrice || (player.nationality==="Overseas" && b.overseas<=0)) continue;
    money+=free;
    demand+=free/(free+replacementEstimate(player,scale))/(1+b.cover);
    slots+=b.slots;
  }
  const perPlace = money / Math.max(1, slots);
  return { pressure: Math.tanh(perPlace/(480*scale))*(.8+.2*Math.tanh(demand/3)), perPlace, demand };
}

function traits(p:Player) {
  const tags:string[] = [];
  if (p.role==="Pace Bowler") {
    if (p.paceSpeedBand==="fast" || p.paceSpeedBand==="express") tags.push("pace");
    if (p.bowlingHand==="Left-hand") tags.push("left-arm");
    if ((p.deathBowling??0)>=54) tags.push("death");
    if ((p.powerplayBowling??0)>=54) tags.push("new-ball");
  }
  if (p.role==="Spin Bowler" && (p.spinStyle || (p.middleOversBowling??0)>=60))
    tags.push(p.spinStyle ?? "middle-spin");
  const tagged = specialty(p);
  if (!tags.length && tagged) tags.push(tagged);
  return tags;
}

type Need = Boards[string]["needs"][number];

function forecastSquadCosts(plan: Boards[string], team: Team, p: Player, players: Players,
  available: Set<string>, open: {n: Need; level: number}[], mini: boolean, focus?: string,
  openings?: ReturnType<typeof recruitmentPlaces>) {
  const f = plan.finance!;
  const vacancies = Math.max(0, f.preferredSize - team.squad.length - 1);
  // Budget one feasible replacement per unresolved role. If a player covers
  // several gaps pay for him once. A purchase fills the gaps it resolves.
  const planned=new Set<string>();
  let foreignPlaces=team.overseasPlayersMax-team.overseasPlayersCurrent-Number(p.nationality==="Overseas");
  const places=team.maxSquadSize-team.squad.length-1;
  let remaining=team.remainingPurse-p.basePrice;
  const add=(id:string)=>{
    if (planned.has(id) || planned.size>=places || !available.has(id) || players[id].basePrice>remaining) return false;
    if (openings && !openings.take(players[id])) return false;
    if (players[id].nationality==="Overseas") {
      if (foreignPlaces<=0) return false;
      foreignPlaces--;
    }
    remaining-=players[id].basePrice;
    planned.add(id);
    return true;
  };
  if (focus && p.id !== focus) add(focus);
  for (const {n,level} of open) {
    if (quality(p,n.role)>=n.desired || n.options.some(id=>planned.has(id) && quality(players[id],n.role)>=n.desired)) continue;
    for (const id of n.options) if (available.has(id) && quality(players[id],n.role)>level && add(id)) break;
  }
  const depthSlots=Math.max(0,vacancies-planned.size);
  const depthRate=(mini ? 45 : 65)*f.scale;
  let future=depthSlots*depthRate;
  for (const id of Array.from(planned)) {
    const forecast=f.estimates[id]??replacementEstimate(players[id],f.scale);
    future+=id===focus ? Math.max(forecast,(plan.limit??forecast)*.78) : forecast;
  }
  const protectedAmount = focus && planned.has(focus)
    ? (plan.limit ?? 0) * (plan.commitment === "Unrestricted" ? 1 : .76) : 0;
  return {future, protectedAmount, vacancies, depthRate};
}

function displacementCost(squad: Player[], rotation: Set<string> | undefined, sold: string[], incoming: Player, scale:number) {
  let factor=1;
  // Reconsider marginal upgrades which bench one of this auction's key
  // acquisitions. A genuine upgrade can still displace a previous choice.
  const recent=squad.filter(q=>{
    const price=q.iplHistory.at(-1)?.price??0;
    return price>scale*(sold.includes(q.id) ? 450 : q.age<=24 ? 800 : 1200);
  });
  if (!recent.length) return 1;
  const after=rotation ?? projectedRotation([...squad,incoming]);
  const displaced=recent.filter(q=>!after.has(q.id));
  if (!displaced.length) return 1;
  const before=projectedRotation(squad);
  const skill=currentSkill(incoming);
  // A purchase can change two places together (e.g. an overseas all-rounder
  // plus a domestic seamer). Give credit for improving that combination.
  const gained=[...squad,incoming].filter(q=>after.has(q.id) && !before.has(q.id));
  const dropped=squad.filter(q=>before.has(q.id) && !after.has(q.id));
  const qualityChange=gained.length===dropped.length
    ? gained.reduce((n,q)=>n+currentSkill(q),0)-dropped.reduce((n,q)=>n+currentSkill(q),0) : 0;
  for (const q of displaced) {
    if (!before.has(q.id)) continue;
    const difference=Math.max(skill-currentSkill(q),qualityChange);
    const upgrade=clamp(difference/5);
    const investment=clamp((q.iplHistory.at(-1)!.price-450*scale)/(700*scale));
    const downgrade=clamp((currentSkill(q)-skill)/4);
    const sameRole=sold.includes(q.id) && incoming.role===q.role && incoming.nationality===q.nationality;
    const disruption=sameRole ? .97+.03*downgrade : .82+.16*downgrade;
    factor*=1-disruption*investment*(1-upgrade);
  }
  return factor;
}

// A current overseas starter may only be covering for an incomplete XI.
// Try a credible, affordable addition in the other discipline. If that opens
// a stronger combination, reduce the premium for a guaranteed starting role.
function starterSecurity(team:Team, squad:Player[], p:Player, pool:Player[], plan:Boards[string], room:number) {
  if (team.overseasPlayersCurrent+1>=team.overseasPlayersMax || team.squad.length+1>=team.maxSquadSize) return 1;
  const bowling=p.currentBowling>p.currentBatting;
  const roleSkill=(q:Player)=>bowling ? q.currentBatting : q.currentBowling;
  const affordable=pool.filter(q=>q.nationality==="Overseas" && roleSkill(q)>=75 &&
    (plan.finance!.estimates[q.id]??q.basePrice)<=room);
  if(!affordable.length) return 1;
  const best=affordable.reduce((a,b)=>roleSkill(a)>roleSkill(b) ? a : b);
  if(projectedRotation([...squad,p,best]).has(p.id)) return 1;
  // If several ordinary alternatives change the preferred combination,
  // the club is less likely to need this player in every match.
  const typical=affordable.reduce((a,b)=>roleSkill(a)<roleSkill(b) ? a : b);
  const exposed=typical!==best && !projectedRotation([...squad,p,typical]).has(p.id);
  return exposed ? .42 : .76;
}

export interface OfferDecision {
  opportunity?: "fallback" | "settled";
  ceiling: number;
  reason: "pass" | "waiting" | "value" | "budget" | "depth" | "target" | "unrestricted";
  target?: string;
  alternatives?: number;
  role?: "starter" | "specialist" | "rotation" | "prospect" | "depth";
  willingness?: number;
  hold?: number;
}

/** One decision per club per lot. Amounts in lakhs. The legal reserve is
 * separate from what the club expects to spend on its remaining needs. */
export function priceAuctionLot(boards:Boards, team:Team, p:Player, players:Players,
  ctx: AuctionContext, segment:number, aggression:number, trace?:(details:Record<string,unknown>)=>void): OfferDecision {
  const remaining = ctx.remainingPlayerIds;
  const mini = ctx.auctionType === "mini";
  const plan=boards[team.id], f=plan.finance!;
  const squad=team.squad.map(id=>players[id]).filter(Boolean);
  const required=Math.max(0,team.minSquadSize-squad.length-1);
  const reserve=mini ? reserveForSquad(team,squad,"planned",p) : required*50;
  const funds=team.remainingPurse-reserve;
  const pass:OfferDecision={ceiling:0,reason:"pass"};
  if (funds<p.basePrice || !isPlayerAuctionEligible(p) || !canTeamBidOnPlayer(team,p).canBid || aggression<=0) return pass;
  const imports=team.overseasPlayersMax-team.overseasPlayersCurrent;
  const places=mini ? recruitmentPlaces(squad,team.maxSquadSize,imports) : undefined;
  if (places && !places.fits(p)) return pass;
  const offer = pricePlannedLot(boards,team,p,players,ctx,segment,aggression,
    squad,required,reserve,places,trace);
  const standard = plan.battingStandard;
  if (!standard || plan.releases?.[p.id]) return offer;

  // A side built around overseas strike bowlers needs more local batting.
  // Plan for that before the XI is complete, while domestic starters remain.
  if (!mini && p.nationality==="Indian" && p.currentBatting>=standard) {
    const strikeImports = squad.filter(q=>q.nationality==="Overseas" &&
      q.currentBowling>q.currentBatting && q.currentBatting<standard && q.currentBowling>=standard);
    const cap = worldRules().maxOverseasInXI;
    const localJobs = 6-Math.max(0,cap-strikeImports.length);
    const localDepth = squad.filter(q=>q.nationality==="Indian" && q.currentBatting>=standard).length;
    if (strikeImports.length>cap/2 && localDepth<localJobs &&
        (squad.length<12 || projectedRotation([...squad,p]).has(p.id))) {
      const value = (280+45*(p.currentBatting-standard)+45*(localJobs-localDepth))*f.scale*aggression;
      const ceiling = Math.floor(Math.min(funds,value));
      if (ceiling>=p.basePrice && ceiling>offer.ceiling) return {ceiling,role:"starter",reason:"value"};
    }
  }
  if (squad.length<12) return offer;

  // A reserve import cannot cover a batting vacancy while stronger imports
  // occupy the match slots. Use the same selection as the match planner.
  const crowded = team.overseasPlayersCurrent>worldRules().maxOverseasInXI;
  const rotation = crowded ? battingRotation(plan,squad) : undefined;
  const core = squad.filter(q=>q.nationality==="Indian" || !rotation || rotation.has(q.id))
    .map(q=>q.currentBatting).sort((a,b)=>b-a);
  if (core.length<6 || core[5]>=standard) return offer;

  const improves = p.currentBatting>=standard && projectedRotation([...squad,p]).has(p.id);
  const jobs = Math.max(0,6-core.filter(v=>v>=standard).length-Number(improves));
  // Protect attainable batting upgrades even against an all-out target.
  let slots = Math.min(jobs,team.maxSquadSize-squad.length-1);
  let foreign = imports-Number(p.nationality==="Overseas");
  let protect = 0;
  if (slots>0) {
    const options = remaining.map(id=>players[id]).filter(q=>q && q.id!==p.id &&
      !q.currentTeamId && q.currentBatting>=standard && q.basePrice<=funds &&
      isPlayerAuctionEligible(q) && !plan.releases?.[q.id])
      .sort((a,b)=>a.basePrice-b.basePrice);
    for (const q of options) {
      if (q.nationality==="Overseas") {
        if (foreign<=0 || (crowded && !projectedRotation([...squad,q]).has(q.id))) continue;
        foreign--;
      }
      protect+=Math.max(q.basePrice,240*f.scale);
      if (--slots===0) break;
    }
  }
  const limit = Math.max(p.basePrice,Math.floor(funds-Math.min(funds*.45,protect)));
  if (improves) {
    const gain = standard-core[5];
    const value = (150+75*Math.min(5,gain)+35*(p.currentBatting-standard))*f.scale*aggression;
    const ceiling = Math.min(limit,Math.floor(value));
    if (ceiling>=p.basePrice && ceiling>offer.ceiling) return {ceiling,role:"starter",reason:"value"};
  }
  return offer.ceiling>limit ? {...offer,ceiling:limit,reason:"budget"} : offer;
}

// The same squad is priced against many lots before its next purchase.
const rotationCache = new WeakMap<Boards[string],{squad:Player[]; ids:Set<string>; cap:number}>();
function battingRotation(plan:Boards[string],squad:Player[]) {
  const cached=rotationCache.get(plan);
  const cap=worldRules().maxOverseasInXI;
  if (cached && cached.cap===cap && cached.squad.length===squad.length &&
      squad.every((p,i)=>p===cached.squad[i])) return cached.ids;
  const ids=projectedRotation(squad);
  rotationCache.set(plan,{squad,ids,cap});
  return ids;
}

function pricePlannedLot(boards:Boards, team:Team, p:Player, players:Players,
  ctx:AuctionContext, segment:number, aggression:number, squad:Player[], required:number,
  reserve:number, places:ReturnType<typeof recruitmentPlaces>|undefined,
  trace?:(details:Record<string,unknown>)=>void):OfferDecision {
  const { soldPlayerIds: sold, remainingPlayerIds: remaining } = ctx;
  const mini = ctx.auctionType === "mini";
  const accelerated = !!ctx.isAcceleratedPhase;
  const plan=boards[team.id], f=plan.finance!, seed=plan.marketSeed!;
  const funds=team.remainingPurse-reserve;
  const pass:OfferDecision={ceiling:0,reason:"pass"};
  const report=plan.assessments?.[p.id];
  const imports=team.overseasPlayersMax-team.overseasPlayersCurrent;
  const pool=remaining.map(id=>players[id]).filter(q=>q && !q.currentTeamId && q.id!==p.id &&
    q.basePrice<=funds && canTeamBidOnPlayer(team,q).canBid && isPlayerAuctionEligible(q) && (!places || places.fits(q)));
  const available=new Set(pool.map(q=>q.id));
  const shortlist=mini ? plan.opportunities?.filter(x=>x.id===p.id || available.has(x.id))??[] : [];
  const strategic=shortlist.find(x=>x.id===p.id);
  const blocked=displacedTarget(plan,team,squad,p,players,available,funds);
  if (blocked) return {ceiling:0,reason:"waiting",target:blocked};
  const open=plan.needs.map(n=>({n,level:coverage(squad,n.role,n.first)})).filter(({n,level})=>level<n.desired);
  const matches=open.filter(({n,level})=>quality(p,n.role)>level);
  const priority=plan.allOut ?? (plan.commitment==="Aggressive" ? plan.needs[0]?.options[0] : undefined);
  const original=priority && (priority===p.id || available.has(priority)) && priorityStillUseful(plan,squad,players[priority])
    ? priority : undefined;
  // Rebuild the shortlist from public sales. A lost first choice only
  // matters while the role is still weak and the next player improves it.
  const live=mini && squad.length>=11 ? open.flatMap(({n,level})=>{
    const id=n.options.find(key=>(key===p.id || available.has(key)) &&
      !plan.releases?.[key] && quality(players[key],n.role)>level);
    if(!id) return [];
    const missed=n.options.slice(0,n.options.indexOf(id)).filter(key=>
      sold.includes(key) && players[key]?.currentTeamId!==team.id).length;
    const gain=quality(players[id],n.role)-level;
    return [{id,n,level,missed,gain,score:Math.min(gain,n.desired-level)*(1+.2*missed)}];
  }).sort((a,b)=>b.score-a.score) : [];
  const replacement=live.find(x=>x.missed && x.gain>=2 && squadImpact(squad)(players[x.id])>.35);
  const missedPriority = mini && !original && priority && sold.includes(priority) &&
    players[priority]?.currentTeamId !== team.id ? players[priority] : undefined;
  const focus=original??replacement?.id;
  const target=focus===p.id;
  const promoted=focus && !original ? focus : undefined;
  const revised=promoted ? {...plan,commitment:"Aggressive" as const,
    limit:Math.min(funds,replacementEstimate(players[promoted],f.scale)*(1.4+.3*replacement!.missed))} : plan;
  // Protect the last *usable* slot for a better first-team option. A
  // nominally larger squad may already owe a place to a domestic batter.
  // Count each player once even when they address several bowling phases.
  if (places && !target && live.length && places.contested(p,live.length) && squad.length>=team.minSquadSize) {
    const reserved=new Set<string>();
    const impact=squadImpact(squad);
    const current=impact(p);
    for (const x of live) {
      const q=players[x.id];
      if (q.id===p.id || reserved.has(q.id) || x.gain<2 || quality(p,x.n.role)>=quality(q,x.n.role)) continue;
      if ((f.estimates[q.id]??q.basePrice)*.55>funds || impact(q)<=Math.max(.32,current+.08)) continue;
      if (!places.take(q)) continue;
      reserved.add(q.id);
      if (!places.fits(p)) return {ceiling:0,reason:"waiting",target:q.id};
    }
  }
  const after=mini ? recruitmentPlaces(squad,team.maxSquadSize,imports) : undefined;
  after?.take(p);
  const {future, protectedAmount, vacancies, depthRate}=forecastSquadCosts(revised, team, p, players, available, open, mini, focus,after);
  const primary=matches.some(({n})=>n.options.find(id=>id===p.id || available.has(id))===p.id);
  const specialist=plan.specialistTarget===p.id && priorityStillUseful(plan,squad,p);
  const prospect=plan.prospects.find(q=>q.id===p.id);
  const os=p.nationality==="Overseas";
  const skill=currentSkill(p);
  const rank=report?.market;
  const forecast=forecastContribution(p,report?.projection??skill,plan.yearsToMega??2,rank?.role??.5);
  const rating=.65*getRawAuctionRating(p)+.35*(rank?.quality??getAuctionRating(p));
  const strength=clamp((rating-70)/13);
  const youth=(team.dna.prefYoungsters??50)/100;
  const risk=(team.dna.commitmentToTargets??50)/100;
  const opinion=report?.opinion??0, sentiment=report?.sentiment??0;
  const tastes=auctionDraw(seed,"fit",team.id,p.id);
  const heat=clamp((sentiment+.5*opinion+2*tastes-1)/3,-1.5,2);
  const growth=clamp(((report?.projection??skill)-skill)/7);
  const peers=squad.filter(q=>q.role===p.role && currentSkill(q)>=skill-2);
  const tags=traits(p);
  const missing=tags.some(tag=>!peers.some(q=>traits(q).includes(tag)));
  const scarceKeeper=isFullTimeKeeper(p) && !squad.some(isFullTimeKeeper);
  const starterNeed=!!matches.length || scarceKeeper;
  const bowler = (q: Player) => q.role==="Pace Bowler" || q.role==="Spin Bowler";
  const shortOfCover = (bowler(p) && squad.filter(bowler).length<5)
    || (isFullTimeKeeper(p) && squad.filter(isFullTimeKeeper).length<2)
    || (isIndianSpecialistBatter(p) && squad.filter(isIndianSpecialistBatter).length<5);
  const upside=growth*(.5+youth)*clamp((29-p.age)/5);
  const traitsInDemand=mini ? tacticalDemand(p,squad,pool) : undefined;
  const potential=mini ? developmentValue(p,rank,report?.projection??skill) : 0;
  const batCase=mini && squad.length>=15 && p.currentBatting>=p.currentBowling &&
    (p.isOpener || p.isFinisher || p.hasBattedAt4 || p.hasBattedAt5)
    ? battingOptions(p,squad,pool,report?.projection??skill) : undefined;
  const evidence=mini ? contractEvidence(p,f.scale) : 1;
  const specialtyValue=traitsInDemand ? Math.max(traitsInDemand.turn,traitsInDemand.speed,
    traitsInDemand.death,traitsInDemand.finish,traitsInDemand.dual*.65) : 0;
  const distinction=traitsInDemand ? specialtyValue*Math.sqrt(traitsInDemand.advantage) : 0;
  const signedProspects=plan.prospects.filter(q=>team.squad.includes(q.id));
  const breakthrough=!!prospect && (target || !signedProspects.length ||
    (!os && signedProspects.length===1 && !signedProspects.some(q=>players[q.id].role===p.role) &&
      (plan.strategy==="Youth" || (specialist && heat>.5))));
  // A second domestic prospect can compete for a different position even
  // after the club has landed its first development signing.
  const successorBid=mini && !os && p.age<=23 && skill>=68 && prospect && prospect.ceiling>=87 &&
    (breakthrough || (signedProspects.length===1 && !signedProspects.some(q=>players[q.id].role===p.role)
      && (heat>0 || target))) ? prospect : undefined;
  const interested=target || primary || specialist || breakthrough || !!successorBid;
  const close=pool.filter(q=>q.role===p.role && (os || q.nationality==="Indian")
    && currentSkill(q)>=skill-2 && (!missing || traits(q).some(t=>tags.includes(t))));
  const substitute=(q:Player)=>similarity(p,q)*curve((currentSkill(q)-skill+2)/1.5);
  let alternatives=0;
  for(const q of pool) {
    if(q.role!==p.role) continue;
    const cost=replacementEstimate(q,f.scale,plan.assessments?.[q.id]?.market?.quality);
    alternatives+=substitute(q)*funds/(funds+cost);
  }
  const coverCount=squad.reduce((sum,q)=>sum+substitute(q),0);
  const scarcity=.62/Math.sqrt(1+alternatives)+.23/(1+coverCount)+.15*(rank?.role??.5)**3;
  const { pressure, perPlace, demand } = marketPressure(boards,team,p,players,sold,f.scale);
  const reliable=clamp(((p.bowlingConsistency??p.consistency??50)-50)/40,-1,1);
  const provenPace = mini ? paceExperience(p) / 3.1 : 0;
  const ageRisk=forecast.risk * (1 - provenPace * (.2 + .75 * (plan.veteranConfidence ?? .5)));
  const injury=clamp(((p.injuryProneness??50)-55)/45);

  // Discount a bench place once. An overseas prospect needs a realistic
  // route into the four, but can displace a player with another specialism.
  const overseasRank=squad.filter(q=>q.nationality==="Overseas" && currentSkill(q)>=skill+Math.min(3,upside*3)).length;
  const pathway=!os || overseasRank<worldRules().maxOverseasInXI;
  // Reserve the full two-toss selection search for credible first-team
  // candidates. Most late inexpensive reserves compete for depth only.
  const candidate = skill>=77 || target || primary || specialist || breakthrough || scarceKeeper || !!strategic ||
    (mini && ((distinction>.34 && (rank?.role??0)>.35) ||
      ((rank?.pool??0)>.72 && (rank?.role??0)>.42))) ||
    (skill>=75 && (starterNeed || heat>.8));
  const rotation=squad.length>=15 && candidate ? projectedRotation([...squad,p]) : undefined;
  const starter=rotation?.has(p.id)??false;
  const coveredOpener=mini && p.isOpener && !p.hasBattedAt3 && !p.hasBattedAt4 &&
    !p.isFinisher && !scarceKeeper && coverage(squad,"Opening")>=p.currentBatting;

  const specialistFit=(missing || specialist || (tags.length>0 && growth>.55)) &&
    (pathway || starterNeed || specialist || (skill>=79 && peers.length<3));
  const role:OfferDecision["role"]=starter ? "starter" : specialistFit ? "specialist" :
    breakthrough && pathway ? "prospect" : (starterNeed || !peers.length || (skill>=77 && peers.length<3)) ? "rotation" : "depth";
  const position=role==="starter" ? 1.28 : role==="specialist" ? 1.12 : role==="prospect" ? .99 :
    role==="rotation" ? .94 : os ? .49 : .52;
  const appetite=clamp((vacancies+2)/3,.44,1);
  const optional=!interested && !starterNeed && !starter && !specialistFit && !shortOfCover;
  // A reserve can be a sensible investment when the incumbent is at risk
  // and the alternative can actually replace them in a legal match plan.
  const incumbent=mini && !starter && squad.length>=team.minSquadSize
    ? peers.filter(q=>q.role===p.role).sort((a,b)=>currentSkill(b)-currentSkill(a))[0] : undefined;
  const exposure=incumbent ? Math.max(curve((incumbent.age-worldRules().retirementAgeShift-33)/1.8),
    clamp(((incumbent.injuryProneness??50)-45)/45)) : 0;
  const succession=incumbent && exposure>.35 && skill+(report?.projection??skill)-currentSkill(incumbent)*2>=-10 &&
    (upside>.2 || skill>=currentSkill(incumbent)-2) &&
    projectedRotation([...squad.filter(q=>q.id!==incumbent.id),p]).has(p.id)
      ? exposure/(1+Math.max(0,coverCount-1)) : 0;
  // Surplus cash is not a reason to collect another reserve. Evaluate
  // cover by the actual role, including the player's route into the four.
  const apprenticeship=mini && !os && p.basePrice<=50*f.scale && !starter &&
    (potential>.15 || (rank?.potential??0)>.5) &&
    !squad.some(q=>sold.includes(q.id) && q.role===p.role && q.age<=p.age && currentSkill(q)>=skill) &&
    tastes < (.19+.42*youth+.15*Number(plan.strategy==="Youth")+.5*Number(accelerated))*(1-coverCount/(2+coverCount));
  const spareCover=mini && !os && accelerated && !starter &&
    (squad.length<f.preferredSize || shortOfCover || (missing && peers.length<2)) &&
    !squad.some(q=>sold.includes(q.id) && q.role===p.role && currentSkill(q)>=skill-1) &&
    tastes<(.35+.55*Number(shortOfCover)+.3*Number(missing))/(1+.25*coverCount);
  if(mini && squad.length>=team.minSquadSize && !starter && !shortOfCover && !scarceKeeper && !apprenticeship && !spareCover && !strategic){
    const room=team.maxSquadSize-squad.length;
    const blockedImport=os && !pathway;
    const development=upside>.32 && (prospect || specialist) && developmentPath(squad,p,report?.projection??skill);
    const uncovered=missing && !blockedImport && peers.length<2;
    const usefulCover=coverCount<.8 && !blockedImport && peers.length<2;
    const crowded=room<=2 || squad.length>=f.preferredSize || (os && team.overseasPlayersCurrent+1>=team.overseasPlayersMax);
    if(crowded && succession<.35 && !development && !uncovered && !usefulCover && !target &&
        !(batCase && batCase.distinct>.24 && heat>0) &&
        !(distinction>.38 && potential>.32 && peers.length<2)) return pass;
    if(blockedImport && succession<.35 && !development && !batCase && squad.some(q=>q.nationality==="Overseas" &&
      q.role===p.role && currentSkill(q)>=skill-1) && !target) return pass;
  }
  // Avoid blocking an upgrade with an optional backup, including the
  // last overseas place. Keep injury cover and development paths open.
  if(mini && squad.length>=team.minSquadSize && !target && !primary && !scarceKeeper && !starterNeed){
    const slots=team.maxSquadSize-squad.length;
    const overseasSlots=team.overseasPlayersMax-team.overseasPlayersCurrent;
    const currentFit=(rank?.pool??.5)*(.5+.45*potential+.25*Number(shortOfCover));
    // Being just inside the XII does not justify closing the squad on an
    // interchangeable purchase while a much stronger plan is still live.
    if(!starter || (slots<=2 && squadImpact(squad)(p)<.25)){
      const strength=currentFit+.25*Number(starter)+.15*Number(interested);
      const preferred=preferredVacancy(shortlist,players,p,squad,sold,slots,overseasSlots,strength);
      if(preferred) return {ceiling:0,reason:"waiting",target:preferred};
    }
  }
  if(mini && squad.length>=team.minSquadSize && !starter && !interested && !scarceKeeper && !starterNeed){
    const pending=live.filter(x=>x.id!==p.id && x.gain>=2);
    const slots=team.maxSquadSize-squad.length;
    const overseasSlots=team.overseasPlayersMax-team.overseasPlayersCurrent;
    if(os && !pathway && !succession && !starterNeed){
      const redundant=squad.filter(q=>q.nationality==="Overseas" && q.role===p.role &&
        currentSkill(q)>=skill-2).length;
      const blocked=squad.filter(q=>q.nationality==="Overseas" && currentSkill(q)>=skill+2).length;
      const value=(strategic?.score??0)+.25*potential+.2*heat+.35*Number(missing);
      if(value<.24*redundant+.15*Math.max(0,blocked-3)) return pass;
    }
    const scarceSlot=slots<=new Set(pending.map(x=>x.id)).size;
    if((scarceSlot || (os && overseasSlots===1)) &&
      pending.some(x=>(scarceSlot || players[x.id].nationality==="Overseas")
        && squadImpact(squad)(players[x.id])>.35)) return pass;
    const redundant=coverCount/(1+coverCount)*(1-upside)*(1-Number(missing)*.4);
    if(optional && !strategic && !apprenticeship && !spareCover && squad.length>=f.preferredSize-1 && tastes<redundant) return pass;
  }
  if (optional && !strategic && !apprenticeship && squad.length>=f.preferredSize && tastes>.35 && !accelerated) return pass;
  const readiness=os ? clamp((skill-70)/9 + upside*.26,.08,1) : 1;
  const premium=mini ? 1.32 : 1.06;
  // Losing a similarly useful replacement matters more than another point
  // at the top of a nominal rating curve.
  const fair=(32 + 3.8*Math.max(0,rating-70)**1.9)*f.scale;
  // A useful second option is worth more when the club has fragile cover
  // and the remaining pool offers few comparable replacements.
  const coverRisk=peers.length ? Math.max(...peers.map(q=>(q.injuryProneness??50)/100)) : 1;
  const depthQuality=clamp((skill-70)/7) * clamp((82-skill)/4);
  const cover=mini ? depthQuality*(.55+scarcity*.6)*(.75+coverRisk*.5)*(starter ? .28 : .85) : 0;
  const gap=Math.max(0,...matches.map(({n,level})=>quality(p,n.role)-Math.max(68,level)));
  const need=1+.3*clamp(gap/7)+.18*Number(primary)+.16*Number(missing)+.15*Number(scarceKeeper);
  const outlook=Math.tanh((forecast.expected-getRawAuctionRating(p)*forecast.availability)/4);
  const fit=1+(segment-60)*.004+reliable*.06-ageRisk*.32-injury*.12+.09*outlook;
  const signal=Math.exp(.68*heat + (plan.roleDemand?.[p.role]??0) + (tastes-.5)*.48);
  const development=(35+165*upside)*upside*(breakthrough ? 1 : .23)*f.scale;
  // The club may pay for future years if it can offer the prospect a role.
  // A doubtful scout or a crowded depth chart can end the pursuit early.
  const belief=clamp(.35+.11*opinion+.17*sentiment+.18*Number(starter)+.18*tastes);
  const upsideValue=breakthrough ? Math.max(development*belief,Math.min(prospect.limit,1450*f.scale)*.58*belief**2) : development;
  let willingness=(fair*(1+cover)+upsideValue)*position*readiness*need*fit*signal*premium;
  if (optional) willingness*=appetite*(.74+.5*tastes);
  // Preserve different opinions about raw prospects. A high ceiling alone
  // does not justify paying first-team wages to a reserve.
  if (!starter && skill<76) {
    const evidence=clamp((skill-69)/7 + .28*heat + (breakthrough ? .14 : 0));
    willingness*=.3+.7*evidence**2;
    if (!os && skill>=72 && breakthrough) willingness*=1+.4*clamp(heat+.3);
  }
  if (os && !starter && !target) {
    const route=clamp(.25+.35*Number(pathway)+.3*Number(specialist)+.15*Number(starterNeed)+.16*heat);
    willingness*=.42+.58*route;
  }

  // Domestic seam can often be replaced cheaply. Discount the premium for a
  // generalist, retaining it for a scarce phase, a target or a strong market.
  if (!os && p.role==="Pace Bowler") {
    const phase=Math.max(p.deathBowling??50,p.powerplayBowling??50);
    const replaceable=clamp((86-skill)/4)*clamp((66-phase)/10)*clamp((p.age-23)/5);
    // Count the bowlers the club can actually use instead. A reserve
    // already on the books is more certain than winning another auction.
    const coverCount = peers.filter(q => q.nationality === "Indian").length;
    const supply = close.length + coverCount;
    const substitute = supply / (supply + .45);
    // Exceptional shared interest can outweigh abundant supply, but only
    // with an independent positive assessment and a place in the side.
    const contest=starter ? clamp((sentiment-1.35)*.46)*clamp((opinion+1)/3) : 0;
    const discount=replaceable*substitute*(1-clamp((heat-1.23)*.32+Number(target)*.55+contest*.58));
    // A rebuilding club still has to win its attack. An available alternative
    // is much less certain than a comparable seamer already under contract.
    const rebuilding = mini ? 0 : clamp((3-coverCount)/3) * (rank?.role ?? strength);
    willingness*=1-.884*discount*(1-.85*rebuilding);
  }
  // The underlying rating already blends both skills. Pay for the extra
  // flexibility only to the extent that the second discipline is usable.
  if (p.role === "All-Rounder") {
    const secondary = clamp((Math.min(p.currentBatting, p.currentBowling) - 68) / 12);
    const regular = p.bowlingUsage !== "part_time" && p.bowlingUsage !== "emergency";
    const dualNeed = matches.some(({ n }) => n.role === "All-rounder" || n.role === "Seam all-rounder");
    willingness *= 1 + secondary * (regular ? 1 : .35) * (.15 + .2 * Number(dualNeed));
  }
  // A home-grown specialist opens up an overseas spot elsewhere in the XI.
  if (!os && p.role!=="Pace Bowler" && mini && (starter || (breakthrough && peers.length<2))) {
    const durable=clamp((32-p.age)/6);
    willingness*=1+durable*(.21+.35*scarcity+.15*Number(p.isFinisher===true));
  }
  if (mini && p.role==="Spin Bowler" && p.age<=23 && !os && missing && (breakthrough || specialist)) {
    willingness*=1+upside*belief*clamp(heat)*.75;
  }
  if (p.role==="Batsman" && !p.isFinisher && skill<82)
    willingness*=1-ageRisk*.35;
  if (os && p.role==="Pace Bowler" && peers.length>=2 && !starter && !target)
    willingness*=.65;
  // Extra all-rounders are less useful once overseas places are scarce.
  if (mini && os && p.role==="All-Rounder" && !starter && !interested)
    willingness*=peers.length>=2 ? .27 : .56;
  if (mini && !os && p.role==="Batsman" && !p.isFinisher && skill<81 && !target) {
    const proven=clamp((p.reputation??5)/10);
    willingness*=.42+.38*proven+.23*clamp(heat);
  }

  const free=Math.max(0,team.remainingPurse-Math.max(reserve,future));
  const room=free/Math.max(1,funds);
  const urgency=scarcity*(1+Number(matches.some(({n})=>n.options[0]!==p.id && !available.has(n.options[0])))*.4);
  const conviction=clamp(.44+.24*heat+.15*risk+.15*urgency+.15*Number(target));
  const competitive=interested || starter || (specialistFit && (starterNeed || heat>.5));
  if (competitive) {
    const strengthOfCase=Math.max(strength,upside*.85);
    const stretch=conviction**2 * strengthOfCase * (pressure*.55+urgency*.45+room*.55);
    willingness+=Math.min(free*(target ? .75 : .46),willingness*stretch);
    // Commit to the priority only while the original sporting case survives.
    const commitment=target ? revised.limit : specialist ? report?.bid : undefined;
    if (commitment && (starter || role==="specialist" || role==="prospect" || starterNeed)) {
      const backing=target ? .8+.2*conviction : .5+.3*conviction;
      willingness=Math.max(willingness,Math.min(commitment*backing, willingness*(1.45+2*conviction)));
    }
  }

  // A club with most of the XI still to build must leave room for multiple
  // starters. Once the core exists it can take a bigger swing on one position.
  const extraRoom=mini ? clamp((free/(1+Math.sqrt(vacancies))-190*f.scale)/(950*f.scale)) : 0;
  if (mini && (starter || (primary && starterNeed) || target)) {
    // Stretch only for sporting value. The last few credible upgrades have
    // higher opportunity cost for a cash-rich club with a settled core.
    const surplus=clamp(extraRoom*1.85);
    const upgrade=clamp((skill-73)/7+Number(target)*.25+upside*.4);
    willingness+=Math.min(free*.55,willingness*surplus*(.8+.8*risk)*conviction*upgrade);
  }
  if (extraRoom>0 && !starter && (role!=="depth" || peers.length<2)) {
    // With the core financed, cover an injury-prone incumbent or develop
    // a successor. The same reserve will be cheaper for a crowded squad.
    const depthUpgrade=clamp((skill-72)/6+.35*upside);
    const importance=(.45+.55*coverRisk)*(.45+scarcity)*depthUpgrade*(os && !interested ? .63 : 1);
    willingness+=Math.min(free*.16,willingness*extraRoom**2*importance*(1.2+risk));
  }
  if (ctx.auctionType === "mega") {
    // Reprice the remaining places after each sale. Cheap wins and missed
    // targets leave more spending power per vacancy than competing clubs.
    // Protect the cost of filling the side before stretching for quality.
    const places = Math.max(1, f.preferredSize - squad.length);
    const allowance = funds / places;
    const benchmark = Math.max(100 * f.scale, perPlace);
    const surplus = Math.max(0, allowance - benchmark * .85);
    const buildingCore = squad.length < 15 && (skill >= 76 || starterNeed);
    // Project an unfinished XI with attainable domestic recruits. Paying a
    // starter premium before accounting for local cover can crowd out a
    // better overseas combination once the squad is complete.
    let usefulStarter = starter || buildingCore;
    if (usefulStarter && willingness >= 350 * f.scale && (os || squad.length < 15)) {
      const projected = [...squad];
      if (squad.length < 15) {
        const recruits = pool.filter(q => q.nationality === "Indian" &&
          q.basePrice <= Math.min(200 * f.scale, funds / places))
          .sort((a, b) => currentSkill(b) - currentSkill(a) || a.id.localeCompare(b.id));
        const groups = [
          (q: Player) => isFullTimeKeeper(q),
          (q: Player) => q.role === "Batsman" || q.role === "WK-Batsman",
          (q: Player) => q.role === "Pace Bowler",
          (q: Player) => q.role === "Spin Bowler",
          (q: Player) => q.role === "All-Rounder",
        ];
        for (let index = 0; index < groups.length; index++) {
          const group = groups[index];
          const needed = [1, 5, 3, 1, 2][index] - [...projected, p].filter(group).length;
          if (needed <= 0) continue;
          const options = recruits.filter(q => group(q) && !projected.includes(q));
          projected.push(...options.slice(0, Math.min(needed, 15 - projected.length)));
        }
      }
      if (projected.length >= 11) {
        usefulStarter = projectedRotation([...projected, p]).has(p.id);
        if (usefulStarter && os && team.overseasPlayersCurrent >= 2) {
          const room = Math.min(free, funds / places * 3);
          const security = starterSecurity(team, projected, p, pool, plan, room);
          if (security < 1) {
            // Another affordable import can change the selection even when
            // the new signing looks like a starter in the first projection.
            const secureValue = 600 * f.scale;
            willingness -= Math.max(0, willingness - secureValue) * (1 - security);
            usefulStarter = security >= .75;
          }
        }
      }
      if (!usefulStarter) {
        const coverValue = (175 + 360 * strength + 190 * upside) * f.scale;
        willingness -= Math.max(0, willingness - coverValue) * .82;
      }
    }
    // A projected XI can rely on an overseas batter to cover a missing
    // domestic role. Avoid paying twice for the same overseas batting slot.
    const battingImport = (q: Player) => q.currentBatting >= 77 &&
      q.currentBatting > q.currentBowling && !isFullTimeKeeper(q);
    const overlapping = os && battingImport(p) && !p.isOpener && squad.some(q =>
      q.nationality === "Overseas" && battingImport(q) && !q.isOpener &&
      currentSkill(q) >= skill - 2 && (q.iplHistory.at(-1)?.price ?? 0) >= 600 * f.scale);
    const coversSameBattingRole = os && battingImport(p) && !p.isOpener &&
      team.overseasPlayersCurrent >= 2 && squad.some(q => q.nationality === "Overseas" &&
        q.currentBatting >= p.currentBatting - 1 &&
        (["Middle order", "Finishing"] as const).some(role =>
          quality(p, role) >= 77 && quality(q, role) >= quality(p, role)));
    if (overlapping || coversSameBattingRole) {
      usefulStarter = false;
      const rotationValue = 550 * f.scale;
      willingness -= Math.max(0, willingness - rotationValue) * .8;
    }
    const priority = usefulStarter ? 1 : interested || shortOfCover ? .35 : .18;
    const contribution = clamp((skill - 69) / 9 + upside * .35);
    const stretch = Math.min(2, surplus / benchmark) * priority * contribution;
    willingness += Math.min(free, willingness * stretch * (1 + conviction));
    // Price the remaining batting jobs separately. One versatile player can
    // cover several role tags but can only occupy one place in the top seven.
    const clubs = Object.keys(boards).length;
    const bats = pool.filter(q=>!bowler(q)).map(q => q.currentBatting).sort((a,b) => b-a);
    const standard = bats[Math.min(bats.length-1, clubs*3-1)];
    if (standard && squad.length < 16) {
      const core = squad.map(q => q.currentBatting).sort((a,b) => b-a).slice(0,7);
      const missing = 7 - core.reduce((n,v) => n + clamp(.5+(v-standard)/6),0);
      const fills = clamp((p.currentBatting - Math.max(standard-3,core[6]??0))/5);
      const crowded = clamp((squad.filter(q=>bowler(q)).length-2)/2);
      willingness *= 1 + clamp(missing/3)*(.22*fills - .32*crowded*(1-fills));
      // Leave room for the remaining starters before bidding for cover.
      const jobs = Math.max(0, 12-squad.length-1);
      const reserve = Math.min(funds*.55, jobs*benchmark*.58);
      willingness = Math.min(willingness, funds-reserve);
    }
  }
  if (!starter && squad.length>=15) {
    // Bench wages compete with a real place in the XI. Leave some upside
    // for a specialist or a prospect with a route to playing next season.
    const scoutConfidence=clamp(.4+.18*heat+.16*Number(interested)+.18*Number(starterNeed)+.14*risk);
    const coverPremium=mini ? (.35+scarcity)*scoutConfidence*clamp((skill-71)/6)*(os ? .57 : .78) : 0;
    const reserveValue=(110+320*strength+180*upside)*(1+coverPremium+.40*extraRoom**2*coverRisk)*f.scale;
    if (willingness>reserveValue) {
      const closeCall=(interested || upside>.55) && developmentPath(squad,p,report?.projection??skill);
      const option=clamp(.16*Number(pathway)+.25*Number(target)+.26*Number(specialist)+.33*upside);
      // A standout specialist can have a two-season route into the side.
      // Only a positive scouting report can justify that extra risk.
      const successor=!os && !closeCall && p.age<=23 && skill>=73 && upside>.65 &&
        (breakthrough || specialist) && heat>.65 && developmentPath(squad,p,report?.projection??skill,2);
      // A foreign reserve must beat both the incumbent and the limit on
      // overseas starters. Even a promising successor may wait for a vacancy.
      const path=closeCall || successor;
      const stretch=path ? (os ? .052+.105*option : .09+.29*option) : .024+.034*option;
      const extra=(willingness-reserveValue)*stretch;
      const riskBudget=path ? (os ? 600 : 1300) : 220;
      willingness=reserveValue+extra/Math.sqrt(1+extra/(riskBudget*f.scale));
    }
  }
  if (mini && starter && extraRoom>.3 && !os && (breakthrough || specialist)) {
    // When the remaining budget can fund the whole depth plan, the best
    // available local option is worth a stretch over replacement cost.
    willingness+=Math.min(free*.24,willingness*extraRoom**2*conviction*(.6+.7*belief));
  }
  if (mini && starter) {
    // Diminishing returns for less proven or declining players.
    const security=clamp((skill-74)/10+.2*upside-.38*ageRisk+.14*Number(target));
    const premiumPoint=(640+1300*security+320*Number(interested))*f.scale;
    const excess=Math.max(0,willingness-premiumPoint);
    willingness-=excess*(1-1/Math.sqrt(1+excess/(600+1350*security)));
  }
  if (mini && starter && skill>=79 && (interested || starterNeed || heat>.4)) {
    // A credible rival needs room to challenge the favourite. Only risk
    // discretionary money and keep the overseas selection check below.
    const pursuit=clamp(.3+.35*Number(target)+.2*Number(primary)+.25*heat+.25*risk);
    willingness+=Math.min(free*.42,willingness*pursuit*conviction*(.45+.45*pressure));
  }
  if (successorBid) {
    // Value the development contract separately from one season of cover.
    // The shortlist already accounts for scout error, age and readiness.
    const backing=clamp(.32+.28*belief+.22*youth+.16*Number(target)+.12*heat);
    const route=starter || starterNeed || peers.length<2 ? 1 : .72;
    const investment=successorBid.limit*backing*route*(breakthrough ? 1 : .72);
    willingness=Math.max(willingness,investment);
  }
  if (mini && !os && !starter && skill<75 && !interested) {
    // Squad cover has close substitutes. Avoid bidding aggressively for
    // ordinary reserve players unless the scouts have a strong case.
    willingness*=.42+.47*clamp(heat);
  }
  // A cheap domestic reserve has option value when a club is still looking
  // for cover. Use a fixed club/player draw and a small independent ceiling.
  const depthNeed=clamp((vacancies+1)/3+.18*Number(accelerated)+.25*Number(required>0));
  if (!os && p.basePrice<=50 && depthNeed>0 && squad.length<f.preferredSize) {
    const depthInterest=depthNeed*(.33+.26*Number(peers.length<2)+.18*Number(missing)+.2*upside);
    if (auctionDraw(seed,"depth",team.id,p.id)<depthInterest)
      willingness=Math.max(willingness,30+20*tastes);
  }
  // A youth-focused club may use an unfilled overseas slot for development.
  if (mini && os && p.age<=22 && upside>.65 && skill>=70 && skill<76 &&
      team.overseasPlayersCurrent<team.overseasPlayersMax-1 &&
      squad.length<f.preferredSize && plan.strategy==="Youth" && heat>.35) {
    willingness=Math.max(willingness,(40+90*belief)*f.scale);
  }
  if (shortOfCover && skill>=70) willingness*=1+.35*scarcity;
  if (mini && (skill>=73 || successorBid)) {
    // Reallocate savings while there are still useful players to contest.
    // Price against the remaining slots, not the opening squad plan. Keep
    // the priority hold, minimum squad reserve and selection checks below.
    const slots=team.maxSquadSize-squad.length;
    const spare=Math.max(0,funds-protectedAmount-depthRate*(slots-1));
    const headroom=spare/Math.sqrt(Math.max(1,slots));
    // The same cash should go further for a long-term successor than
    // for short-term cover. Retain the original valuation's age discount.
    const potentialWeight=successorBid ? clamp((successorBid.ceiling-84)/8)*belief : 0;
    const qualityWeight=Math.max(clamp((skill-72)/8+.18*upside),potentialWeight);
    const fitWeight=starter ? 1 : starterNeed || interested ? .72 :
      specialistFit || peers.length<2 ? .42 : .18;
    const confidence=clamp(.62+.22*heat+.18*risk+.15*Number(primary));
    const priorityShare=qualityWeight*fitWeight*confidence*(1+scarcity*.5);
    // A missed target can leave a club with plenty of cash but only
    // rotation players available. Compete for useful cover before the
    // last slots fill, with lower exposure for a crowded position.
    const coverBudget=Math.min(headroom,(240+320*qualityWeight)*f.scale);
    const fallback=coverBudget*qualityWeight*confidence*(.55+coverRisk)*readiness
      * (shortOfCover || peers.length<2 ? 1 : .52);
    // A bargain leaves more money per vacancy. Avoid spending that
    // anticipated saving twice on already expensive early lots.
    const openingSlots=Math.max(1,team.maxSquadSize-(plan.openingSquad?.length??squad.length));
    const savings=clamp(1-slots*plan.purse/(openingSlots*Math.max(1,funds)));
    const release=successorBid || target ? 1 : clamp(.64+1.6*savings+.36*Number(!focus));
    const premiumRoom=1/(1+(willingness/(1250*f.scale))**2);
    const stretch=Math.min(headroom*priorityShare,willingness*(.55+priorityShare));
    const support=(stretch+fallback)*(release+savings)* (successorBid ? 1 : premiumRoom)*(1-.75*ageRisk);
    const improvement=starter && spare>0 ? squadImpact(squad)(p) : 0;
    const reinvest=improvement*clamp(spare/(f.scale*1800))*clamp((vacancies+1)/3);
    willingness+=support*(os && !starter ? .45 : 1)*(1+.85*reinvest);
  }
  const build=clamp(required/9);
  const roomForLot=free+(funds-free)*(target ? .84 : interested ? .55 : starter ? .35 : .11);
  const construction=funds*(1-build+build*(.11+.23*strength+.08*Number(interested)));
  // A forecast for five backups cannot prevent buying the first affordable
  // one. Make this slot's allowance available without raising willingness.
  const allowance=squad.length<f.preferredSize || shortOfCover ? depthRate : 0;
  const budget=Math.min(funds,Math.max(allowance,Math.min(roomForLot,construction)));
  const hold=Math.min(funds,protectedAmount);
  const maxSpend=Math.max(0,Math.min(budget,funds-hold));
  const release=mini ? plan.releases?.[p.id] : undefined;
  const unrestricted=target && !promoted && plan.commitment==="Unrestricted" && !release &&
    (!mini || squadImpact(squad)(p)>.5);
  // Reuse the same check for the full-purse exception, a change of
  // priority and the final premium after all other adjustments.
  let security: number | undefined;
  const securePlace = () => security ??= !mini || !os ? 1 :
    starterSecurity(team,squad,p,pool,plan,Math.min(funds*.25,free));
  if (unrestricted && starter && securePlace()===1) {
    return {ceiling:funds,role:"starter",target:p.id,reason:"unrestricted"};
  }
  willingness*=aggression;
  // In a mini auction a usable domestic seamer may already be on the
  // bench. Compare the premium above replacement cost after surplus funds
  // are allocated, so a large purse alone cannot justify a bidding war.
  if (mini && !os && p.role==="Pace Bowler") {
    const substituteWeight=(q:Player) => q.role==="Pace Bowler" && q.nationality==="Indian"
      ? curve((currentSkill(q)-skill+4)/1.6)*(.65+.35*similarity(p,q)) : 0;
    const settled=squad.reduce((sum,q)=>sum+substituteWeight(q),0);
    const availableSeam=pool.reduce((sum,q)=>sum+substituteWeight(q)*funds/
      (funds+replacementEstimate(q,f.scale)),0);
    const supply=settled+availableSeam*.55;
    const urgency=Number(starter && starterNeed)*clamp(gap/8)/(1+supply);
    const exceptional=curve((rating-85)/1.15);
    const conviction=clamp(.65*Number(target)+.3*Number(specialist)+.5*upside+
      .45*urgency+.25*clamp(heat-1));
    const ordinary=(150+150*strength+90*urgency)*f.scale;
    const premiumShare=.08+.18/(1+supply)+.46*conviction+.65*exceptional;
    const excess=Math.max(0,willingness-ordinary);
    const competition=1-Math.exp(-3*supply);
    const retained=excess*clamp(premiumShare);
    const stretchRoom=f.scale*(850+500*urgency+1200*exceptional);
    willingness-=competition*(excess-stretchRoom*Math.log1p(retained/stretchRoom));
  }
  if(mini && !starter && !interested && !shortOfCover && !release && !strategic &&
      squad.length>=team.minSquadSize && !apprenticeship && !spareCover && !succession){
    const stocked=squad.filter(q=>q.role===p.role && currentSkill(q)>=skill-3);
    const additional=stocked.filter(q=>sold.includes(q.id));
    if(additional.length && !missing && !batCase && potential<.35 &&
      (os || stocked.length>=4 && !shortOfCover && tastes<.75)) return pass;
    if(stocked.length && !missing){
      const excess=Math.max(0,willingness-p.basePrice);
      willingness-=excess*clamp(.42+.14*stocked.length-.25*heat);
    }
  }
  // A projected starter with limited IPL evidence can attract a large bid,
  // but a club pays less for each additional point of projected upside.
  if (mini && os && p.role==="Pace Bowler" && p.age<=26 && starter) {
    const uncertainty = clamp(1-(p.iplStats?.matches??0)/25)*clamp((83-skill)/3);
    const premium = Math.max(0,willingness-(1300+350*belief)*f.scale);
    willingness -= premium * uncertainty * (1 - 1/(1+premium/(950*f.scale)));
  }
  // A domestic starter can still be a marginal upgrade. Limit the extra
  // spend on short contracts when cheaper replacements are available.
  if (mini && !os && p.role==="Batsman" && !p.isFinisher && !target && !specialist) {
    const replaceable = clamp((p.age-29)/4)*clamp((82-skill)/4);
    const premium = (240 + 200*scarcity + 180*clamp(gap/6) + 120*clamp(heat))*f.scale;
    willingness -= Math.max(0,willingness-premium)*replaceable*.84;
  }
  // Clubs with settled attacks can pass on a short-term signing even
  // when he narrowly wins the projected XI comparison.
  if (mini && os && p.role==="Pace Bowler" && p.age>33 && !target) {
    const horizon = clamp((p.age-33)/4);
    const trust = clamp(.65*(plan.veteranConfidence??.5)+.25*tastes+.1*heat);
    const urgency = starterNeed || shortOfCover || peers.length<2;
    const backing = clamp(trust + (urgency ? .32 : 0) + (specialist ? .2 : 0));
    // A cautious club may take a proven starter at the opening ask but
    // leave the contest to clubs with a stronger case for another bid.
    const valueOnly = starter && provenPace >= .65 && willingness >= p.basePrice && backing < .45 * horizon;
    willingness = valueOnly ? p.basePrice : willingness * (1 - horizon*(1-backing**2));
  }
  // Reserve a premium for a clear role. A fast bowler behind both the
  // overseas four and existing seam cover is a development purchase.
  if (mini && os && p.role==="Pace Bowler" && !starter && !starterNeed && !target && squad.length>=15) {
    const blocked = !pathway || peers.length>=2;
    const futureStarter = clamp((skill-76)/4)*clamp((28-p.age)/3)*clamp((report?.projection??skill)-skill,0,4)/4;
    const coverValue = (250 + 200 * upside + (blocked ? 0 : 150) + 400*futureStarter*belief) * f.scale;
    willingness -= Math.max(0, willingness - coverValue) * (blocked ? .8 : .55)*(1-.68*futureStarter);
  }
  if (mini && !starter && growth>0 && !prospect) {
    willingness*=1-.14*growth*(1-forecast.runway)*curve((75-rating)/2);
  }
  if (mini && squad.length>=11 && willingness>p.basePrice) {
    const rotationValue=Math.max(p.basePrice,(70+190*strength+130*upside)*f.scale);
    if(willingness>rotationValue){
      const improvement=squadImpact(squad)(p);
      const pathwayValue=upside*.55+Number(shortOfCover)*.2;
      const discount=starter ? .38 : .78;
      willingness-=(willingness-rotationValue)*(1-improvement)**2*(1-pathwayValue)*discount;
    }
  }
  if (coveredOpener && !starter && !starterNeed) willingness*=.55;
  if (plan.returningTargets?.includes(p.id) && starterNeed && !release) willingness*=1.04;
  if (release) {
    // Reassess the original decision only when the role is still open.
    const need=starterNeed || shortOfCover || (starter && peers.length===0);
    const alternatives=close.filter(q=>q.basePrice<=maxSpend && !plan.releases?.[q.id]);
    const urgent=need && (!alternatives.length || (accelerated && alternatives.length===1));
    const interest={cost:.45,cover:.12,performance:.08,availability:.15,restructure:.06}[release.reason];
    const draw=auctionDraw(seed,"buyback",team.id,p.id);
    if (!need || draw>interest+(urgent ? .42 : 0)) return pass;
    const exceptional=urgent && starter && draw<.05;
    const share=exceptional ? 1.15 : Math.min(.95,.48+interest*.6+.12*risk+Number(urgent)*.13);
    willingness*=urgent ? .92 : .72;
    if (release.salary>0) willingness=Math.min(willingness,release.salary*share);
  } else if (mini && plan.releases && !accelerated) {
    // Compare like-for-like candidates while viable upgrades remain.
    const predecessor=Object.keys(plan.releases).map(id=>players[id]).filter(q=>
      q && q.role===p.role && q.nationality===p.nationality &&
      !!q.isOpener===!!p.isOpener && !!q.isFinisher===!!p.isFinisher &&
      (p.role!=="All-Rounder" || q.bowlingStyle===p.bowlingStyle) &&
      q.age<=p.age+2 && plan.releases![q.id].salary>0 &&
      (currentSkill(q)>skill+1 || (p.age>=33 && p.age>q.age && currentSkill(q)>=skill)) &&
      (prospect?.ceiling??report?.projection??skill)<=Math.max(q.potentialBatting,q.potentialBowling)+2)
      .sort((a,b)=>currentSkill(a)-currentSkill(b))[0];
    if (predecessor && !missing && close.some(q=>currentSkill(q)>=currentSkill(predecessor)
        && !plan.releases?.[q.id] && q.basePrice<=maxSpend)) {
      const bargain=plan.releases[predecessor.id].salary*.72;
      willingness-=Math.max(0,willingness-bargain)*.65;
    }
  }
  let opportunity:OfferDecision["opportunity"];
  let spendLimit=maxSpend;
  if(mini && starter && !release && (!focus || target) && willingness>=p.basePrice){
    const impact=squadImpact(squad)(p);
    const otherNeeds=live.filter(x=>x.id!==p.id && quality(p,x.n.role)<x.n.desired &&
      x.gain>=2 && squadImpact(squad)(players[x.id])>.35);
    const lost=promoted===p.id ? replacement : undefined;
    const unique=lost && !pool.some(q=>!plan.releases?.[q.id] &&
      quality(q,lost.n.role)>lost.level && quality(q,lost.n.role)>=quality(p,lost.n.role)-1);
    const settled=squad.length>=team.minSquadSize && !otherNeeds.length &&
      squad.filter(q=>bowler(q) || (q.role==="All-Rounder" && q.bowlingUsage==="regular")).length>=5 &&
      squad.some(isFullTimeKeeper);
    const trusted=impact>.4 && securePlace()>=.76;
    if(trusted && unique) opportunity="fallback";
    else if(trusted && settled && (primary || specialist || target || impact>.68)) opportunity="settled";
    if(opportunity){
      // Compare the remaining cash with sporting value. Never bid up to a
      // balance by default, even when there are no further purchases planned.
      const stretch=impact*(.35+.4*risk+.25*clamp(heat)+.2*Math.min(2,lost?.missed??0));
      // A late opportunity can justify the remaining purse. A large balance
      // alone should add progressively less to an already expensive bid.
      willingness+=stretch*willingness/(1+willingness/(850*f.scale));
      const protect=otherNeeds.length ? Math.max(hold,future-vacancies*depthRate) : hold;
      spendLimit=Math.max(maxSpend,funds-Math.max(0,protect));
    }
  }
  if(mini && squad.length>=team.minSquadSize && !starter && willingness>0){
    const route=upside*Number(pathway)*Number(!!prospect || specialist);
    const rotation=(140+245*strength+200*Number(shortOfCover)+400*route+280*succession)*f.scale;
    willingness+=Math.min(Math.max(0,free)*.12,willingness*.65)*succession;
    willingness-=Math.max(0,willingness-rotation)*(.88-.4*route);
  }
  if(mini && !release && traitsInDemand){
    const impact=starter ? squadImpact(squad)(p) : 0;
    const backing=clamp(.37+.26*heat+.2*risk+.2*Number(interested)+.12*Number(missing));
    // Reallocate the former priority budget only to an actual upgrade.
    // The club can address the same role or redirect it to another open job.
    const fallbackFit = missedPriority && starter && impact>.25 && (!focus || target) &&
      !squad.some(q=>sold.includes(q.id) && projectedRotation(squad).has(q.id) &&
        similarity(q,missedPriority)>.4)
      ? Math.max(similarity(p,missedPriority), Number(starterNeed)*.65) * impact : 0;
    if (fallbackFit>0 && securePlace()>=.76) {
      const otherJobs = live.filter(x=>x.id!==p.id && quality(p,x.n.role)<x.n.desired);
      const protectedCash = Math.max(hold,otherJobs.length ? future : 0);
      spendLimit = Math.max(spendLimit,funds-protectedCash);
      opportunity ??= "fallback";
    }
    const lost = !target && (starter || strategic)
      ? Math.max(fallbackFit,missedOptions(p, squad, sold, plan.opportunities ?? [], shortlist)) : 0;
    willingness = priceMiniOptions(willingness, {
      p, squad, pool, sold, plan, batCase, traitsInDemand, strategic, potential, distinction, evidence,
      starter, starterNeed, shortOfCover, specialist, target, unrestricted, pathway, succession, impact,
      gap, alternatives, lost, otherNeeds: live.length, fair, strength, ageRisk, heat, risk, tastes,
      youth, backing, aggression, free: Math.min(spendLimit,Math.max(free,starter ? spendLimit*impact : 0)),
    });
    if(!starter && !interested && !starterNeed && !strategic && !succession){
      // A reserve with many comparable replacements is worth an opening
      // bid. Clubs can leave a counterbid to the one with the better fit.
      const substitutes=coverCount+.5*alternatives;
      const reserveOnly=substitutes/(1+substitutes)*(1-.5*potential)*(1-.45*Number(shortOfCover));
      if(tastes<reserveOnly) willingness=Math.min(willingness,p.basePrice);
    }
    if(apprenticeship && !interested && !starterNeed && !shortOfCover && !strategic)
      willingness=p.basePrice;
    if(spareCover && p.basePrice<=Math.max(50*f.scale,depthRate*(1+strength)))
      willingness=Math.max(willingness,p.basePrice);
  }
  if (mini && os && starter && willingness>700*f.scale)
    willingness-=(willingness-700*f.scale)*(1-securePlace());
  // Apply this last so even an inexpensive optional purchase accounts for
  // the risk of displacing a key signing.
  if (mini && squad.length>=15 && Math.min(willingness,spendLimit)>=p.basePrice)
    willingness*=displacementCost(squad,rotation,sold,p,f.scale);
  // Honour the opening leadership brief if the player still makes the
  // rotation. The board's budget already allows for the remaining vacancies.
  if (mini && target && plan.leadershipTarget===p.id && starter && !release && securePlace()>=.76) {
    const leadershipBudget = Math.min(funds*.78, funds-Math.max(future, vacancies*depthRate));
    willingness=Math.max(willingness,leadershipBudget*Math.min(1,aggression));
    spendLimit=Math.max(spendLimit,leadershipBudget);
  }
  const ceiling=Math.floor(Math.min(willingness,spendLimit));
  trace?.({rank,forecast,rating,alternatives,coverCount,scarcity,demand,pressure,perPlace,fair,fit,willingness,maxSpend:spendLimit,opportunity,missed:replacement?.missed,ceiling:ceiling>=p.basePrice?ceiling:0});
  return {ceiling:ceiling>=p.basePrice ? ceiling : 0, role, alternatives:close.length, hold,
    willingness:Math.round(willingness), target:focus, opportunity,
    reason:ceiling<p.basePrice ? "pass" : willingness>spendLimit ? "budget" : target ? "target" : optional ? "depth" : "value"};
}
