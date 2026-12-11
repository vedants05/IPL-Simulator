import type { T20IRetirement, Player } from "@/lib/types";
import { generateInternationalName } from "@/lib/data/internationalNames";
import { bilateralVenue, internationalMatchVenues, savedInternationalVenue, worldCupVenue } from "@/lib/data/internationalVenues";
import { assignMatchVenue, balancedMatchPitch, type MatchPitchProfile, type MatchVenueAssignment } from "@/lib/data/matchVenues";
import { getBowlingFamily, getRelativePhaseSignal } from "@/lib/logic/matchSimulation";
import { attributeSignal, consistencyMultiplier } from "./compactMatchAttributes";

import { isT20IEligible, isT20IRetiredOn, mergeT20IRetirement, retirementRoll, t20iRetirementProbability } from './internationalRetirements';
import { worldRules } from './worldRules';
import { sourceT20IRetirement } from '../data/t20iRetirementStatus';
export const INTERNATIONAL_SELECTION_REVISION = 9;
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
  seriesRested?: Record<string, string[]>;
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
function isInternationalBowlingOption(profile: InternationalPlayerProfile): boolean { return profile.role === "Pace Bowler" || profile.role === "Spin Bowler" || profile.role === "All-Rounder"; }
function internationalBowlingFloor(profile: InternationalPlayerProfile): number {
  const country = INTERNATIONAL_TEAMS.find((row) => row.id === profile.countryId);
  return Math.min(70, Math.max(50, (country?.strength ?? 80) - 10));
}
function isCredibleInternationalBowlingOption(profile: InternationalPlayerProfile): boolean {
  return isInternationalBowlingOption(profile) && profile.bowling >= internationalBowlingFloor(profile);
}
function isInternationalBattingOption(profile: InternationalPlayerProfile): boolean { return profile.role === "Batsman" || profile.role === "WK-Batsman" || profile.role === "All-Rounder"; }
function profileBattingPositions(profile: InternationalPlayerProfile): number[] {
  if (Array.isArray(profile.battingPositions) && profile.battingPositions.length > 0) return profile.battingPositions;
  if (profile.isOpener) return [1, 2];
  if (profile.role === "Batsman" || profile.role === "WK-Batsman") return [3, 4, 5];
  if (profile.role === "All-Rounder") return [6, 7];
  return [8, 9, 10, 11];
}
function isInternationalOpener(profile: InternationalPlayerProfile): boolean { return Boolean(profile.isOpener || profileBattingPositions(profile).some((position) => position <= 2)); }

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
    if (position === 6) return -32;
    if (position === 7) return -42;
  }
  if (position <= 2) return -18 - nearest * 4;
  return -nearest * 7;
}

function optimizeTopSeven(players: InternationalPlayerProfile[]): { order: InternationalPlayerProfile[]; score: number } {
  const keeperMask = players.reduce((mask, player, index) => player.isWicketkeeper ? mask | (1 << index) : mask, 0);
  const openerCount = players.filter((profile) => isInternationalBattingOption(profile) && isInternationalOpener(profile)).length;
  const battingCount = players.filter(isInternationalBattingOption).length;
  const slotScores = Array.from({length:7}, (_, slot) => players.map(player => {
    const position = slot + 1;
    const batter = isInternationalBattingOption(player);
    if (position <= 2 && openerCount >= 2 && !isInternationalOpener(player)) return -Infinity;
    if (position <= Math.min(5, battingCount) && !batter) return -Infinity;
    return player.batting + battingPositionFit(player, position) + (batter ? 0 : -100);
  }));
  // The number of occupied slots uniquely determines the next position.
  const memo = new Map<number, { score: number; ids: string[] }>();
  const solve = (position: number, usedMask: number): { score: number; ids: string[] } => {
    if (position > 7) {
      const includesRequired = (usedMask & keeperMask) === keeperMask;
      return includesRequired ? { score: 0, ids: [] } : { score: -Infinity, ids: [] };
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

function fullProfile(player: Player, id: string): InternationalPlayerProfile {
  const isDedicatedKeeper = Boolean((player.isWicketkeeper || player.role === "WK-Batsman") && !player.isPartTimeWk);
  const normalizedRole: InternationalRole = isDedicatedKeeper ? "WK-Batsman" : player.role;
  const listedPositions = [
    ...(player.isOpener ? [1, 2] : []), ...(player.hasBattedAt3 ? [3] : []),
    ...(player.hasBattedAt4 || player.isCoreBatter ? [4] : []), ...(player.hasBattedAt5 ? [5] : []),
    ...(player.hasBattedAt6 || player.isFinisher ? [6] : []), ...(player.hasBattedAt7 ? [7] : []),
  ];
  return {
    id: `full:${player.id}`, fullPlayerId: player.id, name: player.name, countryId: id, age: player.age,
    role: normalizedRole, batting: player.currentBatting, bowling: player.currentBowling,
    captaincy: player.captaincy ?? 50, isWicketkeeper: isDedicatedKeeper || player.isPartTimeWk,
    isOpener: player.isOpener, isFinisher: player.isFinisher,
    aggression: player.battingAggression ?? player.aggression ?? 50,
    consistency: player.consistency ?? player.battingConsistency ?? 50,
    powerplayBatting: player.powerplayBatting ?? 50, middleOversBatting: player.middleOversBatting ?? 50, deathBatting: player.deathBatting ?? 50,
    powerplayBowling: player.powerplayBowling ?? 50, middleOversBowling: player.middleOversBowling ?? 50, deathBowling: player.deathBowling ?? 50,
    paceRating: player.paceRating ?? 50, spinRating: player.spinRating ?? 50,
    battingPositions: listedPositions.length > 0 ? listedPositions : normalizedRole === "WK-Batsman" || normalizedRole === "Batsman" ? [3, 4, 5] : normalizedRole === "All-Rounder" ? [6, 7] : [8, 9, 10, 11],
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

function selectSquad(country: InternationalTeamDefinition, profiles: InternationalPlayerProfile[], captainId?: string, standing: Record<string, number> = {}, forcedIds: string[] = [], date = "9999-12-31"): string[] {
  const sorted = profiles.filter((profile) => isT20IEligible(profile, date)).sort((a, b) => (roleValue(b) + (standing[b.id] ?? 0)) - (roleValue(a) + (standing[a.id] ?? 0)));
  const picked: InternationalPlayerProfile[] = [];
  const add = (rows: InternationalPlayerProfile[], count: number) => rows.forEach((row) => {
    if (picked.length < 17 && count > 0 && !picked.some((item) => item.id === row.id)) { picked.push(row); count -= 1; }
  });
  add(sorted.filter((row) => forcedIds.includes(row.id)), forcedIds.length);
  if (captainId) add(sorted.filter((row) => row.id === captainId), 1);
  const ensure = (matches: (profile: InternationalPlayerProfile) => boolean, minimum: number) => {
    add(sorted.filter(matches), Math.max(0, minimum - picked.filter(matches).length));
  };
  // Reserve a complete attack before adding batting cover. Multi-role players
  // count towards each relevant minimum without consuming duplicate places.
  ensure((row) => row.role === "Pace Bowler" && isCredibleInternationalBowlingOption(row), 4);
  ensure((row) => row.role === "Spin Bowler" && isCredibleInternationalBowlingOption(row), 2);
  ensure((row) => Boolean(row.isWicketkeeper), 1);
  ensure((row) => isInternationalBattingOption(row) && isInternationalOpener(row), 2);
  ensure((row) => row.role === "All-Rounder" && isCredibleInternationalBowlingOption(row), 2);
  ensure((row) => Boolean(row.isWicketkeeper), 2);
  ensure((row) => isInternationalBattingOption(row) && profileBattingPositions(row).includes(3), 2);
  ensure((row) => isInternationalBattingOption(row) && profileBattingPositions(row).some((position) => position === 4 || position === 5), 3);
  ensure((row) => isInternationalBattingOption(row) && profileBattingPositions(row).some((position) => position === 6 || position === 7), 2);
  add(sorted, 17 - picked.length);
  return picked.slice(0, 17).map((row) => row.id);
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

function selectXI(squad: string[], profiles: Record<string, InternationalPlayerProfile>, captainId: string, pending: Record<string, number>, season: number, standing: Record<string, number> = {}, date = "9999-12-31"): string[] {
  const rows = squad.map((id) => profiles[id]).filter((profile) => profile && isT20IEligible(profile, date)).sort((a, b) => (roleValue(b) + (standing[b.id] ?? 0)) - (roleValue(a) + (standing[a.id] ?? 0)));
  const dueDebut = orderedPendingDebuts(pending, profiles)
    .map((id) => rows.find((row) => row.id === id))
    .find((row) => row && pending[row.id] <= season);
  const requiredIds = new Set([captainId, dueDebut?.id].filter(Boolean) as string[]);
  let chosen: InternationalPlayerProfile[] | null = null;
  let bestScore = -Infinity;
  let fallback: InternationalPlayerProfile[] | null = null;
  let bestFallbackScore = -Infinity;
  // A player occurs in thousands of candidate XIs. Evaluate their roles once
  // and carry the totals down the search, retaining the original tie order.
  const options = rows.map(row => {
    const bowl = Number(isCredibleInternationalBowlingOption(row));
    let positions = 0;
    for (const position of profileBattingPositions(row)) {
      if (position >= 3 && position <= 7) positions |= 1 << (position - 3);
    }
    return { row, ability: roleValue(row), bonus: standing[row.id] ?? 0, required: Number(requiredIds.has(row.id)),
      open: Number(isInternationalOpener(row)), keep: Number(Boolean(row.isWicketkeeper)), bat: Number(isInternationalBattingOption(row)),
      pace: row.role === "Pace Bowler" ? bowl : 0, spin: row.role === "Spin Bowler" ? bowl : 0, bowl, positions };
  });
  const coverage = Array.from({length:32}, (_, mask) => [1,2,4,8,16].filter(bit => mask & bit).length);
  const requiredRemaining = new Array<number>(options.length + 1).fill(0);
  for (let index = options.length - 1; index >= 0; index--) {
    requiredRemaining[index] = requiredRemaining[index + 1] + options[index].required;
  }
  const picked: InternationalPlayerProfile[] = [];
  const combinations = (start: number, ability: number, required: number, openers: number, keepers: number,
    batters: number, pace: number, spin: number, bowling: number, positions: number) => {
    const missingRequired = requiredIds.size - required;
    if (requiredRemaining[start] < missingRequired || 11 - picked.length < missingRequired) return;
    if (picked.length === 11) {
      const fallbackScore = ability
        - Math.max(0, 2 - openers) * 500 - Math.max(0, 1 - keepers) * 500
        - Math.max(0, 6 - batters) * 500 - Math.max(0, 5 - bowling) * 500
        - Math.max(0, 2 - pace) * 200 - Math.max(0, 1 - spin) * 200;
      if (fallbackScore > bestFallbackScore) { bestFallbackScore = fallbackScore; fallback = [...picked]; }
      if (openers < 2 || keepers < 1 || batters < 6 || pace < 2 || spin < 1 || bowling < 5) return;
      const score = ability
        + Math.min(7, batters) * 1.5 + Math.min(5, bowling) * 1.5
        + coverage[positions] * 3
        - Math.max(0, openers - 2) * 14;
      if (score > bestScore) { bestScore = score; chosen = [...picked]; }
      return;
    }
    const last = options.length - (11 - picked.length);
    for (let index = start; index <= last; index++) {
      const option = options[index];
      picked.push(option.row);
      combinations(index + 1, ability + option.ability + option.bonus, required + option.required, openers + option.open,
        keepers + option.keep, batters + option.bat, pace + option.pace, spin + option.spin, bowling + option.bowl, positions | option.positions);
      picked.pop();
    }
  };
  combinations(0, 0, 0, 0, 0, 0, 0, 0, 0, 0);
  if (!chosen) chosen = fallback ?? rows.slice(0, 11);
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
    if (incumbent && incumbent.age < 40 + worldRules().retirementAgeShift && roleValue(incumbent) >= definition.strength - 18) return incumbent;
  }
  const named = definition.startingCaptainName
    ? eligibleProfiles.find((row) => row.name.toLowerCase() === definition.startingCaptainName!.toLowerCase())
    : undefined;
  return named ?? [...eligibleProfiles].sort((a, b) => (roleValue(b) + b.captaincy * 0.18) - (roleValue(a) + a.captaincy * 0.18))[0];
}

function ensureInternationalReserves(state: Pick<InternationalCareerState, 'profiles' | 'season'>, definition: InternationalTeamDefinition, date: string) {
  let pool = Object.values(state.profiles).filter(p => p.countryId === definition.id && isT20IEligible(p, date));
  const requirements = [
    { count: 2, slot: 2, matches: (p: InternationalPlayerProfile) => Boolean(p.isWicketkeeper) },
    { count: 3, slot: 0, matches: isInternationalOpener },
    { count: 7, slot: 3, matches: isInternationalBattingOption },
    { count: 4, slot: 6, matches: (p: InternationalPlayerProfile) => p.role === 'Pace Bowler' && isCredibleInternationalBowlingOption(p) },
    { count: 2, slot: 9, matches: (p: InternationalPlayerProfile) => p.role === 'Spin Bowler' && isCredibleInternationalBowlingOption(p) },
    { count: 7, slot: 4, matches: isCredibleInternationalBowlingOption },
    { count: 22, slot: 3, matches: (_p: InternationalPlayerProfile) => true },
  ];
  let index = 1000;
  for (const requirement of requirements) while (pool.filter(requirement.matches).length < requirement.count) {
    while (state.profiles[`intl:${definition.id}:${state.season}:${index}`]) index++;
    const profile = lightweightProfile(definition, state.season, index++, requirement.slot);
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
  const cycleStartYear = season - 1;
  const roundStarts = [`${cycleStartYear}-06-10`, `${cycleStartYear}-08-05`, `${cycleStartYear}-10-05`];
  for (let round = 0; round < 3; round += 1) {
    for (let pair = 0; pair < rotation.length / 2; pair += 1) {
      const left = rotation[pair]; const right = rotation[rotation.length - 1 - pair];
      if (left === "BYE" || right === "BYE") continue;
      const host = (round + pair + season) % 2 === 0 ? left : right;
      const away = host === left ? right : left;
      const matchCount: 3 | 5 = TOP_FOUR.has(host) || TOP_FOUR.has(away) ? 5 : 3;
      const id = `intl:${season}:${round}:${host}:${away}`;
      const start = addDays(roundStarts[round], pair * 2);
      const fixtureIds: string[] = [];
      for (let match = 1; match <= matchCount; match += 1) {
        const fixtureId = `${id}:${match}`; fixtureIds.push(fixtureId);
        fixtures.push({ id: fixtureId, seriesId: id, date: addDays(start, (match - 1) * 3), matchNumber: match, teamA: host, teamB: away, ...bilateralVenue(host, match, round + pair + season), stage: "bilateral", played: false });
      }
      series.push({ id, season, hostCountry: host, touringCountry: away, matchCount, fixtureIds, homeWins: 0, awayWins: 0, completed: false });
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
): { score: [number, number]; card: InternationalInningsScorecard; stats: Record<string, InternationalPlayerStats> } {
  const random = randomFor(seed);
  const fullPlayer = (profile: InternationalPlayerProfile) => profile.fullPlayerId ? players[profile.fullPlayerId] : undefined;
  const occasionBonus = (player: Player | undefined) => (knockout ? 5 * attributeSignal(player?.bigMatchRating) : 0)
    + (target !== undefined ? 3 * attributeSignal(player?.pressureRating) : 0);
  const battingTraits = batting.map(profile => {
    const player = fullPlayer(profile);
    return {
      aggression: attributeSignal(profile.aggression),
      consistency: player?.battingConsistency ?? profile.consistency,
      occasion: occasionBonus(player),
    };
  });
  let batStrength = 0;
  let aggression = 0;
  for (let index = 0; index < 7; index++) {
    const traits = battingTraits[index];
    batStrength += batting[index].batting + traits.aggression * (50 / 35) + traits.occasion;
    aggression += traits.aggression;
  }
  batStrength /= 7;
  const eligibleBowlers = bowling.filter(isCredibleInternationalBowlingOption);
  const bowlers = [...eligibleBowlers].sort((a, b) => b.bowling - a.bowling).slice(0, 5);
  const bowlingTraits = bowlers.map(profile => {
    const player = fullPlayer(profile);
    const consistency = player?.bowlingConsistency ?? player?.consistency;
    const family = getBowlingFamily(player ?? { role: profile.role, bowlingStyle: null });
    const assistance = family ? pitch[family] : 0;
    return {
      economy: attributeSignal(player?.bowlingEconomyControl),
      assistance,
      ability: profile.bowling + occasionBonus(player)
        + (consistency === undefined ? 0 : (random() - 0.5) * 12 * consistencyMultiplier(consistency)),
    };
  });
  const bowlStrength = bowlingTraits.reduce((sum, row) => sum + row.ability, 0) / 5;
  const runControl = bowlingTraits.reduce((sum, row) => sum + row.economy, 0) / 5;
  const pitchAssistance = bowlingTraits.reduce((sum, row) => sum + row.assistance, 0) / 5;
  const dismissalChance = Math.max(0.18, Math.min(0.82, 0.5 + (bowlStrength - batStrength) / 85 + pitchAssistance * 0.2 + aggression / 7 * 0.035 + (random() - 0.5) * 0.46));
  let wickets = 0;
  for (let chance = 0; chance < 10; chance += 1) if (random() < dismissalChance) wickets += 1;
  const scoringNoise = (random() + random() + random() - 1.5) * 32;
  let runs = Math.round(164 + pitchRuns + (batStrength - bowlStrength) * 1.05 + aggression / 7 * 5 - runControl * 12 + scoringNoise + (5 - wickets) * 4.2);
  if (target) runs = Math.min(runs, target + Math.round((random() - 0.48) * 18));
  runs = Math.max(wickets === 10 ? 62 : 78, Math.min(245, runs));
  const balls = target && runs >= target
    ? Math.max(60, Math.min(119, Math.round(116 * runs / Math.max(runs, target) - random() * 12)))
    : wickets === 10
      ? Math.max(72, Math.min(119, Math.round(82 + runs / 5 + random() * 12)))
      : 120;
  const stats: Record<string, InternationalPlayerStats> = {};
  const battingRows: InternationalInningsScorecard["batting"] = [];
  const activeCount = Math.min(11, wickets + 2);
  const battingWeights = batting.slice(0, activeCount).map((player, index) => {
    const rolePhase = index < 2 ? "powerplay" : index < 6 ? "middle" : "death";
    const phaseSignal = getRelativePhaseSignal(player, "batting", rolePhase);
    const traits = battingTraits[index];
    const formSpread = consistencyMultiplier(traits.consistency);
    const noiseWidth = 0.45 * formSpread;
    const formDraw = Math.pow(random(), 1.55);
    const meanFormDraw = 1 / 2.55;
    const inningsForm = 0.3 + (meanFormDraw + (formDraw - meanFormDraw) * formSpread) * 2.15;
    return Math.max(0.05, (player.batting + traits.occasion) / 75 * (1 + phaseSignal * 0.22) * (index < 2 ? 1.28 : index < 6 ? 1 : 0.48) * (1 - noiseWidth / 2 + random() * noiseWidth) * inningsForm);
  });
  const totalBattingWeight = battingWeights.reduce((sum, value) => sum + value, 0);
  const runsByBatter = battingWeights.map((weight) => Math.floor(runs * weight / totalBattingWeight));
  let unassignedBattingRuns = runs - runsByBatter.reduce((sum, value) => sum + value, 0);
  for (let index = 0; unassignedBattingRuns > 0; index = (index + 1) % runsByBatter.length) { runsByBatter[index] += 1; unassignedBattingRuns -= 1; }
  const rawBalls = runsByBatter.map((playerRuns, index) => {
    const player = batting[index];
    const strikeRate = Math.max(75, 112 + (player.batting - 70) + battingTraits[index].aggression * 18 + random() * 55);
    return playerRuns > 0 ? playerRuns * 100 / strikeRate : 0;
  });
  const rawBallTotal = rawBalls.reduce((sum, value) => sum + value, 0) || 1;
  const ballsByBatter = rawBalls.map((value) => Math.floor(balls * value / rawBallTotal));
  let unassignedBattingBalls = balls - ballsByBatter.reduce((sum, value) => sum + value, 0);
  for (let index = 0; unassignedBattingBalls > 0; index = (index + 1) % ballsByBatter.length) { ballsByBatter[index] += 1; unassignedBattingBalls -= 1; }
  batting.forEach((player, index) => {
    const active = index < activeCount;
    const row = EMPTY_STATS(); row.matches = 1;
    if (active) {
      row.innings = 1;
      const playerRuns = runsByBatter[index];
      const playerBalls = ballsByBatter[index];
      row.runs = playerRuns; row.balls = playerBalls; row.highestScore = playerRuns; row.notOuts = wickets < 10 && index >= wickets ? 1 : 0;
      battingRows.push([player.id, playerRuns, playerBalls, row.notOuts ? 0 : 1]);
    }
    stats[player.id] = row;
  });
  const bowlingRows: InternationalInningsScorecard["bowling"] = [];
  const bowlingBalls = bowlers.map(() => Math.floor(balls / bowlers.length));
  for (let index = 0; index < balls % bowlers.length; index += 1) bowlingBalls[index] += 1;
  const wicketShares = bowlers.map((player, index) => {
    const bestPhaseSignal = Math.max(
      getRelativePhaseSignal(player, "bowling", "powerplay"),
      getRelativePhaseSignal(player, "bowling", "middle"),
      getRelativePhaseSignal(player, "bowling", "death"),
    );
    const { ability, assistance } = bowlingTraits[index];
    return Math.max(1, Math.pow(Math.max(1, ability - 42), 1.45) * (1 + bestPhaseSignal * 0.12 + assistance));
  });
  const totalWicketWeight = wicketShares.reduce((sum, value) => sum + value, 0);
  const wicketsByBowler = bowlers.map(() => 0);
  for (let wicket = 0; wicket < wickets; wicket += 1) {
    let draw = random() * totalWicketWeight;
    let selected = wicketShares.length - 1;
    for (let index = 0; index < wicketShares.length; index += 1) { draw -= wicketShares[index]; if (draw <= 0) { selected = index; break; } }
    wicketsByBowler[selected] += 1;
  }
  const concessionWeights = bowlingTraits.map(({ ability, economy }, index) =>
    bowlingBalls[index] * Math.max(20, 112 - ability) * (1 - economy * 0.22) * (0.88 + random() * 0.24));
  const totalConcessionWeight = concessionWeights.reduce((sum, value) => sum + value, 0);
  const concededByBowler = concessionWeights.map((value) => Math.floor(runs * value / totalConcessionWeight));
  let unassignedRuns = runs - concededByBowler.reduce((sum, value) => sum + value, 0);
  for (let index = 0; unassignedRuns > 0; index = (index + 1) % concededByBowler.length) { concededByBowler[index] += 1; unassignedRuns -= 1; }
  bowlers.forEach((player, index) => {
    const row = stats[player.id] ?? EMPTY_STATS(); row.matches = 1; row.bowlingInnings = 1;
    const bowled = bowlingBalls[index];
    const taken = wicketsByBowler[index];
    const conceded = concededByBowler[index];
    row.bowlingBalls = bowled; row.runsConceded = conceded; row.wickets = taken; row.bestBowlingWickets = taken; row.bestBowlingRuns = conceded;
    stats[player.id] = row;
    bowlingRows.push([player.id, bowled, conceded, taken]);
  });
  return { score: [runs, wickets], card: { batting: battingRows, bowling: bowlingRows }, stats };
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

function squadForFixture(fixture: InternationalFixture, state: InternationalCareerState, countryId: string, players: Record<string, Player>): string[] {
  const nationalTeam = state.teams[countryId];
  const definition = team(countryId);
  const eligiblePool = ensureInternationalReserves(state, definition, fixture.date);
  if (!eligiblePool.some(p => p.id === nationalTeam.captainId)) nationalTeam.captainId = chooseCaptain(definition, eligiblePool, nationalTeam, fixture.date).id;
  nationalTeam.seriesSquads ??= {};
  const squadKey = fixture.stage === "bilateral" ? fixture.seriesId : `wc:${state.season}`;
  if (nationalTeam.seriesSquads[squadKey]?.every(id => state.profiles[id] && isT20IEligible(state.profiles[id], fixture.date))) {
    nationalTeam.squad = nationalTeam.seriesSquads[squadKey];
    return nationalTeam.squad;
  }
  const pool = eligiblePool;
  const worldCup = fixture.stage !== "bilateral";
  const opponentId = fixture.teamA === countryId ? fixture.teamB : fixture.teamA;
  const lowerStakes = !worldCup && definition.strength - team(opponentId).strength >= 6;
  const resting = new Set<string>();
  if (lowerStakes) {
    const regulars = pool.filter((profile) => profile.id !== nationalTeam.captainId
      && (!profile.fullPlayerId || players[profile.fullPlayerId]?.isCapped));
    const canRest = (candidate: InternationalPlayerProfile) => {
      const remaining = pool.filter((profile) => profile.id !== candidate.id && !resting.has(profile.id));
      return remaining.filter(isInternationalOpener).length >= 2
        && remaining.filter((profile) => profile.isWicketkeeper).length >= 1
        && remaining.filter(isInternationalBattingOption).length >= 6
        && remaining.filter(isCredibleInternationalBowlingOption).length >= 5
        && remaining.filter((profile) => profile.role === "Pace Bowler" && isCredibleInternationalBowlingOption(profile)).length >= 2
        && remaining.filter((profile) => profile.role === "Spin Bowler" && isCredibleInternationalBowlingOption(profile)).length >= 1;
    };
    const topBatter = [...regulars].filter(isInternationalBattingOption).sort((a, b) => b.batting - a.batting).find(canRest);
    if (topBatter) resting.add(topBatter.id);
    const topBowler = [...regulars].filter(isCredibleInternationalBowlingOption).sort((a, b) => b.bowling - a.bowling).find(canRest);
    if (topBowler) resting.add(topBowler.id);
  }
  const eligible = pool.filter((profile) => !resting.has(profile.id));
  const seriesMatches = state.series.find((series) => series.id === fixture.seriesId)?.matchCount
    ?? state.fixtures.filter((row) => row.seriesId === fixture.seriesId).length;
  const pending = worldCup ? [] : orderedPendingDebuts(nationalTeam.pendingDebuts, state.profiles)
    .filter((id) => eligible.some((profile) => profile.id === id))
    .slice(0, seriesMatches);
  const selectionStanding = { ...nationalTeam.internationalStanding };
  if (!worldCup) eligible.forEach((profile) => {
    const player = profile.fullPlayerId ? players[profile.fullPlayerId] : undefined;
    if (player && !player.isCapped && !pending.includes(profile.id)) {
      selectionStanding[profile.id] = (selectionStanding[profile.id] ?? 0) - 8;
    }
  });
  const squad = selectSquad(definition, eligible, nationalTeam.captainId, selectionStanding, pending, fixture.date);
  nationalTeam.seriesSquads[squadKey] = squad;
  nationalTeam.seriesRested ??= {};
  nationalTeam.seriesRested[squadKey] = Array.from(resting);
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

function simulateFixture(fixture: InternationalFixture, state: InternationalCareerState, players: Record<string, Player>): { fixture: InternationalFixture; playerUpdates: Record<string, Player> } {
  const home = state.teams[fixture.teamA]; const away = state.teams[fixture.teamB];
  const homeSquad = squadForFixture(fixture, state, fixture.teamA, players);
  const awaySquad = squadForFixture(fixture, state, fixture.teamB, players);
  const rotationStanding = (nationalTeam: NationalTeamState) => {
    if (fixture.stage !== "bilateral") return nationalTeam.internationalStanding;
    const adjusted = { ...nationalTeam.internationalStanding };
    (nationalTeam === home ? homeSquad : awaySquad).forEach((id) => {
      // Recent appearances give a bench player a realistic opening without
      // displacing a clearly stronger first-choice player.
      adjusted[id] = (adjusted[id] ?? 0) - Math.min(12, (state.seasonStats[id]?.matches ?? 0) * 2);
    });
    return adjusted;
  };
  const xiA = selectXI(homeSquad, state.profiles, home.captainId, fixture.stage === "bilateral" ? home.pendingDebuts : {}, state.season, rotationStanding(home), fixture.date);
  const xiB = selectXI(awaySquad, state.profiles, away.captainId, fixture.stage === "bilateral" ? away.pendingDebuts : {}, state.season, rotationStanding(away), fixture.date);
  home.preferredXI = xiA;
  away.preferredXI = xiB;
  const battingA = xiA.map(id => state.profiles[id]);
  const battingB = xiB.map(id => state.profiles[id]);
  const knockout = fixture.stage === "semi-final" || fixture.stage === "final";
  const pitch = internationalMatchVenues.pitch(fixture.pitchId)?.profile ?? balancedMatchPitch;
  const pitchRuns = pitch.runs + (randomFor(`${fixture.id}:pitch`)() - 0.5) * 6;
  const inningsA = simulateInnings(battingA, battingB, `${fixture.id}:a`, players, knockout, pitch, pitchRuns);
  const inningsB = simulateInnings(battingB, battingA, `${fixture.id}:b`, players, knockout, pitch, pitchRuns, inningsA.score[0] + 1);
  const winner = inningsB.score[0] > inningsA.score[0] ? fixture.teamB : fixture.teamA;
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
    const matchImpact = Math.max(-1.5, Math.min(4, row.runs / 28 + row.wickets * 0.9 - (row.innings && row.runs < 8 ? 0.7 : 0)));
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
  return { fixture: { ...fixture, played: true, winner, scoreA: inningsA.score, scoreB: inningsB.score, xiA, xiB, captainA: home.captainId, captainB: away.captainId, playerOfTheMatchId: potm, scorecard: [inningsA.card, inningsB.card] }, playerUpdates: updates };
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
function reconcileInternationalWindow(career: InternationalCareerState, currentDate: string, players: Record<string, Player>): { state: InternationalCareerState; playerUpdates: Record<string, Player> } {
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
  if (career.lineupRevision !== INTERNATIONAL_SELECTION_REVISION) {
    Object.values(career.teams).forEach((nationalTeam) => { nationalTeam.seriesSquads = {}; nationalTeam.seriesRested = {}; });
  }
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
  // Career progression can add eligible players before the next fixture.
  // Keep their call-ups pending until they actually appear in an XI.
  Object.values(career.teams).forEach((nationalTeam) => {
    nationalTeam.pendingDebuts ??= {};
    const definition = team(nationalTeam.countryId);
    const pool = ensureInternationalReserves(career, definition, selectionDate);
    if (!pool.some((profile) => profile.id === nationalTeam.captainId)) {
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
      if (player.internationalCallUpSeason === undefined) {
        playerUpdates[player.id] = { ...player, internationalCallUpSeason: callUpSeason };
      }
    });
    nationalTeam.squad = selectSquad(
      definition,
      pool,
      nationalTeam.captainId,
      nationalTeam.internationalStanding,
      orderedPendingDebuts(nationalTeam.pendingDebuts, career.profiles).slice(0, 5), selectionDate,
    );
  });
  Object.values(career.teams).forEach((nationalTeam) => {
    nationalTeam.preferredXI = selectXI(nationalTeam.squad, career.profiles, nationalTeam.captainId, nationalTeam.pendingDebuts, career.season, nationalTeam.internationalStanding, selectionDate);
  });
  career.lineupRevision = INTERNATIONAL_SELECTION_REVISION;
  let more = true;
  while (more) {
    let played = false;
    career.fixtures = career.fixtures.sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id)).map((fixture) => {
      if (fixture.played || fixture.date > currentDate) return fixture;
      played = true; const result = simulateFixture(fixture, career, { ...players, ...playerUpdates }); Object.assign(playerUpdates, result.playerUpdates); return result.fixture;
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
export function reconcileInternationalCareer(state: InternationalCareerState | null, season: number, currentDate: string, players: Record<string, Player>, seed = state?.seed ?? 'international') {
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
    if (career.reconciledOn === date && !internationalCareerNeedsReconcile(career, career.season, date, projectedPlayers)) return;
    const result = reconcileInternationalWindow(career, date, projectedPlayers);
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
