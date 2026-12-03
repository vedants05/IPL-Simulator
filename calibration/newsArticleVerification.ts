import assert from "node:assert/strict";
import { compareNewsArticles, getNewsArticleExpiry, isNewestStory, isNewsActive, isNewsBreaking, isNewsPublished, newsWindowEnd } from "../lib/logic/newsArticlePolicy";
import { buildStaffNewsArticles } from "../lib/logic/staffNewsArticles";
import type { StaffNewsEvent } from "../lib/logic/staffContracts";

const report = { id: "match", publishedAt: "2027-04-10", expiresAt: newsWindowEnd("2027-04-10", 4), isBreaking: true };
assert.equal(report.expiresAt, "2027-04-13");
assert.equal(isNewsActive(report, "2027-04-09"), false, "Future articles are hidden");
assert.equal(isNewsActive(report, "2027-04-13"), true);
assert.equal(isNewsActive(report, "2027-04-14"), false);
assert.equal(isNewsBreaking(report, "2027-04-11"), true);
assert.equal(isNewsBreaking(report, "2027-04-12"), false, "Breaking status ends before feed visibility");
assert.equal(isNewsPublished(report, "2028-01-01"), true, "A saved pin remains readable after expiry");
assert.equal(newsWindowEnd("2028-02-28", 3), "2028-03-01");
assert.equal(newsWindowEnd("2027-12-31", 2), "2028-01-01");
const champion = { id: "champion", publishedAt: "2027-04-10", expiresAt: "2028-03-31", requiresFinalResult: true };
assert.ok(isNewestStory(champion, "2028-03-31"), "Championship coverage remains visible through its season cutoff");
assert.ok(!isNewestStory(champion, "2028-04-01"), "Championship coverage leaves Newest Stories after its cutoff");
const routine = { id: "routine", publishedAt: "2027-04-11", expiresAt: "2027-04-20", category: "user_team" };
assert.ok(compareNewsArticles(champion, routine, "2027-04-11") < 0, "Fresh major story receives promotion");
assert.ok(compareNewsArticles(champion, routine, "2027-04-12") > 0, "Long visibility does not mean permanent promotion");
const policy = {
  publishedDate: "2027-06-01", durationDays: 7, isFinalResult: false, isFinalRunnerUp: false,
  isRetirement: false, isLegendRetirement: false, nextRetentionDate: "2027-11-15",
  isPostAuction: false, postAuctionCutoffDate: "2027-03-20", isFixtureAnnouncement: false,
  seasonStartDate: "2027-03-27", nextSeasonStartDate: "2028-03-27",
};
assert.equal(getNewsArticleExpiry(policy), "2027-06-07");
assert.equal(getNewsArticleExpiry({ ...policy, isFinalRunnerUp: true }), "2027-06-14");
assert.equal(getNewsArticleExpiry({ ...policy, isFinalResult: true }), "2028-03-26");
assert.equal(getNewsArticleExpiry({ ...policy, isRetirement: true }), "2027-11-14");

const state = {
  newsEvents: [] as StaffNewsEvent[],
  contracts: { retiring: { fullName: "Retiring Coach" }, old: { fullName: "Former Coach" }, interim: { fullName: "Interim Coach" }, next: { fullName: "New Coach" } },
  generatedProfiles: { generated: { full_name: "Generated Coach" } },
};
const event = (id: string, kind: StaffNewsEvent["kind"], publishedOn: string, staffId: string | null): StaffNewsEvent => ({ id, kind, publishedOn, staffId, teamId: "KKR" });
const generate = (date: string) => buildStaffNewsArticles(state, (id) => id, "KKR", date);
state.newsEvents = [event("retirement", "staff_retired", "2027-06-02", "retiring")];
assert.equal(generate("2027-06-01").length, 0);
const retirement = generate("2027-06-02")[0];
assert.match(retirement.title, /Retiring Coach retires/);
assert.doesNotMatch(retirement.content, /interim|search|appointed/);
assert.equal(retirement.expiresAt, "2027-06-15");
state.newsEvents = [event("generated-retirement", "staff_retired", "2027-06-02", "generated")];
assert.match(generate("2027-06-02")[0].title, /Generated Coach retires/);

state.newsEvents = [
  event("dismissal", "head_coach_sacked", "2027-06-01", "old"),
  event("vacancy", "head_coach_vacancy", "2027-06-03", "interim"),
  event("appointment", "head_coach_appointed", "2027-06-06", "next"),
];
assert.equal(generate("2027-06-01").length, 1, "A future vacancy must not hide today's dismissal");
const vacancy = generate("2027-06-03");
assert.equal(vacancy.length, 1, "Related dismissal and vacancy are consolidated");
assert.match(vacancy[0].title, /Former Coach.*Interim Coach/);
const appointed = generate("2027-06-06");
assert.equal(isNewsActive(appointed.find((item) => item.id === "vacancy")!, "2027-06-06"), false);
assert.doesNotMatch(appointed.find((item) => item.id === "appointment")!.content, /mid-season/);

state.newsEvents.push(event("later-vacancy", "head_coach_vacancy", "2027-08-01", null));
assert.doesNotMatch(generate("2027-08-01").find((item) => item.id === "later-vacancy")!.title, /Former Coach|dismiss/);
state.newsEvents = [event("dismissal", "head_coach_sacked", "2027-12-30", "old"), event("vacancy", "head_coach_vacancy", "2028-01-02", "interim")];
assert.equal(generate("2028-01-02").length, 1, "Event pairing crosses calendar years");
assert.match(generate("2028-01-02")[0].title, /Former Coach/);
console.log("News timing, promotion and staff article checks passed.");
import { buildFixtureReport, buildPerformanceReport } from "../lib/logic/matchNewsReports";
import { formatLongDatesInText } from "../lib/logic/displayDate";

const reportContext = {
  matchNumber: 1,
  result: "KKR won by seven wickets (DLS method)",
  scoreLine: "KKR 167/3 · PBKS 195/7.",
  teams: { KKR: { name: "KKR" }, PBKS: { name: "PBKS" } },
  fixture: {
    teamA: "KKR", teamB: "PBKS", scoreA: { runs: 167, wickets: 3, overs: 17 }, scoreB: { runs: 195, wickets: 7, overs: 20 },
    scorecard: { inningsB: { batting: [{ id: "batter", name: "Prabhsimran Singh", runs: 137, balls: 74, fours: 12, sixes: 7 }] } },
  },
};
const matchReport = buildFixtureReport(reportContext, "KKR");
const playerReport = buildPerformanceReport(reportContext, "Prabhsimran Singh",
  { playerId: "batter", teamId: "PBKS", runs: 137, balls: 74, wickets: 0, conceded: 0 }, false);
if (!matchReport.content.includes("DLS method") || !matchReport.content.includes("Prabhsimran Singh led their scoring")) throw new Error("Match report lost result or innings context");
if (!playerReport.content.includes("185.1") || !playerReport.content.includes("90 of those runs") || !playerReport.content.includes("KKR won")) throw new Error("Performance report lost batting or result context");
if (formatLongDatesInText("14-11-2027 to 2028-03-21") !== "14th November 2027 to 21st March 2028") throw new Error("Incorrect news date format");
import { improveNewsSubheading, isSignificantIplCareer, retirementNewsSubheading } from "../lib/logic/newsSubheading";

if (isSignificantIplCareer({ matches: 35, runs: 140, wickets: 25 })) throw new Error("A short IPL career should stay in the retirement round-up");
if (![{ matches: 75 }, { runs: 1000 }, { wickets: 50 }].every(isSignificantIplCareer)) throw new Error("An established IPL career should qualify for individual coverage");

if (improveNewsSubheading({
  title: "Hall of Fame: Example Player retires",
  tag: "Hall of Fame",
  subheading: "Hall of Fame",
  content: "Example Player scored 4,500 runs in 200 IPL matches at a strike rate of 137.4.",
}) !== "Example Player scored 4,500 runs in 200 IPL matches at a strike rate of 137.4.") {
  throw new Error("An older Hall of Fame card should recover a specific preview from its article");
}

if (retirementNewsSubheading({ name: "Example Player", matches: 200, runs: 4500, wickets: 2, bowler: false, seasons: 12 })
  !== "Example Player closes an IPL career that brought 4,500 runs across 200 IPL appearances.") throw new Error("Retirement preview lost career context");
if (improveNewsSubheading({ title: "Home side takes the points", subheading: "Tactical Masterclass",
  content: "The hosts got the job done. An opening stand of 91 took the hosts halfway to their target." })
  !== "An opening stand of 91 took the hosts halfway to their target.") throw new Error("Preview should use a specific match detail");
import { getTournamentNewsArchive, newsArticleMentionsClub } from "../lib/logic/newsArticlePolicy";

const recentStory = { id: "recent", publishedAt: "2028-03-18", expiresAt: "2028-04-01" };
if (!isNewestStory({ ...recentStory, isBreaking: true }, "2028-03-31")
  || isNewestStory({ ...recentStory, isBreaking: true }, "2028-04-01")
  || !isNewestStory({ ...recentStory, id: "match-report:example", priority: 65, expiresAt: "2028-03-21" }, "2028-03-31")
  || !isNewestStory({ ...recentStory, category: "user_team" }, "2028-03-20")
  || isNewestStory({ ...recentStory, category: "user_team" }, "2028-03-21")
  || !isNewestStory({ ...recentStory, tag: "Trade confirmed", priority: 53 }, "2028-03-18")) {
  throw new Error("Newest Stories must include routine coverage briefly and retain highlights for longer");
}
const focusClub = { name: "Kolkata Knight Riders", shortName: "KKR" };
if (!newsArticleMentionsClub({ title: "The race for fourth", subheading: "", content: "KKR trail by two points." }, focusClub)
  || newsArticleMentionsClub({ title: "The race for fourth", subheading: "", content: "The leading teams are MI and CSK." }, focusClub)) {
  throw new Error("Club Focus must recognise relevant analysis");
}

const archiveFixtures = Array.from({ length: 23 }, (_, index) => ({
  id: `match-report:match-${index}`, publishedAt: "2028-03-18", expiresAt: "2028-03-21",
  category: "user_team", publicationOrder: index,
}));
const retainedMatchReports = getTournamentNewsArchive(archiveFixtures, "2028-04-01");
if (retainedMatchReports.length !== 22 || retainedMatchReports[0].publicationOrder !== 22
  || retainedMatchReports.some(article => article.publicationOrder === 0)) throw new Error("Tournament archive must retain the newest 22 reports after their main feed expiry");
import { buildRetirementFeature } from "../lib/logic/retirementNewsFeature";
import type { Player } from "../lib/types";

const retirementFixture = { season: 2030, seasons: 16, teams: {}, archives: [] };
// The retirement feature only reads career fields from this fixture.
const kohli = { name: "Virat Kohli", role: "Batsman", iplStats: { matches: 250, runs: 8000 }, iplHistory: [] } as unknown as Player;
const pandey = { ...kohli, name: "Manish Pandey" };
const rohit = { ...kohli, name: "Rohit Sharma", iplTitleSeasons: [2027, 2028, 2029], iplRunnerUpSeasons: [] };
const rohitFeature = buildRetirementFeature({ ...retirementFixture, player: rohit,
  titlePeers: [{ name: "Example Player", iplTitleSeasons: [2024, 2025, 2026] }] });
if (!rohitFeature.includes("3 IPL titles") || !rohitFeature.includes("ties the highest title tally")
  || !rohitFeature.includes("no runner-up finishes") || rohitFeature.includes("2009")) {
  throw new Error("Retirement coverage must use recorded honours instead of player-specific history");
}
const changedFinals = buildRetirementFeature({ ...retirementFixture, player: { ...rohit, iplRunnerUpSeasons: [2026] },
  titlePeers: [{ name: "Example Player", iplTitleSeasons: [2021, 2022, 2023, 2024, 2025, 2026, 2027] }] });
if (!changedFinals.includes("1 runner-up finish") || changedFinals.includes("highest title tally")) throw new Error("Retirement coverage must account for simulated outcomes");
if (buildRetirementFeature({ ...retirementFixture, player: pandey }).includes("Deccan Chargers")) throw new Error("Unrecorded historical anecdotes should stay out");
if (!buildRetirementFeature({ ...retirementFixture, player: kohli }).includes("973 runs")) throw new Error("The game's standing record should appear");
const broken = { id: "batting-season", label: "Best batting season", value: "990 runs", holder: "Example Player", detail: "" };
if (buildRetirementFeature({ ...retirementFixture, player: kohli, archives: [{ season: 2029, leagueRecords: [broken] }] }).includes("973 runs")) {
  throw new Error("A record surpassed before retirement must not be reported as standing");
}
