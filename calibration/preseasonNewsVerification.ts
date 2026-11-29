import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { buildPreseasonNews, preseasonPublicationDates } from "../lib/logic/preseasonNews";
import { emptyCareerStaffState } from "../lib/logic/staffContracts";
import type { Player, Team } from "../lib/types";

const snapshot = JSON.parse(readFileSync("calibration/results/league-realism-input.json", "utf8")) as {
  players: Player[];
  teams: Team[];
};
const players = Object.fromEntries(snapshot.players.map(player => [player.id, player]));
const teams = Object.fromEntries(snapshot.teams.map(team => [team.id, team]));
const teamIds = Object.keys(teams);
for (const player of snapshot.players) {
  const teamId = player.currentTeamId ?? player.iplHistory?.find(row => Number(row.season) === 2026)?.teamId;
  if (teamId && teams[teamId]) teams[teamId].squad.push(player.id);
}
const opener = "2027-03-21";
const playerId = teams[teamIds[0]].squad.find(id => players[id])!;
const input: Parameters<typeof buildPreseasonNews>[0] = {
  players, teams, opener, season: 2027, day: opener, auctionDate: "2026-12-16", userTeamId: teamIds[0],
  previousChampion: teamIds[1], previousTable: teamIds.map(teamId => ({ teamId, won: 6 })),
  previousRunnerUp: teamIds[0],
  previousAwards: {
    orangeCap: { name: "Previous Orange Cap Winner", teamId: teamIds[1] },
    purpleCap: { name: "Previous Purple Cap Winner", teamId: teamIds[2] },
  },
  previousPlayerStats: { [playerId]: { runs: 333, balls: 222, wickets: 12, oversBowled: 37.2, runsConceded: 240 } },
  fixtures: [{ teamA: teamIds[0], teamB: teamIds[1], date: opener }],
  staff: {
    ...emptyCareerStaffState(),
    contracts: {
      coach: { teamId: teamIds[0], status: "contracted", roles: ["head_coach"], fullName: "Test Head Coach", staffId: "coach" } as ReturnType<typeof emptyCareerStaffState>["contracts"][string],
    },
  },
  auction: { season: 2027, phase: "completed", saleHistory: [{ playerId, teamId: teamIds[0], price: 1200, lot: 1, bids: [] }] },
  injuries: {}, trades: [], brand: "cricinfo",
  availability: [{ id: "test-withdrawal", playerId, season: 2027, status: "confirmed", reason: "Preparing for international commitments" }],
};

const dates = preseasonPublicationDates(opener, input.auctionDate, 10);
assert.equal(dates[0], "2027-02-28");
assert.equal(dates.at(-1), "2027-03-20");
assert.equal(new Set(dates).size, 10);
assert.deepEqual(buildPreseasonNews({ ...input, day: "2027-02-27" }), []);
assert.deepEqual(buildPreseasonNews({ ...input, auction: { season: 2027, phase: "retention", saleHistory: [] } }), []);

const outlets = ["cricinfo", "cricbuzz", "newsletter"] as const;
const editions = outlets.map(brand => buildPreseasonNews({ ...input, brand }));
for (const edition of editions) {
  const reviews = edition.filter(article => article.tag === "Preseason Squad Review");
  const features = edition.filter(article => article.tag === "Preseason Preview");
  assert.equal(reviews.length, 10);
  assert.equal(features.length, 13);
  for (const article of features) {
    const words = article.content.split(/\s+/).length;
    assert.ok((article.sections?.length ?? 0) >= 2 && words >= 140, `${article.id} has ${words} words`);
  }
  assert.equal(edition.length, 23);
  assert.equal(reviews.filter(article => article.category === "user_team").length, 1);
  const club = reviews.find(article => article.teamId === input.userTeamId)!;
  assert.ok(club.content.includes("preparing for international commitments"));
  const lineup = club.sections?.find(section => section.kind === "package");
  assert.ok(lineup?.lineup);
  assert.ok(lineup.text.split("\n\n").length >= 3);
  assert.equal(lineup.lineup.rows.length, 11);
  assert.ok(lineup.lineup.rows.every(row => row.battingFirst && row.bowlingFirst));
  assert.ok(!lineup.lineup.rows.some(row => Object.values(row).includes(players[playerId].name)));
  assert.ok(edition.some(article => article.id.endsWith(":orange-cap")));
  assert.ok(edition.some(article => article.id.endsWith(":purple-cap")));
  assert.ok(edition.some(article => article.id.endsWith(":opening-week")));
  const openingPairs = features.find(article => article.id.endsWith(":opening-pairs"))!;
  assert.equal(openingPairs.editorialRevision, 1);
  const pairParagraphs = openingPairs.sections![1].text.split("\n\n");
  assert.equal(pairParagraphs.length, 3);
  assert.match(pairParagraphs[0], /opening plan begins with/);
  assert.match(pairParagraphs[1], /what an early wicket does to the batting order/);
  assert.match(pairParagraphs[2], /left-right pairing|scoring options on different sides/);
  for (const paragraph of pairParagraphs) {
    assert.ok(snapshot.players.filter(player => paragraph.includes(player.name)).length >= 2);
  }
  const orangeCap = features.find(article => article.id.endsWith(":orange-cap"))!;
  assert.ok(orangeCap.content.includes("Previous Orange Cap Winner"));
  assert.equal(orangeCap.editorialRevision, 1);
  assert.ok(!orangeCap.content.includes("first use of the field restrictions"));
  const contenderNames = orangeCap.content.split("\n\n").flatMap(paragraph => {
    const player = snapshot.players.find(candidate => paragraph.startsWith(`${candidate.name} `));
    return player ? [player.name] : [];
  });
  assert.equal(new Set(contenderNames).size, 3);
  assert.ok(features.find(article => article.id.endsWith(":purple-cap"))?.content.includes("Previous Purple Cap Winner"));
  assert.ok(features.find(article => article.id.endsWith(":auction-impact"))?.content.includes("333 IPL runs last season at a strike rate of 150.0"));
  assert.ok(features.find(article => article.id.endsWith(":auction-impact"))?.content.includes("12 IPL wickets last season at 6.43 runs an over"));
  assert.ok(edition.every(article => article.subheading.length > 20 && !/\b(?:undefined|NaN)\b/.test(article.content)));
  assert.equal(new Set(edition.map(article => article.id)).size, edition.length);
}
assert.equal(new Set(editions.map(edition => edition[0].title)).size, 3);
for (const feature of editions[0].filter(article => article.tag === "Preseason Preview")) {
  const key = feature.id.split(":").at(-1);
  const versions = editions.map(edition => edition.find(article => article.id.endsWith(`:${key}`))!);
  assert.equal(new Set(versions.map(article => article.title)).size, 3);
  assert.equal(new Set(versions.map(article => article.sections?.[0]?.text.split("\n\n")[0])).size, 3);
  assert.equal(new Set(versions.map(article => article.sections?.at(-1)?.heading)).size, 3);
}
assert.deepEqual(buildPreseasonNews(input), editions[0]);

const youthRoster = Object.fromEntries(snapshot.players.map(player => [player.id, { ...player, age: 25 }]));
const rostered = snapshot.players.filter(player => player.id !== playerId && teamIds.some(id => teams[id].squad.includes(player.id)));
const youthRoles = ["WK-Batsman", "Pace Bowler", "Spin Bowler", "Batsman"] as const;
const [keeper, seamer, spinner, established] = youthRoles.map((role, index) => {
  const player = rostered.find(candidate => candidate.role === role)!;
  youthRoster[player.id] = {
    ...player, age: 20, currentBatting: index === 0 ? 99 : player.currentBatting,
    iplStats: { ...player.iplStats, matches: index === 3 ? 40 : 0 },
    iplHistory: [],
    isOpener: false,
  };
  return player;
});
const youthArticle = buildPreseasonNews({ ...input, players: youthRoster }).find(article => article.id.endsWith(":emerging"))!;
assert.equal(youthArticle.editorialRevision, 1);
for (const player of [keeper, seamer, spinner]) {
  assert.ok(youthArticle.content.split("\n\n").some(paragraph => paragraph.includes(player.name)));
}
assert.ok(!youthArticle.content.includes(established.name));
assert.ok(!youthArticle.content.includes("His opening role"));
assert.match(youthArticle.content, /a seam option/);
assert.match(youthArticle.content, /a spin option/);
console.log(`Preseason news verified across ${outlets.length} outlets (${editions[0].length} articles per outlet on the fixture).`);
