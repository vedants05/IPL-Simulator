import assert from "node:assert/strict";
import { internationalMilestonesForSeason } from "../lib/data/internationalMilestones";
import { internationalMatchVenues, savedInternationalVenue, worldCupHosts } from "../lib/data/internationalVenues";
import { smatMatchVenues } from "../lib/data/smatVenues";
import { createInternationalCareer, reconcileInternationalCareer } from "../lib/logic/international";
import { createSmatSeason, reconcileSmatCareer, type SmatCareerState } from "../lib/logic/smat";
import { simulateSmatInnings, smatMatchRandom } from "../lib/logic/smatInnings";

const retention = "2028-11-15";
const smatGrounds = new Set<string>();
for (let season = 2027; season < 2087; season++) {
  const initial = createSmatSeason(season, `${season}-11-15`, {});
  const dailyVenueUse = new Map<string, number>();
  for (const fixture of initial.fixtures) {
    const venue = smatMatchVenues.venue(fixture.venueId);
    assert.ok(venue?.pitches.some(pitch => pitch.id === fixture.pitchId), fixture.id);
    smatGrounds.add(venue!.id);
    const key = `${fixture.date}:${fixture.venueId}`;
    const count = (dailyVenueUse.get(key) ?? 0) + 1;
    assert.ok(count <= 2, `Overbooked SMAT ground: ${key}`);
    dailyVenueUse.set(key, count);
  }
}
assert.equal(smatGrounds.size, 30, "The other four grounds host the Super League");

const initialSmat: SmatCareerState = {
  version: 1, activeSeason: createSmatSeason(2028, retention, {}), history: [], playerCareerStats: {},
};
const midSmat = reconcileSmatCareer(initialSmat, 2028, retention, initialSmat.activeSeason!.startsOn, {});
for (const fixture of midSmat.activeSeason!.fixtures) {
  delete fixture.venueId;
  delete fixture.pitchId;
}
const oldSmatResult = midSmat.activeSeason!.fixtures.find(fixture => fixture.played)!;
const finishedSmat = reconcileSmatCareer(midSmat, 2028, retention, retention, {});
assert.equal(finishedSmat.activeSeason?.fixtures.length, 141);
assert.deepEqual(finishedSmat.activeSeason?.fixtures.find(fixture => fixture.id === oldSmatResult.id), oldSmatResult);
assert.ok(finishedSmat.activeSeason?.fixtures.filter(fixture => fixture.id.startsWith("super-")).every(fixture => fixture.venueId?.startsWith("vca-")));
assert.ok(finishedSmat.history[0].knockoutResults.every(fixture => fixture.venueId && fixture.pitchId));

const squad = Object.values(initialSmat.activeSeason!.squads)[0].slice(0, 11);
const bowlers = squad.slice(0, 6).map((player, index) => ({
  ...player, bowling: 70, role: index < 3 ? "Pace Bowler" as const : "Spin Bowler" as const,
}));
const flat = smatMatchVenues.pitch("holkar-stadium-1")!.profile;
const turner = smatMatchVenues.pitch("jsca-international-stadium-1")!.profile;
const totals = [flat, turner].map(profile => {
  let runs = 0;
  let spinWickets = 0;
  for (let seed = 0; seed < 150; seed++) {
    const result = simulateSmatInnings(squad, bowlers, smatMatchRandom(seed), profile.runs * 0.0023, { profile });
    runs += result.runs;
    spinWickets += result.card.bowling.slice(3).reduce((sum, row) => sum + row.wickets, 0);
  }
  return { runs, spinWickets };
});
assert.ok(totals[0].runs > totals[1].runs && totals[1].spinWickets > totals[0].spinWickets, JSON.stringify(totals));

assert.deepEqual(worldCupHosts(2030), ["ENG", "IRE", "SCO"]);
assert.deepEqual(internationalMilestonesForSeason(2030).find(event => event.name === "T20 World Cup")?.hosts, ["England", "Ireland", "Scotland"]);
assert.equal(savedInternationalVenue("Pallekele International Stadium, Kandy")?.id, "pallekele-international-stadium");
assert.equal(savedInternationalVenue("Sky Stadium, Wellington")?.id, "wellington-regional-stadium");

const internationalGrounds = new Set<string>();
for (let season = 2026; season <= 2042; season += 2) {
  const initial = createInternationalCareer(season, {}, "venue-test");
  const bookings = new Set<string>();
  for (const fixture of initial.fixtures) {
    const venue = internationalMatchVenues.venue(fixture.venueId);
    assert.ok(venue?.pitches.some(pitch => pitch.id === fixture.pitchId), fixture.id);
    internationalGrounds.add(venue!.id);
    if (fixture.stage === "world-cup-group") {
      const key = `${fixture.date}:${fixture.venueId}`;
      assert.ok(!bookings.has(key), `Overbooked World Cup ground: ${key}`);
      bookings.add(key);
    }
  }
}
assert.equal(internationalGrounds.size, 51);

const initialInternational = createInternationalCareer(2030, {}, "venue-test");
const firstDate = initialInternational.fixtures.map(fixture => fixture.date).sort()[0];
const midInternational = reconcileInternationalCareer(initialInternational, 2030, firstDate, {}).state;
delete midInternational.venueRevision;
for (const fixture of midInternational.fixtures) {
  delete fixture.venueId;
  delete fixture.pitchId;
}
const oldInternationalResult = midInternational.fixtures.find(fixture => fixture.played)!;
const finishedInternational = reconcileInternationalCareer(midInternational, 2030, "2030-05-31", {}).state;
const restored = finishedInternational.fixtures.find(fixture => fixture.id === oldInternationalResult.id)!;
assert.ok(restored.venueId);
assert.equal(restored.pitchId, undefined);
assert.deepEqual(restored.scorecard, oldInternationalResult.scorecard);
assert.equal(restored.venue, oldInternationalResult.venue);
assert.equal(finishedInternational.fixtures.length, 98);
assert.ok(finishedInternational.fixtures.some(fixture => fixture.stage === "world-cup-group" && fixture.venueId === "malahide"));
assert.ok(finishedInternational.fixtures.some(fixture => fixture.stage === "world-cup-group" && fixture.venueId === "the-grange"));

console.log("Venue rotation, bookings, pitch effects, and legacy results verified.");
