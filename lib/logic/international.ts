import type { MatchMedicalCheck, MatchPlayerAvailable } from "./matchAvailability";
import type { InjuryActivity } from "@/lib/data/injuryReasons";
import { getBowlingFamily } from "./matchSimulation";
import type { T20IRetirement, Player } from "@/lib/types";
import { generateInternationalName } from "@/lib/data/internationalNames";
import { bilateralVenue, internationalMatchVenues, savedInternationalVenue, worldCupVenue } from "@/lib/data/internationalVenues";
import { assignMatchVenue, balancedMatchPitch, type MatchPitchProfile, type MatchVenueAssignment } from "@/lib/data/matchVenues";
import { simulateSmatInnings } from "./smatInnings";

import { isT20IEligible, isT20IRetiredOn, mergeT20IRetirement, retirementRoll, t20iRetirementProbability } from './internationalRetirements';
import { worldRules } from './worldRules';
import { sourceT20IRetirement } from '../data/t20iRetirementStatus';
export const INTERNATIONAL_SELECTION_REVISION = 13;
const INTERNATIONAL_VENUE_REVISION = 1;

export type InternationalRole = Player["role"];

export interface InternationalTeamDefinition {
  id: string;
  name: string;
  shortName: string;
  strength: number;
  core: boolean;
  startingCaptainName?: string;
}

export interface InternationalPlayerProfile {
  id: string;
  fullPlayerId?: string;
  name: string;
  countryId: string;
  age: number;
  role: InternationalRole;
  family?: "pace" | "spin";
  bowlingUsage?: Player["bowlingUsage"];
  battingForm?: number;
  bowlingForm?: number;
  batting: number;
  bowling: number;
  captaincy: number;
  isWicketkeeper?: boolean;
  isOpener?: boolean;
  isFinisher?: boolean;
  aggression: number;
  consistency: number;
  powerplayBatting: number;
  middleOversBatting: number;
  deathBatting: number;
  powerplayBowling: number;
  middleOversBowling: number;
  deathBowling: number;
  paceRating: number;
  spinRating: number;
  battingPositions: number[];
  isT20IRetired?: boolean;
  t20iRetirement?: T20IRetirement;
  lastRetirementEvaluationSeason?: number;
  unavailable?: boolean;
}

export interface InternationalPlayerStats {
  matches: number;
  innings: number;
  runs: number;
  balls: number;
  notOuts: number;
  highestScore: number;
  bowlingInnings: number;
  bowlingBalls: number;
  runsConceded: number;
  wickets: number;
  bestBowlingWickets: number;
  bestBowlingRuns: number;
}

export interface InternationalInningsScorecard {
  extras?: number;
  batting: Array<[string, number, number, 0 | 1]>;
  bowling: Array<[string, number, number, number]>;
}

export interface InternationalFixture extends MatchVenueAssignment {
  id: string;
  seriesId: string;
  date: string;
  matchNumber: number;
  teamA: string;
  teamB: string;
  venue: string;
  stage: "bilateral" | "world-cup-group" | "super-eight" | "semi-final" | "final";
  played: boolean;
  winner?: string;
  wonInSuperOver?: boolean;
  scoreA?: [number, number];
  scoreB?: [number, number];
  xiA?: string[];
  xiB?: string[];
  captainA?: string;
  captainB?: string;
  playerOfTheMatchId?: string;
  scorecard?: [InternationalInningsScorecard, InternationalInningsScorecard];
}

export interface InternationalSeries {
  id: string;
  season: number;
  hostCountry: string;
  touringCountry: string;
  matchCount: 3 | 5;
  developmentTeamId?: string;
  fixtureIds: string[];
  homeWins: number;
  awayWins: number;
  completed: boolean;
}

export interface NationalTeamState {
  countryId: string;
  squad: string[];
  preferredXI: string[];
  captainId: string;
  viceCaptainId?: string;
  captainAppointedSeason: number;
  captainReviewSeason: number;
  interimCaptainId?: string;
  internationalStanding: Record<string, number>;
  pendingDebuts: Record<string, number>;
  developmentDebutSeason?: number;
  seriesSquads?: Record<string, string[]>;
  injuryReplacementIds?: string[];
  injuryOriginalSquad?: string[];
  seriesRested?: Record<string, string[]>;
  latestSelection?: { key: string; unavailable: string[]; reserves: string[] };
}

export interface InternationalSeasonArchive {
  season: number;
  series: InternationalSeries[];
  fixtures: InternationalFixture[];
  worldCupChampion?: string;
  seasonStats?: Record<string, InternationalPlayerStats>;
  profileNames?: Record<string, string>;
}

export interface InternationalRetirementEvent {
  id: string; profileId: string; playerId?: string; name: string; countryId: string;
  age: number; effectiveOn: string; season: number; retirement: T20IRetirement;
  hadInternationalCareer: boolean;
}
export interface InternationalCareerState {
  version: 1;
  nameRevision?: number;
  lineupRevision?: number;
  venueRevision?: number;
  seed?: string;
  reconciledOn?: string;
  retirements?: InternationalRetirementEvent[];
  /** Appearance counts for fixtures older than the retained archive. */
  archivedAppearanceCounts?: Record<string, number>;
  season: number;
  teams: Record<string, NationalTeamState>;
  profiles: Record<string, InternationalPlayerProfile>;
  series: InternationalSeries[];
  fixtures: InternationalFixture[];
  careerStats: Record<string, InternationalPlayerStats>;
  seasonStats: Record<string, InternationalPlayerStats>;
  rankings: Record<string, number>;
  rankingsBeforeMatchday?: { date: string; positions: Record<string, number> };
  qualifiers: string[];
  history: InternationalSeasonArchive[];
}

const CORE = new Set(["IND", "AUS", "ENG", "SA", "NZ", "WI", "SL"]);
const TOP_FOUR = new Set(["IND", "AUS", "ENG", "SA"]);

export const INTERNATIONAL_TEAMS: InternationalTeamDefinition[] = [
  { id: "IND", name: "India", shortName: "IND", strength: 91, core: true, startingCaptainName: "Shreyas Iyer" },
  { id: "AUS", name: "Australia", shortName: "AUS", strength: 90, core: true, startingCaptainName: "Mitchell Marsh" },
  { id: "ENG", name: "England", shortName: "ENG", strength: 89, core: true, startingCaptainName: "Harry Brook" },
  { id: "SA", name: "South Africa", shortName: "SA", strength: 88, core: true, startingCaptainName: "Aiden Markram" },
  { id: "NZ", name: "New Zealand", shortName: "NZ", strength: 84, core: true, startingCaptainName: "Mitchell Santner" },
  { id: "WI", name: "West Indies", shortName: "WI", strength: 82, core: true, startingCaptainName: "Shai Hope" },
  { id: "SL", name: "Sri Lanka", shortName: "SL", strength: 80, core: true, startingCaptainName: "Kusal Mendis" },
  { id: "PAK", name: "Pakistan", shortName: "PAK", strength: 84, core: false },
  { id: "BAN", name: "Bangladesh", shortName: "BAN", strength: 76, core: false },
  { id: "AFG", name: "Afghanistan", shortName: "AFG", strength: 82, core: false },
  { id: "ZIM", name: "Zimbabwe", shortName: "ZIM", strength: 72, core: false },
  { id: "IRE", name: "Ireland", shortName: "IRE", strength: 71, core: false },
  { id: "SCO", name: "Scotland", shortName: "SCO", strength: 70, core: false },
  { id: "NED", name: "Netherlands", shortName: "NED", strength: 71, core: false },
  { id: "NEP", name: "Nepal", shortName: "NEP", strength: 69, core: false },
  { id: "USA", name: "United States", shortName: "USA", strength: 68, core: false },
  { id: "CAN", name: "Canada", shortName: "CAN", strength: 64, core: false },
  { id: "NAM", name: "Namibia", shortName: "NAM", strength: 68, core: false },
  { id: "UAE", name: "United Arab Emirates", shortName: "UAE", strength: 67, core: false },
  { id: "OMA", name: "Oman", shortName: "OMA", strength: 65, core: false },
  { id: "PNG", name: "Papua New Guinea", shortName: "PNG", strength: 61, core: false },
  { id: "UGA", name: "Uganda", shortName: "UGA", strength: 60, core: false },
  { id: "KEN", name: "Kenya", shortName: "KEN", strength: 62, core: false },
  { id: "HKG", name: "Hong Kong", shortName: "HKG", strength: 63, core: false },
  { id: "MAS", name: "Malaysia", shortName: "MAS", strength: 59, core: false },
  { id: "ITA", name: "Italy", shortName: "ITA", strength: 61, core: false },
  { id: "JER", name: "Jersey", shortName: "JER", strength: 60, core: false },
];

const COUNTRY_ALIASES: Record<string, string> = {
  Indian: "IND", India: "IND", Australia: "AUS", England: "ENG", "South Africa": "SA",
  "New Zealand": "NZ", "West Indies": "WI", "Sri Lanka": "SL", Pakistan: "PAK",
  Bangladesh: "BAN", Afghanistan: "AFG", Zimbabwe: "ZIM", Ireland: "IRE", Scotland: "SCO",
  Netherlands: "NED", Nepal: "NEP", USA: "USA", "United States": "USA", Canada: "CAN",
  Namibia: "NAM", "United Arab Emirates": "UAE", UAE: "UAE", Oman: "OMA",
  "Papua New Guinea": "PNG", Uganda: "UGA", Kenya: "KEN", "Hong Kong": "HKG",
  Malaysia: "MAS", Italy: "ITA", Jersey: "JER",
};

const EMPTY_STATS = (): InternationalPlayerStats => ({
  matches: 0, innings: 0, runs: 0, balls: 0, notOuts: 0, highestScore: 0,
  bowlingInnings: 0, bowlingBalls: 0, runsConceded: 0, wickets: 0,
  bestBowlingWickets: 0, bestBowlingRuns: 0,
});

function randomFor(seed: string): () => number {
  let hash = 2166136261;
  for (let index = 0; index < seed.length; index += 1) { hash ^= seed.charCodeAt(index); hash = Math.imul(hash, 16777619); }
  return () => { hash += 0x6d2b79f5; let value = hash; value = Math.imul(value ^ (value >>> 15), value | 1); value ^= value + Math.imul(value ^ (value >>> 7), value | 61); return ((value ^ (value >>> 14)) >>> 0) / 4294967296; };
}

function addDays(date: string, days: number): string {
  const value = new Date(`${date}T12:00:00Z`); value.setUTCDate(value.getUTCDate() + days); return value.toISOString().slice(0, 10);
}

function team(id: string): InternationalTeamDefinition { return INTERNATIONAL_TEAMS.find((row) => row.id === id)!; }
export function countryId(player: Player): string | undefined { return COUNTRY_ALIASES[player.country ?? player.nationality]; }
function ability(player: Player): number { return Math.max(player.currentBatting ?? 0, player.currentBowling ?? 0); }
function roleValue(profile: InternationalPlayerProfile): number { return Math.max(profile.batting, profile.bowling) + (profile.isWicketkeeper ? 2 : 0); }
function selectionAbility(profile: InternationalPlayerProfile): number {
  const batting = internationalMerit(profile, "bat");
  const bowling = internationalMerit(profile, "bowl");
  return Math.max(batting, bowling) + Math.max(0, Math.min(batting, bowling) - 55) * 0.16;
}

export function internationalMerit(p: InternationalPlayerProfile, skill: "bat" | "open" | "bowl", standing = 0): number {
  const form = standing * 0.55;
  if (skill === "bowl") {
    if (p.bowlingUsage === "does_not_bowl") return 0;
    if (p.bowlingUsage === "emergency") return Math.min(p.bowling, 45);
    return p.bowling + (p.bowlingForm ?? 0) + form
      + (Math.max(p.powerplayBowling, p.middleOversBowling, p.deathBowling) - 50) * 0.04;
  }
  const phase = skill === "open" ? p.powerplayBatting : Math.max(p.middleOversBatting, p.deathBatting);
  return p.batting + (p.battingForm ?? 0) + form + (p.consistency - 50) * 0.035
    + (phase - 50) * 0.035 + (skill === "open" ? (p.aggression - 50) * 0.02 : 0);
}

export function bowlingFamily(p: InternationalPlayerProfile) {
  return p.family ?? getBowlingFamily({ role: p.role, bowlingStyle: null });
}

function internationalBowlingFloor(profile: InternationalPlayerProfile): number {
  const country = INTERNATIONAL_TEAMS.find((row) => row.id === profile.countryId);
  return Math.min(70, Math.max(50, (country?.strength ?? 80) - 10));
}
function isCredibleInternationalBowlingOption(profile: InternationalPlayerProfile): boolean {
  return profile.bowlingUsage !== "does_not_bowl" && profile.bowlingUsage !== "emergency"
    && profile.bowling >= internationalBowlingFloor(profile);
}
function specialistBatter(p: InternationalPlayerProfile) {
  return p.role === "Batsman" || p.role === "WK-Batsman" || !isCredibleInternationalBowlingOption(p);
}

export function internationalAttack(xi: InternationalPlayerProfile[]) {
  const ranked = xi.filter(isCredibleInternationalBowlingOption)
    .sort((a,b) => b.bowling - a.bowling);
  const regulars = ranked.filter(p => p.bowlingUsage !== "part_time" && !specialistBatter(p));
  const attack = regulars.length >= 5 ? regulars : [...regulars, ...ranked.filter(p => !regulars.includes(p))].slice(0,5);
  const pair = (phase: "powerplayBowling" | "middleOversBowling" | "deathBowling") => {
    const score = (p: InternationalPlayerProfile) => {
      const preferred = phase === "middleOversBowling" ? "spin" : "pace";
      return p.bowling + ((p[phase] ?? 50)-50)*.45 + (bowlingFamily(p) === preferred ? 18 : 0)
        - (p.bowlingUsage === "part_time" ? 22 : 0);
    };
    return [...attack].sort((a,b) => score(b)-score(a)).slice(0,2);
  };
  const pairs = [pair("powerplayBowling"), pair("middleOversBowling"), pair("deathBowling")];
  const bowlers = Array.from(new Set([...pairs.flat(), ...attack])).slice(0,6);
  return { bowlers, pairs };
}
export function isInternationalBattingOption(profile: InternationalPlayerProfile): boolean {
  return profile.batting >= internationalBowlingFloor(profile) - 5;
}
function dualSkill(p: InternationalPlayerProfile) {
  return isInternationalBattingOption(p) && isCredibleInternationalBowlingOption(p);
}
function profileBattingPositions(profile: InternationalPlayerProfile): number[] {
  if (Array.isArray(profile.battingPositions) && profile.battingPositions.length > 0) return profile.battingPositions;
  if (profile.isOpener) return [1, 2];
  if (isInternationalBattingOption(profile)) return profile.batting >= profile.bowling ? [3, 4, 5] : [6, 7];
  return [8, 9, 10, 11];
}
export function isInternationalOpener(profile: InternationalPlayerProfile): boolean { return Boolean(profile.isOpener || profileBattingPositions(profile).some((position) => position <= 2)); }

function battingPositionFit(profile: InternationalPlayerProfile, position: number): number {
  const positions = profileBattingPositions(profile);
  if (positions.includes(position)) return 14;
  const nearest = positions.length > 0
    ? Math.min(...positions.map((listed) => Math.abs(listed - position)))
    : 4;
  if (isInternationalOpener(profile)) {
    if (position === 3) return 3;
    if (position === 4) return -12;
    if (position === 5) return -22;
    if (position >= 6) return -150;
  }
  if (position <= 2) return -18 - nearest * 4;
  return -nearest * 7;
}

function optimizeTopSeven(players: InternationalPlayerProfile[]): { order: InternationalPlayerProfile[]; score: number } {
  const keeperMask = players.reduce((mask, p, i) => p.isWicketkeeper && isInternationalBattingOption(p) ? mask | (1 << i) : mask, 0);
  const openerCount = players.filter((profile) => isInternationalBattingOption(profile) && isInternationalOpener(profile)).length;
  const battingCount = players.filter(isInternationalBattingOption).length;
  const slotScores = Array.from({length:7}, (_, slot) => players.map(player => {
    const position = slot + 1;
    const batter = isInternationalBattingOption(player);
    if (position <= 2 && openerCount >= 2 && !isInternationalOpener(player)) return -Infinity;
    if (position <= Math.min(7, battingCount) && !batter) return -Infinity;
    const specialist = specialistBatter(player);
    const finishing = position >= 6 && (player.isFinisher || profileBattingPositions(player).includes(position));
    return player.batting + battingPositionFit(player, position) + (batter ? 0 : -100)
      + (specialist ? 80 : 0) + (specialist && position <= 5 ? 12 : 0) + (finishing ? 8 : 0);
  }));
  // The number of occupied slots uniquely determines the next position.
  const memo = new Map<number, { score: number; ids: string[] }>();
  const solve = (position: number, usedMask: number): { score: number; ids: string[] } => {
    if (position > 7) {
      return { score: keeperMask && !(usedMask & keeperMask) ? -Infinity : 0, ids: [] as string[] };
    }
    const cached = memo.get(usedMask); if (cached) return cached;
    let best = { score: -Infinity, ids: [] as string[] };
    players.forEach((profile, index) => {
      if ((usedMask & (1 << index)) !== 0) return;
      const slotScore = slotScores[position - 1][index];
      if (slotScore === -Infinity) return;
      const tail = solve(position + 1, usedMask | (1 << index));
      if (slotScore + tail.score > best.score) best = { score: slotScore + tail.score, ids: [profile.id, ...tail.ids] };
    });
    memo.set(usedMask, best); return best;
  };
  const result = solve(1, 0);
  return { order: result.ids.map((id) => players.find((profile) => profile.id === id)!), score: result.score };
}

export interface InternationalSelectionContext {
  strategies: Record<string, string>;
  domestic?: Pick<import("./smat").SmatSeason, "endsOn" | "playerStats">;
}

function applySelectionContext(p: InternationalPlayerProfile, date: string, context?: InternationalSelectionContext) {
  if (!context) return;
  const strategy = context.strategies[p.countryId] ?? "";
  const experience = /youth|develop/i.test(strategy) ? Math.max(0, 26 - p.age) * 0.15
    : /experience|senior/i.test(strategy) && p.age >= 28 ? 0.8 : 0;
  const attack = /attack|aggress/i.test(strategy) ? (p.aggression - 50) * 0.025 : 0;
  const domestic = context.domestic;
  const stats = domestic && domestic.endsOn <= date && domestic.endsOn >= addDays(date, -365)
    ? domestic.playerStats[p.id] : undefined;
  const sample = Math.max(6, stats?.matches ?? 0);
  p.battingForm = (p.battingForm ?? 0) + experience + attack + Math.min(1, (stats?.runs ?? 0) / sample / 40);
  p.bowlingForm = (p.bowlingForm ?? 0) + experience + Math.min(1, (stats?.wickets ?? 0) / sample / 1.6);
}

function fullProfile(player: Player, id: string): InternationalPlayerProfile {
  const isDedicatedKeeper = Boolean((player.isWicketkeeper || player.role === "WK-Batsman") && !player.isPartTimeWk);
  const stats = player.careerState;
  const games = stats?.lastSeasonMatches ?? 0;
  const confidence = Math.min(1, games / 12);
  const form = (total: number, average: number) => games && total
    ? confidence * Math.max(-2, Math.min(4, (total / games / average - 1) * 4)) : 0;
  const style = player.bowlingStyle ?? "";
  const normalizedRole: InternationalRole = isDedicatedKeeper ? "WK-Batsman" : player.role;
  const listedPositions = [
    ...(player.isOpener ? [1, 2] : []), ...(player.hasBattedAt3 ? [3] : []),
    ...(player.hasBattedAt4 || player.isCoreBatter ? [4] : []), ...(player.hasBattedAt5 ? [5] : []),
    ...(player.hasBattedAt6 || player.isFinisher ? [6] : []), ...(player.hasBattedAt7 ? [7] : []),
  ];
  return {
    id: `full:${player.id}`, fullPlayerId: player.id, name: player.name, countryId: id, age: player.age,
    bowlingUsage: player.bowlingUsage,
    family: /spin|break|orthodox|chinaman/i.test(style) ? "spin" : /fast|medium|pace/i.test(style) ? "pace" : undefined,
    battingForm: form(stats?.lastSeasonRuns ?? 0, player.isOpener ? 28 : 20),
    bowlingForm: form(stats?.lastSeasonWickets ?? 0, 1) + ((player.bowlingConsistency ?? 50) - 50) * 0.03,
    role: normalizedRole, batting: player.currentBatting, bowling: player.currentBowling,
    captaincy: player.captaincy ?? 50, isWicketkeeper: isDedicatedKeeper || player.isPartTimeWk,
    isOpener: player.isOpener, isFinisher: player.isFinisher,
    aggression: player.battingAggression ?? player.aggression ?? 50,
    consistency: player.consistency ?? player.battingConsistency ?? 50,
    powerplayBatting: player.powerplayBatting ?? 50, middleOversBatting: player.middleOversBatting ?? 50, deathBatting: player.deathBatting ?? 50,
    powerplayBowling: player.powerplayBowling ?? 50, middleOversBowling: player.middleOversBowling ?? 50, deathBowling: player.deathBowling ?? 50,
    paceRating: player.paceRating ?? 50, spinRating: player.spinRating ?? 50,
    battingPositions: listedPositions.length > 0 ? listedPositions : player.currentBatting >= player.currentBowling ? [3, 4, 5] : player.currentBatting >= 65 ? [6, 7] : [8, 9, 10, 11],
    isT20IRetired: player.isT20IRetired, t20iRetirement: player.t20iRetirement,
  };
}

function internationalNameForSlot(country: InternationalTeamDefinition, season: number, index: number): string {
  return generateInternationalName(country.name, randomFor(`${country.id}:${season}:name:${index}`));
}

/** Rebuild names padded by early generators using the original player's seed. */
export function restoreInternationalPlayerName(id: string, name: string): string {
  if (!/-\d+\b|[a-z][A-Z](?=\s|$)/.test(name)) return name;
  const slot = /^intl:([A-Z]+):(\d+):(\d+)$/.exec(id);
  const country = slot && team(slot[1]);
  return country ? internationalNameForSlot(country, Number(slot[2]), Number(slot[3])) : name;
}

export function restoreInternationalCareerNames(state: InternationalCareerState): InternationalCareerState {
  if (state.version !== 1 || (state.nameRevision ?? 0) >= 1) return state;
  return {
    ...state,
    nameRevision: 1,
    profiles: Object.fromEntries(Object.entries(state.profiles).map(([id, profile]) =>
      [id, { ...profile, name: restoreInternationalPlayerName(id, profile.name) }])),
    history: state.history.map(archive => archive.profileNames ? {
      ...archive,
      profileNames: Object.fromEntries(Object.entries(archive.profileNames).map(([id, name]) => [id, restoreInternationalPlayerName(id, name)])),
    } : archive),
    retirements: state.retirements?.map(event => ({ ...event, name: restoreInternationalPlayerName(event.profileId, event.name) })),
  };
}

function lightweightProfile(country: InternationalTeamDefinition, season: number, index: number, roleSlot = index): InternationalPlayerProfile {
  const random = randomFor(`${country.id}:${season}:profile:${index}`);
  const roles: InternationalRole[] = ["Batsman", "Batsman", "WK-Batsman", "Batsman", "All-Rounder", "All-Rounder", "Pace Bowler", "Pace Bowler", "Pace Bowler", "Spin Bowler", "Spin Bowler", "Batsman", "All-Rounder", "Pace Bowler", "Spin Bowler", "Batsman", "Pace Bowler"];
  const slot = roleSlot % roles.length;
  const role = roles[slot];
  const spread = (random() + random() - 1) * 9;
  const main = Math.max(45, Math.min(91, Math.round(country.strength - 7 + spread)));
  const batting = role === "Batsman" || role === "WK-Batsman" ? main : role === "All-Rounder" ? main - 3 : Math.round(main * 0.45);
  const bowling = role === "Pace Bowler" || role === "Spin Bowler" ? main : role === "All-Rounder" ? main - 2 : Math.round(main * 0.35);
  return {
    id: `intl:${country.id}:${season}:${index}`, name: internationalNameForSlot(country, season, index), countryId: country.id,
    age: 20 + Math.floor(random() * 15), role, batting, bowling, captaincy: 40 + Math.floor(random() * 45),
    isWicketkeeper: role === "WK-Batsman", isOpener: slot < 2, isFinisher: slot === 5,
    aggression: 42 + Math.floor(random() * 42), consistency: 42 + Math.floor(random() * 38),
    powerplayBatting: 45 + Math.floor(random() * 36), middleOversBatting: 45 + Math.floor(random() * 36), deathBatting: 45 + Math.floor(random() * 36),
    powerplayBowling: 45 + Math.floor(random() * 36), middleOversBowling: 45 + Math.floor(random() * 36), deathBowling: 45 + Math.floor(random() * 36),
    paceRating: 45 + Math.floor(random() * 36), spinRating: 45 + Math.floor(random() * 36),
    battingPositions: slot < 2 ? [slot + 1] : role === "Batsman" || role === "WK-Batsman" ? [Math.min(6, slot + 1)] : role === "All-Rounder" ? [6, 7] : [8 + slot % 4],
  };
}

function selectSquad(country: InternationalTeamDefinition, profiles: InternationalPlayerProfile[], captainId?: string, standing: Record<string, number> = {}, prospectIds: string[] = [], date = "9999-12-31", developmentPlaces = 0): string[] {
  const pool = profiles.filter(p => isT20IEligible(p, date));
  const prospects = new Set(prospectIds);
  const score = (p: InternationalPlayerProfile) => selectionAbility(p) + (standing[p.id] ?? 0) * 0.55
    + (prospects.has(p.id) ? 2 : 0);
  const ranked = pool.sort((a,b) => score(b) - score(a));
  const picked = new Set<InternationalPlayerProfile>();
  const ensure = (test: (p: InternationalPlayerProfile) => boolean, count: number, candidates = ranked) => {
    let needed = count - Array.from(picked).filter(test).length;
    for (const p of candidates) {
      if (needed <= 0 || picked.size >= 17) break;
      if (!picked.has(p) && test(p)) {
        picked.add(p);
        needed--;
      }
    }
  };
  const opener = (p: InternationalPlayerProfile) => isInternationalBattingOption(p) && isInternationalOpener(p);
  const keep = (p: InternationalPlayerProfile) => Boolean(p.isWicketkeeper);
  const pace = (p: InternationalPlayerProfile) => bowlingFamily(p) === "pace" && isCredibleInternationalBowlingOption(p);
  const spin = (p: InternationalPlayerProfile) => bowlingFamily(p) === "spin" && isCredibleInternationalBowlingOption(p);
  const openScore = (p: InternationalPlayerProfile) => internationalMerit(p, "open", standing[p.id]);
  const openers = ranked.filter(opener).sort((a,b) => openScore(b) - openScore(a));
  const bowlScore = (p: InternationalPlayerProfile) => internationalMerit(p, "bowl", standing[p.id])
    + Math.max(0, p.batting - 40) * 0.15;
  const attack = ranked.filter(isCredibleInternationalBowlingOption).sort((a,b) => bowlScore(b) - bowlScore(a));

  // Limit the combination search even in countries with hundreds of candidates.
  ensure(opener, 2, openers);
  ensure(p => p.id === captainId, 1);
  ensure(keep, 1);
  ensure(dualSkill, 1);
  ensure(p => p.role === "Pace Bowler", 2, attack);
  ensure(pace, 2, attack);
  ensure(spin, 1, attack);
  ensure(isCredibleInternationalBowlingOption, 5, attack);
  ensure(isInternationalBattingOption, 7);
  ensure(p => p.isFinisher || profileBattingPositions(p).includes(6), 1);
  ensure(() => true, 15);
  const indexed = Object.fromEntries(Array.from(picked).map(p => [p.id, p]));
  const xi = selectXI(Object.keys(indexed), indexed, captainId ?? "", {}, 0, standing, date, undefined, undefined, true);
  picked.clear();
  xi.forEach(id => picked.add(indexed[id]));

  ensure(opener, 2, openers);
  openers.slice(0, 2).forEach(p => picked.add(p));
  ensure(keep, 2);
  ensure(isCredibleInternationalBowlingOption, 7, attack);
  ensure(pace, 3, attack);
  ensure(spin, 2, attack);
  ensure(isInternationalBattingOption, 9);
  ensure(p => prospects.has(p.id), developmentPlaces, prospectIds.flatMap(id => ranked.filter(p => p.id === id)));
  ensure(() => true, 17);
  return Array.from(picked).map(p => p.id);
}

function qualifiesForInternationalCallUp(player: Player, country: InternationalTeamDefinition, rating: number): boolean {
  if (player.isCapped || player.internationalDebutDate || player.isT20IRetired || player.age >= 40 + worldRules().retirementAgeShift) return false;
  const matches = player.careerState?.lastSeasonMatches ?? 0;
  const runs = player.careerState?.lastSeasonRuns ?? 0;
  const wickets = player.careerState?.lastSeasonWickets ?? 0;
  return rating >= 86 || runs >= 400 || wickets >= 21
    || (rating >= Math.max(78, country.strength - 13) && matches >= 5 && (runs >= 250 || wickets >= 12));
}

function developmentProspects(profiles: InternationalPlayerProfile[], players: Record<string, Player>, country: InternationalTeamDefinition): string[] {
  return profiles.filter((profile) => {
    const player = profile.fullPlayerId ? players[profile.fullPlayerId] : undefined;
    return Boolean(player && qualifiesForInternationalCallUp(player, country, roleValue(profile)));
  }).sort((a, b) => {
    const score = (profile: InternationalPlayerProfile) => {
      const state = players[profile.fullPlayerId!].careerState;
      return roleValue(profile) + Math.min(8, (state?.lastSeasonRuns ?? 0) / 75 + (state?.lastSeasonWickets ?? 0) / 3);
    };
    return score(b) - score(a) || a.id.localeCompare(b.id);
  }).map((profile) => profile.id);
}

function orderedPendingDebuts(pending: Record<string, number>, profiles: Record<string, InternationalPlayerProfile>): string[] {
  return Object.keys(pending).filter((id) => Boolean(profiles[id])).sort((a, b) =>
    pending[a] - pending[b] || roleValue(profiles[b]) - roleValue(profiles[a]) || a.localeCompare(b));
}

function selectXI(squad: string[], profiles: Record<string, InternationalPlayerProfile>, captainId: string, pending: Record<string, number>, season: number, standing: Record<string, number> = {}, date = "9999-12-31", pitch?: MatchPitchProfile, players?: Record<string, Player>, unordered = false): string[] {
  const rows = squad.map((id) => profiles[id]).filter((profile) => profile && isT20IEligible(profile, date)).sort((a, b) => (selectionAbility(b) + (standing[b.id] ?? 0)) - (selectionAbility(a) + (standing[a.id] ?? 0)));
  const dueDebut = orderedPendingDebuts(pending, profiles)
    .map((id) => rows.find((row) => row.id === id))
    .find((row) => row && pending[row.id] <= season);
  const requiredIds = new Set(rows.filter(p => p.id === captainId).map(p => p.id));
  let chosen: InternationalPlayerProfile[] | null = null;
  let bestScore = -Infinity;
  let fallback: InternationalPlayerProfile[] | null = null;
  let bestFallbackScore = -Infinity;
  // A player occurs in thousands of candidate XIs. Evaluate their roles once
  // and carry the totals down the search, retaining the original tie order.
  const options = rows.map(row => {
    const bowl = Number(isCredibleInternationalBowlingOption(row) && row.bowlingUsage !== "part_time"
      && !specialistBatter(row));
    let positions = 0;
    for (const position of profileBattingPositions(row)) {
      if (position >= 3 && position <= 7) positions |= 1 << (position - 3);
    }
    if (bowl && row.powerplayBowling >= 60) positions |= 32;
    if (bowl && row.deathBowling >= 60) positions |= 64;
    const family = bowlingFamily(row);
    const pitchFit = bowl && family && pitch ? pitch[family] * 22 : 0;
    const lowerOrderValue = bowl && row.bowling >= row.batting ? Math.max(0, Math.min(70, row.batting) - 40) * 0.14 : 0;
    const opportunity = row.id === dueDebut?.id ? 3 : 0;
    return { row, ability: selectionAbility(row), bonus: (standing[row.id] ?? 0) * 0.55 + lowerOrderValue + pitchFit + opportunity, required: Number(requiredIds.has(row.id)),
      open: Number(isInternationalOpener(row) && isInternationalBattingOption(row)), keep: Number(Boolean(row.isWicketkeeper)), bat: Number(isInternationalBattingOption(row)),
      quick: row.role === "Pace Bowler" ? bowl : 0, specialist: Number(specialistBatter(row)),
      pace: family === "pace" ? bowl : 0, spin: family === "spin" ? bowl : 0, bowl, positions };
  });
  // Sorted suffix bounds let us skip branches that cannot beat a balanced XI.
  options.sort((a,b) => (b.ability + b.bonus) - (a.ability + a.bonus));
  const prefix = [0];
  for (const option of options) prefix.push(prefix[prefix.length - 1] + option.ability + option.bonus);
  const coverage = Array.from({length:128}, (_, mask) => [1,2,4,8,16,32,64].filter(bit => mask & bit).length);
  const requiredRemaining = new Array<number>(options.length + 1).fill(0);
  for (let index = options.length - 1; index >= 0; index--) {
    requiredRemaining[index] = requiredRemaining[index + 1] + options[index].required;
  }
  const picked: InternationalPlayerProfile[] = [];
  const combinations = (start: number, ability: number, required: number, openers: number, keepers: number,
    batters: number, pace: number, spin: number, bowling: number, positions: number, quicks: number, specialists: number) => {
    const slots = 11 - picked.length;
    if (chosen && (batters + slots < 7 || bowling + slots < 5 || openers + slots < 2
      || ability + prefix[start + slots] - prefix[start] + 35 < bestScore)) return;
    const missingRequired = requiredIds.size - required;
    if (requiredRemaining[start] < missingRequired || 11 - picked.length < missingRequired) return;
    if (picked.length === 11) {
      const balance = Math.max(0, 2-quicks)*24 + Math.max(0, specialists-5)*28;
      const fallbackScore = ability - balance
        - Math.max(0, 2 - openers) * 500 - Math.max(0, 1 - keepers) * 500
        - Math.max(0, 7 - batters) * 10_000 - Math.max(0, 5 - bowling) * 10_000
        - Math.max(0, 2 - pace) * 200 - Math.max(0, 1 - spin) * 200;
      if (fallbackScore > bestFallbackScore) { bestFallbackScore = fallbackScore; fallback = [...picked]; }
      if (openers < 2 || keepers < 1 || batters < 7 || pace < 2 || spin < 1 || bowling < 5) return;
      const score = ability - balance
        + Math.min(2, bowling - 5) * 2
        + coverage[positions] * 3;
      if (score > bestScore) {
        bestScore = score;
        chosen = [...picked];
      }
      return;
    }
    const last = options.length - (11 - picked.length);
    for (let index = start; index <= last; index++) {
      const option = options[index];
      picked.push(option.row);
      combinations(index + 1, ability + option.ability + option.bonus, required + option.required, openers + option.open,
        keepers + option.keep, batters + option.bat, pace + option.pace, spin + option.spin, bowling + option.bowl, positions | option.positions,
        quicks + option.quick, specialists + option.specialist);
      picked.pop();
    }
  };
  combinations(0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0);
  if (!chosen) chosen = fallback ?? rows.slice(0, 11);
  if (unordered) return chosen.map(p => p.id);
  const optimized = optimizeTopSeven(chosen);
  const topSevenIds = new Set(optimized.order.map((row) => row.id));
  const lowerOrder = chosen.filter((row) => !topSevenIds.has(row.id)).sort((a, b) => {
    const battingDifference = Number(isInternationalBattingOption(b)) - Number(isInternationalBattingOption(a));
    return battingDifference || b.batting - a.batting || b.bowling - a.bowling;
  });
  return [...optimized.order, ...lowerOrder].slice(0, 11).map((row) => row.id);
}

function chooseCaptain(definition: InternationalTeamDefinition, profiles: InternationalPlayerProfile[], previous?: NationalTeamState, date = "9999-12-31"): InternationalPlayerProfile {
  const eligibleProfiles = profiles.filter((profile) => isT20IEligible(profile, date));
  if (previous) {
    const incumbent = eligibleProfiles.find((row) => row.id === previous.captainId);
    if (incumbent && (previous.internationalStanding[incumbent.id] ?? 0) > -4 && incumbent.age < 40 + worldRules().retirementAgeShift && roleValue(incumbent) >= definition.strength - 18) return incumbent;
  }
  const named = !previous && definition.startingCaptainName
    ? eligibleProfiles.find((row) => row.name.toLowerCase() === definition.startingCaptainName!.toLowerCase())
    : undefined;
  return named ?? [...eligibleProfiles].sort((a, b) => (roleValue(b) + b.captaincy * 0.18) - (roleValue(a) + a.captaincy * 0.18))[0];
}

function ensureInternationalReserves(state: Pick<InternationalCareerState, 'profiles' | 'season'>, definition: InternationalTeamDefinition, date: string, available?: MatchPlayerAvailable) {
  let pool = Object.values(state.profiles).filter(p => p.countryId === definition.id && isT20IEligible(p, date) &&
    (!p.fullPlayerId || available?.(p.fullPlayerId, date) !== false));
  const requirements = [
    { count: 2, slot: 2, matches: (p: InternationalPlayerProfile) => Boolean(p.isWicketkeeper) },
    { count: 3, slot: 0, matches: isInternationalOpener },
    { count: 7, slot: 3, matches: isInternationalBattingOption },
    { count: 4, slot: 6, matches: (p: InternationalPlayerProfile) => bowlingFamily(p) === "pace" && isCredibleInternationalBowlingOption(p) },
    { count: 2, slot: 9, matches: (p: InternationalPlayerProfile) => bowlingFamily(p) === "spin" && isCredibleInternationalBowlingOption(p) },
    { count: 7, slot: 4, matches: isCredibleInternationalBowlingOption },
    { count: 1, slot: 4, matches: (p: InternationalPlayerProfile) => dualSkill(p) },
    { count: 22, slot: 3, matches: (_p: InternationalPlayerProfile) => true },
  ];
  let index = 1000;
  for (const requirement of requirements) while (pool.filter(requirement.matches).length < requirement.count) {
    while (state.profiles[`intl:${definition.id}:${state.season}:${index}`]) index++;
    const profile = lightweightProfile(definition, state.season, index++, requirement.slot);
    const floor = internationalBowlingFloor(profile);
    if (requirement.slot <= 4) profile.batting = Math.max(profile.batting, floor - 5);
    if (requirement.slot >= 4) profile.bowling = Math.max(profile.bowling, floor);
    state.profiles[profile.id] = profile; pool.push(profile);
  }
  return pool;
}

function buildTeams(players: Record<string, Player>, season: number, previous?: InternationalCareerState, date = `${season - 1}-06-01`): Pick<InternationalCareerState, "teams" | "profiles"> {
  const profiles: Record<string, InternationalPlayerProfile> = {};
  const teams: Record<string, NationalTeamState> = {};
  INTERNATIONAL_TEAMS.forEach((definition) => {
    const available = definition.core
      ? Object.values(players).filter((player) => countryId(player) === definition.id).map((player) => fullProfile(player, definition.id))
      : [];
    const priorLightweights = Object.values(previous?.profiles ?? {}).filter((profile) => profile.countryId === definition.id && !profile.fullPlayerId ).map((profile) => ({ ...profile, age: profile.age + Math.max(0, season - (previous?.season ?? season)) }));
    const pool = [...available, ...priorLightweights];
    const existingCount = pool.filter((profile) => isT20IEligible(profile, date)).length;
    for (let index = existingCount; index < 22; index += 1) pool.push(lightweightProfile(definition, season, index, index - existingCount));
    const bowlingSlots = [6, 7, 8, 9, 10, 12, 13, 14, 16];
    let bowlingSlotIndex = 0;
    while (pool.filter((profile) => isT20IEligible(profile, date) && isCredibleInternationalBowlingOption(profile)).length < 7) {
      const index = 100 + bowlingSlotIndex;
      pool.push(lightweightProfile(definition, season, index, bowlingSlots[bowlingSlotIndex % bowlingSlots.length]));
      bowlingSlotIndex += 1;
    }
    pool.forEach((profile) => { profiles[profile.id] = profile; });
    const captain = chooseCaptain(definition, pool, previous?.teams[definition.id], date);
    const priorStanding = previous?.teams[definition.id]?.internationalStanding ?? {};
    const pendingDebuts = { ...(previous?.teams[definition.id]?.pendingDebuts ?? {}) };
    const prospectIds = developmentProspects(pool, players, definition);
    prospectIds.forEach((id) => {
      const callUpSeason = players[profiles[id].fullPlayerId!]?.internationalCallUpSeason ?? season;
      pendingDebuts[id] = Math.min(pendingDebuts[id] ?? callUpSeason, callUpSeason);
    });
    const squad = selectSquad(definition, pool, captain.id, priorStanding, orderedPendingDebuts(pendingDebuts, profiles).slice(0, 5), date);
    squad.forEach((id) => {
      const profile = profiles[id];
      const player = profile?.fullPlayerId ? players[profile.fullPlayerId] : undefined;
      if (player && !player.isCapped && !player.internationalDebutDate && player.internationalCallUpSeason !== undefined) pendingDebuts[id] ??= season;
    });
    const preferredXI = selectXI(squad, profiles, captain.id, pendingDebuts, season, priorStanding, date);
    const vice = squad.map((id) => profiles[id]).filter((row) => row.id !== captain.id).sort((a, b) => b.captaincy - a.captaincy)[0];
    teams[definition.id] = {
      countryId: definition.id, squad, preferredXI, captainId: captain.id, viceCaptainId: vice?.id,
      captainAppointedSeason: previous?.teams[definition.id]?.captainId === captain.id ? previous.teams[definition.id].captainAppointedSeason : season,
      captainReviewSeason: season + 2, internationalStanding: { ...priorStanding }, pendingDebuts,
      developmentDebutSeason: prospectIds.length > 0 ? season : undefined,
      seriesSquads: {},
    };
  });
  Object.values(previous?.profiles ?? {}).filter(profile => profile.isT20IRetired || profile.unavailable).forEach(profile => { profiles[profile.id] ??= profile; });
  return { teams, profiles };
}

function chooseQualifiers(season: number): string[] {
  const random = randomFor(`world-cup:${season}:qualifiers`);
  const pool = INTERNATIONAL_TEAMS.filter((row) => !row.core).map((row) => ({ ...row, key: Math.pow(random(), 1 / Math.max(1, row.strength - 54)) }));
  return pool.sort((a, b) => b.key - a.key).slice(0, 13).map((row) => row.id);
}

function createSeasonSchedule(season: number): { series: InternationalSeries[]; fixtures: InternationalFixture[]; qualifiers: string[] } {
  const series: InternationalSeries[] = [];
  const fixtures: InternationalFixture[] = [];
  const rotation = [...INTERNATIONAL_TEAMS.filter((row) => row.core).map((row) => row.id), "BYE"];
  // One international reporting year runs from the end of the previous IPL
  // through the end of the current IPL. The bilateral blocks therefore sit in
  // the previous calendar year, followed by the World Cup in Jan/Feb.
  const developmentOpponent = season % 4 === 0 ? "ZIM" : season % 4 === 2 ? "NED" : undefined;
  const cycleStartYear = season - 1;
  const roundStarts = [`${cycleStartYear}-06-10`, `${cycleStartYear}-08-05`, `${cycleStartYear}-10-05`];
  for (let round = 0; round < 3; round += 1) {
    for (let pair = 0; pair < rotation.length / 2; pair += 1) {
      const roundRotation = round === 0 && developmentOpponent ? [...rotation] : rotation;
      if (roundRotation !== rotation && developmentOpponent) {
        const bye = roundRotation.indexOf("BYE");
        const oppositeIndia = rotation.length - 1 - rotation.indexOf("IND");
        roundRotation[bye] = roundRotation[oppositeIndia];
        roundRotation[oppositeIndia] = developmentOpponent;
      }
      const left = roundRotation[pair]; const right = roundRotation[rotation.length - 1 - pair];
      if (left === "BYE" || right === "BYE") continue;
      const development = round === 0 && (left === developmentOpponent || right === developmentOpponent);
      const host = development ? "IND" : (round + pair + season) % 2 === 0 ? left : right;
      const away = host === left ? right : left;
      const matchCount: 3 | 5 = TOP_FOUR.has(host) || TOP_FOUR.has(away) ? 5 : 3;
      const id = `intl:${season}:${round}:${host}:${away}`;
      const start = addDays(roundStarts[round], pair * 2);
      const fixtureIds: string[] = [];
      for (let match = 1; match <= matchCount; match += 1) {
        const fixtureId = `${id}:${match}`; fixtureIds.push(fixtureId);
        fixtures.push({ id: fixtureId, seriesId: id, date: addDays(start, (match - 1) * 3), matchNumber: match, teamA: host, teamB: away, ...bilateralVenue(host, match, round + pair + season), stage: "bilateral", played: false });
      }
      series.push({ id, season, hostCountry: host, touringCountry: away, matchCount, fixtureIds, developmentTeamId: development ? "IND" : undefined, homeWins: 0, awayWins: 0, completed: false });
    }
    const fixed = rotation[0]; const rest = rotation.slice(1); rest.unshift(rest.pop()!); rotation.splice(0, rotation.length, fixed, ...rest);
  }
  const qualifiers = season % 2 === 0 ? chooseQualifiers(season) : [];
  if (qualifiers.length) {
    const participants = [...Array.from(CORE), ...qualifiers];
    const random = randomFor(`world-cup:${season}:draw`);
    participants.sort(() => random() - 0.5);
    for (let group = 0; group < 4; group += 1) {
      const ids = participants.slice(group * 5, group * 5 + 5);
      let game = 0;
      for (let a = 0; a < ids.length; a += 1) for (let b = a + 1; b < ids.length; b += 1) {
        const id = `wc:${season}:g${group + 1}:${game++}`;
        fixtures.push({ id, seriesId: `wc:${season}:group:${group + 1}`, date: addDays(`${season}-01-12`, group * 2 + game), matchNumber: game, teamA: ids[a], teamB: ids[b], ...worldCupVenue(season, group * 3 + game - 1), stage: "world-cup-group", played: false });
      }
    }
  }
  return { series, fixtures, qualifiers };
}

export function internationalProgrammePreview(season: number): Pick<InternationalCareerState, "series" | "fixtures"> {
  const schedule = createSeasonSchedule(season);
  return { series: schedule.series, fixtures: schedule.fixtures };
}

export function internationalSeasonForDate(iplSeason: number, currentDate: string): number {
  const calendarYear = Number(currentDate.slice(0, 4));
  if (!Number.isFinite(calendarYear)) return iplSeason;
  // The international statistical year changes after the IPL window. Its
  // programme is announced earlier, but matches from June belong to the next
  // IPL-final-to-IPL-final reporting period.
  const nextWindowHasStarted = currentDate >= `${calendarYear}-06-01`;
  return Math.max(iplSeason, nextWindowHasStarted ? calendarYear + 1 : calendarYear);
}

function groupLeaders(fixtures: InternationalFixture[], seriesId: string): string[] {
  const games = fixtures.filter((fixture) => fixture.seriesId === seriesId);
  const ids = Array.from(new Set(games.flatMap((fixture) => [fixture.teamA, fixture.teamB])));
  return ids.map((id) => ({ id, wins: games.filter((fixture) => fixture.winner === id).length, strength: team(id).strength }))
    .sort((a, b) => b.wins - a.wins || b.strength - a.strength).slice(0, 2).map((row) => row.id);
}

function addWorldCupStages(career: InternationalCareerState): boolean {
  if (!career.qualifiers.length) return false;
  const groupGames = career.fixtures.filter((fixture) => fixture.stage === "world-cup-group");
  if (groupGames.length && groupGames.every((fixture) => fixture.played) && !career.fixtures.some((fixture) => fixture.stage === "super-eight")) {
    const qualifiers = [1, 2, 3, 4].flatMap((group) => groupLeaders(career.fixtures, `wc:${career.season}:group:${group}`));
    const pools = [qualifiers.filter((_, index) => index % 2 === 0), qualifiers.filter((_, index) => index % 2 === 1)];
    pools.forEach((ids, group) => { let game = 0; for (let a = 0; a < 4; a += 1) for (let b = a + 1; b < 4; b += 1) { const id = `wc:${career.season}:s${group + 1}:${game++}`; career.fixtures.push({ id, seriesId: `wc:${career.season}:super:${group + 1}`, date: addDays(`${career.season}-02-05`, group * 2 + game), matchNumber: game, teamA: ids[a], teamB: ids[b], ...worldCupVenue(career.season, group * 3 + game + 2), stage: "super-eight", played: false }); } });
    return true;
  }
  const superGames = career.fixtures.filter((fixture) => fixture.stage === "super-eight");
  if (superGames.length && superGames.every((fixture) => fixture.played) && !career.fixtures.some((fixture) => fixture.stage === "semi-final")) {
    const first = groupLeaders(career.fixtures, `wc:${career.season}:super:1`); const second = groupLeaders(career.fixtures, `wc:${career.season}:super:2`);
    [[first[0], second[1]], [second[0], first[1]]].forEach((ids, index) => career.fixtures.push({ id: `wc:${career.season}:semi:${index + 1}`, seriesId: `wc:${career.season}:knockout`, date: addDays(`${career.season}-02-20`, index * 2), matchNumber: index + 1, teamA: ids[0], teamB: ids[1], ...worldCupVenue(career.season, index, "semi-final"), stage: "semi-final", played: false }));
    return true;
  }
  const semis = career.fixtures.filter((fixture) => fixture.stage === "semi-final");
  if (semis.length === 2 && semis.every((fixture) => fixture.played) && !career.fixtures.some((fixture) => fixture.stage === "final")) {
    career.fixtures.push({ id: `wc:${career.season}:final`, seriesId: `wc:${career.season}:knockout`, date: `${career.season}-02-25`, matchNumber: 1, teamA: semis[0].winner!, teamB: semis[1].winner!, ...worldCupVenue(career.season, 0, "final"), stage: "final", played: false }); return true;
  }
  return false;
}

function simulateInnings(
  batting: InternationalPlayerProfile[],
  bowling: InternationalPlayerProfile[],
  seed: string,
  players: Record<string, Player>,
  knockout: boolean,
  pitch: MatchPitchProfile,
  pitchRuns: number,
  target?: number,
  superOver = false,
): { score: [number, number]; card: InternationalInningsScorecard; stats: Record<string, InternationalPlayerStats> } {
  const { bowlers, pairs } = internationalAttack(bowling);
  const { runs, wickets, card } = simulateSmatInnings(batting, bowlers, randomFor(seed), pitchRuns * 0.0023, {
    players, target, final: knockout, profile: pitch, superOver,
    phaseLeaders: pairs.map(pair => pair.map(p => p.id)),
    boundaryBoost: 0.026, wicketAdjustment: -0.014, matchupScale: 0.65,
  });
  const stats: Record<string, InternationalPlayerStats> = {};
  const battingRows: InternationalInningsScorecard["batting"] = [];
  const bowlingRows: InternationalInningsScorecard["bowling"] = [];
  for (let index = 0; index < card.batting.length; index++) {
    const batter = card.batting[index];
    const row = EMPTY_STATS();
    row.matches = 1;
    if (index < (card.battersUsed ?? 0)) {
      row.innings = 1;
      row.runs = batter.runs;
      row.balls = batter.balls;
      row.highestScore = batter.runs;
      row.notOuts = Number(!batter.dismissed);
      battingRows.push([batter.playerId, batter.runs, batter.balls, batter.dismissed ? 1 : 0]);
    }
    stats[batter.playerId] = row;
  }
  for (const bowler of card.bowling) {
    const row = EMPTY_STATS();
    row.matches = 1;
    row.bowlingInnings = 1;
    row.bowlingBalls = bowler.balls;
    row.runsConceded = bowler.runs;
    row.wickets = bowler.wickets;
    row.bestBowlingWickets = bowler.wickets;
    row.bestBowlingRuns = bowler.runs;
    stats[bowler.playerId] = row;
    bowlingRows.push([bowler.playerId, bowler.balls, bowler.runs, bowler.wickets]);
  }
  return { score: [runs, wickets], card: { batting: battingRows, bowling: bowlingRows, extras: card.extras }, stats };
}

function mergeStats(target: Record<string, InternationalPlayerStats>, additions: Record<string, InternationalPlayerStats>) {
  Object.entries(additions).forEach(([id, row]) => {
    const current = target[id] ?? EMPTY_STATS();
    current.matches += row.matches; current.innings += row.innings; current.runs += row.runs; current.balls += row.balls; current.notOuts += row.notOuts;
    current.highestScore = Math.max(current.highestScore, row.highestScore); current.bowlingInnings += row.bowlingInnings; current.bowlingBalls += row.bowlingBalls;
    current.runsConceded += row.runsConceded; current.wickets += row.wickets;
    if (row.bestBowlingWickets > current.bestBowlingWickets || (row.bestBowlingWickets === current.bestBowlingWickets && row.bestBowlingRuns < current.bestBowlingRuns)) { current.bestBowlingWickets = row.bestBowlingWickets; current.bestBowlingRuns = row.bestBowlingRuns; }
    target[id] = current;
  });
}

function repairAppearanceCounts(stats: Record<string, InternationalPlayerStats>, fixtures: InternationalFixture[], carried: Record<string, number> = {}): void {
  const appearances: Record<string, number> = { ...carried };
  fixtures.forEach((fixture) => {
    if (!fixture.played) return;
    new Set([...(fixture.xiA ?? []), ...(fixture.xiB ?? [])]).forEach((id) => {
      appearances[id] = (appearances[id] ?? 0) + 1;
    });
  });
  Object.entries(stats).forEach(([id, row]) => {
    if (appearances[id] !== undefined) row.matches = appearances[id];
  });
}

function repairInternationalEligibility(career: InternationalCareerState, date: string) {
  for (const nationalTeam of Object.values(career.teams)) {
    const definition = team(nationalTeam.countryId);
    const pool = ensureInternationalReserves(career, definition, date);
    const eligible = (id: string) => Boolean(career.profiles[id] && isT20IEligible(career.profiles[id], date));
    if (!eligible(nationalTeam.captainId)) {
      nationalTeam.captainId = chooseCaptain(definition, pool, nationalTeam, date).id;
      nationalTeam.captainAppointedSeason = career.season;
      nationalTeam.captainReviewSeason = career.season + 2;
    }
    if (!nationalTeam.viceCaptainId || !eligible(nationalTeam.viceCaptainId) || nationalTeam.viceCaptainId === nationalTeam.captainId)
      nationalTeam.viceCaptainId = [...pool].filter(p => p.id !== nationalTeam.captainId).sort((a,b) => b.captaincy-a.captaincy)[0]?.id;
    Object.keys(nationalTeam.pendingDebuts).filter(id => !eligible(id)).forEach(id => delete nationalTeam.pendingDebuts[id]);
    for (const [key, squad] of Object.entries(nationalTeam.seriesSquads ?? {})) if (!squad.every(eligible)) delete nationalTeam.seriesSquads![key];
    if (!nationalTeam.squad.every(eligible)) nationalTeam.squad = selectSquad(definition, pool, nationalTeam.captainId, nationalTeam.internationalStanding, [], date);
    if (!nationalTeam.preferredXI.every(eligible)) nationalTeam.preferredXI = selectXI(nationalTeam.squad, career.profiles, nationalTeam.captainId, nationalTeam.pendingDebuts, career.season, nationalTeam.internationalStanding, date);
  }
}

function replaceInjuredSquadMembers(state: InternationalCareerState, definition: InternationalTeamDefinition, nationalTeam: NationalTeamState,
  registration: string[], date: string, available?: MatchPlayerAvailable): boolean {
  const injured = registration.filter(id => {
    const profile = state.profiles[id];
    return profile?.fullPlayerId && isT20IEligible(profile, date) && available?.(profile.fullPlayerId, date) === false;
  });
  if (!injured.length) return false;
  const pool = ensureInternationalReserves(state, definition, date, available);
  const registered = new Set(registration);
  const reserves = pool.filter(profile => !registered.has(profile.id));
  const replacements = new Map<string, string>();
  for (const id of injured) {
    const missing = state.profiles[id];
    const fit = (profile: InternationalPlayerProfile) => selectionAbility(profile)
      + (nationalTeam.internationalStanding[profile.id] ?? 0)
      + 12 * Number(isInternationalBattingOption(missing) && isInternationalBattingOption(profile))
      + 12 * Number(Boolean(bowlingFamily(missing)) && bowlingFamily(profile) === bowlingFamily(missing))
      + 18 * Number(Boolean(missing.isWicketkeeper && profile.isWicketkeeper))
      + 18 * Number(isInternationalOpener(missing) && isInternationalOpener(profile))
      + 18 * Number(isCredibleInternationalBowlingOption(missing) && isCredibleInternationalBowlingOption(profile));
    reserves.sort((a, b) => fit(b) - fit(a) || a.id.localeCompare(b.id));
    const replacement = reserves.shift();
    if (replacement) replacements.set(id, replacement.id);
  }
  const eligibleIds = new Set(pool.map(profile => profile.id));
  nationalTeam.squad = registration.map(id => replacements.get(id) ?? id).filter(id => eligibleIds.has(id));
  nationalTeam.injuryOriginalSquad = registration;
  nationalTeam.injuryReplacementIds = Array.from(replacements.values());
  return true;
}

function squadForFixture(fixture: InternationalFixture, state: InternationalCareerState, countryId: string, players: Record<string, Player>, available?: MatchPlayerAvailable): string[] {
  const nationalTeam = state.teams[countryId];
  const definition = team(countryId);
  const eligiblePool = ensureInternationalReserves(state, definition, fixture.date, available);
  if (!state.profiles[nationalTeam.captainId] || !isT20IEligible(state.profiles[nationalTeam.captainId], fixture.date)) nationalTeam.captainId = chooseCaptain(definition, eligiblePool, nationalTeam, fixture.date).id;
  nationalTeam.seriesSquads ??= {};
  const squadKey = fixture.stage === "bilateral" ? fixture.seriesId : `wc:${state.season}`;
  const eligibleIds = new Set(eligiblePool.map(profile => profile.id));
  const registeredSquad = nationalTeam.seriesSquads[squadKey];
  const originalSquad = registeredSquad ?? nationalTeam.injuryOriginalSquad ?? nationalTeam.squad;
  if (replaceInjuredSquadMembers(state, definition, nationalTeam, originalSquad, fixture.date, available)) {
    nationalTeam.seriesSquads[squadKey] ??= originalSquad;
    return nationalTeam.squad;
  }
  nationalTeam.injuryOriginalSquad = undefined;
  nationalTeam.injuryReplacementIds = [];
  if (registeredSquad?.every(id => eligibleIds.has(id))) {
    nationalTeam.squad = registeredSquad;
    return nationalTeam.squad;
  }
  const pool = eligiblePool;
  const worldCup = fixture.stage !== "bilateral";
  const opponentId = fixture.teamA === countryId ? fixture.teamB : fixture.teamA;
  const lowerStakes = !worldCup && definition.strength - team(opponentId).strength >= 6;
  const series = state.series.find(row => row.id === fixture.seriesId);
  const development = series?.developmentTeamId === countryId && lowerStakes
    && (state.rankings[countryId] ?? definition.strength) - (state.rankings[opponentId] ?? team(opponentId).strength) >= 6;
  const restLimit = development ? 5 : lowerStakes ? 3 : 1;
  const resting = new Set<string>();
  if (!worldCup) {
    const windowStart = addDays(fixture.date, -35);
    const regulars = pool.filter((profile) => profile.id !== nationalTeam.captainId
      && (!profile.fullPlayerId || players[profile.fullPlayerId]?.isCapped));
    const canRest = (candidate: InternationalPlayerProfile) => {
      const remaining = pool.filter((profile) => profile.id !== candidate.id && !resting.has(profile.id));
      return remaining.filter(isInternationalOpener).length >= 2
        && remaining.filter((profile) => profile.isWicketkeeper).length >= 1
        && remaining.filter(isInternationalBattingOption).length >= 7
        && remaining.filter(isCredibleInternationalBowlingOption).length >= 5
        && remaining.filter((profile) => bowlingFamily(profile) === "pace" && isCredibleInternationalBowlingOption(profile)).length >= 2
        && remaining.filter((profile) => bowlingFamily(profile) === "spin" && isCredibleInternationalBowlingOption(profile)).length >= 1;
    };
    const recent = state.fixtures.filter(f => f.played && f.date >= windowStart
      && (f.teamA === countryId || f.teamB === countryId));
    const workload = (p: InternationalPlayerProfile) => {
      const appearances = recent.filter(f => (f.teamA === countryId ? f.xiA : f.xiB)?.includes(p.id)).length;
      return appearances + (p.age >= 33 ? 1 : 0) + (isCredibleInternationalBowlingOption(p) ? 0.5 : 0);
    };
    const busy = regulars.filter(p => nationalTeam.preferredXI.includes(p.id)).map(p => ({ p, load: workload(p) })).filter(entry => entry.load >= (development ? 0 : lowerStakes ? 3 : 5))
      .sort((a,b) => b.load - a.load);
    for (const { p } of busy) {
      if (resting.size >= restLimit || pool.length - resting.size <= 17) break;
      if (canRest(p)) resting.add(p.id);
    }
  }
  const eligible = pool.filter((profile) => !resting.has(profile.id));
  const seriesMatches = state.series.find((series) => series.id === fixture.seriesId)?.matchCount
    ?? state.fixtures.filter((row) => row.seriesId === fixture.seriesId).length;
  const pending = worldCup ? [] : orderedPendingDebuts(nationalTeam.pendingDebuts, state.profiles)
    .filter((id) => eligible.some((profile) => profile.id === id))
    .filter(id => {
      const playerId = state.profiles[id]?.fullPlayerId;
      return !playerId || !players[playerId]?.internationalDebutDate;
    })
    .sort((a, b) => development ? Number(state.profiles[b].age <= 25) - Number(state.profiles[a].age <= 25) : 0)
    .slice(0, Math.min(seriesMatches, development ? 5 : lowerStakes ? 3 : 2));
  const selectionStanding = { ...nationalTeam.internationalStanding };
  const tour = state.fixtures.filter(f => worldCup ? f.stage !== "bilateral" : f.seriesId === fixture.seriesId);
  const pitches = tour.map(f => internationalMatchVenues.pitch(f.pitchId)?.profile ?? balancedMatchPitch);
  for (const p of eligible) {
    const family = bowlingFamily(p);
    const conditions = family && isCredibleInternationalBowlingOption(p)
      ? pitches.reduce((total, pitch) => total + pitch[family], 0) / Math.max(1, pitches.length) : 0;
    selectionStanding[p.id] = (selectionStanding[p.id] ?? 0) + conditions * 16;
  }
  const squad = selectSquad(definition, eligible, nationalTeam.captainId, selectionStanding, pending, fixture.date, development ? 5 : lowerStakes ? 2 : 0);
  // Retain the registration if its absences are temporary so recovered players can return.
  if (!registeredSquad?.every(id => state.profiles[id] && isT20IEligible(state.profiles[id], fixture.date))) {
    nationalTeam.seriesSquads[squadKey] = squad;
  }
  nationalTeam.seriesRested ??= {};
  nationalTeam.seriesRested[squadKey] = Array.from(resting);
  nationalTeam.latestSelection = {
    key: squadKey,
    unavailable: Object.values(state.profiles).filter(p => p.countryId === countryId && p.fullPlayerId
      && isT20IEligible(p, fixture.date) && !eligibleIds.has(p.id)).map(p => p.id),
    reserves: eligible.filter(p => !squad.includes(p.id))
      .sort((a,b) => selectionAbility(b) + selectionStanding[b.id] - selectionAbility(a) - selectionStanding[a.id])
      .slice(0, 3).map(p => p.id),
  };
  nationalTeam.squad = squad;
  return squad;
}

export function orderedInternationalRankings(rankings: Record<string, number>) {
  return Object.entries(rankings).sort((a, b) => b[1] - a[1]);
}

function rankPositions(rankings: Record<string, number>) {
  return Object.fromEntries(orderedInternationalRankings(rankings).map(([id], index) => [id, index + 1]));
}

function applyRankingResult(rankings: Record<string, number>, fixture: InternationalFixture, winner: string) {
  const ratingA = rankings[fixture.teamA] ?? team(fixture.teamA).strength;
  const ratingB = rankings[fixture.teamB] ?? team(fixture.teamB).strength;
  const expectedA = 1 / (1 + 10 ** ((ratingB - ratingA) / 18));
  const actualA = winner === fixture.teamA ? 1 : 0;
  const importance = fixture.stage === "bilateral" ? 1 : fixture.stage === "final" ? 1.5 : 1.2;
  const movement = Math.max(-2.5, Math.min(2.5, (actualA - expectedA) * 2.4 * importance));
  rankings[fixture.teamA] = Math.round((ratingA + movement) * 100) / 100;
  rankings[fixture.teamB] = Math.round((ratingB - movement) * 100) / 100;
}

export function internationalRankingMovement(career: InternationalCareerState): Record<string, number> {
  let baseline = career.rankingsBeforeMatchday;
  if (!baseline) {
    // Legacy saves can supply a baseline when their retained results reproduce the published ratings.
    const fixtures = [...career.history.flatMap(archive => archive.fixtures), ...career.fixtures]
      .filter(fixture => fixture.played && fixture.winner)
      .sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
    const date = fixtures.at(-1)?.date;
    if (!date) return {};
    const replayed = initialInternationalRankings();
    for (const fixture of fixtures) {
      if (!baseline && fixture.date === date) baseline = { date, positions: rankPositions(replayed) };
      applyRankingResult(replayed, fixture, fixture.winner!);
    }
    if (Object.entries(career.rankings).some(([id, rating]) => replayed[id] !== rating)) return {};
  }
  const previous = baseline?.positions ?? {};
  return Object.fromEntries(orderedInternationalRankings(career.rankings)
    .flatMap(([id], index) => previous[id] === undefined ? [] : [[id, previous[id] - index - 1] as const]));
}

function initialInternationalRankings() {
  return Object.fromEntries(INTERNATIONAL_TEAMS.map(row => [row.id, row.strength]));
}

function simulateFixture(fixture: InternationalFixture, state: InternationalCareerState, players: Record<string, Player>, available?: MatchPlayerAvailable): { fixture: InternationalFixture; playerUpdates: Record<string, Player> } {
  const home = state.teams[fixture.teamA]; const away = state.teams[fixture.teamB];
  const squadKey = fixture.stage === "bilateral" ? fixture.seriesId : `wc:${state.season}`;
  const homeRegistration = home.seriesSquads?.[squadKey] ?? home.injuryOriginalSquad ?? home.squad;
  const awayRegistration = away.seriesSquads?.[squadKey] ?? away.injuryOriginalSquad ?? away.squad;
  const homeSquad = squadForFixture(fixture, state, fixture.teamA, players, available);
  const awaySquad = squadForFixture(fixture, state, fixture.teamB, players, available);
  const rotationStanding = (nationalTeam: NationalTeamState) => {
    if (fixture.stage !== "bilateral") return nationalTeam.internationalStanding;
    const adjusted = { ...nationalTeam.internationalStanding };
    const series = state.series.find(s => s.id === fixture.seriesId);
    const decided = series && Math.max(series.homeWins, series.awayWins) > series.matchCount / 2;
    (nationalTeam === home ? homeSquad : awaySquad).forEach((id) => {
      // Recent appearances give a bench player a realistic opening without
      // displacing a clearly stronger first-choice player.
      adjusted[id] = (adjusted[id] ?? 0) - Math.min(decided ? 14 : 9, (state.seasonStats[id]?.matches ?? 0) * (decided ? 3 : 1.5));
    });
    return adjusted;
  };
  const pitch = internationalMatchVenues.pitch(fixture.pitchId)?.profile ?? balancedMatchPitch;
  const matchCaptain = (squad: string[], nationalTeam: NationalTeamState) =>
    squad.includes(nationalTeam.captainId) ? nationalTeam.captainId
      : [...squad].sort((a, b) => state.profiles[b].captaincy - state.profiles[a].captaincy)[0];
  const captainA = matchCaptain(homeSquad, home);
  const captainB = matchCaptain(awaySquad, away);
  function selectMatchXI(nationalTeam: NationalTeamState, squad: string[], captain: string, country: string, registration: string[]) {
    const standing = rotationStanding(nationalTeam);
    const series = state.series.find(row => row.id === fixture.seriesId);
    const development = series?.developmentTeamId === country
      && (state.rankings[country] ?? team(country).strength)
        - (state.rankings[fixture.teamA === country ? fixture.teamB : fixture.teamA] ?? 0) >= 6;
    const pending = fixture.stage === "bilateral" ? nationalTeam.pendingDebuts : {};
    if (development) {
      const opening = state.fixtures.find(row => row.seriesId === fixture.seriesId)?.date ?? fixture.date;
      const prospects = squad.filter(id => {
        const player = players[state.profiles[id].fullPlayerId ?? ""];
        return pending[id] !== undefined || Boolean(player?.internationalDebutDate && player.internationalDebutDate >= opening);
      });
      const appearances: Record<string, number> = {};
      for (const match of state.fixtures) {
        if (!match.played || match.seriesId !== fixture.seriesId) continue;
        for (const id of (match.teamA === country ? match.xiA : match.xiB) ?? []) appearances[id] = (appearances[id] ?? 0) + 1;
      }
      for (const id of prospects.sort((a,b) => (appearances[a] ?? 0) - (appearances[b] ?? 0)).filter(id => (appearances[id] ?? 0) < 2).slice(0, 3)) {
        standing[id] = (standing[id] ?? 0) + 32;
      }
    }
    const pick = (ids: string[], debuts = pending) => selectXI(ids, state.profiles, captain, debuts, state.season, standing, fixture.date, pitch, players);
    const balanced = (ids: string[]) => ids.length === 11 && ids.some(id => state.profiles[id].isWicketkeeper)
      && ids.filter(id => isInternationalOpener(state.profiles[id]) && isInternationalBattingOption(state.profiles[id])).length >= 2
      && ids.filter(id => isInternationalBattingOption(state.profiles[id])).length >= 7
      && ids.filter(id => isCredibleInternationalBowlingOption(state.profiles[id])).length >= 5;
    const absent = registration.filter(id => {
      const playerId = state.profiles[id]?.fullPlayerId;
      return playerId && available?.(playerId, fixture.date) === false;
    });
    let xi = pick(squad);
    const callUps: string[] = [];
    if (!balanced(xi)) {
      const pool = ensureInternationalReserves(state, team(country), fixture.date, available)
        .sort((a, b) => selectionAbility(b) - selectionAbility(a));
      const candidates = new Set(squad);
      const addCover = (test: (profile: InternationalPlayerProfile) => boolean, count: number) => {
        for (const player of pool.filter(test).slice(0, count)) candidates.add(player.id);
      };
      addCover(isInternationalOpener, 2);
      addCover(p => Boolean(p.isWicketkeeper), 1);
      addCover(isInternationalBattingOption, 8);
      addCover(isCredibleInternationalBowlingOption, 6);
      addCover(dualSkill, 2);
      // Keep the retry bounded. Include role cover, the match captain and the incumbent XI.
      const reserves = Array.from(candidates).filter(id => !xi.includes(id))
        .sort((a, b) => {
          const fit = (id: string) => Number(isInternationalBattingOption(state.profiles[id])) + Number(isCredibleInternationalBowlingOption(state.profiles[id]));
          return fit(b) - fit(a) || selectionAbility(state.profiles[b]) - selectionAbility(state.profiles[a]);
        });
      const expanded = [...xi, ...reserves.slice(0, 8)];
      let replacementXI = pick(expanded, {});
      if (!balanced(replacementXI)) {
        const chosen = new Set<string>();
        const add = (test: (profile: InternationalPlayerProfile) => boolean, count: number) => {
          pool.filter(profile => !chosen.has(profile.id) && test(profile)).slice(0, count)
            .forEach(profile => chosen.add(profile.id));
        };
        const specialist = (profile: InternationalPlayerProfile) =>
          !isInternationalBattingOption(profile) && isCredibleInternationalBowlingOption(profile);
        add(profile => specialist(profile) && bowlingFamily(profile) === "pace", 2);
        add(profile => specialist(profile) && bowlingFamily(profile) === "spin", 1);
        add(specialist, 4 - chosen.size);
        add(dualSkill, 1);
        add(profile => Boolean(profile.isWicketkeeper), 1);
        add(profile => isInternationalBattingOption(profile) && isInternationalOpener(profile), 2);
        add(isInternationalBattingOption, 11 - chosen.size);
        const emergencySquad = Array.from(chosen);
        const emergencyCaptain = emergencySquad.includes(captain) ? captain
          : [...emergencySquad].sort((a, b) => state.profiles[b].captaincy - state.profiles[a].captaincy)[0];
        replacementXI = selectXI(emergencySquad, state.profiles, emergencyCaptain, {}, state.season, standing, fixture.date, pitch, players);
      }
      if (balanced(replacementXI)) {
        xi = replacementXI;
        callUps.push(...xi.filter(id => !squad.includes(id)));
      }
    }
    if (callUps.length) {
      const selected = new Set(xi);
      const retained = squad.filter(id => !selected.has(id)).slice(0, Math.max(0, 17 - xi.length));
      nationalTeam.squad = [...xi, ...retained];
    }
    if (absent.length && callUps.length) {
      nationalTeam.injuryReplacementIds = Array.from(new Set([...(nationalTeam.injuryReplacementIds ?? []), ...callUps]));
    }
    return xi;
  }
  const xiA = selectMatchXI(home, homeSquad, captainA, fixture.teamA, homeRegistration);
  const xiB = selectMatchXI(away, awaySquad, captainB, fixture.teamB, awayRegistration);
  home.preferredXI = xiA;
  away.preferredXI = xiB;
  const battingA = xiA.map(id => state.profiles[id]);
  const battingB = xiB.map(id => state.profiles[id]);
  const knockout = fixture.stage === "semi-final" || fixture.stage === "final";
  const pitchRuns = pitch.runs + (randomFor(`${fixture.id}:pitch`)() - 0.5) * 6;
  const inningsA = simulateInnings(battingA, battingB, `${fixture.id}:a`, players, knockout, pitch, pitchRuns);
  const inningsB = simulateInnings(battingB, battingA, `${fixture.id}:b`, players, knockout, pitch, pitchRuns, inningsA.score[0] + 1);
  let winner = inningsB.score[0] > inningsA.score[0] ? fixture.teamB : fixture.teamA;
  if (inningsA.score[0] === inningsB.score[0]) {
    for (let round = 0; ; round++) {
      const replyFirst = round % 2 === 0;
      const first = replyFirst ? battingB : battingA;
      const second = replyFirst ? battingA : battingB;
      const opening = simulateInnings(first, second, `${fixture.id}:super:${round}:first`, players, knockout, pitch, pitchRuns, undefined, true);
      const chase = simulateInnings(second, first, `${fixture.id}:super:${round}:chase`, players, knockout, pitch, pitchRuns, opening.score[0] + 1, true);
      if (opening.score[0] === chase.score[0]) continue;
      winner = (opening.score[0] > chase.score[0]) === replyFirst ? fixture.teamB : fixture.teamA;
      break;
    }
  }
  if (state.rankingsBeforeMatchday?.date !== fixture.date) {
    state.rankingsBeforeMatchday = { date: fixture.date, positions: rankPositions(state.rankings) };
  }
  applyRankingResult(state.rankings, fixture, winner);
  const matchStats: Record<string, InternationalPlayerStats> = {};
  mergeStats(matchStats, inningsA.stats); mergeStats(matchStats, inningsB.stats);
  Object.values(matchStats).forEach((row) => { row.matches = Math.min(1, row.matches); });
  mergeStats(state.careerStats, matchStats);
  mergeStats(state.seasonStats, matchStats);
  for (const [id, row] of Object.entries(matchStats)) {
    const profile = state.profiles[id]; if (!profile) continue;
    const standing = state.teams[profile.countryId].internationalStanding;
    const battingImpact = row.innings ? (row.runs - row.balls * 1.3) / 18 + row.runs / 50 - (row.notOuts ? 0 : 0.55) : 0;
    const bowlingImpact = row.wickets * 0.85 + (row.bowlingBalls * 1.4 - row.runsConceded) / 16 - row.bowlingBalls / 40;
    const opponent = profile.countryId === fixture.teamA ? fixture.teamB : fixture.teamA;
    const difficulty = Math.max(0.8, Math.min(1.15, team(opponent).strength / 80));
    const matchImpact = Math.max(-1.5, Math.min(3, (battingImpact + bowlingImpact) * difficulty));
    standing[id] = Math.max(-5, Math.min(8, (standing[id] ?? 0) * 0.9 + matchImpact));
  }
  const updates: Record<string, Player> = {};
  [...xiA, ...xiB].forEach((id) => {
    const profile = state.profiles[id]; if (!profile?.fullPlayerId) return;
    delete state.teams[profile.countryId].pendingDebuts[id];
    const player = players[profile.fullPlayerId]; if (!player || player.internationalDebutDate) return;
    updates[player.id] = {
      ...player,
      isCapped: true,
      internationalCallUpSeason: player.internationalCallUpSeason ?? state.season - 1,
      internationalDebutDate: fixture.date,
      internationalDebutSeason: state.season,
      internationalDebutCountry: player.internationalDebutCountry ?? team(profile.countryId).name,
    };
  });
  const all = [...xiA, ...xiB]; const potm = all.sort((a, b) => (matchStats[b]?.runs ?? 0) + (matchStats[b]?.wickets ?? 0) * 22 - ((matchStats[a]?.runs ?? 0) + (matchStats[a]?.wickets ?? 0) * 22))[0];
  const captainInXI = (xi: string[], captain: string) => xi.includes(captain) ? captain
    : [...xi].sort((a, b) => state.profiles[b].captaincy - state.profiles[a].captaincy)[0];
  return { fixture: { ...fixture, played: true, winner, wonInSuperOver: inningsA.score[0] === inningsB.score[0] || undefined, scoreA: inningsA.score, scoreB: inningsB.score, xiA, xiB, captainA: captainInXI(xiA, captainA), captainB: captainInXI(xiB, captainB), playerOfTheMatchId: potm, scorecard: [inningsA.card, inningsB.card] }, playerUpdates: updates };
}

export function createInternationalCareer(season: number, players: Record<string, Player>, seed = "international"): InternationalCareerState {
  const roster = buildTeams(players, season); const schedule = createSeasonSchedule(season);
  return { version: 1, nameRevision: 1, lineupRevision: INTERNATIONAL_SELECTION_REVISION, venueRevision: INTERNATIONAL_VENUE_REVISION, seed, retirements: [], season, ...roster, ...schedule, careerStats: {}, seasonStats: {}, rankings: initialInternationalRankings(), history: [] };
}

/**
 * Calendar ticks are extremely frequent during IPL fast-forwarding. Most of
 * them cannot change international state, so avoid cloning and rebuilding the
 * entire international career until a fixture, reporting-year boundary, or
 * newly eligible player requires a squad refresh.
 */
export function internationalCareerNeedsReconcile(
  state: InternationalCareerState,
  season: number,
  currentDate: string,
  players?: Record<string, Player>,
): boolean {
  if (state.lineupRevision !== INTERNATIONAL_SELECTION_REVISION) return true;
  if (state.venueRevision !== INTERNATIONAL_VENUE_REVISION) return true;
  if (state.season < internationalSeasonForDate(season, currentDate)) return true;
  if (state.fixtures.some((fixture) => !fixture.played && fixture.date <= currentDate)) return true;
  if (!players) return false;
  return Object.values(players).some((player) => {
    if (!player.t20iRetirement && sourceT20IRetirement(player.id, false).t20iRetirement) return true;
    const profile = state.profiles[`full:${player.id}`];
    if (profile && (JSON.stringify([profile.isT20IRetired, profile.t20iRetirement]) !== JSON.stringify([player.isT20IRetired, player.t20iRetirement])
      || profile.age !== player.age + state.season - season
      || isT20IRetiredOn(profile, currentDate) !== isT20IRetiredOn(profile, state.reconciledOn ?? `${state.season - 1}-06-01`))) return true;
    if (player.isCapped && player.internationalDebutSeason !== undefined && !player.internationalDebutDate
      && (player.t20iStats?.matches ?? 0) === 0) return true;
    const id = countryId(player);
    if (!id || !CORE.has(id)) return false;
    const profileId = `full:${player.id}`;
    const nationalTeam = state.teams[id];
    if (!nationalTeam || player.internationalDebutDate || player.isT20IRetired) return false;
    if (nationalTeam.pendingDebuts[profileId]) return false;
    if ((state.careerStats[profileId]?.matches ?? 0) > 0) return false;
    const rating = Math.max(player.currentBatting ?? 0, player.currentBowling ?? 0)
      + Number(Boolean(player.isWicketkeeper || player.role === "WK-Batsman" && !player.isPartTimeWk)) * 2;
    return qualifiesForInternationalCallUp(player, team(id), rating)
      || (player.internationalCallUpSeason !== undefined && player.internationalCallUpSeason >= state.season - 1);
  });
}

// The outer reconciliation already owns a private copy of the career and its archive.
function reconcileInternationalWindow(career: InternationalCareerState, currentDate: string, players: Record<string, Player>, available?: MatchPlayerAvailable, medicalCheck?: MatchMedicalCheck, context?: InternationalSelectionContext): { state: InternationalCareerState; playerUpdates: Record<string, Player> } {
  const season = career.season;
  const playerUpdates: Record<string, Player> = {};
  Object.values(players).forEach((player) => {
    if (!player.isCapped || player.internationalDebutSeason === undefined || player.internationalDebutDate
      || (player.t20iStats?.matches ?? 0) > 0) return;
    playerUpdates[player.id] = {
      ...player,
      isCapped: false,
      internationalCallUpSeason: player.internationalCallUpSeason ?? season,
      internationalDebutSeason: undefined,
      internationalDebutCountry: undefined,
    };
  });
  const activePlayers = { ...players, ...playerUpdates };
  // Migrate schedules produced before international years were aligned to IPL
  // season boundaries. Scores and scorecards remain untouched.
  career.fixtures = career.fixtures.map((fixture) => fixture.stage === "bilateral" && fixture.date.startsWith(`${career.season}-`)
    ? { ...fixture, date: `${career.season - 1}${fixture.date.slice(4)}` }
    : fixture);
  if (career.venueRevision !== INTERNATIONAL_VENUE_REVISION) {
    const identifyHistoricalVenue = (fixture: InternationalFixture) => {
      const venue = !fixture.venueId && savedInternationalVenue(fixture.venue);
      return venue ? { ...fixture, venueId: venue.id } : fixture;
    };
    career.history = career.history.map(archive => ({ ...archive, fixtures: archive.fixtures.map(identifyHistoricalVenue) }));
    career.fixtures = career.fixtures.map((fixture, index) => {
      if (fixture.played) return identifyHistoricalVenue(fixture);
      if (fixture.venueId && fixture.pitchId) return fixture;
      if (fixture.stage === "bilateral") {
        const venue = savedInternationalVenue(fixture.venue);
        return {
          ...fixture,
          ...(venue ? assignMatchVenue(venue, index) : bilateralVenue(fixture.teamA, fixture.matchNumber, index)),
        };
      }
      const group = /^wc:\d+:[gs](\d+):/.exec(fixture.id);
      const poolIndex = group ? Number(group[1]) - 1 : 0;
      const stage = fixture.stage === "final" || fixture.stage === "semi-final" ? fixture.stage : undefined;
      const venueIndex = stage ? fixture.matchNumber - 1 : fixture.stage === "super-eight"
        ? poolIndex * 3 + fixture.matchNumber + 2
        : poolIndex * 3 + fixture.matchNumber - 1;
      return { ...fixture, ...worldCupVenue(career.season, venueIndex, stage) };
    });
    career.venueRevision = INTERNATIONAL_VENUE_REVISION;
  }
  Object.entries(career.profiles).forEach(([id, profile]) => {
    if (profile.fullPlayerId && activePlayers[profile.fullPlayerId]) {
      career.profiles[id] = { ...fullProfile(activePlayers[profile.fullPlayerId], profile.countryId), lastRetirementEvaluationSeason: profile.lastRetirementEvaluationSeason };
      return;
    }
    career.profiles[id] = { ...profile, unavailable: Boolean(profile.fullPlayerId), battingPositions: profileBattingPositions(profile) };
  });
  Object.values(activePlayers).forEach((player) => {
    const id = countryId(player);
    if (!id || !team(id)?.core || career.profiles[`full:${player.id}`]) return;
    career.profiles[`full:${player.id}`] = fullProfile(player, id);
  });
  const selectionDate = career.fixtures.filter(f => !f.played && f.date <= currentDate).reduce((date, f) => f.date < date ? f.date : date, currentDate);
  for (const profile of Object.values(career.profiles)) {
    if (profile.fullPlayerId && !profile.unavailable) applySelectionContext(profile, selectionDate, context);
  }
  // Career progression can add eligible players before the next fixture.
  // Keep their call-ups pending until they actually appear in an XI.
  Object.values(career.teams).forEach((nationalTeam) => {
    nationalTeam.pendingDebuts ??= {};
    const definition = team(nationalTeam.countryId);
    const pool = ensureInternationalReserves(career, definition, selectionDate);
    if (!pool.some((profile) => profile.id === nationalTeam.captainId) || career.season >= nationalTeam.captainReviewSeason) {
      const replacement = chooseCaptain(definition, pool, nationalTeam, selectionDate);
      nationalTeam.captainId = replacement.id;
      nationalTeam.captainAppointedSeason = career.season;
      nationalTeam.captainReviewSeason = career.season + 2;
    }
    if (!pool.some(p => p.id === nationalTeam.viceCaptainId && p.id !== nationalTeam.captainId)) {
      nationalTeam.viceCaptainId = [...pool].filter(p => p.id !== nationalTeam.captainId).sort((a, b) => b.captaincy - a.captaincy)[0]?.id;
    }
    for (const [key, squad] of Object.entries(nationalTeam.seriesSquads ?? {})) {
      if (squad.some(id => !career.profiles[id] || !isT20IEligible(career.profiles[id], selectionDate))) delete nationalTeam.seriesSquads![key];
    }
    Object.keys(nationalTeam.pendingDebuts).forEach((id) => {
      const profile = career.profiles[id];
      const player = profile?.fullPlayerId ? activePlayers[profile.fullPlayerId] : undefined;
      if (!profile || !isT20IEligible(profile, selectionDate) || (player && player.internationalDebutDate)) delete nationalTeam.pendingDebuts[id];
    });
    pool.forEach((profile) => {
      if (!profile.fullPlayerId) return;
      const player = activePlayers[profile.fullPlayerId];
      const hasPlayed = (career.careerStats[profile.id]?.matches ?? 0) > 0
        || career.fixtures.some((fixture) => fixture.played && [...(fixture.xiA ?? []), ...(fixture.xiB ?? [])].includes(profile.id));
      const recentCallUp = player?.internationalCallUpSeason !== undefined
        && player.internationalCallUpSeason >= career.season - 1;
      const legacyRecentCap = player?.isCapped
        && player.internationalDebutSeason !== undefined
        && player.internationalDebutSeason >= career.season - 1;
      if ((recentCallUp || legacyRecentCap) && !hasPlayed) nationalTeam.pendingDebuts[profile.id] ??= career.season;
    });
    developmentProspects(pool, activePlayers, definition).forEach((id) => {
      const player = activePlayers[career.profiles[id].fullPlayerId!];
      const callUpSeason = player.internationalCallUpSeason ?? career.season;
      nationalTeam.pendingDebuts[id] = Math.min(nationalTeam.pendingDebuts[id] ?? callUpSeason, callUpSeason);
    });
    const registration = nationalTeam.injuryOriginalSquad ?? nationalTeam.squad;
    if (replaceInjuredSquadMembers(career, definition, nationalTeam, registration, selectionDate, available)) return;
    nationalTeam.injuryOriginalSquad = undefined;
    nationalTeam.injuryReplacementIds = [];
    nationalTeam.squad = selectSquad(
      definition,
      pool,
      nationalTeam.captainId,
      nationalTeam.internationalStanding,
      orderedPendingDebuts(nationalTeam.pendingDebuts, career.profiles).slice(0, 5), selectionDate,
    );
  });
  Object.values(career.teams).forEach((nationalTeam) => {
    for (const id of nationalTeam.squad) {
      const playerId = career.profiles[id]?.fullPlayerId;
      const player = playerId && activePlayers[playerId];
      if (player && !player.isCapped && !player.internationalCallUpSeason) {
        nationalTeam.pendingDebuts[id] ??= career.season;
        playerUpdates[player.id] = { ...player, internationalCallUpSeason: career.season };
      }
    }
    nationalTeam.preferredXI = selectXI(nationalTeam.squad, career.profiles, nationalTeam.captainId, nationalTeam.pendingDebuts, career.season, nationalTeam.internationalStanding, selectionDate);
  });
  career.lineupRevision = INTERNATIONAL_SELECTION_REVISION;
  let more = true;
  while (more) {
    let played = false;
    career.fixtures.sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
    career.fixtures.forEach((fixture, index) => {
      if (fixture.played || fixture.date > currentDate) return;
      played = true;
      const result = simulateFixture(fixture, career, { ...players, ...playerUpdates }, available);
      Object.assign(playerUpdates, result.playerUpdates);
      if (medicalCheck) {
        const participants = [...(result.fixture.xiA ?? []), ...(result.fixture.xiB ?? [])]
          .flatMap(id => career.profiles[id]?.fullPlayerId ?? []);
        const activities = new Map<string, InjuryActivity[]>();
        for (const innings of result.fixture.scorecard ?? []) {
          for (const [id] of innings.batting) {
            const playerId = career.profiles[id]?.fullPlayerId;
            if (playerId) activities.set(playerId, [...(activities.get(playerId) ?? []), "batting"]);
          }
          for (const [id, balls] of innings.bowling) {
            const playerId = career.profiles[id]?.fullPlayerId;
            if (playerId && balls > 0) activities.set(playerId, [...(activities.get(playerId) ?? []), "bowling"]);
          }
        }
        medicalCheck(fixture.id, fixture.date, participants, activities);
      }
      career.fixtures[index] = result.fixture;
      const series = career.series.find(s => s.id === fixture.seriesId);
      if (series && result.fixture.winner === series.hostCountry) series.homeWins++;
      if (series && result.fixture.winner === series.touringCountry) series.awayWins++;
    });
    const stageAdded = addWorldCupStages(career);
    more = stageAdded || (played && career.fixtures.some((fixture) => !fixture.played && fixture.date <= currentDate));
  }
  repairInternationalEligibility(career, currentDate);
  const fixturesById = new Map(career.fixtures.map(fixture => [fixture.id, fixture]));
  career.series = career.series.map((series) => {
    const matches = series.fixtureIds.map(id => fixturesById.get(id)).filter((fixture): fixture is InternationalFixture => !!fixture);
    return { ...series, homeWins: matches.filter((match) => match.winner === series.hostCountry).length, awayWins: matches.filter((match) => match.winner === series.touringCountry).length, completed: matches.length === series.matchCount && matches.every((match) => match.played) };
  });
  career.history.forEach((archive) => {
    if (archive.seasonStats) repairAppearanceCounts(archive.seasonStats, archive.fixtures);
  });
  repairAppearanceCounts(career.seasonStats, career.fixtures);
  repairAppearanceCounts(career.careerStats, [...career.history.flatMap((archive) => archive.fixtures), ...career.fixtures], career.archivedAppearanceCounts);
  // Older saves recorded appearances but skipped the debut date for players
  // already capped by career progression. Recover the first actual match.
  [...career.history.flatMap((archive) => archive.fixtures.map((fixture) => ({ fixture, season: archive.season }))),
    ...career.fixtures.map((fixture) => ({ fixture, season: career.season }))]
    .filter(({ fixture }) => fixture.played && fixture.date <= currentDate)
    .sort((a, b) => a.fixture.date.localeCompare(b.fixture.date))
    .forEach(({ fixture, season }) => {
      [...(fixture.xiA ?? []), ...(fixture.xiB ?? [])].forEach((id) => {
        if (!id.startsWith("full:")) return;
        const playerId = id.slice(5);
        const player = playerUpdates[playerId] ?? players[playerId];
        if (!player || player.internationalDebutDate) return;
        playerUpdates[playerId] = {
          ...player,
          isCapped: true,
          internationalDebutDate: fixture.date,
          internationalDebutSeason: season,
          internationalDebutCountry: player.internationalDebutCountry ?? player.country ?? (player.nationality === "Indian" ? "India" : "Overseas"),
        };
      });
    });
  Object.values({ ...players, ...playerUpdates }).forEach((player) => {
    if (player.isCapped || !player.internationalDebutDate || player.internationalDebutDate > currentDate) return;
    playerUpdates[player.id] = {
      ...player,
      isCapped: true,
      internationalDebutSeason: player.internationalDebutSeason ?? Number(player.internationalDebutDate.slice(0, 4)),
      internationalDebutCountry: player.internationalDebutCountry ?? player.country ?? (player.nationality === "Indian" ? "India" : "Overseas"),
    };
  });
  Object.values(career.teams).forEach((nationalTeam) => {
    Object.keys(nationalTeam.pendingDebuts).forEach((id) => {
      const playerId = career.profiles[id]?.fullPlayerId;
      if (playerId && (playerUpdates[playerId]?.internationalDebutDate || players[playerId]?.internationalDebutDate)) {
        delete nationalTeam.pendingDebuts[id];
      }
    });
  });
  return { state: career, playerUpdates };
}

function evaluateInternationalRetirements(career: InternationalCareerState, date: string, season: number, players: Record<string, Player>, ageIncrement = 0, mandatoryOnly = false) {
  career.retirements ??= [];
  for (const profile of Object.values(career.profiles)) {
    const age = profile.age + ageIncrement;
    if (!isT20IEligible(profile, date) || (mandatoryOnly && age - worldRules().retirementAgeShift < 40)
      || (!mandatoryOnly && profile.lastRetirementEvaluationSeason === season)) continue;
    profile.lastRetirementEvaluationSeason = season;
    const nationalTeam = career.teams[profile.countryId];
    if (!nationalTeam || profile.unavailable) continue;
    // A single missed series/season is not sustained exclusion: retain some
    // protection for an appearance in either of the last two reporting years.
    const previousYear = career.history.find(archive => archive.season === career.season - 1);
    const recentMatches = (career.seasonStats[profile.id]?.matches ?? 0) + (previousYear?.seasonStats?.[profile.id]?.matches ?? 0);
    const probability = t20iRetirementProbability({ age, ageShift: worldRules().retirementAgeShift,
      ability: roleValue(profile), nationalStrength: team(profile.countryId).strength,
      inXI: nationalTeam.preferredXI.includes(profile.id), inSquad: nationalTeam.squad.includes(profile.id),
      recentMatches, captain: nationalTeam.captainId === profile.id });
    if (retirementRoll(career.seed ?? 'international', profile.id, season) >= probability) continue;
    const retirement: T20IRetirement = { effectiveOn: date, season, source: 'simulated',
      reason: age - worldRules().retirementAgeShift >= 40 || recentMatches > 0 ? 'age' : 'selection' };
    profile.isT20IRetired = true; profile.t20iRetirement = retirement;
    const player = profile.fullPlayerId ? players[profile.fullPlayerId] : undefined;
    career.retirements.push({ id: `t20i-retirement:${profile.id}`, profileId: profile.id, playerId: profile.fullPlayerId,
      name: profile.name, countryId: profile.countryId, age, effectiveOn: date, season, retirement,
      hadInternationalCareer: Boolean((career.careerStats[profile.id]?.matches ?? 0) > 0 || player?.internationalDebutDate || (player?.t20iStats?.matches ?? 0) > 0 || player?.isCapped) });
  }
}

/** Replay each international window in order, evaluating retirements at the
 * June boundary before the next year's roster is selected. Never replay results.
 */
export function reconcileInternationalCareer(state: InternationalCareerState | null, season: number, currentDate: string, players: Record<string, Player>, seed = state?.seed ?? 'international', available?: MatchPlayerAvailable, refreshAvailability = false, medicalCheck?: MatchMedicalCheck, context?: InternationalSelectionContext) {
  let career = state?.version === 1 ? structuredClone(restoreInternationalCareerNames(state)) : createInternationalCareer(season, players, seed);
  career.seed ??= seed; career.retirements ??= [];
  if (!career.archivedAppearanceCounts) {
    career.archivedAppearanceCounts = {};
    if (career.history.length >= 12) {
      const visible: Record<string, number> = {};
      for (const fixture of [...career.history.flatMap(a => a.fixtures), ...career.fixtures].filter(f => f.played))
        for (const id of Array.from(new Set([...(fixture.xiA ?? []), ...(fixture.xiB ?? [])]))) visible[id] = (visible[id] ?? 0) + 1;
      for (const [id, stats] of Object.entries(career.careerStats)) career.archivedAppearanceCounts[id] = Math.max(0, stats.matches - (visible[id] ?? 0));
    }
  }
  const playerUpdates: Record<string, Player> = {};
  const mergedPlayers = { ...players };
  for (const p of Object.values(players)) {
    const fact = sourceT20IRetirement(p.id, false);
    const canonical = fact.t20iRetirement ? { ...p, ...mergeT20IRetirement(p, fact) } : p;
    const migrated = canonical.isT20IRetired && !canonical.t20iRetirement
      ? { ...canonical, t20iRetirement: { source: 'legacy' as const, reason: 'legacy' as const } } : canonical;
    if (migrated !== p) playerUpdates[p.id] = mergedPlayers[p.id] = migrated;
  }
  // A save's simulated decisions are authoritative, including after source sync.
  for (const profile of Object.values(career.profiles)) if (profile.fullPlayerId && mergedPlayers[profile.fullPlayerId] && profile.t20iRetirement?.source === 'simulated') {
    const p = mergedPlayers[profile.fullPlayerId];
    const merged = { ...p, ...mergeT20IRetirement(profile, p) };
    if (JSON.stringify(p.t20iRetirement) !== JSON.stringify(merged.t20iRetirement) || p.isT20IRetired !== merged.isT20IRetired) playerUpdates[p.id] = mergedPlayers[p.id] = merged;
  }
  const targetSeason = internationalSeasonForDate(season, currentDate);
  const playersForWindow = (window: number) => Object.fromEntries(Object.values({ ...mergedPlayers, ...playerUpdates }).map(p => [p.id, { ...p, age: p.age + window - season }]));
  const runWindow = (date: string) => {
    const projectedPlayers = playersForWindow(career.season);
    if (!refreshAvailability && career.reconciledOn === date && !internationalCareerNeedsReconcile(career, career.season, date, projectedPlayers)) return;
    const result = reconcileInternationalWindow(career, date, projectedPlayers, available, medicalCheck, context);
    career = result.state;
    career.reconciledOn = date;
    for (const p of Object.values(result.playerUpdates)) playerUpdates[p.id] = { ...p, age: players[p.id]?.age ?? p.age };
  };
  while (career.season < targetSeason) {
    runWindow(`${career.season}-05-31`);
    const nextSeason = career.season + 1;
    const date = `${career.season}-06-01`;
    evaluateInternationalRetirements(career, date, nextSeason, mergedPlayers, 1);
    for (const profile of Object.values(career.profiles)) if (profile.fullPlayerId && profile.t20iRetirement?.source === 'simulated' && mergedPlayers[profile.fullPlayerId]) {
      const p = playerUpdates[profile.fullPlayerId] ?? mergedPlayers[profile.fullPlayerId];
      playerUpdates[p.id] = { ...p, isT20IRetired: true, t20iRetirement: profile.t20iRetirement };
    }
    const roster = buildTeams(playersForWindow(nextSeason), nextSeason, career, date);
    const archives = [...career.history, { season: career.season, series: career.series, fixtures: career.fixtures,
      worldCupChampion: career.fixtures.find(f => f.stage === 'final' && f.played)?.winner,
      seasonStats: career.seasonStats, profileNames: Object.fromEntries(Object.values(career.profiles).map(p => [p.id, p.name])) }];
    for (const archive of archives.slice(0, -12)) for (const fixture of archive.fixtures.filter(f => f.played))
      for (const id of Array.from(new Set([...(fixture.xiA ?? []), ...(fixture.xiB ?? [])]))) career.archivedAppearanceCounts![id] = (career.archivedAppearanceCounts![id] ?? 0) + 1;
    career.history = archives.slice(-12);
    career = { ...career, season: nextSeason, ...roster, ...createSeasonSchedule(nextSeason), seasonStats: {} };
  }
  const finalPlayers = playersForWindow(career.season);
  for (const profile of Object.values(career.profiles)) if (profile.fullPlayerId && finalPlayers[profile.fullPlayerId]) profile.age = finalPlayers[profile.fullPlayerId].age;
  const priorEvents = career.retirements?.length ?? 0;
  evaluateInternationalRetirements(career, currentDate, career.season, mergedPlayers, 0, true);
  if ((career.retirements?.length ?? 0) !== priorEvents) {
    for (const event of career.retirements!.slice(priorEvents)) if (event.playerId && players[event.playerId]) {
      playerUpdates[event.playerId] = { ...(playerUpdates[event.playerId] ?? players[event.playerId]), isT20IRetired: true, t20iRetirement: event.retirement };
    }
  }
  runWindow(currentDate);
  career.reconciledOn = currentDate;
  return { state: career, playerUpdates };
}

export function internationalStorageKey(careerId: string): string { return `ipl_international_${careerId}_v1`; }
export function internationalTeamName(id: string): string { return team(id)?.name ?? id; }
export function internationalProfileName(state: InternationalCareerState, id: string): string { return state.profiles[id]?.name ?? id; }
export function internationalCareerStatsForPlayer(state: InternationalCareerState, playerId: string): InternationalPlayerStats | undefined { return state.careerStats[`full:${playerId}`]; }
export function getInternationalLeaders(state: InternationalCareerState) {
  const rows = Object.entries(state.seasonStats);
  return {
    batting: [...rows].sort((a, b) => b[1].runs - a[1].runs),
    bowling: [...rows].sort((a, b) => b[1].wickets - a[1].wickets),
  };
}
