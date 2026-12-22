import { projectedPrimaryAbility, projectSkill } from "./abilityAging";
import { benchmarkMarket, contractYears, curve, forecastContribution, type Rank } from "./auctionBenchmarks";
import { auctionDraw } from "./auctionRandom";
import { paceExperience } from "./paceExperience";
import { getAuctionTypeForSeason } from "./auctionCycle";
import { replacementEstimate } from "./auctionEconomics";
import { recruitmentCase, recruitmentPlaces } from "./miniAuctionDemand";
import { buildAiMatchLineups } from "./aiLineupSelector";
import type { AuctionState, Player, Team } from "../types";
import type { CareerStaffState } from "./staffContracts";
import { getRawAuctionRating, isFullTimeKeeper, isPlayerAuctionEligible } from "./auctionMarket";
import { canTeamBidOnPlayer, canTeamAffordBid } from "./auctionRules";

type Players = Record<string, Player>;
// Raw playing ability matters here. A high percentile in a weak pool
// or a high future ceiling cannot make an overseas player ready for the XI.
export function currentSkill(p: Player) {
  return p.role === "All-Rounder" ? Math.max(p.currentBatting,p.currentBowling) : getRawAuctionRating(p);
}

export function readyForAuction(p: Player) {
  return isPlayerAuctionEligible(p);
}

function paceDiscount(p: Player) {
  const phase = Math.max(p.deathBowling ?? 50, p.powerplayBowling ?? 50);
  return clamp((p.age-24)/5) * clamp((87-p.currentBowling)/5) * clamp((59-phase)/7);
}

// Compare both toss outcomes, including the planned substitute. An incomplete
// squad cannot yet tell us which overseas combination will be selected.
export function projectedRotation(squad: Player[]) {
  const choices = buildAiMatchLineups(squad);
  return new Set([choices.battingFirst, choices.bowlingFirst].flatMap(side =>
    [...side.startingXI, ...(side.impactPlayerId ? [side.impactPlayerId] : [])]));
}

export function projectedRole(squad: Player[], p: Player) {
  return squad.length < 15 || projectedRotation([...squad,p]).has(p.id);
}

// A club can back a developing player near the first XI. Use an attainable
// one-season improvement in a lineup trial, without changing the player.
export function developmentPath(squad: Player[], p: Player, projection: number, seasons: 1 | 2 = 1) {
  const room = Math.max(0, projection - currentSkill(p));
  if (room < .5) return false;
  const nextBat = Math.round(projectSkill(p,"batting",seasons,Math.min(p.potentialBatting,p.currentBatting+room),true));
  const nextBowl = Math.round(projectSkill(p,"bowling",seasons,Math.min(p.potentialBowling,p.currentBowling+room),true));
  if (nextBat <= p.currentBatting && nextBowl <= p.currentBowling) return false;
  return projectedRole(squad, { ...p, currentBatting:nextBat, currentBowling:nextBowl });
}

// Use the same attainable progress when opening the board and when
// another signing might have filled the prospect's route into the side.
function prospectImpact(squad: Player[], p: Player, ceiling: number, years: number) {
  const impact = squadImpact(squad);
  const key = p.currentBowling > p.currentBatting ? "currentBowling" : "currentBatting";
  const progress = projectedPrimaryAbility(p,years,ceiling) - p[key];
  if (progress < .5) return impact(p);
  const next = { ...p, [key]: Math.round(p[key] + progress) };
  return Math.max(impact(p), impact(next) * (.65 + .35 * clamp((years - 1) / 2)));
}

function specialistPath(squad: Player[], p: Player, projection: number) {
  const skill = specialty(p);
  const slots = p.role==="Pace Bowler" ? 3 : 1;
  const next = projectedPrimaryAbility(p,1,projection,true);
  if (squad.filter(q=>specialty(q)===skill && currentSkill(q)>=next).length>=slots) return false;
  // Allow one season of development if both a role and an overseas slot are within reach.
  const pathway = next>currentSkill(p) && squad.filter(q=>q.role===p.role && currentSkill(q)>=next).length<slots &&
    (p.nationality!=="Overseas" || squad.filter(q=>q.nationality==="Overseas" && currentSkill(q)>=next).length<4);
  return pathway || projectedRole(squad,p);
}

export function priceForSquad(value: number, team: Team, p: Player, players: Players, remaining: string[], unsold: string[] = [], report?: {bid?:number; projection:number; sentiment:number; opinion:number}, committed = false) {
  if (!readyForAuction(p) || value <= 0) return 0;
  const original = value;
  const ability = currentSkill(p);
  const squad = team.squad.map(id=>players[id]).filter(Boolean);
  const scale = team.totalPurse > 0 ? team.totalPurse / 13000 : 1;
  // Diminish only the portion above the replacement cost. Retain differences
  // between teams, and release the discount as alternatives disappear.
  function soften(anchor: number, fraction: number) {
    const start = Math.max(p.basePrice,anchor*scale);
    value -= Math.max(0,value-start)*(1-fraction);
  }
  if (p.nationality === "Overseas") {
    const commitment = Math.min(value,report?.bid ?? 0);
    const overseas = squad.filter(x=>x.nationality === "Overseas");
    const cover = overseas.some(x=>x.role===p.role && currentSkill(x)>=ability);
    const readiness = clamp((ability-74)/8);
    const versatile = p.role==="All-Rounder" ? clamp((Math.min(p.currentBatting,p.currentBowling)-64)/10) : 0;
    const starter = value <= 400 || projectedRole(squad,p);
    const weight = Math.max(readiness**2, versatile*clamp((ability-74)/5));
    // A specialist who can play today carries more upside when alternatives
    // are scarce. Never raise a bid beyond the club's existing commitment.
    const upside = clamp((p.potentialBowling-ability)/10)*clamp((29-p.age)/5);
    const scarceSkill = p.role==="Pace Bowler" ? Math.max(upside,clamp(((p.deathBowling ?? 50)-50)/10)) : versatile;
    const alternatives = remaining.filter(id=>{
      const q=players[id];
      return q && id!==p.id && !q.currentTeamId && !unsold.includes(id) && q.role===p.role &&
        currentSkill(q)>=ability-1 && q.basePrice<=team.remainingPurse;
    }).length;
    if (!starter) soften(400,cover ? 0.035 : 0.09);
    else {
      soften(75+readiness*200,weight+(1-weight)*(cover ? 0.02 : 0.12));
      if (!cover) value += Math.min(Math.max(0,value-250)*0.85,500*scale)*scarceSkill*readiness*(1+1/(1+alternatives));
    }
    // Value the opportunity cost of an overseas place even at the opening bid.
    // Leave a small share of the premium for clubs with unusual demand.
    const perceived = ability + (report?.opinion ?? 0)*.35 + (report?.sentiment ?? 0)*.4;
    const fringe = Math.max(0,perceived-74);
    const premium = 6.25*fringe**2*(1+Math.max(0,fringe-2)**2/4);
    soften(p.basePrice/scale + premium, Math.max(versatile,clamp(fringe/9)**4));
    value *= 1/(1+Math.exp((73.5 + (cover ? 2 : 0)-perceived-versatile*2)*1.6));
    if (commitment>0 && report && specialistPath(squad,p,report.projection))
      value = Math.max(value,commitment);
  }
  if (p.nationality==="Indian" && p.role==="Pace Bowler") {
    const gone = new Set(unsold);
    const alternatives = remaining.filter(id=>{
      const q=players[id];
      return q && q.id!==p.id && !gone.has(id) && !q.currentTeamId && q.role===p.role &&
        q.nationality===p.nationality && q.currentBowling>=ability-4 && q.basePrice<=team.remainingPurse;
    }).length;
    const covered = squad.filter(q=>q.role===p.role && q.currentBowling>=77).length>=3;
    let fraction = covered ? 0.09 : 0.15 + 0.17/(1+5*alternatives);
    const discount = paceDiscount(p);
    let anchor = 165+Math.max(0,ability-78)*25;
    if (report && discount>0) {
      // A full attack can still lack domestic starters when overseas places are taken.
      const domestic = squad.filter(q=>q.nationality==="Indian" && q.role===p.role &&
        q.currentBowling>=Math.max(76,ability-2)).length;
      const overseas = squad.filter(q=>q.nationality==="Overseas" && currentSkill(q)>=78).length;
      const need = clamp((2-domestic)*.8) * (covered && overseas<4 ? .45 : 1);
      const scarcity = 1/(1+alternatives);
      const conviction = clamp((report.sentiment + report.opinion*.65 + scarcity - .8)/2.5);
      const stretch = need * conviction**2 * (.64+.28*scarcity) * clamp((ability-75)/5);
      // A cold market also lowers the replacement estimate. Keep the original
      // valuation (including money held for other targets) as the upper bound.
      const demand = clamp(.96 + report.sentiment*.19 + report.opinion*.065,1.3);
      anchor *= demand;
      fraction = clamp(fraction*demand + stretch);
    }
    // Do not undo a deliberate primary-target commitment after the club has
    // already weighed its budget and alternatives.
    if (!committed) soften(anchor,1-discount*(1-fraction));
  }
  if (p.role==="Batsman") {
    const finishing = p.isFinisher ? clamp(((p.battingAggression ?? 0)-70)/15) : 0;
    const decline = clamp((p.age-26)/5)*clamp((84-ability)/4);
    soften(55+90*finishing,1-decline*(0.955-0.115*finishing));
  }
  if (p.nationality==="Indian" && ability<76) {
    const potential = Math.max(p.potentialBatting,p.potentialBowling);
    // A part-time second skill is not a second starting position.
    const singleSkill = p.role==="All-Rounder" && Math.min(p.currentBatting,p.currentBowling)<65;
    if (singleSkill || ability<72) soften(130+Math.max(0,ability-70)*25,0.23);
    else if (potential<85) soften(80+Math.max(0,ability-72)*40,0.18);
  }
  // Price the replacement first. A club can stretch beyond that estimate
  // when its own scouting supports the market, even outside its shortlist.
  if (report && !committed && value > 0) {
    const peers = squad.filter(q=>q.role===p.role && currentSkill(q)>=ability-2);
    const need = 1/(1+peers.length);
    const risk = (team.dna.commitmentToTargets ?? 50)/100;
    const pathway = p.nationality==="Indian" ? 1 :
      1/(1+Math.exp((78-ability)*.9));
    const interest = report.sentiment + .42*report.opinion + need + .4*risk;
    const stretch = Math.max(0,interest-2.7);
    const premium = value * .36*stretch**2 * pathway * (.55+need);
    if (premium>0 && (p.nationality==="Indian" || projectedRole(squad,p)))
      value += Math.min(premium,Math.max(0,original-value)+value*Math.max(0,report.sentiment-2)*pathway*.5);
  }
  return value < p.basePrice-.5 ? 0 : Math.min(team.remainingPurse, Math.round(value));
}

const roles = ["Opening", "Middle order", "Finishing", "Keeper", "New ball", "Death", "Spin", "Seam all-rounder", "All-rounder"] as const;
type Role = typeof roles[number];
const clamp = (n: number, max = 1) => Math.max(0, Math.min(max, n));
export function quality(p: Player, role: Role) {
  const bat = p.currentBatting, bowl = p.currentBowling;
  const pace = p.role === "Pace Bowler" || (p.role === "All-Rounder" && /fast|medium|pace/i.test(p.bowlingStyle ?? ""));
  switch (role) {
    case "Opening": return p.isOpener ? bat : 0;
    case "Middle order": return p.hasBattedAt3 || p.hasBattedAt4 || p.hasBattedAt5 ? bat : 0;
    case "Finishing": return p.isFinisher || (p.deathBatting ?? 0) >= 63 ? bat : 0;
    case "Keeper": return isFullTimeKeeper(p) ? bat : 0;
    case "New ball": return pace ? Math.round(bowl + Math.min(3, ((p.powerplayBowling ?? 50) - 50) / 5)) : 0;
    case "Death": return pace ? Math.round(bowl + Math.min(3, ((p.deathBowling ?? 50) - 50) / 5)) : 0;
    case "Spin": return p.role === "Spin Bowler" ? bowl : 0;
    case "Seam all-rounder": return pace && bat >= 72 && bowl >= 70
      ? Math.round((bat*2+bowl)/3 + ((p.deathBatting ?? 50)-50)/5) : 0;
    case "All-rounder": return p.role === "All-Rounder" ? Math.round((bat+bowl)/2 + (Math.min(bat,bowl)>=72 ? 4 : 0)) : 0;
  }
}

export function coverage(squad: Player[], role: Role, first = false) {
  const index = role === "Opening" || role === "Middle order" || role === "Death" || role === "New ball" || role === "Finishing" ? 1 : 0;
  return squad.map(p => quality(p, role)).sort((a,b) => b-a)[first ? 0 : index] ?? 0;
}

// Compare both match plans, including whoever loses their place. Allocate
// the scarce phases first and share one four-over allowance across phases.
export function bowlingAllocation(side: Player[], replacement: number, candidate?: Player) {
  const overs=side.map(p=>({p,left:p.bowlingUsage==="emergency" || p.bowlingUsage==="does_not_bowl" ? 0 :
    p.bowlingUsage==="part_time" ? 2 : 4}));
  let bowling=0;
  let workload=0;
  for(const [phase,count] of [["deathBowling",5],["powerplayBowling",6],["middleOversBowling",9]] as const){
    const score=(p:Player)=>p.currentBowling+((p[phase]??50)-50)/5;
    let remaining=count;
    for(const option of overs.sort((a,b)=>score(b.p)-score(a.p))){
      const used=Math.min(option.left,remaining,Math.ceil(count/2));
      if(option.p===candidate) workload+=used;
      bowling+=used*Math.max(0,score(option.p)-replacement)/4;
      option.left-=used;
      remaining-=used;
      if(!remaining) break;
    }
  }
  return { bowling, workload };
}

function sideValue(side: Player[], replacement: number) {
  const batting=side.map(p=>p.currentBatting).sort((a,b)=>b-a).slice(0,7)
    .reduce((s,v)=>s+Math.max(0,v-replacement),0);
  const {bowling}=bowlingAllocation(side,replacement);
  const keeper=side.some(isFullTimeKeeper) ? 6 : 0;
  const balance=roles.reduce((sum,r)=>sum+Math.max(0,coverage(side,r)-replacement),0);
  return batting+bowling+keeper+.15*balance;
}

const impactCache=new WeakMap<Player,{squad:Player[]; assess:(p:Player)=>number}>();
export function squadImpact(squad:Player[]): (p:Player)=>number {
  if(squad.length<11) return ()=>1;
  const cached=impactCache.get(squad[0]);
  if(cached && cached.squad.length===squad.length && squad.every((q,i)=>q===cached.squad[i])) return cached.assess;
  const ordered=squad.map(currentSkill).sort((a,b)=>b-a);
  const replacement=(ordered[Math.floor(ordered.length/2)]??75)-9;
  const value=(players:Player[])=>{
    const plans=buildAiMatchLineups(players);
    return [plans.battingFirst,plans.bowlingFirst].reduce((sum,plan)=>{
      const ids=new Set([...plan.startingXI,plan.impactPlayerId]);
      return sum+sideValue(players.filter(q=>ids.has(q.id)),replacement)/2;
    },0);
  };
  let base:number|undefined;
  const memo=new WeakMap<Player,number>();
  const assess=(p:Player)=>{
    if(!memo.has(p)){
      base??=value(squad);
      const gain=Math.max(0,value([...squad,p])-base);
      const depth=squad.reduce((n,q)=>n+(q.role===p.role ? curve((currentSkill(q)-currentSkill(p)+2)/2) : 0),0);
      // A scarce skill can open a different combination even when the
      // current selector prefers the incumbent in one of the two plans.
      const roleGain=Math.max(...roles.map(r=>Math.max(0,
        coverage([...squad,p],r)-Math.max(replacement,coverage(squad,r)))));
      const improvement=.8*gain+.2*roleGain;
      memo.set(p,1-Math.exp(-improvement/(2+.65*depth)));
    }
    return memo.get(p)!;
  };
  impactCache.set(squad[0],{squad,assess});
  return assess;
}

type Need = { role: Role; first: boolean; before: number; desired: number; options: string[]; budget: number };
export type ReleaseRecord = {
  salary: number;
  reason: "cost" | "cover" | "performance" | "availability" | "restructure";
};
export type RecruitmentPlan = {
  releases?: Record<string, ReleaseRecord>;
  returningTargets?: string[];
  finalContractYear?: boolean;
  yearsToMega?: number;
  /** Saved with the board so a reload preserves every draw for this auction. */
  marketSeed?: string;
  battingStandard?: number;
  finance?: {
    preferredSize: number; minimum: number; maximum: number; overseas: number;
    estimates: Record<string,number>; budget: Record<string,number>;
    depth: number; flexible: number; scale: number;
  };
  scouting?: { ability: number; potential: number };
  roleDemand?: Record<string,number>;
  strategy?: "Balanced" | "Youth" | "Specialists" | "Marquee" | "Depth";
  assessments?: Record<string, { market?: Rank; sentiment: number; opinion: number; projection: number; specialty?: string; alternatives: number; bid?: number }>;
  specialistTarget?: string;
  opportunities?: ReturnType<typeof recruitmentCase>[];
  purse: number;
  needs: Need[];
  prospects: { id: string; ceiling: number; limit: number }[];
  allOut?: string;
  leadershipTarget?: string;
  commitment?: "Aggressive" | "All-out" | "Unrestricted";
  limit?: number;
  openingSquad?: string[];
  veteranConfidence?: number;
  reserve: number;
  userTargets?: Record<string, number>;
};
export type Boards = Record<string, RecruitmentPlan>;

/** Clean up a removed playing profile without rerolling a saved board. */
export function removeUnavailableTargets(boards: Boards | undefined, removed: Set<string>): Boards | undefined {
  if (!boards || !removed.size) return boards;
  const keep = (id: string) => !removed.has(id);
  const omit = <T>(record: Record<string, T>) =>
    Object.fromEntries(Object.entries(record).filter(([id]) => keep(id)));
  return Object.fromEntries(Object.entries(boards).map(([id, plan]) => {
    const focus = plan.allOut ?? (plan.commitment === "Aggressive" ? plan.needs[0]?.options[0] : undefined);
    return [id, {
      ...plan,
      ...(focus && !keep(focus) ? { allOut: undefined, commitment: undefined, limit: undefined } : {}),
      ...(plan.leadershipTarget && !keep(plan.leadershipTarget) ? { leadershipTarget: undefined } : {}),
      ...(plan.specialistTarget && !keep(plan.specialistTarget) ? { specialistTarget: undefined } : {}),
      needs: plan.needs.map(n => ({ ...n, options: n.options.filter(keep) })).filter(n => n.options.length),
      prospects: plan.prospects.filter(p => keep(p.id)),
      opportunities: plan.opportunities?.filter(p=>keep(p.id)),
      openingSquad: plan.openingSquad?.filter(keep),
      assessments: plan.assessments && omit(plan.assessments),
      userTargets: plan.userTargets && omit(plan.userTargets),
      finance: plan.finance && {
        ...plan.finance, estimates: omit(plan.finance.estimates), budget: omit(plan.finance.budget),
      },
    }];
  }));
}

export function specialty(p: Player) {
  if (p.role === "Pace Bowler") {
    if (p.paceSpeedBand === "express" || p.paceSpeedBand === "fast") return "High pace";
    if ((p.deathBowling ?? 0) >= 54) return "Death bowling";
    if ((p.powerplayBowling ?? 0) >= 54) return "New ball";
  }
  if (p.role === "Spin Bowler") {
    if ((p.middleOversBowling ?? 0) >= 65) return "Middle overs spin";
    if (p.spinStyle === "leg_spin" || p.spinStyle === "left_arm_wrist_spin" || p.spinStyle === "mystery_spin") return "Wrist or mystery spin";
  }
  if (p.role === "All-Rounder" && Math.min(p.currentBatting,p.currentBowling)>=73) return "Two-way starter";
  if (p.isFinisher && (p.battingAggression ?? 0)>=80) return "Power finishing";
  if (isFullTimeKeeper(p) && p.currentBatting>=80) return "Keeper batting";
}

// Share the scouting error between the role rankings, prospects and offers.
function scoutOpinion(seed: string, club: string, p: Player, scouting: { ability: number; potential: number }) {
  const growth = Math.max(p.potentialBatting,p.potentialBowling) - currentSkill(p);
  const uncertain = p.age <= 26 && growth >= 5;
  const accuracy = uncertain ? scouting.potential : scouting.ability;
  return Math.round((auctionDraw(seed, "scout", club, p.id)*2-1) *
    (uncertain ? 5 : 3) * (1+(12-accuracy)*.035)) || 0;
}

// One market draw per player, then one independent evaluation per club.
function assessMarket(ranks: Map<string,Rank>, pool: Player[], teams: Record<string,Team>, players: Players, boards: Boards, mini: boolean, seed?: string) {
  const draw = (...keys: string[]) => seed ? auctionDraw(seed, ...keys) : Math.random();
  // One shared demand signal per role, based on genuine gaps and the quality of supply.
  const roleDemand: Record<string,number> = {};
  for (const role of Array.from(new Set(pool.map(p=>p.role)))) {
    const supply = pool.reduce((s,p)=>s+(p.role===role ? curve(((ranks.get(p.id)?.role??.5)-.55)*12) : 0),0);
    // Estimate demand from public squad composition. Another club's ranking
    // or scouting error must not leak into a team's valuation.
    const depth = role === "Pace Bowler" || role === "Batsman" ? 3 : role === "WK-Batsman" ? 1 : 2;
    const demand = seed ? Object.values(teams).filter(team =>
      team.squad.reduce((s,id)=>s+(players[id]?.role===role ? curve(((ranks.get(id)?.role??.5)-.55)*12) : 0),0) < depth
    ).length : Object.values(boards).filter(b=>b.needs.some(n=>n.options.some(id=>players[id].role===role))).length;
    roleDemand[role] = Math.round(100*(.13*Math.tanh((demand-supply*.5)/(4+supply*.3)) + (draw("role",role)-.5)*.12))/100 || 0;
  }
  const market = pool.map(p=>{
    const now = currentSkill(p);
    // A club can scout an upside case, but it must be attainable over a cycle.
    const typical = projectedPrimaryAbility(p,3);
    const strong = projectedPrimaryAbility(p,3,undefined,true);
    const growth = Math.max(0, .65 * typical + .35 * strong - now);
    const roll = draw("sentiment",p.id);
    const sentiment = roll<.15 ? -2 : roll<.3 ? -1 : roll<.7 ? 0 : roll<.9 ? 1 :
      2 + .65*Math.log(.1/Math.max(Number.EPSILON,1-roll));
    return {p,now,growth,sentiment,skill:specialty(p)};
  });
  for (const team of Object.values(teams)) {
    const plan = boards[team.id];
    plan.roleDemand = roleDemand;
    const squad = team.squad.map(id=>players[id]).filter(Boolean);
    const roll = draw("strategy",team.id);
    const youth = (team.dna.prefYoungsters ?? 50)/100;
    const strategy = plan.strategy = roll<.1 ? "Depth" : roll<.18+.16*youth ? "Youth" :
      roll<.42 ? "Specialists" : roll<.65 && squad.length>=16 ? "Marquee" : "Balanced";
    const reports: NonNullable<RecruitmentPlan["assessments"]> = plan.assessments = {};
    const funds = Math.max(0,plan.purse-plan.reserve);
    const candidates = [];
    const slots=mini && seed ? recruitmentPlaces(squad,team.maxSquadSize,team.overseasPlayersMax-team.overseasPlayersCurrent) : undefined;
    const impact=squadImpact(squad);
    for (const {p,now,growth,sentiment,skill} of market) {
      const accuracy = (growth>=3 ? plan.scouting?.potential : plan.scouting?.ability) ?? 12;
      const opinion = seed && plan.scouting ? scoutOpinion(seed, team.id, p, plan.scouting) : Math.round((Math.random()*2-1)*(growth>=3 ? 5 : 2)*(1+(12-accuracy)*.035)) || 0;
      const projection = Math.min(99,Math.round(now+growth+opinion*.6));
      const alternatives = skill ? market.filter(x=>x.p!==p && x.skill===skill && x.now>=now-2 && x.p.basePrice<=funds).length : 0;
      reports[p.id] = {market:ranks.get(p.id),sentiment,opinion,projection,specialty:skill,alternatives};
      if (!skill || funds<p.basePrice || (slots && !slots.fits(p)) ||
          !canTeamBidOnPlayer(team,p,players).canBid || !canTeamAffordBid(team,p.basePrice,players,seed ? "planned" : "accelerated-5-plus-5",p)) continue;
      const fit = plan.needs.some(n=>quality(p,n.role)>n.before);
      // Coaches who identify a credible route to improvement need not make an
      // optimistic scouting error to pursue a younger specialist.
      const development = growth * (.12 + youth*.18) * clamp((now-75)/5);
      const readinessCost = seed && p.nationality==="Indian" && growth>=4 ? .55 : 2;
      if (plan.releases?.[p.id]) continue;
      const score = opinion + sentiment*2 + 3/(1+alternatives) + (projection-now-5)*.6 + development +
        Math.max(0,now-80)*.25 - Math.max(0,78-now)*readinessCost - Math.max(0,82-projection) -
        Math.max(0,p.age-31)*.4 + (mini ? paceExperience(p) * 1.5 : 0) + roleDemand[p.role]*4 +
        (fit ? 1 : 0) + (p.paceSpeedBand==="express" ? .6 : 0) +
        (strategy==="Youth" || strategy==="Specialists" ? 1 : strategy==="Depth" ? -2 : 0);
      if (score>=2 && specialistPath(squad,p,projection)) {
        // Do not ring-fence most of the purse for a star who has no route
        // past the incumbents. He remains available at a rotation price.
        if (seed && squad.length >= 15 && p.nationality === "Overseas" &&
            !projectedRole(squad, p) && !developmentPath(squad, p, projection)) continue;
        const improvement=mini ? impact(p) : 1;
        candidates.push({p,score:score*(.72+.28*improvement),improvement});
      }
    }
    const best = candidates.sort((a,b)=>b.score-a.score)[0];
    if (!best) continue;
    const {p,score} = best;
    const stretch = mini && squad.length>=11 && best.improvement>=.5 && score >= (plan.allOut ? 9 : strategy==="Marquee" ? 6 : 7);
    const vacancies = Math.max(1,team.minSquadSize-squad.length);
    const share = stretch ? 1- .65*Math.exp(-score/10) : (1+score*.18)/(2+Math.sqrt(vacancies)+plan.needs.length*.5);
    const bid = Math.floor(Math.min(funds,funds*share, (350+14*score**2)*(team.totalPurse/13000)));
    if (bid<p.basePrice) continue;
    reports[p.id].bid = bid;
    plan.specialistTarget = p.id;
    if (stretch) {
      plan.allOut = p.id;
      plan.commitment = "All-out";
      plan.limit = bid;
      const total = plan.needs.reduce((sum,n)=>sum+n.budget,0);
      for (const n of plan.needs) n.budget = Math.floor(n.budget*(funds-bid)/Math.max(1,total));
    }
  }
}

export function buildBoards(teams: Record<string, Team>, players: Players, ids: string[], mini: boolean, staff?: CareerStaffState, seed?: string,
  context?: { season: number; releases: Record<string, Record<string, ReleaseRecord>> }): Boards {
  const pool = ids.map(id => players[id]).filter(p => p && !p.currentTeamId && readyForAuction(p) && isPlayerAuctionEligible(p));
  const ranks=benchmarkMarket(Object.values(players),pool);
  // Seven batting jobs per team plus a small margin for rotation. Freeze
  // the reference before purchases so it doesn't collapse late in the sale.
  const batters = Object.values(players).filter(p=>!p.isIplRetired &&
    (p.currentTeamId || pool.includes(p))).map(p=>p.currentBatting).sort((a,b)=>b-a);
  const battingStandard = batters[Math.ceil(Object.keys(teams).length*7.5)-1];
  const yearsToMega=context ? contractYears(context.season) : 2;
  const boards: Boards = {};
  for (const team of Object.values(teams)) {
    const draw = (...keys: string[]) => seed ? auctionDraw(seed, team.id, ...keys) : Math.random();
    const coaches = Object.values(staff?.contracts ?? {}).filter(c=>c.teamId===team.id && c.status==="contracted");
    const judgement = (key: "judging_ability"|"judging_potential") => {
      const ratings = coaches.map(c=>Number(c.coachingAttributes?.[key])).filter(r=>r>0 && r<=20);
      return ratings.length ? Math.round(ratings.reduce((a,b)=>a+b,0)/ratings.length) : 12;
    };
    const scouting = {ability:judgement("judging_ability"),potential:judgement("judging_potential")};
    const squad = team.squad.map(id => players[id]).filter(Boolean);
    const releases = mini ? context?.releases[team.id] : undefined;
    const finalContractYear = !!context && mini && getAuctionTypeForSeason(context.season + 1) === "mega";
    const memory = team.missedRecruitmentTargets;
    const returningTargets = context && memory?.season === context.season-1
      ? memory.ids.filter(id => !releases?.[id] && ids.includes(id) && !team.squad.includes(id)) : [];
    const purse = team.remainingPurse;
    const reserve = Math.max(0, team.minSquadSize - squad.length - 1) * 50;
    const places=mini && seed ? recruitmentPlaces(squad,team.maxSquadSize,team.overseasPlayersMax-team.overseasPlayersCurrent) : undefined;
    const available = pool.filter(p => (!places || places.fits(p)) && canTeamBidOnPlayer(team,p,players).canBid &&
      p.basePrice <= purse - reserve && canTeamAffordBid(team,p.basePrice,players,seed ? "planned" : "accelerated-5-plus-5",p));
    const interest = (team.dna.commitmentToTargets ?? 50) / 100;
    const youth = (team.dna.prefYoungsters ?? 50) / 100;
    // Keep a club's assessment consistent across overlapping roles.
    const opinions = new Map(available.map(p=>[p.id, seed ? scoutOpinion(seed, team.id, p, scouting) : 3+(Math.random()-.5)*6*(1+(12-scouting.ability)*.05)]));
    const starterCache = new Map<string, boolean>();
    const canStart = (p: Player) => {
      if (!starterCache.has(p.id)) starterCache.set(p.id, projectedRole(squad, p));
      return starterCache.get(p.id)!;
    };
    const impact=squadImpact(squad);
    const priorities = roles.flatMap(role => {
      const before = coverage(squad,role);
      const ranked = available.map(p => {
        const q = quality(p,role);
        const preference = (p.nationality === "Indian" ? 1.5 : 0) + (p.age <= 23 ? youth * 2 : 0);
        return {p,q,score:q + preference + opinions.get(p.id)! + (returningTargets.includes(p.id) ? 1.5 : 0)};
      }).filter(x => !releases?.[x.p.id] && x.q > before && x.q >= 68).sort((a,b) => b.score-a.score);
      if (!ranked.length) return [];
      if (seed && mini && squad.length >= 15) {
        // A marginally lower-rated Indian can fill the role immediately if
        // the highest-rated alternative is blocked by the overseas four.
        const bestScore = ranked[0].score;
        for (const option of ranked) {
          if (option.score < bestScore - 4) break;
          if (option.p.nationality === "Overseas" && !canStart(option.p)) option.score -= 4;
        }
        ranked.sort((a,b)=>b.score-a.score);
      }
      if(mini && squad.length>=11){
        const shortlist=ranked.slice(0,4);
        for(const x of shortlist) x.score+=5*impact(x.p);
        ranked.sort((a,b)=>b.score-a.score);
        // A nominal phase upgrade cannot be a first-team vacancy when it
        // requires an unavailable overseas slot or displaces a stronger XI.
        if(seed && squad.length>=15){
          const viable=ranked.slice(0,6).find(x=>canStart(x.p) && impact(x.p)>.12);
          if(!viable) return [];
          ranked.splice(0,ranked.indexOf(viable));
        }
      }
      const best = Math.max(...ranked.map(x => x.q));
      // Aim at a credible fallback when supply is deep, never above the best available.
      const first = !coverage(squad,role,true);
      const achievable = coverage([...squad,ranked[0].p],role,first);
      const desired = Math.min(achievable, Math.max(best-3,ranked[Math.min(2,ranked.length-1)].q));
      if (desired <= before) return [];
      const gap = desired - Math.max(65,before);
      const fit = (role.endsWith("rounder") ? team.dna.alrValue : ["Spin","Death","New ball"].includes(role) ? team.dna.bowlValue : team.dna.batValue) ?? 50;
      const improvement=mini ? impact(ranked[0].p) : 1;
      const weight = Math.max(1,gap) * (.08+.92*improvement) * (0.7 + fit/160) * (0.55 + draw("priority",role)*0.9);
      const depth = Math.ceil(Math.sqrt(ranked.length)+Math.max(0,gap)/5);
      return [{role,first,before,desired,weight,options:ranked.slice(0,depth).map(x=>x.p.id),budget:0}];
    }).sort((a,b) => b.weight-a.weight);
    const seen = new Set<string>();
    // One signing can be first choice for two needs. Keep both roles on the
    // board so missing the shared target does not hide the second vacancy.
    const needs = priorities.filter(n => {
      if (seen.has(n.options[0])) return !!seed;
      if (seen.size >= team.maxSquadSize-squad.length || (places && !places.take(players[n.options[0]]))) return false;
      seen.add(n.options[0]);
      return true;
    });
    const lead = needs[0];
    const disposable = Math.max(0,purse-reserve);
    // A lone marginal upgrade is not automatically a franchise-defining signing.
    // A full purse can still be committed, but the opportunity cost matters.
    const main = lead && players[lead.options[0]];
    const qualityGain = main ? quality(main,lead.role) - Math.max(65,lead.before) : 0;
    const conviction = (needs.length === 1 ? 0.68 : 0.18 + interest*0.42)
      * (qualityGain >= 4 ? 1 : 0.62)
      * (main ? Math.exp(-Math.max(0,main.age-31)*.13) : 1)
      * (main?.nationality==="Overseas" ? clamp((currentSkill(main)-72)/7)**2 : 1);
    const mainTarget = mini && main && squad.length >= 11 && quality(main,lead.role) >= 79 &&
      qualityGain >= 2 && canStart(main) && impact(main)>=.5 && draw("commit",main.id) < conviction ? main.id : undefined;
    // Scarcity, remaining gaps and the cost of passing on other positions
    // determine a single stretch decision. Never reroll during a bidding war.
    const alternatives = lead?.options.slice(1).filter(id =>
      quality(players[id],lead.role) >= quality(main,lead.role)-2).length ?? 0;
    const otherGaps = needs.slice(1).filter(n=>n.desired-n.before >= 4).length;
    const convictionRoll = mainTarget ? draw("tier",mainTarget) : 1;
    const exceptional = mainTarget && !otherGaps && squad.length >= 17 &&
      quality(main,lead.role) >= 83 && qualityGain >= 2 &&
      convictionRoll < (alternatives === 0 && qualityGain >= 4 ? 0.28 : 0.08);
    const commitment = !mainTarget ? undefined : exceptional ? "Unrestricted" :
      convictionRoll < 0.78 && otherGaps <= 1 ? "All-out" : "Aggressive";
    const share = exceptional ? 1 : clamp((commitment === "All-out" ? .72+.18*interest : .5+.2*interest)
      + .03*clamp(qualityGain/10) - .025*otherGaps - .02*alternatives);
    const limit = mainTarget ? Math.floor(disposable*share) : undefined;
    const allOut = mainTarget && commitment !== "Aggressive" ? mainTarget : undefined;
    const total = needs.reduce((sum,n)=>sum+n.weight,0);
    for (const n of needs) n.budget = Math.round(disposable * (allOut ? 0.34 : 0.85) * n.weight/total);
    if (allOut) lead.budget += Math.floor(disposable*0.66);
    if (limit) lead.budget = Math.min(lead.budget,limit);

    // One opinion per club per auction. A raw ceiling alone cannot buy a place on the shortlist.
    const prospects = available.flatMap(p => {
      if (releases?.[p.id]) return [];
      const now = Math.max(p.currentBatting,p.currentBowling);
      const potential = Math.max(p.potentialBatting,p.potentialBowling);
      const rank=ranks.get(p.id)!;
      const runway = curve((25-p.age)/1.2)*clamp((potential-now)/5);
      const readiness = p.nationality==="Indian" ? 1 : curve((rank.quality-78)/1.6);
      if (runway*readiness===0) return [];
      const error = seed ? opinions.get(p.id)! : (Math.random()+Math.random()-1)*9*(1+(12-scouting.potential)*.05);
      const ceiling = Math.min(99,Math.round(potential + error));
      const reachable = projectedPrimaryAbility(p,Math.max(2,yearsToMega),ceiling,true);
      const upside=.6*potential+.4*rank.ceiling+error
        - .35 * Math.max(0, ceiling - reachable - 4);
      // Clubs can agree on a promising domestic cohort while still
      // disagreeing on individual ceilings, fit and spending limits.
      const domesticInterest = mini && seed && p.nationality==="Indian"
        ? curve((upside-88)/1.6)*curve((rank.quality-70)/2) : 0;
      if (draw("prospect",p.id) >= curve((upside-84.5)/1.3)* (.22+youth*.65+.32*domesticInterest)*runway*readiness) return [];
      const pathway = needs.some(n => quality(p,n.role) >= Math.max(68,n.before-6));
      const standout = !(p.role==="All-Rounder" && Math.min(p.currentBatting,p.currentBowling)<65) && p.nationality === "Indian"
        && draw("standout",p.id) < ((pathway ? 0.65 : 0.32) + 0.2*youth)*curve((22-p.age)/1.2)*curve((upside-90)/1.25)*curve((rank.quality-72)/2);
      const share = (standout ? 1 : .68) / (1+.08*needs.length+.24*Math.max(0,team.minSquadSize-squad.length));
      const limit = Math.round(Math.min(disposable*share,
        (standout ? 1.65 : 1 + .55*domesticInterest) *
        (team.totalPurse/13000)*(120 + Math.max(0,upside-84)**2 * (13+6*curve(upside-92))) * (0.55+youth) * (pathway ? 1.25 : 0.8) *
        (p.nationality === "Indian" ? 1 : 0.25) * clamp((now-64)/10)*runway*readiness));
      const horizon=forecastContribution(p,ceiling,yearsToMega,rank.role);
      const developmentLimit = Math.round(limit*(canStart(p) ? 1 : .78+.22*horizon.runway));
      return developmentLimit >= p.basePrice ? [{id:p.id,ceiling,limit:developmentLimit}] : [];
    }).sort((a,b)=>b.limit-a.limit).slice(0,Math.ceil((team.maxSquadSize-squad.length)*(.25+.5*youth)));
    // A well-funded, settled XI can make a young domestic starter its main
    // target, even when no established player plugs a major hole.
    const spare = disposable - Math.max(0,team.maxSquadSize-squad.length)*50
      - Array.from(seen).reduce((sum,id)=>sum+replacementEstimate(players[id],team.totalPurse/13000),0);
    const room = clamp((spare-900)/2200);
    const nextStarter = seed && !mainTarget && mini && room>0 && squad.length>=15
      ? prospects.find(x=>{
          const p=players[x.id];
          return p.nationality==="Indian" && p.age<=24 && x.ceiling>=87 && currentSkill(p)>=73 &&
            x.limit>=600 && (canStart(p) || developmentPath(squad,p,x.ceiling));
        })
      : undefined;
    const future = nextStarter ?? prospects[0];
    // A development target must materially improve the side at a plausible
    // intermediate rating, even when their full ceiling is much higher.
    const futureImpact = future && mini
      ? prospectImpact(squad, players[future.id], future.ceiling, yearsToMega) : 0;
    const cornerstone = !mainTarget && mini && future && futureImpact>=.4 && (nextStarter
      ? draw("cornerstone",future.id)<room*(.32+.52*youth)
      : future.ceiling >= 92 && future.limit >= disposable*0.7 && players[future.id].nationality==="Indian"
        && players[future.id].age <= 21 && youth >= 0.5 && draw("cornerstone",future.id) < 0.33);
    boards[team.id] = {marketSeed:seed,battingStandard,purse,needs,prospects,reserve,scouting,openingSquad:[...team.squad],
      releases, returningTargets, finalContractYear, yearsToMega,
      allOut: cornerstone ? future.id : allOut, commitment: cornerstone ? "All-out" : commitment,
      limit: cornerstone ? future.limit : limit};
  }
  // Clubs differ in how confident they are that an older, occasional
  // bowler can keep filling two roles. Lock the assessment for the auction.
  for (const team of Object.values(teams)) {
    boards[team.id].veteranConfidence = (seed ? auctionDraw(seed,"veteran",team.id) : Math.random())*0.8 + (team.dna.experienceFocus ?? 50)/500;
  }
  assessMarket(ranks,pool,teams,players,boards,mini,seed);
  for (const team of Object.values(teams)) {
    const plan = boards[team.id];
    const scale = team.totalPurse / 13000 || 1;
    if(mini && seed){
      const squad=team.squad.map(id=>players[id]).filter(Boolean);
      const youth=(team.dna.prefYoungsters??50)/100;
      const places=recruitmentPlaces(squad,team.maxSquadSize,team.overseasPlayersMax-team.overseasPlayersCurrent);
      const options=pool.filter(p=>!plan.releases?.[p.id] && places.fits(p) && canTeamBidOnPlayer(team,p,players).canBid &&
        p.basePrice<=plan.purse-plan.reserve);
      // Opening-season recruitment brief. Never force the sale or captaincy.
      if (context?.season === 2027 && team.id !== "KKR" && plan.allOut === "ben-stokes") {
        plan.allOut = undefined;
        plan.commitment = undefined;
        plan.limit = undefined;
      }
      const leader = context?.season === 2027 && team.id === "KKR"
        ? options.find(p => p.id === "ben-stokes") : undefined;
      if (leader && !leader.isIplCaptaincyUnavailable && projectedRole(squad,leader) &&
          canTeamAffordBid(team,leader.basePrice,players,"planned",leader)) {
        plan.allOut = plan.leadershipTarget = leader.id;
        plan.commitment = "All-out";
        const conviction = (team.dna.commitmentToTargets ?? 50) / 100;
        // Share the flexible budget with the rest of the shortlist.
        // A settled club with one vacancy can commit considerably more.
        const otherSlots = Math.max(0,team.maxSquadSize-squad.length-1);
        plan.limit = Math.max(leader.basePrice, Math.floor((plan.purse-plan.reserve) *
          (.72 + .18 * conviction) / (1 + .1 * otherSlots)));
      }
      const candidates=options.map(p=>{
        const r=plan.assessments![p.id];
        return recruitmentCase(p,squad,options,r.market!,r.projection,r.opinion,r.sentiment,scale,youth);
      }).filter(x=>x.score>.34).sort((a,b)=>b.score-a.score);
      const roles=new Map<string,number>();
      plan.opportunities=candidates.filter(x=>{
        const higher=roles.get(x.role)??0;
        roles.set(x.role,higher+1);
        return higher<2;
      }).slice(0,Math.max(0,2*(team.maxSquadSize-squad.length)));
    }
    const preferredSize = Math.max(team.minSquadSize, Math.min(team.maxSquadSize,
      (team.softSquadTarget ?? 24) - Number(plan.strategy==="Marquee") + Number(plan.strategy==="Depth")));
    const depth = Math.min(plan.purse, Math.max(0,preferredSize-team.squad.length-plan.needs.length)*50);
    const estimates: Record<string,number> = {};
    const budget: Record<string,number> = {};
    const allocate = (id:string, amount:number) => { budget[id]=Math.max(budget[id]??0,amount); };
    for (const n of plan.needs) allocate(n.options[0],n.budget);
    if (plan.specialistTarget) allocate(plan.specialistTarget,plan.assessments![plan.specialistTarget].bid!);
    if (plan.allOut) allocate(plan.allOut,plan.limit!);
    for (const prospect of plan.prospects) allocate(prospect.id,prospect.limit);
    for (const id of Object.keys(budget)) estimates[id]=replacementEstimate(players[id],scale,ranks.get(id)?.quality);
    // Forecast one cost per player even when several roles overlap.
    const total = Object.values(budget).reduce((a,b)=>a+b,0);
    const funds = Math.max(0,plan.purse-Math.max(depth,plan.reserve));
    for (const id of Object.keys(budget)) budget[id]=Math.floor(budget[id]*Math.min(1,funds/Math.max(1,total)));
    plan.finance={preferredSize,minimum:team.minSquadSize,maximum:team.maxSquadSize,
      overseas:team.overseasPlayersMax-team.overseasPlayersCurrent,scale,depth,estimates,budget,
      flexible:plan.purse-depth-Object.values(budget).reduce((a,b)=>a+b,0)};
  }
  return boards;
}

export function recruitmentValue(plan: RecruitmentPlan, team: Team, p: Player, players: Players,
  unavailable: Set<string>, normal: number, progress = 0, liveBudget = false) {
  const squad = team.squad.map(id=>players[id]).filter(Boolean);
  const active = (id: string) => id === p.id || (!unavailable.has(id) && players[id] && !players[id].currentTeamId &&
    canTeamBidOnPlayer(team,players[id],players).canBid);
  const lead = plan.needs[0];
  const focus = plan.allOut ?? (plan.commitment === "Aggressive" ? lead?.options[0] : undefined);
  const future = focus && (focus===plan.specialistTarget || (plan.prospects.some(x=>x.id===focus) && focus !== lead?.options[0]));
  const pursuing = focus && active(focus) && (focus===plan.specialistTarget
    ? specialistPath(squad,players[focus],plan.assessments![focus].projection)
    : future || (lead && coverage(squad,lead.role,lead.first) < lead.desired));
  const twoSkills = p.role === "All-Rounder";
  const secondary = twoSkills && (p.bowlingUsage === "part_time" || p.bowlingUsage === "emergency");
  const redundant = secondary && squad.filter(x=>x.currentBowling>=75).length >= 5;
  const veteran = clamp((p.age-31)/10);
  const risk = clamp(((p.injuryProneness ?? 50)-55)/60);
  const discount = (1-0.14*veteran-0.12*risk) * (secondary ? (redundant ? 0.91 : 0.96) : 1);
  const cautious = secondary && p.age>=33 && (plan.veteranConfidence ?? 0.5)<0.43 &&
    (redundant || squad.some(x=>x.currentBatting>=p.currentBatting && x.currentBowling>=70));
  if (pursuing && focus === p.id) {
    return Math.min(team.remainingPurse, Math.floor((plan.limit ?? team.remainingPurse)*discount));
  }
  const report = plan.assessments?.[p.id];
  const spread = p.age<=25 ? .045 : .055;
  const demand = plan.roleDemand?.[p.role] ?? 0;
  let value = report ? Math.round(normal*(1+spread*(report.sentiment+report.opinion*.5)+demand)) : normal;
  if (report?.bid && !pursuing) value = Math.max(value,report.bid);
  for (const n of plan.needs) {
    const current = coverage(squad,n.role,n.first);
    if (current >= n.desired || quality(p,n.role)<=current) continue;
    const options = n.options.filter(active);
    const missed = n.options.filter(id=>players[id]?.currentTeamId && players[id].currentTeamId!==team.id).length;
    const pressure = clamp(progress) * (1+missed)/(1+options.length);
    if (!n.options.includes(p.id)) {
      // Reopen the search when preferred options disappear. Cheap upgrades
      // can attract an opening offer without inheriting a marquee budget.
      if (!options.length || (p.basePrice<n.budget*.15 && quality(p,n.role)>=n.desired-3))
        value = Math.max(value,Math.min(n.budget, p.basePrice*(1+pressure)));
      continue;
    }
    const primary = options[0] === p.id;
    const substitutes = options.filter(id=>id!==p.id && quality(players[id],n.role)>=quality(p,n.role)-3);
    const urgency = 1 + .35*clamp(missed/3) + (primary ? (.25+.35*clamp(pressure))/(1+substitutes.length) : 0);
    const merit = clamp((quality(p,n.role)-65)/16);
    const upgrade = clamp((quality(p,n.role)-Math.max(65,n.before))/8);
    const benchmark = (300 + merit**2 * 1500)*(.64+.5*upgrade)*(plan.finance?.scale??1);
    const budget = n.budget-Math.max(0,n.budget-benchmark)*(.8-.45*upgrade);
    const room = Math.max(0,team.remainingPurse-plan.reserve-n.budget);
    const stretch = room*clamp(pressure)*.12*upgrade;
    value = Math.max(value,Math.round((budget+stretch)*merit*(primary ? urgency : .48)));
  }
  const prospect = plan.prospects.find(x => x.id === p.id);
  if (prospect && !plan.prospects.some(x=>team.squad.includes(x.id))) value = Math.max(value,prospect.limit);
  if (!plan.finance && !pursuing && !prospect && !plan.prospects.some(x=>team.squad.includes(x.id))) {
    const next = plan.prospects.find(x=>active(x.id));
    if (next && p.basePrice < 150 && !plan.needs.some(n=>n.options[0] === p.id)) {
      value = Math.min(value,Math.max(0,team.remainingPurse-Math.min(next.limit,plan.purse*0.25)));
    }
  }
  if (pursuing && !liveBudget) {
    const hold = Math.max(future ? plan.limit! : Math.max(lead.budget,plan.limit ?? 0), players[focus].basePrice);
    value = Math.min(value, Math.max(0, team.remainingPurse-hold));
  }
  // A part-time bowler occupying an overseas place needs a batting pathway.
  const blocked = redundant && p.nationality === "Overseas" &&
    squad.filter(x=>x.nationality === "Overseas" && x.currentBatting>=p.currentBatting).length >= 2;
  // Price an uncertain veteran as a batting option when the attack is covered.
  // Clubs with a specific need and a positive assessment can spend more.
  const confidence = cautious ? 0.48 : secondary && p.age>=33 && plan.needs.some(n=>n.options[0]===p.id)
    ? 1 + 0.32*(plan.veteranConfidence ?? 0.5) : 1;
  const coldMarket = report && report.sentiment<0 && report.specialty && p.age<=25 && report.projection>currentSkill(p)
    ? 1 + report.sentiment*.22 : 1;
  const adjusted = Math.round(value * discount * confidence * coldMarket * (blocked ? 0.82 : 1));
  return Math.min(team.remainingPurse, adjusted);
}

/** Re-evaluate a priority after each signing. A multi-role target stays
 * live while any of its original roles still needs upgrading. */
export function priorityStillUseful(plan: RecruitmentPlan, squad: Player[], target: Player) {
  if (plan.leadershipTarget === target.id && plan.allOut === target.id)
    return !target.isIplCaptaincyUnavailable && projectedRole(squad,target);
  if (plan.allOut===target.id && plan.openingSquad && squad.length>plan.openingSquad.length) {
    const future=plan.prospects.find(p=>p.id===target.id);
    const gain=future ? prospectImpact(squad,target,future.ceiling,plan.yearsToMega??2) : squadImpact(squad)(target);
    if (gain<.25) return false;
  }
  const jobs = plan.needs.filter(n => n.options[0] === target.id);
  if (jobs.some(n => coverage(squad, n.role, n.first) < n.desired)) return true;
  const specialist = plan.specialistTarget === target.id;
  const prospect = plan.prospects.some(p => p.id === target.id);
  if (!specialist && !prospect) return !jobs.length;
  const projected = (p: Player) => plan.assessments?.[p.id]?.projection ?? currentSkill(p);
  return !squad.some(q => !plan.openingSquad?.includes(q.id) && q.role === target.role
    && (!specialist || specialty(q) === specialty(target))
    && currentSkill(q) >= currentSkill(target) && projected(q) >= projected(target));
}

// Only defend a still-useful, attainable priority. A better substitute can win.
export function displacedTarget(plan: RecruitmentPlan, team: Team, squad: Player[], p: Player,
  players: Players, available: Set<string>, funds: number) {
  const finalPlace = team.squad.length + 1 >= team.maxSquadSize;
  const finalOverseas = p.nationality === "Overseas" && team.overseasPlayersCurrent + 1 >= team.overseasPlayersMax;
  const focus = plan.allOut ?? (plan.commitment === "Aggressive" ? plan.needs[0]?.options[0] : plan.specialistTarget);
  if (!focus || focus === p.id || !available.has(focus)) return;
  const target = players[focus];
  if (!target || !canTeamAffordBid(team,target.basePrice,players,"planned",target)) return;
  const hardSlot = finalPlace || (finalOverseas && target.nationality === "Overseas");
  // A squad can have registration slots left but only one place left in the
  // side for an overseas starter. Avoid blocking that place with a fallback.
  const sameXI = plan.allOut && squad.length >= 15 && target.nationality === "Overseas"
    && (p.nationality === "Overseas" || p.role === target.role) && currentSkill(p) >= currentSkill(target) - 4;
  if (!hardSlot && !sameXI) return;
  const valuation = plan.limit ?? plan.assessments?.[focus]?.bid ?? 0;
  const estimate = plan.finance?.estimates[focus] ?? target.basePrice;
  if (Math.min(funds,valuation) < Math.max(target.basePrice,estimate*.55)) return;
  if (!priorityStillUseful(plan,squad,target)) return;
  const rank = (q:Player) => {
    const r = plan.assessments?.[q.id];
    const fit = plan.needs.some(n=>quality(q,n.role)>coverage(squad,n.role,n.first));
    const potential = Math.max(0,(r?.projection ?? currentSkill(q))-currentSkill(q));
    return currentSkill(q) + potential*.45 + (r?.opinion??0)*.6 + (r?.sentiment??0) + (fit ? 2 : 0);
  };
  const advantage = rank(target) - rank(p);
  if (advantage < -1 || (advantage < 1 && p.basePrice <= estimate*.3 && p.role===target.role)) return;
  if (!hardSlot) {
    if (projectedRole(squad,target) && !projectedRole([...squad,p],target)) return focus;
    return;
  }
  if (squad.length >= 15 && !specialistPath(squad, target, plan.assessments?.[focus]?.projection ?? currentSkill(target))
      && projectedRole(squad,p)) return;
  return focus;
}

// Rebuild from the settled roster and contracts at each lot. No mutable
// financial ledger or new scouting draws are needed after a reload.
export function liveOffer(boards: Boards, team: Team, p: Player, players: Players,
  sold: string[], remaining: string[], unavailable: Set<string>, value: number, accelerated: boolean) {
  const plan = boards[team.id], f = plan.finance;
  if (!f || !readyForAuction(p)) return value;
  const squad = team.squad.map(id=>players[id]).filter(Boolean);
  const reserve = Math.max(0,team.minSquadSize-squad.length-1)*50;
  const funds = Math.max(0,team.remainingPurse-reserve);
  const report = plan.assessments?.[p.id];
  const pool = remaining.map(id=>players[id]).filter(q=>q && !q.currentTeamId && q.id!==p.id &&
    (accelerated || !unavailable.has(q.id)) && q.basePrice<=funds && canTeamBidOnPlayer(team,q,players).canBid);
  const available = new Set(pool.map(q=>q.id));
  const focus = plan.allOut ?? (plan.commitment==="Aggressive" ? plan.needs[0]?.options[0] : undefined);
  const open = plan.needs.filter(n=>coverage(squad,n.role,n.first)<n.desired);
  const activeFocus = focus && (focus===p.id || available.has(focus)) &&
    (focus===plan.specialistTarget ? specialistPath(squad,players[focus],plan.assessments![focus].projection) :
      plan.prospects.some(x=>x.id===focus) || open.includes(plan.needs[0]));
  if (activeFocus && focus===p.id && plan.commitment==="Unrestricted") return funds;
  const ability = currentSkill(p);
  const rivals = Object.entries(boards).filter(([id,b])=>id!==team.id && b.finance);
  const balances = new Map(rivals.map(([id,b])=>[id,{cash:b.purse,slots:b.finance!.maximum-(b.openingSquad?.length??0),
    overseas:b.finance!.overseas,required:b.finance!.minimum-(b.openingSquad?.length??0),won:new Set<string>()}]));
  for (const id of sold) {
    const q=players[id], balance=balances.get(q?.currentTeamId??"");
    if (!balance || balance.won.has(id)) continue;
    balance.cash-=q.iplHistory.at(-1)?.price??0;
    balance.slots--; balance.required--; balance.won.add(id);
    if (q.nationality==="Overseas") balance.overseas--;
  }
  let demand=0, cash=0, slots=0;
  for (const [id,b] of rivals) {
    const rival=balances.get(id)!;
    const free=Math.max(0,rival.cash-50*Math.max(0,rival.required-1));
    if (!rival.slots || free<p.basePrice || (p.nationality==="Overseas" && rival.overseas<=0)) continue;
    cash+=free; slots+=rival.slots;
    if (b.needs.some(n=>n.options.includes(p.id) && !n.options.some(q=>rival.won.has(q))) || b.allOut===p.id)
      demand+=free/(free+replacementEstimate(p,f.scale));
  }
  const peers=pool.filter(q=>q.role===p.role && currentSkill(q)>=ability-2 &&
    (p.nationality==="Overseas" || q.nationality==="Indian"));
  const scarcity=1/Math.sqrt(1+peers.length);
  const pressure=Math.tanh(cash/(Math.max(1,slots)*450*f.scale))*Math.tanh((1+demand)*scarcity);
  const matches=open.filter(n=>quality(p,n.role)>coverage(squad,n.role,n.first));
  const primary=matches.some(n=>n.options.find(id=>id===p.id || available.has(id))===p.id);
  const missed=matches.filter(n=>n.options[0]!==p.id && !available.has(n.options[0])).length;
  const prospect=plan.prospects.some(x=>x.id===p.id);
  const target=!!activeFocus && focus===p.id;
  const strength=clamp((ability-71)/12);
  const upside=clamp(((report?.projection??ability)-ability)/7);
  const stretch=clamp(.5+((report?.sentiment??0)+(report?.opinion??0)*.5)*.12);
  const covered=squad.filter(q=>q.role===p.role && currentSkill(q)>=ability-2).length;
  const tier=target ? plan.commitment : primary || prospect || plan.specialistTarget===p.id ? "Priority" :
    matches.length || !covered ? "Interested" : "Opportunistic";
  const priority=tier!=="Interested" && tier!=="Opportunistic";
  const merit=clamp(strength*.65+upside*.18+Number(priority)*.3+Number(matches.length>0)*.15);
  // Optional cover competes with the option of leaving a place vacant.
  if (!priority && !matches.length && covered && squad.length>=team.minSquadSize) {
    const appetite=merit+stretch*.35+.12/covered-(squad.length-f.preferredSize+1)*.11;
    if (appetite<.34 && !accelerated) return 0;
    value*=clamp(appetite)**2;
  }
  if (!priority && !matches.length && ability<76 && !prospect) {
    const interest=stretch+upside*.3+scarcity*.2;
    if (interest<.7 && value>=p.basePrice) value=p.basePrice;
  }
  // A preferred option still to come has an opportunity cost. Savings and
  // failed objectives flow automatically to the surviving priorities.
  const pending=new Set(open.flatMap(n=>{
    const next=n.options.find(id=>available.has(id) || id===p.id);
    return next && next!==p.id ? [next] : [];
  }));
  const nextProspect = plan.prospects.find(x=>available.has(x.id));
  if (!prospect && nextProspect && !plan.prospects.some(x=>team.squad.includes(x.id))) pending.add(nextProspect.id);
  const futureCost=Array.from(pending).reduce((sum,id)=>{
    const forecast=f.estimates[id]??replacementEstimate(players[id],f.scale);
    return sum+.5*(forecast+(f.budget[id]??forecast));
  },0);
  const room=funds/(funds+futureCost+1);
  const depthCost=Math.max(0,f.preferredSize-squad.length-1-pending.size)*50;
  const surplus=Math.max(0,funds-futureCost-Math.max(0,depthCost-reserve));
  const urgency=scarcity*(1+clamp(missed)+Number(accelerated)*.4);
  const risk=(team.dna.commitmentToTargets??50)/100;
  const opportunity=priority || matches.length>0 || (value>0 && covered===0);
  if (opportunity && merit>0 && (value>0 || (matches.length && p.nationality==="Indian"))) {
    const starter=projectedRole(squad,p);
    const pathway=starter ? 1 : prospect && specialistPath(squad,p,report?.projection??ability) ? .6 : .12;
    const readiness=p.nationality==="Indian" ? 1 : 1/(1+Math.exp((77-ability)*.95));
    const fit=pathway*readiness;
    const replacement=1-(p.nationality==="Indian" && p.role==="Pace Bowler" ? paceDiscount(p)*.75 : 0);
    const intent=tier==="All-out" ? 1.25 : tier==="Aggressive" ? 1.12 : tier==="Priority" ? 1 : .77;
    const conviction=merit**2*fit*replacement*(.4+.6*stretch)*(.65+.65*risk)*intent;
    const allocation=(funds*room+.35*surplus)*conviction/Math.sqrt(1+Math.max(0,team.minSquadSize-squad.length-1))*(.42+pressure*.52+urgency*.38);
    const premium=value*conviction*(pressure*.55+urgency*.24+room*.22);
    value=Math.max(value*(.5+.5*pathway)+premium,allocation);
  }
  // A near-empty mega squad still has many useful places to buy. As cash
  // approaches the cost of filling them, favour cheaper alternatives. The
  // pressure fades for priority signings and when the pool runs out.
  const vacancies=Math.max(0,f.preferredSize-squad.length-1);
  const usefulDepth=Math.min(vacancies,pool.length);
  const cost=usefulDepth*50;
  const competition=cost/(cost+funds+1);
  const buildPressure=clamp((team.minSquadSize-squad.length)/8);
  const share=team.remainingPurse/(1+usefulDepth);
  const premiumCost=Math.max(0,value-share*(1+merit*2));
  value-=premiumCost*buildPressure*(.8-.35*Number(priority));
  value-=Math.max(0,value-p.basePrice)*competition*(target ? .18 : .85);
  if (activeFocus && !target) {
    // Protect the final place as well as the money required for the target.
    if (team.squad.length+1===team.maxSquadSize && plan.commitment==="Unrestricted") return 0;
    const hold=Math.min(funds,plan.limit??0);
    value=Math.min(value,funds-hold*(plan.commitment==="Unrestricted"?1:1-.3*merit*stretch));
  }
  return Math.min(funds,Math.max(0,Math.round(value)));
}

function projectedXI(squad: Player[]) {
  // The selectors need a full side. Show retained starters for incomplete mega squads.
  const choices = squad.length >= 11 ? buildAiMatchLineups(squad) : undefined;
  const ids = choices?.battingFirst.startingXI ?? squad.map(p=>p.id);
  const rotation = choices ? Array.from(new Set([choices.battingFirst,choices.bowlingFirst]
    .flatMap(side=>[...side.startingXI,...(side.impactPlayerId?[side.impactPlayerId]:[])]))) : ids;
  const xi = squad.filter(p=>ids.includes(p.id));
  const strength = xi.reduce((sum,p)=>sum+Math.max(p.currentBatting,p.currentBowling),0)/11;
  return {ids,strength,rotation};
}

export function reviewPlan(plan: RecruitmentPlan, team: Team, players: Players, sales: AuctionState["saleHistory"]) {
  const buys = sales.filter(s=>s.teamId===team.id);
  const owned = new Set(team.squad);
  const squad = team.squad.map(id=>players[id]).filter(Boolean);
  const rows = plan.needs.map(n => {
    const after = coverage(squad,n.role,n.first);
    const gain = clamp((after-n.before)/Math.max(1,n.desired-n.before));
    return {...n,after,gain};
  });
  const weight = rows.reduce((sum,n)=>sum+Math.max(1,n.budget),0);
  const progress = weight ? rows.reduce((sum,n)=>sum+n.gain*Math.max(1,n.budget),0)/weight : 1;
  const targets = plan.userTargets ? Object.keys(plan.userTargets) : rows.map(n=>n.options[0]);
  const hits = targets.filter(id=>owned.has(id)).length;
  const completion = clamp(squad.length/team.minSquadSize);
  const opening = (plan.openingSquad ?? team.squad.filter(id=>!buys.some(b=>b.playerId===id)))
    .map(id=>players[id]).filter(Boolean);
  const beforeXI = projectedXI(opening);
  const afterXI = projectedXI(squad);
  const gain = afterXI.strength-beforeXI.strength;
  const readiness = rows.length ? rows.reduce((sum,n)=>sum+clamp(n.after/n.desired),0)/rows.length : 0.8;
  const impact = opening.length < 11 ? clamp(afterXI.strength/82) : clamp(0.62 + gain/3);
  const acquired = buys.flatMap(b=>players[b.playerId] ? [players[b.playerId]] : []);
  const prospects = acquired.filter(p=>p.age<=23).sort((a,b)=>
    Math.max(b.potentialBatting,b.potentialBowling)-Math.max(a.potentialBatting,a.potentialBowling));
  const future = prospects.length ? clamp((Math.max(prospects[0].potentialBatting,prospects[0].potentialBowling)-70)/20)
    : plan.prospects.length ? 0.35 : 0.75;
  // Compare like-for-like sales. Use a neutral score when there are too few peers.
  const prices = buys.flatMap(b=>{
    const player = players[b.playerId];
    if (!player) return [];
    const rating = Math.max(player.currentBatting,player.currentBowling);
    const peers = sales.filter(s=>{
      const other = players[s.playerId];
      return other && other.id !== player.id && other.role === player.role &&
        other.nationality === player.nationality &&
        Math.abs(Math.max(other.currentBatting,other.currentBowling)-rating)<=3;
    }).map(s=>s.price).sort((a,b)=>a-b);
    const benchmark = peers.length >= 3 ? peers[Math.floor(peers.length/2)] : null;
    return [{...b,benchmark,delta:benchmark === null ? 0 : benchmark-b.price}];
  }).sort((a,b)=>b.delta-a.delta);
  const spend = prices.reduce((sum,b)=>sum+b.price,0);
  const value = clamp(0.75 + prices.reduce((sum,b)=>sum+b.delta,0)/Math.max(spend,1)*0.45);
  const balance = (completion + clamp(squad.filter(isFullTimeKeeper).length/2) +
    clamp(squad.filter(p=>p.currentBowling>=70).length/7) + clamp(squad.filter(p=>p.currentBatting>=70).length/8))/4;
  const execution = targets.length ? 0.55*hits/targets.length+0.45*progress : rows.length ? progress : 0.75;
  const components = {
    "Starting XI":30*impact, "Role goals":20*(0.6*progress+0.4*readiness), "Value":20*value,
    "Balance":15*balance, "Potential":10*future, "Execution":5*execution
  };
  const score = Math.round(Object.values(components).reduce((sum,x)=>sum+x,0));
  const valid = completion === 1 && team.remainingPurse >= 0 && squad.length <= team.maxSquadSize && team.overseasPlayersCurrent <= team.overseasPlayersMax;
  const grade = !valid ? "F" : ["A+","A","A-","B+","B","B-","C+","C","C-","D","F"][
    [95,90,85,80,75,70,65,60,55,45,0].findIndex(floor=>score>=floor)];
  const finance = plan.finance;
  const planned = finance ? plan.purse-finance.flexible : undefined;
  const savings = buys.reduce((sum,b)=>sum+Math.max(0,(finance?.budget[b.playerId]??0)-b.price),0);
  const missed = rows.filter(n=>!owned.has(n.options[0]));
  const alternatives = new Set(missed.flatMap(n=>n.options.slice(1).filter(id=>owned.has(id)))).size;
  const unresolved = rows.filter(n=>n.after<n.desired).map(n=>n.role);
  const financialReview = {planned,savings,remaining:plan.purse-spend,missed:new Set(missed.map(n=>n.options[0])).size,alternatives,unresolved};
  return {financialReview,rows,buys,grade,score,hits,targets,valid,components,beforeXI,afterXI,prices,bestProspect:prospects[0]};
}
