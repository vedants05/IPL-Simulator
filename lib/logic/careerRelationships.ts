import type { Player } from "../types";
import type { CareerStaffState } from "./staffContracts";
import { PERSON_DYNAMICS_SEEDS } from "../data/personDynamicsSeeds";

export type RelationshipPerson = { kind: "player" | "staff"; id: string; name: string };
export type RelationshipStatus = "active" | "dormant" | "historical";
type RelationshipMilestone = {
  season: number;
  team?: string;
  count?: number;
  detail?: string;
};
export interface CareerRelationship {
  id: string;
  type: string;
  subject: RelationshipPerson;
  partner: RelationshipPerson;
  rating: number;
  source: "documented" | "career";
  reason: string;
  evidenceUrl?: string;
  status: RelationshipStatus;
  createdSeason: number;
  lastActiveSeason: number;
  exposure: number;
  growthRemainder?: number;
  milestones?: RelationshipMilestone[];
  playingHistory?: string;
  formerPlayerId?: string;
}
export interface CareerRelationshipState {
  records: Record<string, CareerRelationship>;
  activeSeasons: Record<string, number>;
  pending: Record<string, number>;
  pendingMilestones?: Record<string, RelationshipMilestone[]>;
  seasonGains: Record<string, { season: number; amount: number }>;
  processedSeasons: number[];
  processedEvents: string[];
}
type RelationshipBowlingFigures = { balls: number; runsConceded: number; wickets: number };

export interface RelationshipMatchTeam {
  teamId: string;
  playerIds: string[];
  openingIds: string[];
  bowlerIds: string[];
  paceIds: string[];
  spinIds: string[];
  bowlingFigures?: Record<string, RelationshipBowlingFigures>;
  openingStand?: { runs: number; balls: number };
  won?: boolean;
  captainId?: string | null;
  roleMismatchIds?: string[];
}
export interface RelationshipMatch { id: string; date?: string; teams: RelationshipMatchTeam[]; rivalryPairs?: Array<[string, string]> }
export interface RelationshipEvent {
  id: string;
  season: number;
  type: string;
  subject: RelationshipPerson;
  partner: RelationshipPerson;
  reason: string;
  strength?: number;
  team?: string;
}

export const emptyCareerRelationshipState = (): CareerRelationshipState => ({ records: {}, activeSeasons: {}, pending: {}, seasonGains: {}, processedSeasons: [], processedEvents: [] });
const personKey = (person: RelationshipPerson) => `${person.kind}:${person.id}`;
const directional = new Set(["idol", "mentor_protege", "mentor_coach", "talent_champion", "preferred_assistant", "essential_staff", "inner_circle_assistant"]);
export function relationshipId(type: string, a: RelationshipPerson, b: RelationshipPerson): string {
  const first = personKey(a), second = personKey(b);
  return `${type}:${directional.has(type) ? `${first}>${second}` : [first, second].sort().join("|")}`;
}
const roleFamily = (player: Player) => player.role === "Pace Bowler" ? "pace" : player.role === "Spin Bowler" ? "spin" : player.role === "WK-Batsman" ? "keeper" : player.role === "All-Rounder" ? "allrounder" : "bat";
const chance = (key: string) => {
  let hash = 2166136261;
  for (let index = 0; index < key.length; index += 1) hash = Math.imul(hash ^ key.charCodeAt(index), 16777619);
  return (hash >>> 0) / 4294967296;
};
const names: Record<string, string> = {
  idol: "Idol", franchise_teammates: "Longtime Teammates", national_teammates: "National Compatriots",
  opening_partners: "Opening Partners", spin_twins: "Spin Bowling Tandem", pace_tandem: "Pace Bowling Tandem",
  mentor_protege: "Mentor & Protégé", domestic_roots: "State / Domestic Roots", personal_bond: "Close Personal Friends",
  on_field_rivalry: "Fierce Rivals / Tension", coached: "Specialist Coaching",
  former_teammates: "Former Teammate (Now Coach)", captain_coach_synergy: "Captain–Head Coach Partnership",
  specialist_tutelage: "Development Under a Specialist", talent_champion: "Young Player Backing",
  tactical_friction: "Selection Role Mismatch", inner_circle_assistant: "Coaching Partners Across Clubs",
  trusted_colleague: "Coaching Colleagues", mentor_coach: "Staff Mentor & Developing Coach",
  philosophical_clash: "Contrasting Philosophies", preferred_assistant: "Retained Assistant", essential_staff: "Essential Staff",
};
const label = (type: string) => names[type] ?? type.split("_").map((word) => word[0].toUpperCase() + word.slice(1)).join(" ");
export { label as relationshipLabel };

const formerPlayerStaffLabels: Record<string, string> = {
  captain_coach_synergy: "Former Captain–Head Coach Partnership",
  coached: "Former Player–Coach Relationship",
  specialist_tutelage: "Former Specialist Coaching Relationship",
  talent_champion: "Former Prospect Backing",
  tactical_friction: "Past Selection Role Mismatch",
  former_teammates: "Former Teammates",
};

export function relationshipProfileLabel(record: CareerRelationship): string {
  if (record.subject.kind === "staff" && record.partner.kind === "staff") {
    return formerPlayerStaffLabels[record.type] ?? label(record.type);
  }
  return label(record.type);
}

export function documentedRelationships(players: Record<string, Pick<Player, "id" | "name">>, staff: CareerStaffState): Record<string, CareerRelationship> {
  const playersByName = new Map(Object.values(players).map((player) => [player.name.toLowerCase(), player]));
  const staffBySlug = new Map(Object.values(staff.contracts).map((contract) => [contract.staffSlug, contract]));
  const result: Record<string, CareerRelationship> = {};
  for (const seed of PERSON_DYNAMICS_SEEDS) {
    const resolve = (kind: "player" | "staff", value: string): RelationshipPerson | null => {
      if (kind === "player") {
        const player = playersByName.get(value.toLowerCase());
        return player ? { kind, id: player.id, name: player.name } : null;
      }
      const contract = staffBySlug.get(value);
      return { kind, id: value, name: contract?.fullName ?? value.replace(/-/g, " ").replace(/\b\w/g, (char) => char.toUpperCase()) };
    };
    const subject = resolve(seed.category === "staff_staff" ? "staff" : "player", seed.person1);
    const partner = resolve(seed.category === "player_player" ? "player" : "staff", seed.person2);
    if (!subject || !partner) continue;
    const id = relationshipId(seed.type, subject, partner);
    if (result[id] && result[id].rating >= seed.rating) continue;
    result[id] = {
      id, type: seed.type, subject, partner, rating: seed.rating, source: "documented",
      reason: seed.reason, evidenceUrl: seed.evidenceUrl, status: "active", createdSeason: 2026,
      lastActiveSeason: 2026, exposure: 0,
    };
  }
  return result;
}

type ProfileRelationshipIndex = {
  records: CareerRelationshipState["records"];
  contracts: CareerStaffState["contracts"];
  dhoniStaffName?: string;
  byPerson: Map<string, CareerRelationship[]>;
};
// Immutable roster keys let an old career and its lookup disappear together.
const profileIndexes = new WeakMap<Record<string, Player>, ProfileRelationshipIndex>();
const generalRelationshipTypes = new Set(["franchise_teammates", "national_teammates", "domestic_roots"]);

export function relationshipsForPerson(
  state: CareerRelationshipState,
  players: Record<string, Player>,
  staff: CareerStaffState,
  person: RelationshipPerson,
  idol?: Player["idol"],
): Array<{ record: CareerRelationship; partner: RelationshipPerson; description: string }> {
  const key = personKey(person);
  const dhoniStaff = key === "staff:ms-dhoni" ? person
    : !players["ms-dhoni"] && Object.values(staff.contracts).some(contract => contract.staffSlug === "ms-dhoni")
      ? { kind: "staff" as const, id: "ms-dhoni", name: "MS Dhoni" }
      : undefined;
  let index = profileIndexes.get(players);
  if (!index || index.records !== state.records || index.contracts !== staff.contracts || index.dhoniStaffName !== dhoniStaff?.name) {
    index = { records: state.records, contracts: staff.contracts, dhoniStaffName: dhoniStaff?.name, byPerson: indexProfileRelationships(state, players, staff, dhoniStaff) };
    profileIndexes.set(players, index);
  }
  const profileRecords = index.byPerson.get(key) ?? [];
  const formerPlayersWithCoachLinks = new Map<string, RelationshipPerson>();
  for (const record of profileRecords) {
    if (record.type === "former_teammates" && record.formerPlayerId && personKey(record.subject) === key) {
      formerPlayersWithCoachLinks.set(record.formerPlayerId, record.partner);
    }
  }
  const candidates = profileRecords.flatMap(record => {
    const partner = personKey(record.subject) === key ? record.partner : record.type !== "idol" ? record.subject : undefined;
    if (!partner) return [];
    const coachLink = partner.kind === "player" ? formerPlayersWithCoachLinks.get(partner.id) : undefined;
    // The former teammate record already includes the playing partnership that led to the coaching link.
    if (coachLink && continuedPlayingRelationships.has(record.type)) return [];
    return [{ record, partner: coachLink ?? partner }];
  });
  if (person.kind === "player" && idol && idol.playerId !== person.id) {
    const partner: RelationshipPerson = { kind: "player", id: idol.playerId, name: idol.name };
    candidates.push({
      record: {
        id: relationshipId("idol", person, partner), type: "idol", subject: person, partner,
        rating: idol.rating, source: "career", reason: `Generated inspiration. ${idol.reason}`,
        status: "active", createdSeason: 0, lastActiveSeason: 0, exposure: 0,
      },
      partner: formerPlayersWithCoachLinks.get(partner.id) ?? partner,
    });
  }

  candidates.sort((a, b) => b.record.rating - a.record.rating
    || Number(generalRelationshipTypes.has(a.record.type)) - Number(generalRelationshipTypes.has(b.record.type)));
  const byPartner = new Map<string, typeof candidates>();
  for (const candidate of candidates) {
    const partnerKey = personKey(candidate.partner);
    const relationship = byPartner.get(partnerKey);
    if (relationship) relationship.push(candidate);
    else byPartner.set(partnerKey, [candidate]);
  }
  return Array.from(byPartner.values(), ([main, ...context]) => {
    const reason = describeCareerRelationship(main.record, players);
    const secondary = context.find(({ record }) => record.type !== main.record.type);
    const description = secondary
      ? `${reason}\n\n${relationshipProfileLabel(secondary.record)}. ${describeCareerRelationship(secondary.record, players)}`
      : reason;
    return { ...main, description };
  });
}

function indexProfileRelationships(state: CareerRelationshipState, players: Record<string, Player>, staff: CareerStaffState, dhoniStaff?: RelationshipPerson) {
  const seedPlayers = dhoniStaff && !players["ms-dhoni"]
    ? { ...players, "ms-dhoni": { id: "ms-dhoni", name: "MS Dhoni" } }
    : players;
  const records = { ...documentedRelationships(seedPlayers, staff), ...state.records };
  const profileRecords = new Map<string, CareerRelationship>();
  for (const record of Object.values(records)) {
    const subject = dhoniStaff && personKey(record.subject) === "player:ms-dhoni" ? dhoniStaff : record.subject;
    const partner = dhoniStaff && personKey(record.partner) === "player:ms-dhoni" ? dhoniStaff : record.partner;
    if (personKey(subject) === personKey(partner)) continue;
    const id = relationshipId(record.type, subject, partner);
    const prior = profileRecords.get(id);
    if (!prior || record.rating > prior.rating) profileRecords.set(id,
      subject === record.subject && partner === record.partner ? record : { ...record, subject, partner });
  }
  const byPerson = new Map<string, CareerRelationship[]>();
  for (const record of Array.from(profileRecords.values())) {
    for (const member of [record.subject, record.partner]) {
      const key = personKey(member);
      const list = byPerson.get(key);
      if (list) list.push(record);
      else byPerson.set(key, [record]);
    }
  }
  return byPerson;
}

export function relationshipSoftCap(activeSeasons: number): number {
  if (activeSeasons <= 1) return 2;
  if (activeSeasons <= 4) return 3;
  if (activeSeasons <= 8) return 5;
  if (activeSeasons <= 12) return 7;
  return 8 + Math.floor((activeSeasons - 13) / 4);
}

const SHARED_COHORT_REASON = "Came through the same state youth cohort.";

function domesticCohortRating(first?: Player, second?: Player): number {
  return first && second ? 57 - 2 * Math.min(2, Math.abs(first.age - second.age)) : 53;
}

export function restoreDomesticRelationshipRatings(state: CareerRelationshipState, players: Record<string, Player>): CareerRelationshipState {
  let records = state.records;
  for (const record of Object.values(state.records)) {
    if (record.type !== "domestic_roots" || record.source !== "career" || record.reason !== SHARED_COHORT_REASON || record.rating >= 53) continue;
    const minimum = domesticCohortRating(players[record.subject.id], players[record.partner.id]);
    if (records === state.records) records = { ...records };
    records[record.id] = { ...record, rating: minimum };
  }
  return records === state.records ? state : { ...state, records };
}

function grow(record: CareerRelationship, requested: number, season: number, gains: CareerRelationshipState["seasonGains"]): CareerRelationship {
  if (record.type === "idol") return record;
  const limit = record.type === "domestic_roots" ? 10 : 20;
  const previous = gains[record.id]?.season === season ? gains[record.id].amount : 0;
  const applied = Math.max(0, Math.min(limit - previous, requested * 1.25));
  gains[record.id] = { season, amount: previous + applied };
  const total = (record.growthRemainder ?? 0) + applied;
  const whole = Math.floor(total + 1e-9);
  const rating = Math.min(100, record.rating + whole);
  return { ...record, rating, growthRemainder: rating >= 100 ? 0 : Math.max(0, total - whole) };
}

type Evidence = { type: string; a: RelationshipPerson; b: RelationshipPerson; count: number; reason: string; score: number; performance: number; milestones: Map<string, RelationshipMilestone> };

function bowlingPartnershipPerformance(first?: RelationshipBowlingFigures, second?: RelationshipBowlingFigures): number {
  if (!first || !second || first.balls < 12 || second.balls < 12) return 0;
  const wickets = first.wickets + second.wickets;
  const economy = (first.runsConceded + second.runsConceded) * 6 / (first.balls + second.balls);
  const bothContributed = [first, second].every(({ balls, runsConceded, wickets }) =>
    runsConceded * 6 / balls <= (wickets > 0 ? 10 : 7.5));
  if (wickets < 2 || economy > 8.5 || !bothContributed) return 0;
  return wickets >= 4 && economy <= 8 ? 1.25 : 0.75;
}

function openingPartnershipPerformance(stand: RelationshipMatchTeam["openingStand"]): number {
  if (!stand || stand.balls < 18 || stand.runs < 40) return 0;
  const runRate = stand.runs * 6 / stand.balls;
  if (runRate < 8) return 0;
  return stand.runs >= 60 && runRate >= 9 ? 1.25 : 0.75;
}

const performanceGrowth = (item: Evidence) => Math.min(5, item.performance * 0.65);
const continuedPlayingRelationships = new Set(["franchise_teammates", "opening_partners", "pace_tandem", "spin_twins", "personal_bond", "mentor_protege", "national_teammates"]);

const matchDescriptions: Record<string, (count: number, team: string) => string> = {
  franchise_teammates: (count, team) => `They appeared in the same side${team} in ${count} IPL ${count === 1 ? "match" : "matches"}`,
  opening_partners: (count, team) => `They opened the batting together${team} ${count} ${count === 1 ? "time" : "times"}`,
  pace_tandem: (count, team) => `They both bowled in ${count} IPL ${count === 1 ? "match" : "matches"} as part of the same pace attack${team}`,
  spin_twins: (count, team) => `They both bowled in ${count} IPL ${count === 1 ? "match" : "matches"} as part of the same spin attack${team}`,
  on_field_rivalry: (count) => `They faced each other for at least six legal balls in each of ${count} IPL ${count === 1 ? "match" : "matches"}`,
  national_teammates: (count, team) => `They shared a playing XI${team} in ${count} international ${count === 1 ? "match" : "matches"}`,
  captain_coach_synergy: (count, team) => `They worked together as captain and head coach${team} across ${count} IPL ${count === 1 ? "match" : "matches"}`,
};

function mergeMilestones(previous: RelationshipMilestone[] | undefined, additions: RelationshipMilestone[], keepAll = false): RelationshipMilestone[] {
  const milestones = [...(previous ?? [])];
  for (const addition of additions) {
    const index = milestones.findIndex((item) => item.season === addition.season && item.team === addition.team && item.detail === addition.detail);
    if (index < 0) milestones.push(addition);
    else if (addition.count) milestones[index] = { ...addition, count: (milestones[index].count ?? 0) + addition.count };
  }
  if (keepAll) return milestones;
  const ranked = [...milestones].sort((a, b) => (b.count ?? 0) - (a.count ?? 0) || a.season - b.season);
  const strongest = ranked[0];
  if (!strongest) return [];
  const latest = ranked.reduce((best, item) => item.season > best.season ? item : best, strongest);
  const otherClub = ranked.find((item) => item.team && latest.team && item.team !== latest.team);
  if (otherClub) return [otherClub, latest];
  return strongest === latest ? [strongest] : [strongest, latest];
}

const matchTotalTypes = new Set(["franchise_teammates", "coached", "captain_coach_synergy", "former_teammates", "talent_champion", "tactical_friction"]);
const staffPeriodReasons: Record<string, string> = {
  trusted_colleague: "They worked on the same coaching staff",
  mentor_coach: "They worked together as staff mentor and developing coach",
  philosophical_clash: "They used different coaching approaches during seasons with poor league finishes",
  specialist_tutelage: "The player showed recorded skill improvements during seasons with this specialist coach",
};

function withMilestones(record: CareerRelationship, additions: RelationshipMilestone[]): CareerRelationship {
  if (record.source !== "career" || additions.length === 0) return record;
  return { ...record, milestones: mergeMilestones(record.milestones, additions, matchTotalTypes.has(record.type)) };
}

function matchPeriod(years: number[]): string {
  const first = Math.min(...years);
  const last = Math.max(...years);
  return first === last ? `in ${first}` : `between ${first} and ${last}`;
}

function recordedPartnershipMatches(record: CareerRelationship, counts: { season: number; appearances: number }[]): string | undefined {
  const datedTotal = counts.reduce((sum, entry) => sum + entry.appearances, 0);
  const total = Math.max(record.exposure ?? 0, datedTotal);
  if (!total) return undefined;
  const period = total > datedTotal
    ? `through ${Math.max(record.lastActiveSeason, ...counts.map(entry => entry.season))}`
    : matchPeriod(counts.map(entry => entry.season));
  return `${total} recorded IPL ${total === 1 ? "match" : "matches"} together ${period}`;
}

function describeCoachingMatches(record: CareerRelationship): string | undefined {
  const counts = (record.milestones ?? []).flatMap(({ season, count, detail }) => {
    // Older specialist-coach milestones stored appearances in the sentence.
    const needsDetailCount = ["coached", "talent_champion", "tactical_friction"].includes(record.type);
    const appearances = needsDetailCount
      ? Number(detail?.match(/(?: played |No\. 4 or lower in )(\d+) matches for /)?.[1] ?? 0)
      : count ?? 0;
    if (!appearances || (record.type === "former_teammates" && !detail?.includes("on the coaching staff."))) return [];
    return [{ season, appearances }];
  });
  if (record.type === "captain_coach_synergy") {
    const partnership = recordedPartnershipMatches(record, counts);
    return partnership && `They worked as captain and head coach across ${partnership}.`;
  }
  if (!counts.length) return undefined;
  const total = counts.reduce((sum, entry) => sum + entry.appearances, 0);
  const matches = `${total} recorded IPL ${total === 1 ? "match" : "matches"}`;
  const period = matchPeriod(counts.map(entry => entry.season));
  if (record.type === "tactical_friction") {
    return `${record.subject.name} batted at No. 4 or lower in ${matches} ${period} with ${record.partner.name} as head coach, despite preferring to open.`;
  }
  if (record.type === "talent_champion") {
    return `${record.subject.name} played ${matches} ${period} under ${record.partner.name} as a young prospect.`;
  }
  const history = record.type === "former_teammates" ? `${record.playingHistory ?? record.reason} ` : "";
  return `${history}${record.subject.name} played ${matches} ${period} with ${record.partner.name} on the coaching staff.`;
}

function sharedFranchiseSeasons(first?: Player, second?: Player): Map<string, Set<number>> {
  const clubSeasons = new Map<string, Set<number>>();
  const partnerHistory = second?.iplHistory ?? [];
  for (const entry of first?.iplHistory ?? []) {
    const season = Number(entry.season);
    if (entry.teamId !== "UNSOLD" && entry.teamId && partnerHistory.some(other =>
      other.teamId === entry.teamId && other.season === entry.season
    ) && Number.isInteger(season)) {
      const seasons = clubSeasons.get(entry.teamId) ?? new Set<number>();
      seasons.add(season);
      clubSeasons.set(entry.teamId, seasons);
    }
  }
  return clubSeasons;
}

function creditFranchiseTenure(record: CareerRelationship, players: Record<string, Player>): CareerRelationship {
  if (record.type !== "franchise_teammates" || record.source !== "career" || record.status !== "active" || record.rating >= 86) return record;
  const clubSeasons = sharedFranchiseSeasons(players[record.subject.id], players[record.partner.id]);
  for (const { season, team } of record.milestones ?? []) {
    if (!team) continue;
    const years = clubSeasons.get(team) ?? new Set<number>();
    years.add(season);
    clubSeasons.set(team, years);
  }
  const longestTenure = Math.max(0, ...Array.from(clubSeasons.values(), years =>
    Array.from(years).filter(season => season <= record.lastActiveSeason).length));
  if (longestTenure < 3) return record;

  // Club tenure sets a floor. Frequent shared appearances add up to six points.
  const minimum = Math.min(80, 50 + (longestTenure - 3) * 4) + Math.min(6, Math.floor(record.exposure / 10));
  return record.rating < minimum ? { ...record, rating: minimum } : record;
}

export function restoreFranchiseRelationshipRatings(state: CareerRelationshipState, players: Record<string, Player>): CareerRelationshipState {
  let records = state.records;
  for (const record of Object.values(state.records)) {
    const updated = creditFranchiseTenure(record, players);
    if (updated === record) continue;
    if (records === state.records) records = { ...records };
    records[record.id] = updated;
  }
  return records === state.records ? state : { ...state, records };
}

function describeFranchiseTeammates(record: CareerRelationship, players: Record<string, Player>): string {
  const clubSeasons = sharedFranchiseSeasons(players[record.subject.id], players[record.partner.id]);
  const matchesByYear = new Map<number, number>();
  for (const milestone of record.milestones ?? []) {
    if (milestone.team) {
      const seasons = clubSeasons.get(milestone.team) ?? new Set<number>();
      seasons.add(milestone.season);
      clubSeasons.set(milestone.team, seasons);
    }
    if (milestone.count && !milestone.detail) {
      matchesByYear.set(milestone.season, (matchesByYear.get(milestone.season) ?? 0) + milestone.count);
    }
  }
  const clauses = Array.from(clubSeasons, ([club, seasons]) =>
    `at ${club} for ${seasons.size} ${seasons.size === 1 ? "season" : "seasons"}`);
  const summary = clauses.length ? `They were teammates ${clauses.join(" and ")}.` : record.reason;
  const partnership = recordedPartnershipMatches(record, Array.from(matchesByYear, ([season, appearances]) => ({ season, appearances })));
  return partnership ? `${summary} They played ${partnership}.` : summary;
}

function sharedSeasonClub(record: CareerRelationship, players: Record<string, Player>) {
  const first = players[record.subject.id]?.iplHistory ?? [];
  const second = players[record.partner.id]?.iplHistory ?? [];
  return first.find((entry) => entry.season === String(record.lastActiveSeason)
    && (entry.seasonStats?.matches ?? 0) > 0
    && second.some((other) => other.season === entry.season && other.teamId === entry.teamId && (other.seasonStats?.matches ?? 0) > 0));
}

export function describeCareerRelationship(record: CareerRelationship, players: Record<string, Player>): string {
  const status = record.status === "active" ? "" : `${record.status === "historical" ? "Historical" : "Dormant"} relationship. `;
  if (record.source === "documented") return `Documented starting relationship. ${status}${record.reason}`;
  if (record.type === "franchise_teammates") return status + describeFranchiseTeammates(record, players);
  if (matchTotalTypes.has(record.type)) {
    const summary = describeCoachingMatches(record);
    if (summary) return status + summary;
  }
  const staffReason = staffPeriodReasons[record.type];
  const staffMilestones = record.milestones ?? [];
  if (staffReason && staffMilestones.length > 1) {
    const clubs = Array.from(new Set(staffMilestones.flatMap(entry => entry.team ? [entry.team] : [])));
    const location = clubs.length ? ` at ${clubs.join(" and ")}` : "";
    return `${status}${staffReason}${location} ${matchPeriod(staffMilestones.map(entry => entry.season))}.`;
  }
  if (["preferred_assistant", "inner_circle_assistant"].includes(record.type)) {
    const latest = [...staffMilestones].sort((a, b) => b.season - a.season).find(entry => entry.detail);
    if (latest?.detail) return status + latest.detail;
  }
  const describeMatch = matchDescriptions[record.type];
  if (record.milestones?.length) {
    const milestones = [...record.milestones].sort((a, b) => a.season - b.season);
    const description = milestones.map(({ season, team, count, detail }, index) => {
      if (detail) {
        if (record.type === "personal_bond" && milestones.slice(0, index).some(entry => entry.detail)) return "";
        return detail;
      }
      if (count && describeMatch) {
        const earlier = milestones[index - 1];
        const match = describeMatch(count, team ? ` for ${team}` : "");
        if (earlier?.count && !earlier.detail && earlier.season < season) {
          const clubChange = team && team !== earlier.team ? ` for ${team}` : "";
          if (team === earlier.team || clubChange) return `and another ${count}${clubChange} in ${season}`;
        }
        return `${match} in ${season}`;
      }
      return "";
    }).filter(Boolean).reduce((summary, sentence) => {
      if (!summary) return sentence;
      return sentence.startsWith("and another ") ? `${summary} ${sentence}` : `${summary.replace(/\.?$/, ".")} ${sentence}`;
    }, "");
    if (description) {
      const history = record.type === "former_teammates" && record.playingHistory ? record.playingHistory + " " : "";
      return status + history + description.replace(/\.?$/, ".");
    }
  }
  if (["franchise_teammates", "opening_partners", "pace_tandem", "spin_twins", "personal_bond"].includes(record.type)) {
    const shared = sharedSeasonClub(record, players);
    if (shared) return `${status}${record.reason} Both appeared for ${shared.teamId} in ${shared.season}.`;
  }
  return status + record.reason;
}
const pairwise = (ids: string[], fn: (a: string, b: string) => void) => {
  const unique = Array.from(new Set(ids)).sort();
  for (let i = 0; i < unique.length; i += 1) for (let j = i + 1; j < unique.length; j += 1) fn(unique[i], unique[j]);
};
const minimumExposure: Record<string, number> = {
  franchise_teammates: 16, opening_partners: 4, pace_tandem: 6, spin_twins: 6, on_field_rivalry: 3,
  former_teammates: 1, domestic_roots: 1, mentor_protege: 2,
  personal_bond: 2, tactical_friction: 2, philosophical_clash: 2, talent_champion: 1, essential_staff: 1,
  coached: 2, specialist_tutelage: 2, captain_coach_synergy: 8,
  trusted_colleague: 2, mentor_coach: 2, preferred_assistant: 1, inner_circle_assistant: 1,
};

function careerStartingRating(item: Evidence, accumulated: number, milestones: RelationshipMilestone[], players: Record<string, Player>, season: number): number {
  if (item.type === "domestic_roots") return domesticCohortRating(players[item.a.id], players[item.b.id]);
  if (item.type === "franchise_teammates") {
    const shared = sharedFranchiseSeasons(players[item.a.id], players[item.b.id]);
    const earlierSeasons = new Set([...Array.from(shared.values()).flatMap(years => Array.from(years)), ...milestones.map(entry => entry.season)]
      .filter(year => year < season));
    return 36 + Math.min(18, Math.floor(accumulated / 3)) + Math.min(20, 5 * earlierSeasons.size);
  }
  return Math.min(58, 35 + Math.floor((item.score + accumulated - item.count) / 3));
}

function growDomesticContact(records: CareerRelationshipState["records"], a: RelationshipPerson, b: RelationshipPerson, matches: number, season: number, gains: CareerRelationshipState["seasonGains"]) {
  const id = relationshipId("domestic_roots", a, b);
  const prior = records[id];
  if (!prior) return;
  const refreshed = grow(prior, Math.min(8, matches * .65) * Math.max(.5, 1 - prior.rating / 210), season, gains);
  records[id] = { ...refreshed, exposure: prior.exposure + matches, status: "active", lastActiveSeason: Math.max(prior.lastActiveSeason, season) };
}

export function progressCareerRelationships(input: {
  state: CareerRelationshipState; season: number; players: Record<string, Player>;
  developedPlayers?: Record<string, Player>;
  seasonPlayerStats?: Record<string, { runs?: number; wickets?: number; matches?: number }>;
  teamRanks?: Record<string, number>;
  staff: CareerStaffState; matches: RelationshipMatch[];
}): CareerRelationshipState {
  const { state, season, players, staff } = input;
  if (state.processedSeasons.includes(season)) return state;
  const records = { ...documentedRelationships(players, staff), ...restoreDomesticRelationshipRatings(state, players).records };
  const activeSeasons = { ...state.activeSeasons };
  const pending = { ...(state.pending ?? {}) };
  const pendingMilestones = { ...state.pendingMilestones };
  const seasonGains = { ...(state.seasonGains ?? {}) };
  const processedEvents = [...state.processedEvents];
  const evidence = new Map<string, Evidence>();
  const seen = new Set<string>();
  const add = (type: string, a: RelationshipPerson, b: RelationshipPerson, matchId: string, reason: string, score = 1, team?: string, detail?: string, performance = 0) => {
    const id = relationshipId(type, a, b);
    const eventId = `${matchId}:${id}`;
    if (seen.has(eventId)) return;
    seen.add(eventId);
    const item = evidence.get(id) ?? { type, a, b, count: 0, reason, score: 0, performance: 0, milestones: new Map() };
    item.count += 1;
    item.score += score;
    item.performance += performance;
    if (matchDescriptions[type] || detail) {
      const key = team ?? "";
      const count = (item.milestones.get(key)?.count ?? 0) + 1;
      item.milestones.set(key, { season, team, count, detail });
    }
    evidence.set(id, item);
  };
  const p = (id: string): RelationshipPerson | null => players[id] ? { kind: "player", id, name: players[id].name } : null;
  const activePlayerIds = new Set<string>();
  for (const match of input.matches) for (const team of match.teams) {
    const ids = team.playerIds.filter((id) => Boolean(players[id]));
    ids.forEach((id) => activePlayerIds.add(id));
    pairwise(ids, (left, right) => add("franchise_teammates", p(left)!, p(right)!, match.id, "Regularly played together in the same franchise side.", 1, team.teamId));
    pairwise(team.openingIds.filter((id) => Boolean(players[id])), (left, right) =>
      add("opening_partners", p(left)!, p(right)!, match.id, "Opened the batting together repeatedly.", 2, team.teamId, undefined,
        openingPartnershipPerformance(team.openingStand)));
    for (const [type, bowlerIds, family] of [["pace_tandem", team.paceIds, "pace"], ["spin_twins", team.spinIds, "spin"]] as const) {
      pairwise(bowlerIds.filter(id => Boolean(players[id])), (left, right) =>
        add(type, p(left)!, p(right)!, match.id, `Bowled together in the same ${family} attack.`, 1.5, team.teamId, undefined,
          bowlingPartnershipPerformance(team.bowlingFigures?.[left], team.bowlingFigures?.[right])));
    }
  }
  for (const match of input.matches) for (const [batterId, bowlerId] of match.rivalryPairs ?? []) {
    if (p(batterId) && p(bowlerId)) add("on_field_rivalry", p(batterId)!, p(bowlerId)!, match.id, "Repeated significant batting and bowling contests.", 1.5);
  }
  const pathwayGroups = new Map<string, Player[]>();
  Object.values(players).filter((player) => player.careerState?.origin === "generated" && player.youthPathwayId).forEach((player) => {
    const group = pathwayGroups.get(player.youthPathwayId!) ?? [];
    group.push(player);
    pathwayGroups.set(player.youthPathwayId!, group);
  });
  Array.from(pathwayGroups.values()).forEach((group) => pairwise(group.map((player) => player.id), (left, right) => {
    const a = players[left], b = players[right];
    if (Math.abs(a.age - b.age) <= 2) {
      const detail = a.state && a.state === b.state ? `They came through the same youth cohort in ${a.state}.` : undefined;
      add("domestic_roots", p(left)!, p(right)!, `${season}:pathway`, SHARED_COHORT_REASON, 2, undefined, detail);
    }
  }));
  const mentorCandidates = new Map<string, { senior: Player; score: number }>();
  Array.from(evidence.values()).filter((item) => item.type === "franchise_teammates" && item.count >= 8).forEach((item) => {
    const first = players[item.a.id], second = players[item.b.id];
    if (first?.careerState?.origin === "generated" && second?.careerState?.origin === "generated"
      && Math.abs(first.age - second.age) <= 3
      && (state.activeSeasons[`player:${first.id}`] ?? 0) >= 1
      && (state.activeSeasons[`player:${second.id}`] ?? 0) >= 1
      && chance(`${season}:${item.a.id}:${item.b.id}:bond`) < 0.12) {
      const club = Array.from(item.milestones.values()).sort((a, b) => (b.count ?? 0) - (a.count ?? 0))[0];
      add("personal_bond", item.a, item.b, `${season}:bond`, "A close friendship formed during repeated seasons together in this career.", 2, club?.team,
        club?.team ? `They became close friends after sharing the dressing room at ${club.team} in ${season}.` : undefined);
    }
    for (const [juniorId, seniorId] of [[item.a.id, item.b.id], [item.b.id, item.a.id]]) {
      const junior = players[juniorId], senior = players[seniorId];
      if (!junior || !senior || junior.careerState?.origin !== "generated" || senior.age < junior.age + 8 || roleFamily(junior) !== roleFamily(senior) || (senior.reputation ?? 0) < 7 || (senior.iplStats?.matches ?? 0) < 70) continue;
      const score = (senior.reputation ?? 0) * 10 + Math.max(senior.currentBatting, senior.currentBowling);
      if (score > (mentorCandidates.get(juniorId)?.score ?? -1)) mentorCandidates.set(juniorId, { senior, score });
    }
  });
  Array.from(mentorCandidates.entries()).forEach(([juniorId, { senior }]) => add("mentor_protege", p(juniorId)!, p(senior.id)!, `${season}:mentor`, "A senior player in the same role has guided this youngster through a shared season.", 2));
  activePlayerIds.forEach((id) => {
    const key = `player:${id}`;
    const historyYears = new Set(players[id].iplHistory.filter((entry) => (entry.seasonStats?.matches ?? 0) >= 5).map((entry) => entry.season)).size;
    const seasonKey = `active-season:${season}:${key}`;
    if (!processedEvents.includes(seasonKey)) {
      activeSeasons[key] = Math.max((activeSeasons[key] ?? 0) + 1, historyYears);
      processedEvents.push(seasonKey);
    } else activeSeasons[key] = Math.max(activeSeasons[key] ?? 0, historyYears);
  });
  const staffByTeam = new Map<string, typeof staff.contracts[string][]>();
  Object.values(staff.contracts).filter((contract) => contract.status === "contracted" && contract.teamId).forEach((contract) => {
    const members = staffByTeam.get(contract.teamId!) ?? [];
    members.push(contract);
    staffByTeam.set(contract.teamId!, members);
    const key = `staff:${contract.staffSlug}`;
    activeSeasons[key] = Math.max((activeSeasons[key] ?? 0) + 1, season - Math.max(2027, contract.startSeason ?? season) + 1);
  });
  const employment = new Map<string, CareerStaffState["employmentHistory"]>();
  for (const event of staff.employmentHistory) {
    if (!event.teamId || event.nationalTeamId) continue;
    const events = employment.get(event.staffId) ?? [];
    events.push(event);
    employment.set(event.staffId, events);
  }
  type StaffContract = CareerStaffState["contracts"][string];
  type Spell = { teamId: string; start: string; end?: string; roles: string[] };
  const spellsByStaff = new Map<string, Spell[]>();
  for (const member of Object.values(staff.contracts)) {
    const spells: Spell[] = [];
    let open: Spell | undefined;
    const events = (employment.get(member.staffId) ?? []).sort((a, b) => a.effectiveOn.localeCompare(b.effectiveOn));
    let firstChange = true;
    for (const event of events) {
      if (!event.teamId) continue;
      if (event.kind === "contract_renewed") continue;
      if (open) open.end = event.effectiveOn;
      if (firstChange && event.kind !== "appointed") {
        spells.push({ teamId: event.teamId, start: "", end: event.effectiveOn, roles: event.previousRoles ?? event.roles });
      }
      firstChange = false;
      open = event.kind === "appointed" || event.kind === "role_changed"
        ? { teamId: event.teamId, start: event.effectiveOn, roles: event.roles }
        : undefined;
      if (open) spells.push(open);
    }
    if (member.status === "contracted" && member.teamId && open?.teamId !== member.teamId) {
      const start = member.joinedOn?.match(/^\d{4}-\d{2}-\d{2}$/) ? member.joinedOn : `${member.startSeason ?? 2027}-01-01`;
      spells.push({ teamId: member.teamId, start, roles: member.roles });
    }
    spellsByStaff.set(member.staffId, spells);
  }
  const rolesOn = (member: StaffContract, teamId: string, date?: string) => date
    ? spellsByStaff.get(member.staffId)?.find(spell => spell.teamId === teamId && spell.start <= date && (!spell.end || date < spell.end))?.roles ?? []
    : member.status === "contracted" && member.teamId === teamId ? member.roles : [];
  const overlaps = (first: Spell, second: Spell) => first.teamId === second.teamId
    && (!first.end || second.start < first.end) && (!second.end || first.start < second.end);
  const overlapsThisSeason = (first: Spell, second: Spell) => overlaps(first, second)
    && [first, second].every(spell => spell.start <= `${season}-12-31` && (!spell.end || spell.end > `${season}-01-01`));
  const seasonMatches = input.matches.flatMap(match => match.teams.map(team => ({ match, team })));
  for (const [teamId, members] of Array.from(staffByTeam.entries())) {
    const head = members.find((member) => member.roles.includes("head_coach"));
    for (const member of members) {
      const coach: RelationshipPerson = { kind: "staff", id: member.staffSlug, name: member.fullName };
      const years = head ? Math.max(1, season - Math.max(2027, member.startSeason ?? season, head.startSeason ?? season) + 1) : 1;
      if (head && member !== head) {
        const leader: RelationshipPerson = { kind: "staff", id: head.staffSlug, name: head.fullName };
        const headSpells = (spellsByStaff.get(head.staffId) ?? []).filter(spell => spell.roles.includes("head_coach"));
        const colleagueSpells = spellsByStaff.get(member.staffId) ?? [];
        if (!headSpells.some(first => colleagueSpells.some(second => first.teamId === teamId && overlapsThisSeason(first, second)))) continue;
        add("trusted_colleague", leader, coach, `${season}:${teamId}:staff`, "Worked together on the same coaching staff.", years, teamId, `${head.fullName} was head coach of ${teamId} in ${season}, with ${member.fullName} on the coaching staff.`);
        const sharedClubs = new Set(colleagueSpells.filter(spell => headSpells.some(headSpell => overlaps(headSpell, spell))).map(spell => spell.teamId));
        if (sharedClubs.size >= 2) {
          add("inner_circle_assistant", leader, coach, `${season}:${teamId}:reunion`, "Worked together at multiple clubs.", sharedClubs.size, teamId, `Their appointment history includes spells together at ${Array.from(sharedClubs).sort().join(", ")}. They were on the same staff at ${teamId} in ${season}.`);
        } else {
          const renewalsTogether = staff.employmentHistory.filter((event) => event.staffId === member.staffId && event.kind === "contract_renewed" && event.teamId === teamId && event.season <= season && rolesOn(head, teamId, event.effectiveOn).includes("head_coach")).length;
          if (renewalsTogether >= 2) add("preferred_assistant", leader, coach, `${season}:${teamId}:renewal`, "Repeatedly retained in the head coach's staff structure.", renewalsTogether, teamId, `By ${season}, ${member.fullName} had renewed ${renewalsTogether} times at ${teamId} during ${head.fullName}'s tenure as head coach.`);
        }
        if (head.coachingPhilosophy && member.coachingPhilosophy && head.coachingPhilosophy !== member.coachingPhilosophy && (input.teamRanks?.[teamId] ?? 0) >= 7 && years >= 2 && chance(`${season}:${head.staffSlug}:${member.staffSlug}:clash`) < 0.45) {
          add("philosophical_clash", leader, coach, `${season}:${teamId}:clash`, "Used different coaching approaches during a disappointing season.", 1, teamId, `${head.fullName} and ${member.fullName} brought different coaching philosophies to ${teamId}, who finished ${input.teamRanks?.[teamId]} in the standings in ${season}.`);
        }
      }
      if (member.roles.includes("mentor") && member.experienceYears >= 12) {
        for (const colleague of members) {
          if (colleague === member || colleague.experienceYears > member.experienceYears - 8) continue;
          const mentorSpells = spellsByStaff.get(member.staffId) ?? [];
          const colleagueSpells = spellsByStaff.get(colleague.staffId) ?? [];
          if (!mentorSpells.some(first => first.teamId === teamId && first.roles.includes("mentor")
            && colleagueSpells.some(second => overlapsThisSeason(first, second)))) continue;
          add("mentor_coach", coach, { kind: "staff", id: colleague.staffSlug, name: colleague.fullName }, `${season}:${teamId}:mentor-coach`, "An experienced staff mentor worked alongside a developing coach.", 1, teamId,
            `${member.fullName} was a mentor on the ${teamId} coaching staff in ${season}, alongside ${colleague.fullName}.`);
        }
      }
    }
  }
  for (const member of Object.values(staff.contracts)) {
    const coach: RelationshipPerson = { kind: "staff", id: member.staffSlug, name: member.fullName };
    const clubs = new Set((spellsByStaff.get(member.staffId) ?? []).map(spell => spell.teamId));
    for (const teamId of Array.from(clubs)) {
      const headMatches: typeof seasonMatches = [];
      const headAppearances = new Map<string, number>();
      const specialistAppearances = new Map<string, number>();
      for (const entry of seasonMatches) {
        const { match, team } = entry;
        if (team.teamId !== teamId) continue;
        const roles = rolesOn(member, teamId, match.date);
        if (roles.includes("head_coach")) {
          headMatches.push(entry);
          const captain = team.captainId && p(team.captainId);
          if (captain) add("captain_coach_synergy", captain, coach, match.id, "Captained matches under this head coach.", 1, teamId, undefined, team.won ? 0.5 : 0);
        }
        for (const playerId of Array.from(new Set(team.playerIds))) {
          const player = players[playerId];
          if (!player) continue;
          if (roles.includes("head_coach")) headAppearances.set(playerId, (headAppearances.get(playerId) ?? 0) + 1);
          const family = roleFamily(player);
          const specialist = family === "pace" ? "pace_bowling_coach" : family === "spin" ? "spin_bowling_coach" : "batting_coach";
          if (roles.includes(specialist)) specialistAppearances.set(playerId, (specialistAppearances.get(playerId) ?? 0) + 1);
        }
      }
      const head = member;
      const headPerson = coach;
      if (headMatches.length) {
        const mismatchCounts = new Map<string, number>();
        headMatches.forEach(({ team }) => team.roleMismatchIds?.forEach(id => mismatchCounts.set(id, (mismatchCounts.get(id) ?? 0) + 1)));
        Array.from(mismatchCounts.entries()).filter(([, count]) => count >= 5).forEach(([id, count]) => {
          if (players[id] && chance(`${season}:${id}:${head.staffSlug}:friction`) < 0.35) add("tactical_friction", p(id)!, headPerson, `${season}:${teamId}:friction`, "Repeatedly played outside a preferred opening role under this coach.", 1, teamId, `${players[id].name} batted at No. 4 or lower in ${count} matches for ${teamId} in ${season}, despite preferring to open.`);
        });
        for (const [playerId, appearances] of Array.from(headAppearances)) {
          const prospect = players[playerId];
          const stats = input.seasonPlayerStats?.[playerId];
          if (appearances < 8 || !prospect || prospect.careerState?.origin !== "generated" || (prospect.careerState.generatedSeason ?? 0) < season - 2 || Math.max(prospect.currentBatting, prospect.currentBowling) > 80 || Math.max(prospect.potentialBatting, prospect.potentialBowling) < 84 || ((stats?.runs ?? 0) < 200 && (stats?.wickets ?? 0) < 8)) continue;
          add("talent_champion", p(playerId)!, headPerson, `${season}:${teamId}:backed`, "The head coach's side gave this productive young prospect a regular role.", 2, teamId, `${prospect.name} played ${appearances} matches for ${teamId} under ${head.fullName} in ${season}.`);
        }
      }

      for (const [playerId, appearances] of Array.from(specialistAppearances)) {
        if (appearances < 8 || !players[playerId]) continue;
        const family = roleFamily(players[playerId]);
        const batting = ["bat", "keeper", "allrounder"].includes(family);
        const pace = family === "pace";

        add("coached", p(playerId)!, coach, `${season}:${teamId}:coached`, "Worked with a relevant specialist coach during the season.", 2, teamId, `${players[playerId].name} played ${appearances} matches for ${teamId} in ${season}, with ${member.fullName} on staff as a specialist coach.`);
        const developed = input.developedPlayers?.[playerId];
        const skill = batting ? "batting" : pace ? "pace bowling" : "spin bowling";
        const rating = batting ? "currentBatting" : "currentBowling";
        const before = players[playerId][rating];
        const after = developed?.[rating];
        if (after !== undefined && after - before >= 2) {
          add("specialist_tutelage", p(playerId)!, coach, `${season}:${teamId}:specialist`, "Improved the relevant skill during a season with this specialist coach.", 2, teamId, `${players[playerId].name}'s ${skill} rating rose from ${before} to ${after} in ${season} and shared ${appearances} matches with ${member.fullName} at ${teamId}.`);
        }
      }
    }
  }
  for (const profile of Object.values(staff.generatedProfiles)) {
    if (profile.converted_in_season !== season) continue;
    const source = players[profile.source_player_id];
    if (!source) continue;
    const coach: RelationshipPerson = { kind: "staff", id: profile.slug, name: profile.full_name };
    const sourceTeams = new Set(source.iplHistory.map((entry) => `${entry.season}:${entry.teamId}`));
    for (const teammate of Object.values(players)) {
      if (teammate.id === source.id) continue;
      const shared = teammate.iplHistory.filter((entry) => sourceTeams.has(`${entry.season}:${entry.teamId}`));
      if (shared.length >= 2) {
        const spells = Array.from(new Set(shared.map((entry) => entry.teamId))).join(", ");
        const period = matchPeriod(shared.map(entry => Number(entry.season)));
        add("former_teammates", { kind: "player", id: teammate.id, name: teammate.name }, coach, `${season}:former:${teammate.id}:${profile.id}`, "Shared an IPL squad before one became a coach.", shared.length, undefined,
          `They were on the same squad at ${spells} ${period} before ${coach.name} became a coach in ${season}.`);
      }
    }
  }
  const createdThisSeason = new Map<string, number>();
  const candidates = Array.from(evidence.values()).sort((a, b) => b.score - a.score || relationshipId(a.type, a.a, a.b).localeCompare(relationshipId(b.type, b.a, b.b)));
  for (const item of candidates) {
    const id = relationshipId(item.type, item.a, item.b);
    const existing = records[id];
    const minimum = minimumExposure[item.type] ?? 2;
    if (!existing) {
      const accumulated = (pending[id] ?? 0) + item.count;
      pending[id] = accumulated;
      if (item.milestones.size) pendingMilestones[id] = mergeMilestones(pendingMilestones[id], Array.from(item.milestones.values()), matchTotalTypes.has(item.type));
      const members = [personKey(item.a), personKey(item.b)];
      if (members.some((key) => (createdThisSeason.get(key) ?? 0) >= 1)) continue;
      const atCap = members.some((key) => Object.values(records).filter((record) => record.status === "active" && record.type !== "idol" && (personKey(record.subject) === key || personKey(record.partner) === key)).length >= relationshipSoftCap(activeSeasons[key] ?? 1));
      if (accumulated < minimum * (atCap ? 1.5 : 1)) continue;
      const milestones = pendingMilestones[id] ?? [];
      const rating = careerStartingRating(item, accumulated, milestones, players, season) + Math.floor(performanceGrowth(item) / 2);
      records[id] = creditFranchiseTenure(withMilestones({ id, type: item.type, subject: item.a, partner: item.b, rating, source: "career", reason: item.reason, status: "active", createdSeason: season, lastActiveSeason: season, exposure: accumulated }, milestones), players);
      delete pending[id];
      delete pendingMilestones[id];
      members.forEach((key) => createdThisSeason.set(key, (createdThisSeason.get(key) ?? 0) + 1));
    } else if (existing.type !== "idol" && existing.type !== "domestic_roots") {
      const teammateGain = existing.type === "franchise_teammates" && existing.rating < 85 ? Math.min(2, item.count / 6) : 0;
      const gain = Math.min(15, 2 + item.score * .65) * Math.max(.45, 1 - existing.rating / 200) + teammateGain + performanceGrowth(item);
      const milestones = Array.from(item.milestones.values());
      if (!existing.milestones?.length && milestones.some((entry) => entry.team) && continuedPlayingRelationships.has(existing.type)) {
        const shared = sharedSeasonClub(existing, players);
        if (shared) milestones.push({ season: existing.lastActiveSeason, team: shared.teamId, detail: `Both appeared for ${shared.teamId} in ${shared.season}.` });
      }
      records[id] = creditFranchiseTenure(withMilestones({ ...grow(existing, gain, season, seasonGains), status: "active", lastActiveSeason: season, exposure: existing.exposure + item.count }, milestones), players);
    }
  }
  for (const item of candidates) {
    if (item.type === "franchise_teammates") growDomesticContact(records, item.a, item.b, item.count, season, seasonGains);
  }
  const convertedByPlayer = new Map(Object.values(staff.generatedProfiles).map((profile) => [profile.source_player_id, profile]));
  const continuedLinks = new Set<string>();
  const playingBonds = Object.values(records).filter((record) => continuedPlayingRelationships.has(record.type))
    .sort((a, b) => b.rating - a.rating || Number(Boolean(b.milestones?.length)) - Number(Boolean(a.milestones?.length)));
  for (const bond of playingBonds) {
    for (const [formerPlayer, teammate] of [[bond.subject, bond.partner], [bond.partner, bond.subject]]) {
      if (formerPlayer.kind !== "player" || teammate.kind !== "player" || !(input.developedPlayers ?? players)[teammate.id]) continue;
      const profile = convertedByPlayer.get(formerPlayer.id);
      if (!profile) continue;
      const coach: RelationshipPerson = { kind: "staff", id: profile.slug, name: profile.full_name };
      const id = relationshipId("former_teammates", teammate, coach);
      if (continuedLinks.has(id)) continue;
      continuedLinks.add(id);
      const prior = records[id];
      if (prior?.source === "documented") continue;
      const playingHistory = prior?.playingHistory ?? `${describeCareerRelationship({ ...bond, status: "active" }, players)} ${coach.name} became a coach in ${profile.converted_in_season}.`;
      const link: CareerRelationship = {
        ...prior, id, type: "former_teammates", subject: teammate, partner: coach, source: "career",
        rating: prior?.playingHistory ? prior.rating : Math.max(prior?.rating ?? 0, bond.rating),
        status: prior?.status ?? "historical", createdSeason: prior?.createdSeason ?? season,
        lastActiveSeason: prior?.lastActiveSeason ?? bond.lastActiveSeason, exposure: prior?.exposure ?? bond.exposure,
        reason: playingHistory, playingHistory, formerPlayerId: formerPlayer.id,
      };
      records[id] = link;
      const contract = staff.contracts[profile.id];
      const team = contract?.status === "contracted" && (contract.startSeason ?? season) <= season ? contract.teamId : null;
      const matches = team && contract ? seasonMatches.filter(({ match, team: side }) => side.teamId === team && side.playerIds.includes(teammate.id) && rolesOn(contract, team, match.date).length > 0).length : 0;
      if (team && matches > 0) {
        const detail = `${teammate.name} played ${matches} IPL ${matches === 1 ? "match" : "matches"} for ${team} in ${season} with former teammate ${coach.name} on the coaching staff.`;
        records[id] = withMilestones({
          ...grow(link, Math.min(6, matches), season, seasonGains),
          status: "active", lastActiveSeason: season, exposure: link.exposure + matches,
        }, [{ season, team, count: matches, detail }]);
      }
    }
  }
  for (const [id, record] of Object.entries(records)) {
    if (["idol", "domestic_roots", "personal_bond", "former_teammates"].includes(record.type) || record.lastActiveSeason === season) continue;
    if (record.lastActiveSeason < season && record.status !== "historical") {
      const age = season - record.lastActiveSeason;
      records[id] = { ...record, status: age >= 3 ? "historical" : "dormant", rating: Math.max(record.source === "documented" ? 25 : 20, record.rating - (age === 1 ? 2 : 3)) };
    }
  }
  const seasonalTypes = new Set(["franchise_teammates", "opening_partners", "pace_tandem", "spin_twins", "on_field_rivalry", "coached", "specialist_tutelage", "captain_coach_synergy", "trusted_colleague", "mentor_coach", "mentor_protege", "domestic_roots", "former_teammates", "preferred_assistant", "inner_circle_assistant", "personal_bond", "tactical_friction", "philosophical_clash", "talent_champion"]);
  Object.keys(pending).forEach((id) => {
    if (seasonalTypes.has(id.split(":")[0]) && !evidence.has(id)) {
      delete pending[id];
      delete pendingMilestones[id];
    }
  });
  return { ...state, records, activeSeasons, pending, pendingMilestones, seasonGains, processedEvents, processedSeasons: [...state.processedSeasons, season] };
}

/** Explicit logged events cover relationship types that cannot be inferred from a scorecard. */
export function applyCareerRelationshipEvent(state: CareerRelationshipState, event: RelationshipEvent): CareerRelationshipState {
  if (state.processedEvents.includes(event.id) || event.type === "idol") return state;
  const explicitThresholds: Record<string, number> = {
    national_teammates: 5, mentor_protege: 1, domestic_roots: 1, personal_bond: 2,
    former_teammates: 1, specialist_tutelage: 3, talent_champion: 1,
    tactical_friction: 2, inner_circle_assistant: 2, mentor_coach: 1,
    philosophical_clash: 2, preferred_assistant: 2, essential_staff: 1,
    coached: 2, captain_coach_synergy: 8, on_field_rivalry: 3,
  };
  if (!(event.type in explicitThresholds)) return state;
  const id = relationshipId(event.type, event.subject, event.partner);
  const prior = state.records[id];
  const pending = { ...(state.pending ?? {}) };
  if (!prior) {
    pending[id] = (pending[id] ?? 0) + 1;
    if (pending[id] < explicitThresholds[event.type]) return { ...state, pending, processedEvents: [...state.processedEvents, event.id] };
    const activeKeys = [personKey(event.subject), personKey(event.partner)];
    const atCap = activeKeys.some((key) => Object.values(state.records).filter((record) => record.status === "active" && record.type !== "idol" && (personKey(record.subject) === key || personKey(record.partner) === key)).length >= relationshipSoftCap(state.activeSeasons[key] ?? 1));
    if (atCap && pending[id] < explicitThresholds[event.type] * 1.5) return { ...state, pending, processedEvents: [...state.processedEvents, event.id] };
    if (activeKeys.some((key) => Object.values(state.records).filter((record) => record.source === "career" && record.createdSeason === event.season && (personKey(record.subject) === key || personKey(record.partner) === key)).length >= 1)) return { ...state, pending, processedEvents: [...state.processedEvents, event.id] };
    delete pending[id];
  }
  const seasonGains = { ...(state.seasonGains ?? {}) };
  const grown = prior ? grow(prior, Math.min(12, event.strength ?? 4), event.season, seasonGains) : null;
  const initialRating = event.type === "domestic_roots"
    ? Math.min(68, Math.max(53, event.strength ?? 53))
    : Math.min(56, Math.max(35, event.strength ?? 40));
  return { ...state, pending, seasonGains, processedEvents: [...state.processedEvents, event.id], records: {
    ...state.records,
    [id]: withMilestones(grown ? { ...grown, status: "active", lastActiveSeason: event.season, exposure: grown.exposure + 1 }
      : { id, type: event.type, subject: event.subject, partner: event.partner, rating: initialRating, source: "career", reason: event.reason, status: "active", createdSeason: event.season, lastActiveSeason: event.season, exposure: 1 },
      [{ season: event.season, team: event.team, detail: event.reason }]),
  } };
}

export function progressInternationalRelationships(input: {
  state: CareerRelationshipState;
  fixtures: Array<{ id: string; played: boolean; xiA?: string[]; xiB?: string[]; teamA?: string; teamB?: string; date?: string }>;
  players: Record<string, Player>;
  staff: CareerStaffState;
  season: number;
  teamName?: (id: string) => string;
}): CareerRelationshipState {
  const unseen = input.fixtures.filter((fixture) => fixture.played && !input.state.processedEvents.includes(`international:${fixture.id}`));
  if (unseen.length === 0) return input.state;
  const records = { ...documentedRelationships(input.players, input.staff), ...input.state.records };
  const pending = { ...(input.state.pending ?? {}) };
  const pendingMilestones = { ...input.state.pendingMilestones };
  const seasonGains = { ...(input.state.seasonGains ?? {}) };
  const activeSeasons = { ...input.state.activeSeasons };
  const processedEvents = [...input.state.processedEvents];
  const exposure = new Map<string, { a: RelationshipPerson; b: RelationshipPerson; count: number; milestones: Map<string, RelationshipMilestone> }>();
  for (const fixture of unseen) {
    processedEvents.push(`international:${fixture.id}`);
    for (const [xi, teamId] of [[fixture.xiA, fixture.teamA], [fixture.xiB, fixture.teamB]] as const) {
      if (!xi) continue;
      const season = Number(fixture.date?.slice(0, 4)) || input.season;
      const team = teamId ? input.teamName?.(teamId) ?? teamId : undefined;
      const key = `${season}:${team ?? ""}`;
      pairwise(xi.filter((id) => Boolean(input.players[id])), (left, right) => {
        const a: RelationshipPerson = { kind: "player", id: left, name: input.players[left].name };
        const b: RelationshipPerson = { kind: "player", id: right, name: input.players[right].name };
        const id = relationshipId("national_teammates", a, b);
        const item = exposure.get(id) ?? { a, b, count: 0, milestones: new Map<string, RelationshipMilestone>() };
        item.milestones.set(key, { season, team, count: (item.milestones.get(key)?.count ?? 0) + 1 });
        item.count += 1;
        exposure.set(id, item);
      });
      xi.forEach((id) => {
        if (!input.players[id]) return;
        const key = `active-season:${input.season}:player:${id}`;
        if (processedEvents.includes(key)) return;
        processedEvents.push(key);
        activeSeasons[`player:${id}`] = (activeSeasons[`player:${id}`] ?? 0) + 1;
      });
    }
  }
  const newBonds = new Map<string, number>();
  for (const [id, item] of Array.from(exposure.entries()).sort((a, b) => b[1].count - a[1].count || a[0].localeCompare(b[0]))) {
    growDomesticContact(records, item.a, item.b, item.count, input.season, seasonGains);
    const prior = records[id];
    if (prior) {
      if (prior.type !== "idol") records[id] = withMilestones({ ...grow(prior, item.count * 2, input.season, seasonGains), status: "active", lastActiveSeason: input.season, exposure: prior.exposure + item.count }, Array.from(item.milestones.values()));
      continue;
    }
    pending[id] = (pending[id] ?? 0) + item.count;
    pendingMilestones[id] = mergeMilestones(pendingMilestones[id], Array.from(item.milestones.values()));
    const members = [personKey(item.a), personKey(item.b)];
    if (members.some((key) => (newBonds.get(key) ?? 0) >= 1)) continue;
    const atCap = members.some((key) => Object.values(records).filter((record) => record.status === "active" && record.type !== "idol" && (personKey(record.subject) === key || personKey(record.partner) === key)).length >= relationshipSoftCap(activeSeasons[key] ?? 1));
    if (pending[id] < 5 * (atCap ? 1.5 : 1)) continue;
    const earlierSeasons = new Set(pendingMilestones[id].filter(entry => entry.season < input.season).map(entry => entry.season));
    const rating = 35 + Math.min(15, Math.floor(pending[id] * .65)) + Math.min(12, earlierSeasons.size * 4);
    records[id] = withMilestones({ id, type: "national_teammates", subject: item.a, partner: item.b, rating, source: "career", reason: "Played international matches together.", status: "active", createdSeason: input.season, lastActiveSeason: input.season, exposure: pending[id] }, pendingMilestones[id]);
    delete pending[id];
    delete pendingMilestones[id];
    members.forEach((key) => newBonds.set(key, (newBonds.get(key) ?? 0) + 1));
  }
  return { ...input.state, records, pending, pendingMilestones, seasonGains, activeSeasons, processedEvents };
}
