import type { Player } from "../types";
import { physicalAge, projectSkill } from "./abilityAging";
import { getAuctionRoleGroup, getRawAuctionRating, getRawAuctionPotential } from "./auctionMarket";
import { worldRules } from "./worldRules";

export const curve = (x:number) => 1/(1+Math.exp(-x));
const unit = (v:number) => Math.min(1,Math.max(0,v));
export type Rank = { world:number; role:number; domesticity:number; pool:number; potential:number; quality:number; ceiling:number };
type Sample = {p:Player; weight:number; ability:number; potential:number; role:string};

function percentile(sample:Sample[], value:number, key:"ability"|"potential", prior=.5, mass=0) {
  let sum=prior*mass, total=mass;
  for (const q of sample) {
    total+=q.weight;
    sum+=q.weight*curve((value-q[key])/1.25);
  }
  return total ? Math.round(10000*sum/total)/10000 : prior;
}

// Snapshot once per auction. Retained players anchor professional standards.
// New entrants gain full influence through appearances or selection.
export function benchmarkMarket(players:Player[], pool:Player[]) {
  const ids=new Set(pool.map(p=>p.id));
  const sample:Sample[]=players.filter(p=>!p.isIplRetired).map(p=>({
    p, role:getAuctionRoleGroup(p),ability:getRawAuctionRating(p),potential:getRawAuctionPotential(p),
    weight:p.careerState?.origin==="generated" && !p.isRetained
      ? unit(((p.iplStats?.matches??0)+(p.t20iStats?.matches??0))/12) : 1
  }));
  const ranks=new Map<string,Rank>();
  for (const p of players) {
    if (!ids.has(p.id) && !p.currentTeamId && !p.isRetained) continue;
    const value=getRawAuctionRating(p), pa=getRawAuctionPotential(p);
    const peers=sample.filter(q=>q.role===getAuctionRoleGroup(p));
    const world=percentile(sample,value,"ability");
    const role=percentile(peers,value,"ability",world,8);
    const domesticity=percentile(peers.filter(q=>q.p.nationality===p.nationality),value,"ability",role,10);
    const market=percentile(peers.filter(q=>ids.has(q.p.id)).map(q=>({...q,weight:1})),value,"ability",role,6);
    const potential=percentile(peers,pa,"potential",percentile(sample,pa,"potential"),8);
    // Reference units for the existing price curve, never match ratings.
    const quality=68+18*(.2*world+.45*role+.25*domesticity+.1*market);
    ranks.set(p.id,{world,role,domesticity,pool:market,potential,quality,ceiling:72+22*potential});
  }
  return ranks;
}

export function contractYears(season:number) {
  const {nextMegaAuctionSeason:first,megaAuctionEveryYears}=worldRules();
  const gap=Math.max(1,megaAuctionEveryYears);
  return season<first ? first-season : gap-((season-first)%gap);
}

export function forecastContribution(p:Player, projection:number, years:number, rank:number) {
  const rules=worldRules();
  const skill=p.currentBowling>p.currentBatting?"bowling":"batting";
  const current=getRawAuctionRating(p);
  const trend=p.careerState?.latestDevelopment?.[skill]?.abilityChange??0;
  const risk=unit((p.injuryProneness??50)/100)*rules.injuryFrequencyPercent/100;
  const availability=unit(1-.16*risk);
  const age=physicalAge(p,skill);
  let ownership=1, total=0, weight=0;
  const seasons=[];
  // Apply skill-specific changes to today's auction rating. This preserves
  // the all-rounder blend without treating bowling decline as batting decline.
  const dual=getAuctionRoleGroup(p)==="AR";
  const primary=skill==="bowling"?p.currentBowling:p.currentBatting;
  const secondary=skill==="bowling"?p.currentBatting:p.currentBowling;
  const secondWeight=dual ? (primary-secondary>=7 ? .2 : .4) : 0;
  const primaryPotential=skill==="bowling"?p.potentialBowling:p.potentialBatting;
  const primaryLimit=Math.min(primaryPotential, primary + Math.max(0,projection-current));
  for(let i=0;i<Math.min(10,years);i++){
    const main=projectSkill(p,skill,i,primaryLimit)-primary;
    const other=dual ? projectSkill(p,skill==="bowling"?"batting":"bowling",i)-secondary : 0;
    const ability=Math.min(99,Math.max(0,current+main*(1-secondWeight)+other*secondWeight));
    const contribution=ability*availability*ownership;
    seasons.push({ability,ownership,contribution});
    total+=contribution;
    weight+=ownership;
    ownership*=curve((39+rules.retirementAgeShift-age-i)/1.4)*(.6+.38*rank)*availability;
  }
  const retention=unit(rank**3*curve((36-age-years+rules.retirementAgeShift)/3)*rules.maxTotalRetentions/6);
  return {seasons,retention,availability,expected:total/Math.max(1,weight),
    runway:unit((weight-1+retention)/2),risk:curve((age-rules.retirementAgeShift-33)/1.9)*(.85-.15*Math.tanh(trend/2))};
}

export function similarity(p:Player,q:Player) {
  if (p.role!==q.role && getAuctionRoleGroup(p)!==getAuctionRoleGroup(q)) return 0;
  const bowling=p.role==="Pace Bowler" || p.role==="Spin Bowler" || p.role==="All-Rounder";
  const batting=p.role!=="Pace Bowler" && p.role!=="Spin Bowler";
  const diff=(a?:number,b?:number)=>Math.min(1,Math.abs((a??50)-(b??50))/12);
  let cost=p.nationality===q.nationality?0:.25;
  if(bowling) cost+=.23*Number(p.bowlingHand!==q.bowlingHand)+.18*Number(p.paceSpeedBand!==q.paceSpeedBand)
    +.45*Number(p.bowlingStyle!==q.bowlingStyle)+.3*diff(p.powerplayBowling,q.powerplayBowling)
    +.3*diff(p.deathBowling,q.deathBowling)+.15*diff(p.middleOversBowling,q.middleOversBowling);
  if(batting) cost+=.35*Number(!!p.isOpener!==!!q.isOpener)+.32*Number(!!p.isFinisher!==!!q.isFinisher)
    +.18*Number(p.battingStyle!==q.battingStyle)+.16*diff(p.battingAggression,q.battingAggression)
    +.2*diff(p.paceRating,q.paceRating)+.2*diff(p.spinRating,q.spinRating)
    +.25*Number(!!p.isWicketkeeper!==!!q.isWicketkeeper)+.18*Number(!!p.hasBattedAt3!==!!q.hasBattedAt3);
  return Math.exp(-cost);
}
