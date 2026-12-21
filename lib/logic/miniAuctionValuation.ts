import type { Player } from "../types";
import { buildAiMatchLineups } from "./aiLineupSelector";
import { curve, similarity } from "./auctionBenchmarks";
import { isFullTimeKeeper } from "./auctionMarket";
import { bowlingAllocation, coverage, currentSkill, developmentPath, projectedRotation, quality, type RecruitmentPlan } from "./auctionRecruitment";
import type { battingOptions, tacticalDemand } from "./miniAuctionDemand";

const clamp = (value: number) => Math.max(0, Math.min(1, value));

interface MiniOffer {
  p: Player;
  squad: Player[];
  pool: Player[];
  sold: string[];
  plan: RecruitmentPlan;
  batCase?: ReturnType<typeof battingOptions>;
  traitsInDemand: ReturnType<typeof tacticalDemand>;
  strategic?: NonNullable<RecruitmentPlan["opportunities"]>[number];
  potential: number;
  distinction: number;
  evidence: number;
  starter: boolean;
  starterNeed: boolean;
  shortOfCover: boolean;
  specialist: boolean;
  target: boolean;
  unrestricted: boolean;
  pathway: boolean;
  succession: number;
  impact: number;
  gap: number;
  alternatives: number;
  lost: number;
  otherNeeds: number;
  fair: number;
  strength: number;
  ageRisk: number;
  heat: number;
  risk: number;
  tastes: number;
  youth: number;
  backing: number;
  aggression: number;
  free: number;
}

function assess(input: MiniOffer) {
  const { p, plan, potential, distinction, ageRisk, backing, batCase, traitsInDemand, free } = input;
  const f = plan.finance!;
  const skill = currentSkill(p);
  const os = p.nationality === "Overseas";
  const report = plan.assessments?.[p.id];
  const rank = report?.market;
  const elite = curve(((rank?.role ?? .5) - .8) * 16);
  const proven = clamp(((p.reputation ?? 5) - 7) / 2) * curve(((p.iplStats?.matches ?? 0) - 20) / 10);
  const rare = clamp(distinction * (.45 + potential) + .35 * potential * Number(!os));
  // A starter who is near the top of this auction's alternatives can be
  // a premium purchase even when stronger players are all retained.
  const standing = curve(((rank?.pool ?? .5) - .64) * 12) * curve(((rank?.role ?? .5) - .54) * 12);
  const edge = Math.max(elite, potential, distinction, input.lost, Number(input.target));
  const scarceUpgrade = input.starter ? standing * Math.sqrt(input.impact) *
    (.15 + .85 * edge) * (1 - ageRisk) ** 2 : 0;
  const premiumCase = Math.max(rare, elite, proven, scarceUpgrade);
  // A settled side with one decision left can back it more strongly
  // than a club with the same cash and several jobs still to fill.
  // Use this only to size a valuation. The spendable amount is unchanged.
  const vacancies = Math.max(0, f.preferredSize - input.squad.length - 1);
  const concentration = 1 / (1 + .35 * vacancies + .65 * input.otherNeeds);
  const priority = input.starter
    ? Math.max(input.impact, Number(input.target), input.potential * clamp(input.strategic?.score ?? 0) * input.distinction)
    : 0;
  const room = free * (1 + 1.45 * concentration * priority);
  const capacity = clamp(room / (1800 * f.scale));
  const flexibility = 1 + .85 * Math.tanh(Math.max(0, room / (1800 * f.scale) - 1));
  const horizon = 1 - ageRisk * (1 - .78 * Math.max(elite, proven));
  const mobilize = clamp(room / (2500 * f.scale)) * (.4 + .6 * backing);
  // A team that relies on imported batters can change the whole XI
  // by fielding an Indian keeper or a middle-order successor instead.
  const switchValue = batCase ? batCase.dependence * batCase.compete *
    (.5 * potential + .35 * batCase.production + .4 * traitsInDemand.keeping + .2 * traitsInDemand.middle) *
    Number(!p.isOpener || !!p.hasBattedAt5) : 0;
  return {
    ...input, f, skill, os, report, rank, elite, proven, premiumCase, capacity,
    flexibility, horizon, mobilize, switchValue, scarceUpgrade, concentration
  };
}

type Valuation = ReturnType<typeof assess>;

function adjustReplacementPremium(willingness: number, context: Valuation) {
  const { p, squad, impact, backing, premiumCase, target, ageRisk, fair, f } = context;
  // A nominal starting place and cash per vacancy should not each
  // buy another premium for the same job. Value the replacement once.
  if (p.role !== "Pace Bowler" && squad.length >= 15) {
    const competition = clamp(.55 * impact + .45 * backing);
    const retention = clamp(.06 + .77 * premiumCase + .19 * competition + .18 * Number(target));
    const ageFactor = 1 - .78 * ageRisk * (1 - premiumCase);
    const anchor = (fair * (.5 + .4 * impact) + p.basePrice * .35) * ageFactor;
    const extra = Math.max(0, willingness - anchor);
    const riskRoom = (350 + 2100 * premiumCase + 650 * impact) * f.scale;
    willingness -= extra * (1 - retention * ageFactor / Math.sqrt(1 + extra / riskRoom));
  }
  return willingness;
}

function valueShortlist(willingness: number, context: Valuation) {
  const { p, squad, strategic, sold, skill, starter, report, potential, succession, os, pathway,
    backing, heat, risk, target, capacity, flexibility, horizon, strength, f, aggression } = context;
  if (strategic && squad.length >= 15 && willingness > 0) {
    // Compare an alternative playing combination or a successor against
    // the remaining flexible budget. Do not stack this with a starter bid.
    const duplicate = squad.some(q => sold.includes(q.id) && q.role === p.role &&
      currentSkill(q) >= skill - 1 && similarity(p, q) > .42);
    const route = starter ? 1 : developmentPath(squad, p, report?.projection ?? skill) ? .65 :
      (.36 + .46 * potential + .25 * succession) * (os && !pathway ? .74 : 1);
    const opportunity = clamp(strategic.score) * (.6 + .4 * backing) * (duplicate ? .36 : 1);
    const confidence = clamp(.54 + .25 * heat + .18 * risk + .2 * Number(target));
    const investment = opportunity ** 1.1 * route * confidence * (.28 + .72 * capacity) * flexibility * horizon *
      (900 + 1850 * potential + 1250 * strength + 750 * Number(!os)) * f.scale;
    willingness = Math.max(willingness, investment * aggression);
    // Compete for a shortlisted first-team upgrade without reserving its
    // budget or promoting it to all-out. Comparable options reduce urgency.
    if (starter && !target && context.impact > 0) {
      const fit = context.impact * opportunity * confidence * horizon;
      const stretch = fit / Math.sqrt(1 + context.alternatives);
      willingness += Math.min(willingness * .48, context.free * .18) * stretch;
    }
  }
  return willingness;
}

function valueBattingOptions(willingness: number, context: Valuation) {
  const { p, batCase, starter, strategic, potential, youth, strength, switchValue, heat, risk,
    tastes, capacity, flexibility, horizon, os, f, free, backing, aggression, impact, traitsInDemand,
    rank, proven, mobilize } = context;
  if (batCase && (starter || strategic || batCase.step > .35 || batCase.distinct > .2)) {
    const upside = curve(((rank?.potential ?? .5) - .65) * 12);
    const future = potential * (.65 + .35 * youth) * (.62 + .65 * upside);
    const appeal = batCase.distinct * (.6 + .4 * strength) + .25 * future + .18 * batCase.production + .6 * switchValue;
    const roleFit = clamp(.14 + .38 * batCase.step + .32 * Number(starter) + .22 * Number(!p.isOpener) + .15 * Number(!!strategic));
    const confidence = clamp(.44 + .22 * heat + .16 * risk + .16 * tastes);
    const investment = appeal * roleFit * confidence * (.32 + .68 * capacity) * flexibility * horizon ** 2 *
      (1050 + 1150 * future + 500 * Number(!os) + 740 * strength) * f.scale;
    const leverage = Math.max(switchValue, batCase.core * (1 + future)) * (.58 + .48 * upside);
    const freedSlot = starter ? free * leverage * confidence * (.52 + .4 * backing) * horizon ** 3 : 0;
    willingness = Math.max(willingness, investment * aggression, freedSlot * aggression);
  }
  // A club can plan to play an extra foreign bowler when it lands a
  // local keeper or an attacking batter. This value vanishes as soon as
  // the position is covered or the alternative no longer makes the XI.
  if (!os && starter && batCase && potential > 0) {
    const viability = Math.max(batCase.compete, batCase.step, impact);
    const option = potential * viability * Math.max(traitsInDemand.keeping * traitsInDemand.finish,
      batCase.core * Math.max(traitsInDemand.middle, batCase.production));
    const ceiling = curve(((rank?.potential ?? .5) - .69) * 14);
    const upgrade = option * (.4 + .6 * backing) * (.6 + .4 * capacity) * (.8 + .2 * batCase.dependence)
      * (.35 + .85 * ceiling);
    willingness = Math.max(willingness, (850 + 5500 * upgrade) * f.scale * aggression * clamp(4 * option));
  }
  if (os && batCase && p.role === "All-Rounder" && p.hasBattedAt5) {
    const floor = clamp((rank?.pool ?? .5) * 1.15) * (.4 + .6 * strength);
    const range = Math.max(traitsInDemand.dual, traitsInDemand.middle * Math.sqrt(batCase.production), proven);
    const tactical = range * (.55 + .45 * Number(!p.isOpener || !!p.isFinisher));
    const fit = (.32 + .38 * Number(starter) + .27 * Number(!!strategic) + .38 * batCase.distinct + .15 * backing);
    const versatility = Math.max(traitsInDemand.finish, batCase.production * traitsInDemand.middle);
    const alternative = (420 + 1230 * mobilize) * floor * tactical * fit * horizon * flexibility *
      (1 + 2.3 * versatility * (1 - proven)) * f.scale;
    willingness = Math.max(willingness, alternative * aggression);
  }
  return willingness;
}

function valueOverseasPace(willingness: number, context: Valuation) {
  const { p, starter, os, potential, rank, f, traitsInDemand, free, capacity, backing, strength,
    aggression, target, pool, plan, skill, squad, impact } = context;
  if (starter && os && p.role === "Pace Bowler") {
    // Price the ability to start now and develop together. An optimistic
    // projection alone cannot turn a reserve into a marquee purchase.
    const ready = curve(((rank?.role ?? .5) - .55) * 11);
    const upside = curve(((rank?.potential ?? .5) - .76) * 14);
    const runway = curve((27 - p.age) / 1.8);
    const development = ready * Math.sqrt(potential * Math.max(potential, upside * runway));
    const scope = 1 - curve((willingness / (f.scale * 100) - 20) / 4);
    const paceFit = Math.max(traitsInDemand.speed, traitsInDemand.death);
    const pressure = clamp(1.5 * paceFit * Math.sqrt(rank?.pool ?? .5));
    willingness += Math.min(free * .8, willingness * 2) * capacity * development * backing * scope * pressure;
    const projected = development * pressure * (.46 + .54 * backing) * (.48 + .52 * capacity);
    willingness = Math.max(willingness, projected * (1500 + 3150 * strength) * f.scale * aggression);
    // A stopgap need not consume the premium earmarked for a younger
    // seamer who can already make the same team.
    if (!target && willingness > 600 * f.scale) {
      const next = pool.filter(q => !plan.releases?.[q.id] && q.role === p.role && currentSkill(q) > skill &&
        (plan.assessments?.[q.id]?.market?.potential ?? 0) > (rank?.potential ?? 0))
        .sort((a, b) => currentSkill(b) - currentSkill(a))[0];
      if (next && projectedRotation([...squad, next]).has(next.id)) {
        const cost = clamp(.5 + .15 * (currentSkill(next) - skill)) * (1 - potential) ** 2 * (.95 - .6 * impact);
        willingness -= Math.max(0, willingness - 400 * f.scale) * cost;
      }
    }
  }
  return willingness;
}

function redirectMissedBudget(willingness: number, context: Valuation) {
  const { squad, free, target, starter, strategic, lost, impact, starterNeed, potential,
    distinction, backing, horizon, ageRisk, evidence, f, otherNeeds, succession } = context;
  if (squad.length >= 15 && free > 0 && !target && (starter || strategic)) {
    const needs = Math.max(impact, Number(starterNeed), clamp(strategic?.score ?? 0) * Math.max(potential, distinction));
    const fit = needs * (.45 + .55 * backing) * horizon * (1 - .9 * ageRisk) * evidence;
    const lastChance = lost * fit * clamp(free / (1400 * f.scale)) / (1 + .15 * otherNeeds);
    const exposure = starter ? 1 : .35 * clamp(potential + succession);
    const replacementValue = Math.min(willingness * 1.45, free * .6);
    willingness += exposure * lastChance * replacementValue;
  }
  return willingness;
}

function limitReservePremium(willingness: number, context: Valuation) {
  const { p, starter, squad, potential, distinction, os, f, report, skill, plan, batCase,
    traitsInDemand, strength, succession, mobilize, switchValue, pathway, shortOfCover } = context;
  if (!starter && squad.length >= 15) {
    const specialty = potential * distinction * (.65 + .35 * Number(!os));
    const path = potential > 0 && willingness > 400 * f.scale &&
      developmentPath(squad, p, report?.projection ?? skill, plan.yearsToMega === 1 ? 1 : 2);
    const lateBat = batCase && p.role === "All-Rounder" && p.hasBattedAt5
      ? Math.max(traitsInDemand.finish, batCase.production * traitsInDemand.middle) : 0;
    const variety = traitsInDemand.turn * curve(((p.middleOversBowling ?? 50) - 52) / 4) * potential;
    const flexible = batCase && !os ? batCase.core * potential * batCase.production : 0;
    const provenCover = (batCase?.production ?? 0) * traitsInDemand.middle * traitsInDemand.finish;
    const cover = (provenCover + .35 * traitsInDemand.speed * potential) * (.35 + .65 * context.backing);
    const exposure = (155 + 200 * potential + 155 * strength + 190 * succession +
      mobilize * (510 * specialty + 430 * switchValue + 260 * traitsInDemand.dual + 260 * Number(path) +
        480 * lateBat * Number(os) + 350 * (batCase?.core ?? 0) + 850 * flexible + 900 * variety * Number(!os)
        + 690 * cover * Number(os))) * f.scale;
    const premium = Math.max(0, willingness - exposure);
    const elasticity = .12 + .12 * Number(path) + .09 * Number(pathway);
    willingness -= premium * (1 - elasticity / (1 + premium / (500 * f.scale)));
    // A second skill adds little to an overseas reserve who cannot
    // actually cover either starter. A credible route or evidence of
    // a specialist job can still justify a strong bid.
    if (os && p.role === "All-Rounder") {
      const power = Number(!!p.isFinisher) * traitsInDemand.finish;
      const specialty = Math.max(power, traitsInDemand.proven, traitsInDemand.death);
      const route = clamp(.35 * potential + .5 * Number(path) + succession);
      const substitute = clamp(.25 + .85 * specialty + .48 * route + .25 * Number(shortOfCover));
      willingness -= Math.max(0, willingness - p.basePrice) * (1 - substitute);
    }
  }
  return willingness;
}

function adjustForAlternatives(willingness: number, context: Valuation) {
  const { p, batCase, ageRisk, potential, target, specialist, impact, elite, proven, evidence,
    starter, free, distinction, traitsInDemand, gap, f, backing, unrestricted, alternatives } = context;
  if (batCase && !p.isFinisher) {
    const oneRole = p.isOpener && !p.hasBattedAt5 && !isFullTimeKeeper(p);
    const replaceable = clamp(ageRisk * (1 + .4 * (1 - ageRisk)) +
      .88 * Number(oneRole) * potential * (1 - batCase.production));
    const protectedShare = (target || specialist) ? impact : 0;
    willingness -= Math.max(0, willingness - p.basePrice) * replaceable * (1 - Math.max(elite, proven, protectedShare));
  }
  willingness *= evidence;
  if (starter && free > 0) {
    // A second bidder can challenge for an immediate upgrade or a
    // scarce young starter if the other vacancies are already financed.
    const distinctive = potential * Math.max(distinction, traitsInDemand.keeping * traitsInDemand.finish);
    const fit = Math.max(impact * clamp(gap / 8), distinctive);
    const premium = clamp((willingness - p.basePrice) / (550 * f.scale));
    const discretion = clamp(free / (2200 * f.scale)) * (.5 + .5 * backing);
    const confidence = clamp(fit * evidence * (.45 + .55 * backing));
    // Compare the value of a genuine improvement with the option of
    // waiting. As the remaining jobs are covered, a club can commit a
    // larger share to a starter it would struggle to replace.
    const alternativesLeft = alternatives / (1 + alternatives);
    const scarcity = 1 - .58 * alternativesLeft;
    const priority = context.scarceUpgrade * (.52 + .48 * backing) * evidence * context.horizon;
    const fraction = clamp(.44 + .45 * context.concentration + .32 * context.lost + .2 * Number(target));
    const investment = Math.min(free * fraction, (1350 + 1750 * scarcity) * f.scale);
    willingness = Math.max(willingness, investment * priority * context.aggression);
    // When losing one of a small number of starters would strand most of
    // the budget, bid more decisively while the role is still open.
    const remaining = clamp((free - willingness) / Math.max(1, free));
    const urgency = Math.max(context.scarceUpgrade, distinctive, context.lost * Math.sqrt(impact));
    const leverage = Math.sqrt(remaining) * urgency * (.48 + .52 * backing);
    willingness += Math.min(free * .38, willingness * 1.15) * leverage * discretion;
    willingness += Math.min(free * .3, willingness * .65) * premium * discretion * confidence;
  }
  // Above a marquee valuation, counterbids consume money that could buy
  // a comparable starter and cover. Preserve genuine all-out exceptions.
  if (starter && !unrestricted) {
    const premium = Math.max(0, willingness - 1750 * f.scale);
    const replaceable = alternatives / (1 + alternatives);
    const room = (680 + 700 * backing + 560 * impact + 320 * Number(target)) * (1 - .45 * replaceable) * f.scale;
    willingness -= premium * (1 - 1 / Math.sqrt(1 + (premium / room) ** 2));
  }
  return willingness;
}

function valuePlayingRole(offer: number, context: Valuation) {
  const { p, squad, os, starter, impact, potential, rank, traitsInDemand, backing, capacity, batCase } = context;
  if (squad.length < 15 || offer <= 0) return offer;
  const premium = Math.max(0, offer - p.basePrice);
  if (!os && p.role === "Batsman") {
    // The impact score already compares both legal toss plans.
    const upside = potential * (rank?.potential ?? .5);
    const replaceable = (1 - impact) * (1 - upside) * (1 - .5 * traitsInDemand.proven);
    return offer - premium * replaceable * (starter ? .58 : .32);
  }
  if (!os) return offer;
  if (p.role === "All-Rounder" && p.currentBatting >= p.currentBowling) {
    const lineup = [...squad,p];
    const plans = buildAiMatchLineups(lineup);
    const workload = [plans.battingFirst, plans.bowlingFirst].reduce((sum, plan) => {
      const ids = new Set([...plan.startingXI, plan.impactPlayerId]);
      return sum + bowlingAllocation(lineup.filter(q=>ids.has(q.id)),0,p).workload / 2;
    },0);
    const battingCase = Math.max(traitsInDemand.proven, Number(!!p.isFinisher) * traitsInDemand.finish);
    const unused = traitsInDemand.dual * (1 - workload / 4) * (1 - battingCase);
    const middle = batCase && p.hasBattedAt5 ? batCase.production * traitsInDemand.middle : 0;
    const gap = curve((p.currentBatting - coverage(squad,"Middle order")) / 3);
    const specialist = middle * (.45 + .55 * gap) * (.5 + .5 * backing);
    return offer + premium * (2.6 * specialist * (1 - traitsInDemand.dual) - .64 * unused);
  }
  if (p.role === "Pace Bowler") {
    const fit = Math.max(...(["New ball","Death"] as const).map(role =>
      curve((quality(p,role) - coverage(squad,role)) / 3)));
    const talent = potential * Math.sqrt(rank?.potential ?? .5) * traitsInDemand.speed;
    const confidence = (.4 + .6 * backing) * (.4 + .6 * capacity);
    const route = starter ? 1 : context.pathway ? .6 : .25;
    const demand = talent * confidence * route * (.6 + .4 * fit);
    const room = 1 - curve((offer / context.f.scale - 1350) / 240);
    // A club can back a fast prospect for cover when he has a plausible
    // route past the incumbents during the contract.
    const development = !starter && talent > 0 && context.pathway &&
      developmentPath(squad,p,context.report?.projection ?? context.skill,context.plan.yearsToMega === 1 ? 1 : 2);
    const cover = development ? context.f.scale * demand * 1550 * context.aggression : 0;
    const stretch = Math.min(context.free * .55, offer * 3) * demand * room;
    return Math.max(cover, offer + stretch);
  }
  return offer;
}

/** Compare mutually exclusive uses of a slot in lakhs. Legal limits,
 * protected budgets and displacement are applied by priceAuctionLot. */
export function priceMiniOptions(value: number, input: MiniOffer) {
  const context = assess(input);
  let offer = adjustReplacementPremium(value, context);
  offer = valueShortlist(offer, context);
  offer = valueBattingOptions(offer, context);
  offer = valueOverseasPace(offer, context);
  offer = redirectMissedBudget(offer, context);
  offer = limitReservePremium(offer, context);
  return valuePlayingRole(adjustForAlternatives(offer, context), context);
}
