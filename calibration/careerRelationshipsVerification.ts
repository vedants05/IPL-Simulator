import { strict as assert } from "node:assert";
import {
  applyCareerRelationshipEvent, describeCareerRelationship, documentedRelationships, emptyCareerRelationshipState,
  progressCareerRelationships, progressInternationalRelationships, relationshipId, relationshipSoftCap,
  relationshipsForPerson, restoreDomesticRelationshipRatings, restoreFranchiseRelationshipRatings, type RelationshipMatch,
} from "../lib/logic/careerRelationships";
import { emptyCareerStaffState } from "../lib/logic/staffContracts";
import type { Player } from "../lib/types";

const player = (id: string, role: Player["role"] = "Batsman"): Player => ({
  id, name: id, role, age: 26, iplHistory: [], currentBatting: 75, currentBowling: 35,
  reputation: 6, iplStats: { matches: 30, runs: 0, battingAverage: 0, strikeRate: 0, bowlingInnings: 0, bowlingAverage: 0, wickets: 0 },
} as unknown as Player);
const players = { a: player("a"), b: player("b"), c: player("c", "Pace Bowler") };
const staff = emptyCareerStaffState();
const match = (number: number): RelationshipMatch => ({ id: `m-${number}`, teams: [{ teamId: "T", playerIds: ["a", "b", "c"], openingIds: ["a", "b"], bowlerIds: ["c"], paceIds: ["c"], spinIds: [] }] });
const first = progressCareerRelationships({ state: emptyCareerRelationshipState(), season: 2027, players, staff, matches: Array.from({ length: 12 }, (_, index) => match(index)) });
const openingId = relationshipId("opening_partners", { kind: "player", id: "a", name: "a" }, { kind: "player", id: "b", name: "b" });
assert.ok(first.records[openingId], "repeated openers should form a relationship");
assert.equal(first.records[openingId].source, "career");
assert.match(describeCareerRelationship(first.records[openingId], players), /opened the batting together for T 12 times in 2027/);
assert.deepEqual(progressCareerRelationships({ state: first, season: 2027, players, staff, matches: [match(99)] }), first, "archive replay must not progress relationships twice");
assert.equal(Object.values(first.records).filter((record) => record.source === "career" && record.subject.id === "a").length, 1, "only one new bond per player per season");
const second = progressCareerRelationships({ state: first, season: 2028, players, staff, matches: Array.from({ length: 12 }, (_, index) => match(index + 12)) });
assert.ok(second.records[openingId].rating >= first.records[openingId].rating + 14, "regular partnerships grow faster from shared appearances alone");
const productiveOpeners = progressCareerRelationships({
  state: first, season: 2028, players, staff,
  matches: Array.from({ length: 12 }, (_, index) => {
    const fixture = match(index + 12);
    return { ...fixture, teams: [{ ...fixture.teams[0], openingStand: { runs: 64, balls: 40 } }] };
  }),
});
assert.ok(productiveOpeners.records[openingId].rating > second.records[openingId].rating, "strong opening stands add growth beyond appearances");
assert.match(describeCareerRelationship(second.records[openingId], players), /for T 12 times in 2027 and another 12 in 2028\./);
assert.equal(describeCareerRelationship({
  ...second.records[openingId],
  type: "franchise_teammates",
  milestones: [{ season: 2028, team: "T", count: 14 }, { season: 2031, team: "T", count: 14 }],
}, players), "They were teammates at T for 2 seasons. They played 28 recorded IPL matches together between 2028 and 2031.");
assert.match(describeCareerRelationship({
  ...second.records[openingId],
  type: "captain_coach_synergy",
  exposure: 58,
  lastActiveSeason: 2031,
  milestones: [{ season: 2029, count: 17 }, { season: 2031, count: 16 }],
}, players), /58 recorded IPL matches together through 2031\./);
assert.match(describeCareerRelationship({
  ...second.records[openingId],
  type: "coached",
  partner: { kind: "staff", id: "coach", name: "Coach" },
  milestones: [2028, 2031].map(season => ({
    season, team: "T", count: 1,
    detail: `a played 14 matches for T in ${season}, with Coach on staff as a specialist coach.`,
  })),
}, players), /28 recorded IPL matches between 2028 and 2031 with Coach/);
const reunionMatches = Array.from({ length: 8 }, (_, index) => {
  const fixture = match(30 + index);
  return { ...fixture, teams: [{ ...fixture.teams[0], teamId: "KKR" }] };
});
const reunited = progressCareerRelationships({ state: second, season: 2029, players, staff, matches: reunionMatches });
assert.match(describeCareerRelationship(reunited.records[openingId], players), /for T 12 times in 2027 and another 8 for KKR in 2029\./);
const dormant = progressCareerRelationships({ state: second, season: 2029, players, staff, matches: [] });
assert.equal(dormant.records[openingId].status, "dormant");
assert.ok(dormant.records[openingId].rating < second.records[openingId].rating);
assert.equal(relationshipSoftCap(1), 2);
assert.equal(relationshipSoftCap(6), 5);
assert.equal(relationshipSoftCap(14), 8);

const subject = { kind: "player" as const, id: "a", name: "a" };
const partner = { kind: "player" as const, id: "b", name: "b" };
const convertedStaff = emptyCareerStaffState();
convertedStaff.generatedProfiles = {
  "b-coach": { id: "b-coach", slug: "b-coach", full_name: "b", source_player_id: "b", converted_in_season: 2030 },
} as unknown as typeof convertedStaff.generatedProfiles;
const activePlayers = { a: players.a, c: players.c };
const converted = progressCareerRelationships({
  state: reunited, season: 2030, players, developedPlayers: activePlayers, staff: convertedStaff, matches: [],
});
const coachLink = relationshipsForPerson(converted, activePlayers, convertedStaff, subject).find(({ partner }) => partner.id === "b-coach");
assert.ok(coachLink);
assert.equal(coachLink.record.rating, reunited.records[openingId].rating);
convertedStaff.contracts["b-coach"] = {
  staffId: "b-coach", staffSlug: "b-coach", fullName: "b", teamId: "KKR", roles: ["batting_coach"], status: "contracted", startSeason: 2031,
} as typeof convertedStaff.contracts[string];
const workingTogether = progressCareerRelationships({
  state: converted, season: 2031, players: activePlayers, staff: convertedStaff, matches: reunionMatches,
});
const continued = workingTogether.records[coachLink.record.id];
assert.ok(continued.rating > coachLink.record.rating);
assert.match(describeCareerRelationship(continued, activePlayers), /became a coach in 2030.*played 8 recorded IPL matches in 2031/);
let explicit = emptyCareerRelationshipState();
explicit = applyCareerRelationshipEvent(explicit, { id: "bond-1", season: 2027, type: "personal_bond", subject, partner, reason: "Shared a team bonding event." });
assert.equal(Object.keys(explicit.records).length, 0, "one event must not create a personal bond");
explicit = applyCareerRelationshipEvent(explicit, { id: "bond-2", season: 2027, type: "personal_bond", subject, partner, reason: "Continued the friendship." });
assert.equal(Object.keys(explicit.records).length, 1);
const repeated = applyCareerRelationshipEvent(explicit, { id: "bond-2", season: 2027, type: "personal_bond", subject, partner, reason: "Continued the friendship." });
assert.deepEqual(repeated, explicit, "event replay must be idempotent");
assert.deepEqual(applyCareerRelationshipEvent(explicit, { id: "idol-event", season: 2027, type: "idol", subject, partner, reason: "No progression." }), explicit, "idols cannot progress");

const seededPlayers = { head: { ...player("head"), name: "Travis Head" }, abhishek: { ...player("abhishek"), name: "Abhishek Sharma" } };
const seeded = documentedRelationships(seededPlayers, staff);
const startingPair = Object.values(seeded).find((record) => record.type === "opening_partners" && record.subject.id === "head" && record.partner.id === "abhishek");
assert.ok(startingPair && startingPair.rating >= 90 && startingPair.source === "documented");
assert.ok(describeCareerRelationship(startingPair, seededPlayers).endsWith(startingPair.reason));
assert.ok(relationshipsForPerson(emptyCareerRelationshipState(), seededPlayers, staff, { kind: "player", id: "head", name: "Travis Head" }).some(({ record }) => record.id === startingPair.id));

const gill = { ...player("gill"), name: "Shubman Gill" };
const sudharsan = { ...player("sudharsan"), name: "Sai Sudharsan" };
const titans = { gill, sudharsan };
const existingPair = Object.values(documentedRelationships(titans, staff)).find(record => record.type === "opening_partners")!;
const teammatesId = relationshipId("franchise_teammates", existingPair.subject, existingPair.partner);
const legacyPair = {
  ...emptyCareerRelationshipState(),
  records: {
    [existingPair.id]: { ...existingPair, rating: 100 },
    [teammatesId]: { ...existingPair, id: teammatesId, type: "franchise_teammates", source: "career" as const, rating: 95 },
  },
};
for (const person of [existingPair.subject, existingPair.partner]) {
  const rows = relationshipsForPerson(legacyPair, titans, staff, person).filter(({ partner }) => partner.kind === "player");
  assert.equal(rows.length, 1, "Each profile should display just one relationship for the pair");
  assert.equal(rows[0].record.type, "opening_partners");
  assert.equal(rows[0].record.rating, 100);
  assert.match(rows[0].description, /opening partnership[\s\S]*Longtime Teammates/);
}
const idolRows = relationshipsForPerson(legacyPair, titans, staff, existingPair.subject,
  { playerId: sudharsan.id, name: sudharsan.name, rating: 98, reason: "Models his batting on Sudharsan." }).filter(({ partner }) => partner.kind === "player");
assert.equal(idolRows.length, 1, "A generated idol must share the existing relationship row");
assert.match(idolRows[0].description, /Generated inspiration/);
assert.equal(Object.keys(legacyPair.records).length, 2, "Grouping must preserve both records as evidence for simulation");

const cohortPlayers = {
  youth1: { ...player("youth1"), age: 20, youthPathwayId: "Karnataka:669", careerState: { origin: "generated", generatedSeason: 2027 } },
  youth2: { ...player("youth2"), age: 21, youthPathwayId: "Karnataka:669", careerState: { origin: "generated", generatedSeason: 2027 } },
} as unknown as Record<string, Player>;
const cohort = progressCareerRelationships({ state: emptyCareerRelationshipState(), season: 2027, players: cohortPlayers, staff, matches: [] });
assert.equal(Object.values(cohort.records).filter((record) => record.type === "domestic_roots").length, 1);
const roots = Object.values(cohort.records).find((record) => record.type === "domestic_roots")!;
assert.equal(roots.rating, 55, "a shared youth cohort starts above a newly formed teammate relationship");
const cohortLater = progressCareerRelationships({ state: cohort, season: 2028, players: cohortPlayers, staff, matches: [] });
assert.equal(cohortLater.records[roots.id].rating, roots.rating, "the passage of time alone does not grow a domestic bond");
const teammates = (ids: string[], count: number): RelationshipMatch[] => Array.from({ length: count }, (_, index) => ({
  id: `teammates-${index}`,
  teams: [{ teamId: "T", playerIds: ids, openingIds: [], bowlerIds: [], paceIds: [], spinIds: [] }],
}));
const cohortReunited = progressCareerRelationships({ state: cohortLater, season: 2029, players: cohortPlayers, staff, matches: teammates(Object.keys(cohortPlayers), 12) });
assert.ok(cohortReunited.records[roots.id].rating > roots.rating, "a shared XI strengthens domestic roots");
const cohortNational = progressInternationalRelationships({ state: cohortReunited, season: 2029, players: cohortPlayers, staff,
  fixtures: Array.from({ length: 12 }, (_, index) => ({ id: `cohort-intl-${index}`, played: true, xiA: Object.keys(cohortPlayers) })),
});
assert.ok(cohortNational.records[roots.id].rating > cohortReunited.records[roots.id].rating, "international teammates can strengthen their domestic bond");
assert.ok(cohortNational.records[roots.id].rating <= roots.rating + 10, "IPL and international contact share one domestic growth cap");
const legacy = { ...cohort, records: { [roots.id]: { ...roots, rating: 35 } } };
assert.equal(restoreDomesticRelationshipRatings(legacy, cohortPlayers).records[roots.id].rating, 55, "existing saves recover credit for the cohort");
assert.equal(restoreDomesticRelationshipRatings(cohortReunited, cohortPlayers), cohortReunited, "the migration preserves subsequent growth");

const franchiseId = relationshipId("franchise_teammates", subject, partner);
for (const [type, role, style] of [["pace_tandem", "Pace Bowler", "paceIds"], ["spin_twins", "Spin Bowler", "spinIds"]] as const) {
  const bowlers = { a: player("a", role), b: player("b", role) };
  const tandemId = relationshipId(type, subject, partner);
  const sharedSpells = (figures?: { balls: number; runsConceded: number; wickets: number }): RelationshipMatch[] =>
    Array.from({ length: 10 }, (_, index) => ({
      id: `tandem-${index}`,
      teams: [{
        teamId: "T", playerIds: ["a", "b"], bowlerIds: ["a", "b"], openingIds: [], paceIds: [], spinIds: [],
        [style]: ["a", "b"], bowlingFigures: figures && { a: figures, b: figures },
      }],
    }));
  const initial = progressCareerRelationships({ state: emptyCareerRelationshipState(), season: 2027, staff, players: bowlers, matches: sharedSpells() });
  const afterSeason = (figures?: { balls: number; runsConceded: number; wickets: number }) =>
    progressCareerRelationships({ state: initial, season: 2028, staff, players: bowlers, matches: sharedSpells(figures) }).records[tandemId];
  const baseline = afterSeason();
  const efficient = afterSeason({ balls: 24, runsConceded: 25, wickets: 2 });
  assert.ok(efficient.rating > baseline.rating, `${type} grows faster after repeated efficient wicket-taking spells`);
  assert.equal(efficient.exposure, baseline.exposure, "the performance bonus does not inflate shared appearances");
  assert.equal(afterSeason({ balls: 24, runsConceded: 46, wickets: 2 }).rating, baseline.rating, "expensive wickets do not earn the bonus");
  assert.equal(afterSeason({ balls: 24, runsConceded: 25, wickets: 0 }).rating, baseline.rating, "economy alone does not earn the tandem bonus");
  assert.equal(afterSeason({ balls: 6, runsConceded: 1, wickets: 2 }).rating, baseline.rating, "short spells do not earn the tandem bonus");
}
const firstMeetings = teammates(["a", "b"], 16);
const newTeammates = progressCareerRelationships({ state: emptyCareerRelationshipState(), season: 2030, players, staff, matches: firstMeetings });
const sharedHistory = [2027, 2028, 2029, 2031].map(season => ({ teamId: "T", season: String(season), price: 10 }));
const establishedTeammates = progressCareerRelationships({ state: emptyCareerRelationshipState(), season: 2030, staff, matches: firstMeetings,
  players: { a: { ...players.a, iplHistory: sharedHistory }, b: { ...players.b, iplHistory: sharedHistory } },
});
assert.equal(establishedTeammates.records[franchiseId].rating - newTeammates.records[franchiseId].rating, 15, "each prior shared season contributes, with no credit for future contracts");

let decadeTogether = newTeammates;
for (let season = 2031; season <= 2039; season += 1) {
  decadeTogether = progressCareerRelationships({ state: decadeTogether, season, players, staff, matches: teammates(["a", "b"], 5) });
}
const decadeBond = decadeTogether.records[franchiseId];
assert.ok(decadeBond.rating >= 80, "ten shared club seasons strengthen the bond even with limited overlap in the XI");

const savedDecade = {
  ...decadeTogether,
  records: { ...decadeTogether.records, [franchiseId]: { ...decadeBond, rating: 67 } },
};
const restoredDecade = restoreFranchiseRelationshipRatings(savedDecade, players);
assert.ok(restoredDecade.records[franchiseId].rating >= 80, "existing saves recover credit for ten shared seasons");
assert.equal(restoreFranchiseRelationshipRatings(restoredDecade, players), restoredDecade, "loading the same history again does not add points");
const dormantDecade = progressCareerRelationships({ state: restoredDecade, season: 2040, players, staff, matches: [] });
assert.equal(dormantDecade.records[franchiseId].rating, restoredDecade.records[franchiseId].rating - 2);
assert.equal(restoreFranchiseRelationshipRatings(dormantDecade, players), dormantDecade, "loading a save preserves dormancy and its rating decay");

const longCareerPlayers = Object.fromEntries(Array.from({ length: 11 }, (_, index) => [`long-${index}`, player(`long-${index}`)]));
let longCareer = emptyCareerRelationshipState();
for (let season = 2027; season <= 2040; season += 1) {
  const matches: RelationshipMatch[] = Array.from({ length: 14 }, (_, index) => ({
    id: `${season}-${index}`,
    teams: [{ teamId: "T", playerIds: Object.keys(longCareerPlayers), openingIds: [], bowlerIds: [], paceIds: [], spinIds: [] }],
  }));
  const before = Object.values(longCareer.records).filter((record) => record.source === "career").length;
  longCareer = progressCareerRelationships({ state: longCareer, season, players: longCareerPlayers, staff, matches });
  const after = Object.values(longCareer.records).filter((record) => record.source === "career").length;
  assert.ok(after - before <= 5, "one new bond per person per season must prevent relationship floods");
}
assert.ok(longCareer.activeSeasons["player:long-0"] >= 14);
assert.ok(Object.values(longCareer.records).filter((record) => record.source === "career").length > 3, "long-serving players should gain more relationships over time");
const internationals = progressInternationalRelationships({
  state: emptyCareerRelationshipState(), players, staff, season: 2027,
  fixtures: Array.from({ length: 5 }, (_, index) => ({ id: `intl-${index}`, played: true, xiA: ["a", "b"], xiB: ["c"] })),
});

const nationalFixtures = Array.from({ length: 5 }, (_, index) => ({
  id: `national-${index}`, played: true, xiA: ["a", "b"], teamA: "India", date: "2027-06-01",
}));
let incremental = emptyCareerRelationshipState();
for (const fixture of nationalFixtures) {
  incremental = progressInternationalRelationships({ state: incremental, players, staff, season: 2027, fixtures: [fixture] });
}
const national = incremental.records[relationshipId("national_teammates", subject, partner)];
assert.match(describeCareerRelationship(national, players), /for India in 5 international matches in 2027/);
assert.equal(Object.values(internationals.records).filter((record) => record.type === "national_teammates").length, 1);
assert.deepEqual(progressInternationalRelationships({ state: internationals, players, staff, season: 2027, fixtures: [{ id: "intl-0", played: true, xiA: ["a", "b"] }] }), internationals);
const coachingStaff = emptyCareerStaffState();
coachingStaff.contracts = {
  leader: { staffId: "leader", staffSlug: "leader", fullName: "Leader", teamId: "T", roles: ["head_coach"], status: "contracted", startSeason: 2027, experienceYears: 18 },
  assistant: { staffId: "assistant", staffSlug: "assistant", fullName: "Assistant", teamId: "T", roles: ["batting_coach"], status: "contracted", startSeason: 2027, experienceYears: 5 },
} as unknown as typeof coachingStaff.contracts;
const staffFirst = progressCareerRelationships({ state: emptyCareerRelationshipState(), season: 2027, players, staff: coachingStaff, matches: [] });
assert.equal(Object.values(staffFirst.records).filter((record) => record.type === "trusted_colleague" && record.source === "career").length, 0);
const staffSecond = progressCareerRelationships({ state: staffFirst, season: 2028, players, staff: coachingStaff, matches: [] });
assert.equal(Object.values(staffSecond.records).filter((record) => record.type === "trusted_colleague" && record.source === "career").length, 1, "staff bonds need sustained collaboration");
const staffThird = progressCareerRelationships({ state: staffSecond, season: 2029, players, staff: coachingStaff, matches: [] });
const trustedBefore = Object.values(staffSecond.records).find((record) => record.type === "trusted_colleague" && record.source === "career")!;
const trustedAfter = staffThird.records[trustedBefore.id];
assert.ok(trustedAfter.rating > trustedBefore.rating, "colleagues grow from continued work together");
assert.match(describeCareerRelationship(trustedAfter, players), /same coaching staff at T between 2027 and 2029\./);
const replacementStaff = {
  ...coachingStaff,
  contracts: {
    ...coachingStaff.contracts,
    leader: { ...coachingStaff.contracts.leader, status: "free_agent" as const, teamId: null },
    replacement: {
      ...coachingStaff.contracts.leader, staffId: "replacement", staffSlug: "replacement",
      fullName: "Replacement", joinedOn: "2027-05-01",
    },
  },
  employmentHistory: [{
    id: "departure", staffId: "leader", teamId: "T", roles: ["head_coach"],
    season: 2027, effectiveOn: "2027-05-01", kind: "released" as const, compensation: 0,
  }],
};
const replacementSeason = progressCareerRelationships({
  state: emptyCareerRelationshipState(), season: 2027, players, staff: replacementStaff,
  matches: Array.from({ length: 19 }, (_, index) => {
    const fixture = match(index);
    return { ...fixture, date: index < 15 ? "2027-04-01" : "2027-05-01",
      teams: fixture.teams.map(team => ({ ...team, captainId: "a" })) };
  }),
});
for (const [coachId, appearances] of [["leader", 15], ["replacement", 4]] as const) {
  const id = relationshipId("captain_coach_synergy",
    { kind: "player", id: "a", name: "a" }, { kind: "staff", id: coachId, name: coachId });
  assert.equal(replacementSeason.records[id]?.exposure ?? replacementSeason.pending?.[id], appearances);
}
const highStaff = { ...staffThird, records: { ...staffThird.records, [trustedAfter.id]: { ...trustedAfter, rating: 90 } } };
const highLater = progressCareerRelationships({ state: highStaff, season: 2030, players, staff: coachingStaff, matches: [] });
assert.ok(highLater.records[trustedAfter.id].rating > 90, "established coaching bonds can still grow at high ratings");
const prospect = { ...player("prospect"), age: 21, currentBatting: 76, potentialBatting: 88, potentialBowling: 40, careerState: { origin: "generated", generatedSeason: 2027 } } as unknown as Player;
const backed = progressCareerRelationships({
  state: emptyCareerRelationshipState(), season: 2027, players: { prospect }, staff: coachingStaff,
  seasonPlayerStats: { prospect: { runs: 250, matches: 10 } },
  matches: Array.from({ length: 10 }, (_, index) => ({ id: `backed-${index}`, teams: [{ teamId: "T", playerIds: ["prospect"], openingIds: [], bowlerIds: [], paceIds: [], spinIds: [] }] })),
});
assert.equal(Object.values(backed.records).filter((record) => record.type === "talent_champion").length, 1, "a coach can champion a productive young prospect");
const coachPerson = { kind: "staff" as const, id: "leader", name: "Leader" };
const assistantPerson = { kind: "staff" as const, id: "assistant", name: "Assistant" };
const essential = applyCareerRelationshipEvent(emptyCareerRelationshipState(), { id: "retain-request", season: 2028, type: "essential_staff", subject: coachPerson, partner: assistantPerson, reason: "Head coach requested retention." });
assert.equal(Object.values(essential.records).filter((record) => record.type === "essential_staff").length, 1);
console.log("Career relationship verification passed");
