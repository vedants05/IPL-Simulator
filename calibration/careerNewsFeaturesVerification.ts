import assert from "node:assert/strict";
import { buildCareerFeatures } from "../lib/logic/careerNewsFeatures";

const sides = ["KKR", "MI", "GT", "PBKS"];
const roles = ["Pace Bowler", "Spin Bowler", "Pace Bowler", "Pace Bowler", "Batsman", "WK-Batsman"];
const players = Object.fromEntries(roles.map((role, i) => ["p" + i, {
  id: "p" + i, name: "Player " + i, role, nationality: "Indian", basePrice: 50, currentBatting: 80 - i, currentBowling: 95 - i,
  iplStats: { matches: 25, runs: 160, wickets: 21 }, iplHistory: [{ season: "2028", teamId: sides[i % 4], price: 450, seasonStats: { matches: 12, runs: 160, wickets: 21 } }]
}]));
const standings = sides.map((teamId, i) => ({ teamId, points: 16 - i * 2, won: 8 - i, lost: 6 + i }));
const date = (n: number) => "2029-05-" + String(n).padStart(2, "0");
const fixtures = Array.from({ length: 15 }, (_, i) => {
  const [teamA, teamB] = i === 14 ? [sides[0], sides[1]] : i % 2 ? [sides[2], sides[3]] : [sides[0], sides[1]];
  const xi = Array.from({ length: 11 }, (_, n) => n === 0 && i < 2 ? "reserve" : "p" + n);
  return {
    id: String(i), matchNumber: i + 1, date: date(i + 1), played: true, teamA, teamB, winner: teamA,
    stage: i === 14 ? "final" : undefined, simulation: {
      resultText: teamA + " won by four wickets", innings: [],
      lineups: { [teamA]: { startingXI: xi }, [teamB]: { startingXI: xi } }
    }
  };
});
const sales = [0, 2, 3, 4].map((pid, i) => ({
  playerId: "p" + pid, teamId: sides[i], price: 300 + i * 25, lot: i,
  bids: [{ teamId: sides[(i + 1) % 4], amount: 280 }, { teamId: sides[i], amount: 300 + i * 25 }]
}));
const input = {
  season: 2029, day: "2029-06-01", brand: "cricinfo", userTeamId: "KKR", teams: Object.fromEntries(sides.map(id => [id, { id, shortName: id, retainedPlayers: [] }])),
  stats: Object.fromEntries(Object.keys(players).map((id, i) => [id, { teamId: sides[i % 4], matches: 12, runs: 210 - i * 20, wickets: 9 + i, balls: 170 - i * 20 }])),
  auction: { season: 2029, phase: "completed", allPlayerIds: Object.keys(players), unsoldPlayerIds: ["p5"], sets: [{ id: "accelerated", name: "Accelerated", playerIds: ["p4"] }], saleHistory: sales, teamPurses: {} },
  auctionDay: "2028-12-20", retentionDay: "2028-11-14", final: fixtures[14], players, fixtures, standings,
  trades: [{ id: "swap", season: 2028, fromTeamId: "KKR", toTeamId: "MI", incomingPlayerIds: ["p1"], outgoingPlayerIds: ["p2"] }],
  previews: ["orange-cap", "purple-cap", "emerging"].map(key => ({ id: "preseason:2029:cricinfo:" + key, forecastPlayerIds: ["p2", "p0"], title: "The original picks", subheading: "Player 2 heads the shortlist.", content: "Player 2 and Player 0 were tipped." }))
};
players.p5.role = "Pace Bowler";
const build = (overrides = {}) => buildCareerFeatures({ ...input, ...overrides } as unknown as Parameters<typeof buildCareerFeatures>[0]);
for (const brand of ["cricinfo", "cricbuzz", "newsletter"]) {
  const stories = build({ brand });
  for (const key of ["review-KKR", "release", "shortage", "briefing", "battle", "domino", "unsold", "return", "late", "settled-KKR", "trade-swap", "forecast-runs", "forecast-wickets", "forecast-breakthrough"]) {
    const story = stories.find(s => s.id.endsWith(":" + key));
    assert.ok(story, key);
    assert.ok(story.content.split(/\s+/).length >= 85, key + " too short");
    assert.ok(story.content.split("\n\n").length >= 3, key + " lacks paragraphs");
    assert.doesNotMatch(story.content, /undefined|NaN/);
  }
  assert.equal(stories.filter(s => s.tag === "Season in review").length, 4);
  assert.equal(new Set(stories.map(s => s.id)).size, stories.length);
}
assert.ok(!build({ auction: { ...input.auction, saleHistory: sales.map(s => ({ ...s, bids: [] })) } }).some(s => s.id.endsWith(":battle")));
assert.ok(!build({ day: "2028-12-18", final: undefined }).some(s => s.id.endsWith(":return")));
assert.ok(!build({ previews: [] }).some(s => s.id.includes(":forecast-")));
assert.ok(build({ auction: { ...input.auction, saleHistory: [{ ...sales[0], price: 600 }] } }).find(s => s.id.endsWith(":return"))?.content.includes("rose by"));
console.log("All twelve feature families verified across three outlets, including eligibility and copy checks.");
