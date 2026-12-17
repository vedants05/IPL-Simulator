import { buildAiMatchLineups } from "./aiLineupSelector";
import type { AuctionState, Player, Team } from "../types";
import type { CareerStaffState } from "./staffContracts";
import { getRawAuctionRating, isFullTimeKeeper, isPlayerAuctionEligible } from "./auctionMarket";
import { canTeamBidOnPlayer, canTeamAffordBid } from "./auctionRules";

type Players = Record<string, Player>;
// Raw playing ability matters here. A high percentile in a weak pool
// or a high future ceiling cannot make an overseas player ready for the XI.
function currentSkill(p: Player) {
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
function projectedRole(squad: Player[], p: Player) {
  if (squad.length < 15) return true;
  const choices = buildAiMatchLineups([...squad,p]);
  return [choices.battingFirst,choices.bowlingFirst].some(x =>
    x.validationIssues?.length || x.startingXI.includes(p.id) || x.impactPlayerId === p.id);
}

function specialistPath(squad: Player[], p: Player, projection: number) {
  const skill = specialty(p);
  const slots = p.role==="Pace Bowler" ? 3 : 1;
  const next = Math.min(currentSkill(p)+3,projection);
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
function quality(p: Player, role: Role) {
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

type Need = { role: Role; first: boolean; before: number; desired: number; options: string[]; budget: number };
export type RecruitmentPlan = {
  scouting?: { ability: number; potential: number };
  roleDemand?: Record<string,number>;
  strategy?: "Balanced" | "Youth" | "Specialists" | "Marquee" | "Depth";
  assessments?: Record<string, { sentiment: number; opinion: number; projection: number; specialty?: string; alternatives: number; bid?: number }>;
  specialistTarget?: string;
  purse: number;
  needs: Need[];
  prospects: { id: string; ceiling: number; limit: number }[];
  allOut?: string;
  commitment?: "Aggressive" | "All-out" | "Unrestricted";
  limit?: number;
  openingSquad?: string[];
  veteranConfidence?: number;
  reserve: number;
  userTargets?: Record<string, number>;
};
export type Boards = Record<string, RecruitmentPlan>;

function specialty(p: Player) {
  if (p.role === "Pace Bowler") {
    if (p.paceSpeedBand === "express" || p.paceSpeedBand === "fast") return "High pace";
    if ((p.deathBowling ?? 0) >= 65) return "Death bowling";
    if ((p.powerplayBowling ?? 0) >= 65) return "New ball";
  }
  if (p.role === "Spin Bowler" && (p.middleOversBowling ?? 0) >= 65) return "Middle overs spin";
  if (p.role === "All-Rounder" && Math.min(p.currentBatting,p.currentBowling)>=73) return "Two-way starter";
  if (p.isFinisher && (p.battingAggression ?? 0)>=80) return "Power finishing";
  if (isFullTimeKeeper(p) && p.currentBatting>=80) return "Keeper batting";
}

// One market draw per player, then one independent evaluation per club.
function assessMarket(pool: Player[], teams: Record<string,Team>, players: Players, boards: Boards, mini: boolean) {
  // One shared demand signal per role, based on genuine gaps and the quality of supply.
  const roleDemand: Record<string,number> = {};
  for (const role of Array.from(new Set(pool.map(p=>p.role)))) {
    const supply = pool.filter(p=>p.role===role && currentSkill(p)>=77).length;
    const demand = Object.values(boards).filter(b=>b.needs.some(n=>n.options.some(id=>players[id].role===role))).length;
    roleDemand[role] = Math.round(100*(.13*Math.tanh((demand-supply*.5)/(4+supply*.3)) + (Math.random()-.5)*.12))/100 || 0;
  }
  const market = pool.map(p=>{
    const now = currentSkill(p);
    const upside = Math.max(0,(p.currentBowling > p.currentBatting ? p.potentialBowling : p.potentialBatting)-now);
    const growth = Math.min(7,upside*.65)*clamp((29-p.age)/4);
    const roll = Math.random();
    const sentiment = roll<.15 ? -2 : roll<.3 ? -1 : roll<.7 ? 0 : roll<.9 ? 1 :
      2 + .65*Math.log(.1/Math.max(Number.EPSILON,1-roll));
    return {p,now,growth,sentiment,skill:specialty(p)};
  });
  for (const team of Object.values(teams)) {
    const plan = boards[team.id];
    plan.roleDemand = roleDemand;
    const squad = team.squad.map(id=>players[id]).filter(Boolean);
    const roll = Math.random();
    const youth = (team.dna.prefYoungsters ?? 50)/100;
    const strategy = plan.strategy = roll<.1 ? "Depth" : roll<.18+.16*youth ? "Youth" :
      roll<.42 ? "Specialists" : roll<.65 && squad.length>=16 ? "Marquee" : "Balanced";
    const reports: NonNullable<RecruitmentPlan["assessments"]> = plan.assessments = {};
    const funds = Math.max(0,plan.purse-plan.reserve);
    const candidates = [];
    for (const {p,now,growth,sentiment,skill} of market) {
      const accuracy = (growth>=3 ? plan.scouting?.potential : plan.scouting?.ability) ?? 12;
      const opinion = Math.round((Math.random()*2-1)*(growth>=3 ? 5 : 2)*(1+(12-accuracy)*.035)) || 0;
      const projection = Math.min(99,Math.round(now+growth+opinion*.6));
      const alternatives = skill ? market.filter(x=>x.p!==p && x.skill===skill && x.now>=now-2 && x.p.basePrice<=funds).length : 0;
      reports[p.id] = {sentiment,opinion,projection,specialty:skill,alternatives};
      if (!skill || funds<p.basePrice ||
          !canTeamBidOnPlayer(team,p,players).canBid || !canTeamAffordBid(team,p.basePrice,players,"accelerated-5-plus-5",p)) continue;
      const fit = plan.needs.some(n=>quality(p,n.role)>n.before);
      // Coaches who identify a credible route to improvement need not make an
      // optimistic scouting error to pursue a younger specialist.
      const development = growth * (.12 + youth*.18) * clamp((now-75)/5);
      const score = opinion + sentiment*2 + 3/(1+alternatives) + (projection-now-5)*.6 + development +
        Math.max(0,now-80)*.25 - Math.max(0,78-now)*2 - Math.max(0,82-projection) -
        Math.max(0,p.age-31)*.4 + roleDemand[p.role]*4 +
        (fit ? 1 : 0) + (p.paceSpeedBand==="express" ? .6 : 0) +
        (strategy==="Youth" || strategy==="Specialists" ? 1 : strategy==="Depth" ? -2 : 0);
      if (score>=2 && specialistPath(squad,p,projection)) candidates.push({p,score});
    }
    const best = candidates.sort((a,b)=>b.score-a.score)[0];
    if (!best) continue;
    const {p,score} = best;
    const stretch = mini && squad.length>=11 && score >= (plan.allOut ? 9 : strategy==="Marquee" ? 6 : 7);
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

export function buildBoards(teams: Record<string, Team>, players: Players, ids: string[], mini: boolean, staff?: CareerStaffState): Boards {
  const pool = ids.map(id => players[id]).filter(p => p && !p.currentTeamId && readyForAuction(p) && isPlayerAuctionEligible(p));
  const boards: Boards = {};
  for (const team of Object.values(teams)) {
    const coaches = Object.values(staff?.contracts ?? {}).filter(c=>c.teamId===team.id && c.status==="contracted");
    const judgement = (key: "judging_ability"|"judging_potential") => {
      const ratings = coaches.map(c=>Number(c.coachingAttributes?.[key])).filter(r=>r>0 && r<=20);
      return ratings.length ? Math.round(ratings.reduce((a,b)=>a+b,0)/ratings.length) : 12;
    };
    const scouting = {ability:judgement("judging_ability"),potential:judgement("judging_potential")};
    const squad = team.squad.map(id => players[id]).filter(Boolean);
    const purse = team.remainingPurse;
    const reserve = Math.max(0, team.minSquadSize - squad.length - 1) * 50;
    const available = pool.filter(p => canTeamBidOnPlayer(team,p,players).canBid &&
      p.basePrice <= purse - reserve && canTeamAffordBid(team,p.basePrice,players,"accelerated-5-plus-5",p));
    const interest = (team.dna.commitmentToTargets ?? 50) / 100;
    const youth = (team.dna.prefYoungsters ?? 50) / 100;
    // Keep a club's assessment consistent across overlapping roles.
    const opinions = new Map(available.map(p=>[p.id, 3+(Math.random()-.5)*6*(1+(12-scouting.ability)*.05)]));
    const priorities = roles.flatMap(role => {
      const before = coverage(squad,role);
      const ranked = available.map(p => {
        const q = quality(p,role);
        const preference = (p.nationality === "Indian" ? 1.5 : 0) + (p.age <= 23 ? youth * 2 : 0);
        return {p,q,score:q + preference + opinions.get(p.id)!};
      }).filter(x => x.q > before && x.q >= 68).sort((a,b) => b.score-a.score);
      if (!ranked.length) return [];
      const best = Math.max(...ranked.map(x => x.q));
      // Aim at a credible fallback when supply is deep, never above the best available.
      const first = !coverage(squad,role,true);
      const achievable = coverage([...squad,ranked[0].p],role,first);
      const desired = Math.min(achievable, Math.max(best-3,ranked[Math.min(2,ranked.length-1)].q));
      if (desired <= before) return [];
      const gap = desired - Math.max(65,before);
      const fit = (role.endsWith("rounder") ? team.dna.alrValue : ["Spin","Death","New ball"].includes(role) ? team.dna.bowlValue : team.dna.batValue) ?? 50;
      const weight = Math.max(1,gap) * (0.7 + fit/160) * (0.55 + Math.random()*0.9);
      const depth = Math.ceil(Math.sqrt(ranked.length)+Math.max(0,gap)/5);
      return [{role,first,before,desired,weight,options:ranked.slice(0,depth).map(x=>x.p.id),budget:0}];
    }).sort((a,b) => b.weight-a.weight);
    const seen = new Set<string>();
    const needs = priorities.filter(n => {
      if (seen.has(n.options[0])) return false;
      seen.add(n.options[0]);
      return true;
    }).slice(0,Math.max(0,team.maxSquadSize-squad.length));
    const lead = needs[0];
    const disposable = Math.max(0,purse-reserve);
    // A lone marginal upgrade is not automatically a franchise-defining signing.
    // A full purse can still be committed, but the opportunity cost matters.
    const main = lead && players[lead.options[0]];
    const qualityGain = main ? quality(main,lead.role) - Math.max(65,lead.before) : 0;
    const conviction = (needs.length === 1 ? 0.68 : 0.18 + interest*0.42)
      * (qualityGain >= 4 ? 1 : 0.62)
      * (main ? Math.exp(-Math.max(0,main.age-31)*.13) : 1)
      * (main?.role==="Pace Bowler" && main.nationality==="Indian" ? 1-.45*paceDiscount(main) : 1)
      * (main?.nationality==="Overseas" ? clamp((currentSkill(main)-72)/7)**2 : 1);
    const mainTarget = mini && main && squad.length >= 11 && quality(main,lead.role) >= 79 &&
      qualityGain >= 2 && projectedRole(squad, main) && Math.random() < conviction ? main.id : undefined;
    // Scarcity, remaining gaps and the cost of passing on other positions
    // determine a single stretch decision. Never reroll during a bidding war.
    const alternatives = lead?.options.slice(1).filter(id =>
      quality(players[id],lead.role) >= quality(main,lead.role)-2).length ?? 0;
    const otherGaps = needs.slice(1).filter(n=>n.desired-n.before >= 4).length;
    const convictionRoll = mainTarget ? Math.random() : 1;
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
      const now = Math.max(p.currentBatting,p.currentBowling);
      const potential = Math.max(p.potentialBatting,p.potentialBowling);
      const runway = Math.exp(-Math.max(0,p.age-23)*.6)*clamp((potential-now)/5);
      const readiness = p.nationality==="Indian" ? 1 : clamp((currentSkill(p)-73)/7)**2;
      if (runway*readiness===0) return [];
      const ceiling = Math.min(99,Math.round(potential + (Math.random()+Math.random()-1)*9*(1+(12-scouting.potential)*.05)));
      if (ceiling < 85 || Math.random() > (.22+youth*.65)*runway*readiness) return [];
      const pathway = needs.some(n => quality(p,n.role) >= Math.max(68,n.before-6));
      const standout = !(p.role==="All-Rounder" && Math.min(p.currentBatting,p.currentBowling)<65) && p.age <= 21 && ceiling >= 91 && now >= 72 && p.nationality === "Indian"
        && Math.random() < (pathway ? 0.65 : 0.32) + 0.2*youth;
      const share = (standout ? 1 : .68) / (1+.08*needs.length+.24*Math.max(0,team.minSquadSize-squad.length));
      const limit = Math.round(Math.min(disposable*share,
        (standout ? 1.65 : 1) *
        (120 + (ceiling-84)**2 * (ceiling >= 92 ? 19 : 13)) * (0.55+youth) * (pathway ? 1.25 : 0.8) *
        (p.nationality === "Indian" ? 1 : 0.25) * clamp((now-64)/10)*runway*readiness));
      return limit >= p.basePrice ? [{id:p.id,ceiling,limit}] : [];
    }).sort((a,b)=>b.limit-a.limit).slice(0,Math.ceil((team.maxSquadSize-squad.length)*(.25+.5*youth)));
    const future = prospects[0];
    const cornerstone = !mainTarget && mini && future && future.ceiling >= 92 &&
      future.limit >= disposable*0.7 && players[future.id].nationality==="Indian" && players[future.id].age <= 21 && youth >= 0.5 && Math.random() < 0.33;
    boards[team.id] = {purse,needs,prospects,reserve,scouting,openingSquad:[...team.squad],
      allOut: cornerstone ? future.id : allOut, commitment: cornerstone ? "All-out" : commitment,
      limit: cornerstone ? future.limit : limit};
  }
  // Clubs differ in how confident they are that an older, occasional
  // bowler can keep filling two roles. Lock the assessment for the auction.
  for (const team of Object.values(teams)) {
    boards[team.id].veteranConfidence = Math.random()*0.8 + (team.dna.experienceFocus ?? 50)/500;
  }
  assessMarket(pool,teams,players,boards,mini);
  return boards;
}

export function recruitmentValue(plan: RecruitmentPlan, team: Team, p: Player, players: Players,
  unavailable: Set<string>, normal: number, progress = 0) {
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
    const budget = Math.min(n.budget,team.remainingPurse, (300 + merit**2 * 1500)*(0.64 + 0.5*upgrade));
    const room = Math.max(0,team.remainingPurse-plan.reserve-n.budget);
    const stretch = room*clamp(pressure)*.12*upgrade;
    value = Math.max(value,Math.round((budget+stretch)*merit*(primary ? urgency : .48)));
  }
  const prospect = plan.prospects.find(x => x.id === p.id);
  if (prospect && !plan.prospects.some(x=>team.squad.includes(x.id))) value = Math.max(value,prospect.limit);
  if (!pursuing && !prospect && !plan.prospects.some(x=>team.squad.includes(x.id))) {
    const next = plan.prospects.find(x=>active(x.id));
    if (next && p.basePrice < 150 && !plan.needs.some(n=>n.options[0] === p.id)) {
      value = Math.min(value,Math.max(0,team.remainingPurse-Math.min(next.limit,plan.purse*0.25)));
    }
  }
  if (pursuing) {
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
  return Math.min(team.remainingPurse, adjusted, confidence > 1 ? Math.max(value, Math.round(plan.purse*0.55)) : value);
}

function projectedXI(squad: Player[]) {
  // The selectors need a full side. Show retained starters for incomplete mega squads.
  const ids = squad.length >= 11 ? buildAiMatchLineups(squad).battingFirst.startingXI : squad.map(p=>p.id);
  const xi = squad.filter(p=>ids.includes(p.id));
  const strength = xi.reduce((sum,p)=>sum+Math.max(p.currentBatting,p.currentBowling),0)/11;
  return {ids,strength};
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
  return {rows,buys,grade,score,hits,targets,valid,components,beforeXI,afterXI,prices,bestProspect:prospects[0]};
}
