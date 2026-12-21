import type { Player } from "../types";
import { curve, type Rank } from "./auctionBenchmarks";
import { domesticBattingNeeds, isFullTimeKeeper, isIndianSpecialistBatter, isPlayerAuctionEligible, getRawAuctionRating } from "./auctionMarket";

// A club can have two vacancies and only one free choice. The live bid
// gate reserves places for domestic specialist batters. Apply the same
// accounting to a hypothetical shortlist, including its overseas limit.
export function recruitmentPlaces(squad: Player[], maximum: number, imports: number) {
  let places = maximum - squad.length;
  let required = domesticBattingNeeds(squad.filter(isPlayerAuctionEligible)).specialists;
  function fits(p: Player) {
    return places > 0 && (places > required || isIndianSpecialistBatter(p)) &&
      (p.nationality !== "Overseas" || imports > 0);
  }
  function take(p: Player) {
    if (!fits(p)) return false;
    places--;
    if (p.nationality === "Overseas") imports--;
    if (isIndianSpecialistBatter(p)) required = Math.max(0, required - 1);
    return true;
  }
  // Skip the more expensive projected-XI comparisons when even the
  // entire shortlist would fit alongside the player on the floor.
  function contested(p: Player, jobs: number) {
    const capacity = isIndianSpecialistBatter(p) ? places : places - required;
    return jobs >= capacity || (p.nationality === "Overseas" && jobs >= imports);
  }
  return { fits, take, contested };
}

const unit = (x: number) => Math.max(0, Math.min(1, x));

// A role is useful only to the extent the player can actually perform it.
// Ignore nominal secondary skills when valuing the flexibility of a slot.
function skills(p: Player) {
  const seam = p.role === "Pace Bowler" || p.bowlingStyle === "Pacer";
  const spin = p.role === "Spin Bowler" || p.bowlingStyle === "Spinner";
  const bowling = p.bowlingUsage === "does_not_bowl" || p.bowlingUsage === "emergency" ? 0 :
    p.bowlingUsage === "part_time" ? .25 : 1;
  const bat = curve((p.currentBatting - 68) / 3);
  const bowl = curve((p.currentBowling - 68) / 3) * bowling;
  const power = curve(((p.battingAggression ?? 50) - 75) / 6);
  const late = curve(((p.deathBatting ?? 50) - 56) / 5);
  const finish = bat * Math.max(Number(p.isFinisher === true) * power,
    late * (.45 + .55 * power) * (p.isOpener && !p.hasBattedAt5 ? .45 : 1));
  const wrist = p.spinStyle === "leg_spin" || p.spinStyle === "left_arm_wrist_spin" || p.spinStyle === "mystery_spin";
  const speed = p.paceSpeedBand === "express" ? 1 : p.paceSpeedBand === "fast" ? .85 : 0;
  const stats = p.careerStats?.batting;
  const production = unit((stats?.innings ?? 0) / 25) *
    curve(((stats?.strikeRate ?? 0) - 137) / 6) * curve(((stats?.average ?? 0) - 20) / 4);
  return {
    finish, keeping: isFullTimeKeeper(p) ? bat : 0,
    speed: seam ? bowl * speed : 0,
    turn: spin && wrist ? bowl : 0,
    dual: p.role === "All-Rounder" ? bat * bowl : 0,
    middle: p.hasBattedAt4 || p.hasBattedAt5 ? bat * Math.max(power, late) : 0,
    proven: production,
    death: seam ? bowl * curve(((p.deathBowling ?? 50) - 55) / 3) : 0,
  };
}

type Skills = ReturnType<typeof skills>;
type Specialty = keyof Skills;
const cache = new WeakMap<Player, Skills>();
function profile(p: Player) {
  let entry = cache.get(p);
  if (!entry) {
    entry = skills(p);
    cache.set(p, entry);
  }
  return entry;
}

// Substitute supply is evaluated independently for each club and again
// after each sale. A domestic alternative can replace an overseas player.
export function tacticalDemand(p: Player, squad: Player[], pool: Player[]) {
  const traits = profile(p);
  let advantage = 0;
  const skill = getRawAuctionRating(p);
  for (const key of Object.keys(traits) as Specialty[]) {
    if (traits[key] < .1) continue;
    const comparable = (q: Player) => {
      if (q.id === p.id) return 0;
      if (p.nationality === "Indian" && q.nationality !== "Indian") return 0;
      const value = profile(q)[key];
      return value * curve((getRawAuctionRating(q) - skill + 2) / 2);
    };
    const cover = squad.reduce((sum, q) => sum + comparable(q), 0);
    const alternatives = pool.reduce((sum, q) => sum + comparable(q), 0);
    const need = traits[key] / Math.sqrt(1 + cover + .2 * alternatives);
    advantage = Math.max(advantage, need);
  }
  return { ...traits, advantage };
}

// Missing performance records are neutral. An expensive release with little
// evidence of doing the advertised job carries more risk than a debutant.
export function contractEvidence(p: Player, scale: number) {
  const last = p.iplHistory?.find(h => Number(h.season) === Number(p.registrationSeason) - 1 && h.teamId !== "UNSOLD");
  if (!last?.price) return 1;
  const stats = last.seasonStats ?? p.iplStats;
  if (!stats) return 1;
  const matches = stats.matches ?? 0;
  const batting = (stats.runs ?? 0) / 270;
  const bowling = (stats.wickets ?? 0) / 12;
  // For a two-way contract, a cameo in one discipline is weaker evidence
  // than regularly contributing in both. Use career totals conservatively
  // when the opening roster has no per-season breakdown.
  const primary = p.currentBowling > p.currentBatting ? bowling : batting;
  const proof = unit(Math.max(.7 * primary + .3 * Math.max(batting, bowling), matches / 24));
  const cost = last.price / (last.purseLakhs ?? 13000 * scale);
  return 1 - unit(cost * 10) * (1 - Math.max(.1, proof));
}

export function developmentValue(p: Player, rank: Rank | undefined, projection: number) {
  const current = Math.max(p.currentBatting, p.currentBowling);
  const upside = unit((projection - current) / 6);
  const ceiling = rank?.potential ?? .5;
  const runway = curve((26 - p.age) / 2);
  return runway * Math.sqrt(upside * ceiling);
}

// Judge how much an attacking batter would change the available combinations.
// Home-grown cover matters most when imports currently occupy batting slots.
export function battingOptions(p: Player, squad: Player[], pool: Player[], projection: number) {
  const domestic = p.nationality === "Indian";
  const flexible = p.hasBattedAt4 || p.hasBattedAt5 || p.isFinisher;
  const batters = squad.filter(q => !domestic || q.nationality === "Indian");
  const level = batters.map(q => q.currentBatting).sort((a, b) => b - a)[domestic ? 3 : 5] ?? 0;
  const future = Math.max(0, projection - Math.max(p.currentBatting, p.currentBowling));
  const step = curve((p.currentBatting + future * .55 - level) / 2);
  const depth = batters.filter(q => flexible ? q.isFinisher || q.hasBattedAt4 || q.hasBattedAt5 : q.isOpener);
  const alternatives = pool.filter(q => q.id !== p.id && (!domestic || q.nationality === "Indian") &&
    (flexible ? q.isFinisher || q.hasBattedAt4 || q.hasBattedAt5 : q.isOpener));
  const cover = depth.reduce((v, q) => v + curve((q.currentBatting - p.currentBatting + 1) / 2), 0);
  const supply = alternatives.reduce((v, q) => v + curve((q.currentBatting - p.currentBatting) / 2), 0);
  const t = profile(p);
  const production = t.proven;
  const attack = Math.max(production, t.finish, t.middle * .88);
  const specialist = Math.max(t.keeping * attack, t.dual * attack, production * Number(!!flexible));
  const distinct = (.55 * attack + .45 * specialist) / Math.sqrt(1 + .22 * supply + .3 * cover);
  const firstChoice = squad.slice().sort((a, b) => b.currentBatting - a.currentBatting).slice(0, 6);
  const imports = firstChoice.filter(q => q.nationality === "Overseas");
  const dependence = domestic ? unit(imports.length / 3) : 0;
  const spot = firstChoice.at(-1)?.currentBatting ?? level;
  const compete = curve((p.currentBatting + .45 * future - spot) / 2);
  const local = batters.map(q => q.currentBatting).sort((a, b) => b - a);
  const upgrade = curve((p.currentBatting + .5 * future - (local[2] ?? level)) / 2);
  const flexibility = Math.max(t.keeping * attack, t.dual * attack, production, .65 * t.middle);
  const core = dependence * upgrade * Math.sqrt(flexibility);
  return { step, distinct, production, dependence, compete, core };
}

// Shortlist distinctive skills before bidding starts. A club can pass on
// an entire speciality. Prefer a credible successor over a distant ceiling.
export function recruitmentCase(p: Player, squad: Player[], pool: Player[], rank: Rank,
  projection: number, opinion: number, sentiment: number, scale: number, youth: number) {
  const t = tacticalDemand(p, squad, pool);
  const upside = developmentValue(p, rank, projection);
  const evidence = contractEvidence(p, scale);
  const scarcity = Math.sqrt(t.advantage);
  const battingDepth = Math.max(t.finish, t.middle * (p.isOpener && !p.hasBattedAt5 ? .35 : .92));
  const versatility = p.role === "All-Rounder" && p.hasBattedAt5
    ? battingDepth * Math.max(t.proven, t.dual) : 0;
  const flexibility = Math.max(t.keeping * battingDepth, t.dual * battingDepth, versatility);
  const bowling = Math.max(t.turn, t.speed, t.death);
  const technique = Math.max(bowling, battingDepth, .65 * t.dual);
  const quality = curve((rank.role - .42) * 10);
  const ready = curve((rank.pool - .42) * 10);
  const specialist = technique * scarcity * (.42 + .58 * quality);
  const growth = upside * (.55 + .45 * youth) * (.55 + .45 * ready);
  const fit = Math.max(specialist * (.7 + .8 * growth) + .45 * flexibility,
    growth * (.35 + .65 * scarcity), quality * ready * .4);
  const backing = curve(.5 * opinion + .65 * sentiment);
  const flexibleBat = p.role === "All-Rounder" && p.hasBattedAt5 && p.currentBatting > p.currentBowling
    ? Math.max(t.proven * battingDepth, t.dual * t.finish) : 0;
  const option = p.nationality === "Indian" && p.currentBatting >= p.currentBowling &&
    (p.hasBattedAt4 || p.hasBattedAt5 || p.isFinisher) ?
    battingOptions(p, squad, pool, projection).core : 0;
  const score = evidence * (fit + .5 * flexibleBat + option * (.45 + .75 * growth)) * (.55 + .8 * backing);
  return { id: p.id, score, role: recruitmentRole(p) } as const;
}

function recruitmentRole(p: Player) {
  if (isFullTimeKeeper(p)) return "keeper";
  if (p.role === "Pace Bowler") return "seam";
  if (p.role === "Spin Bowler") return "spin";
  const { dual } = profile(p);
  if (p.role === "All-Rounder" && p.currentBatting > p.currentBowling &&
    p.hasBattedAt5 && !p.isFinisher && dual < .35) return "batting support";
  if (dual > .35) return p.bowlingStyle === "Pacer" ? "seam support" : "spin support";
  if (p.isFinisher) return "finisher";
  return p.isOpener && !p.hasBattedAt5 ? "opener" : "middle";
}

// Only count jobs that remain unresolved. One lost keeper and three
// lost seamers represent two decisions, and a later signing can close one.
export function missedOptions(
  p: Player, squad: Player[], sold: string[], options: ReturnType<typeof recruitmentCase>[],
  remaining: ReturnType<typeof recruitmentCase>[],
) {
  if (!options.length || !sold.length) return 0;
  const job = recruitmentRole(p);
  const bought = new Set(squad.filter(q => sold.includes(q.id)).map(recruitmentRole));
  if (bought.has(job)) return 0;
  const missed = new Map<string, number>();
  for (const q of options) {
    if (bought.has(q.role) || !sold.includes(q.id)) continue;
    missed.set(q.role, Math.max(missed.get(q.role) ?? 0, q.score));
  }
  if (!missed.size) return 0;
  const substitutes = remaining.filter(q => q.role === job && q.id !== p.id);
  const urgency = (missed.get(job) ?? 0) / (1 + substitutes.length);
  const released = Array.from(missed.values()).reduce((sum, x) => sum + unit(x), 0);
  return unit(.72 * urgency + .68 * released / (1.5 + released));
}

// Price the option of waiting for a better fit. Two alternatives for the
// same job require one vacancy, even when both are in the auction pool.
export function preferredVacancy(
  shortlist: ReturnType<typeof recruitmentCase>[], players: Record<string, Player>,
  p: Player, squad: Player[], sold: string[], slots: number, imports: number, currentFit = 0,
) {
  const current = shortlist.find(x => x.id === p.id);
  const roles = new Set<string>();
  let foreign = 0;
  for (const option of shortlist) {
    if (option.score <= Math.max(.52, currentFit, (current?.score ?? 0) * 1.2)) continue;
    const q = players[option.id];
    if (!q || roles.has(option.role)) continue;
    if (squad.some(x => sold.includes(x.id) && recruitmentRole(x) === option.role &&
      Math.max(x.currentBatting, x.currentBowling) >= Math.max(q.currentBatting, q.currentBowling))) continue;
    if (q.nationality === "Overseas") {
      if (foreign >= imports) continue;
      foreign++;
    }
    roles.add(option.role);
    if (roles.size >= slots || (p.nationality === "Overseas" && foreign >= imports)) return option.id;
  }
}
