import assert from "node:assert/strict";
import type { Player, Team, TradeRecord } from "../lib/types";
import { buildNegotiationNews, buildTradeNews, renderTradeStory, tradeStages } from "../lib/logic/tradeNews";
import { isNewsActive } from "../lib/logic/newsArticlePolicy";
import { confirmationHeadline, confirmationStructureCount } from "../lib/logic/tradeConfirmationHeadlines";
import { getTradeNegotiationCloseDate } from "../lib/logic/tradeEngine";

const roles: Player["role"][] = ["Batsman", "WK-Batsman", "Pace Bowler", "Spin Bowler", "All-Rounder"];
const teams = { A: { name: "Mumbai Indians" } as Team, B: { name: "Rajasthan Royals" } as Team };
const trade: TradeRecord = {
  id: "trade-test", date: "2030-10-10", season: 2030, fromTeamId: "A", toTeamId: "B",
  outgoingPlayerIds: ["out"], incomingPlayerIds: ["in"], salaries: {},
};
let count = 0;
for (const [tier, ability] of [["marquee", 91], ["major", 88], ["routine", 85]] as const) {
  for (const incoming of roles) for (const outgoing of roles) {
    const players = {
      in: { id: "in", name: "Incoming Player", role: incoming, currentBatting: ability, currentBowling: ability },
      out: { id: "out", name: "Outgoing Player", role: outgoing, currentBatting: 84, currentBowling: 84 },
    } as unknown as Record<string, Player>;
    for (const stage of tradeStages[tier]) {
      const stageHeadlines = new Set<string>();
      const variants = Array.from({ length: tier === "routine" ? 1 : 3 }, (_, version) =>
        renderTradeStory(trade, players, teams, stage, version, [], stageHeadlines));
      assert(variants.every(group => new Set(group.map(article => article.brand)).size === 3));
      for (const index of [0, 1, 2]) {
        const articles = variants.map(group => group[index]);
        assert.equal(new Set(articles.map(article => article.title)).size, variants.length);
        assert.equal(new Set(articles.map(article => article.content)).size, variants.length);
        for (const article of articles) {
          assert.match(article.content, /Incoming Player/);
          assert.match(article.content, /Outgoing Player/);
          assert.doesNotMatch(article.content, /undefined|NaN/);
          count++;
        }
      }
    }
    if (tier === "marquee") {
      const pending = { offer: trade, closesOn: "2030-10-18", status: "pending" };
      assert.equal(buildNegotiationNews([pending], players, teams, "2030-10-09").length, 0);
      assert.equal(buildNegotiationNews([pending], players, teams, "2030-10-10").length, 3);
      assert.equal(buildNegotiationNews([pending], players, teams, "2030-10-14").length, 6);
      assert.equal(buildNegotiationNews([pending], players, teams, "2030-10-16").length, 9);
      assert.equal(buildNegotiationNews([{ ...pending, status: "collapsed", resolvedOn: "2030-10-13" }], players, teams, "2030-10-14").length, 6);
      const deadlineDeal = { ...pending, offer: { ...trade, date: "2030-10-30" }, closesOn: "2030-10-31" };
      assert(buildNegotiationNews([deadlineDeal], players, teams, "2030-10-30").every(article => article.tag === "Trade rumour"));
      assert.equal(buildTradeNews([{ ...trade, source: "opening" }, { ...trade, date: "2029-11-10" }], players, teams).length, 0);
      const extra = { ...players.out, id: "extra", name: "Second Return Player" };
      const completed = buildTradeNews([{ ...trade, outgoingPlayerIds: ["out", "extra"] }], { ...players, extra }, teams);
      assert(completed.every(article => article.content.includes(extra.name)));
      const used = new Set<string>();
      const headlines = [0, 1, 2].flatMap(variant => renderTradeStory(trade, players, teams, "completed", variant, [], used).map(article => article.title));
      assert.equal(new Set(headlines).size, 9);
      const batch = buildTradeNews(Array.from({ length: 30 }, (_, index) => ({ ...trade, id: `same-clubs-${index}` })), players, teams);
      assert.equal(new Set(batch.map(article => article.title)).size, 90);
      assert(batch.some(article => !article.title.includes(players.in.name) && !article.title.includes(players.out.name)));
      assert(completed.every(article => article.sections?.some(section => section.kind === "package") && !article.content.startsWith(article.subheading)));
      assert(completed.every(article => isNewsActive(article, "2031-03-01")), "Completed trades remain readable after a calendar jump");
    }
  }
}
assert.equal(count, 1650);
assert(confirmationStructureCount >= 3000);
const young = { age: 21, nationality: "Indian", role: "Batsman", currentBatting: 80, currentBowling: 20 } as Player;
const youthDeal = { from: "MI", to: "GT", incoming: [young, young], outgoing: [young], arrivals: "Two players", departures: "One player" };
assert.equal(confirmationHeadline(youthDeal, 1, 0), "MI trade for young Indian duo");
const closingDates = Array.from({ length: 200 }, (_, seed) => getTradeNegotiationCloseDate("2030-08-01", "2030-10-31", String(seed)));
assert(closingDates.includes("2030-10-31") && new Set(closingDates).size > 10);
assert(closingDates.every(date => date > "2030-08-01" && date <= "2030-10-31"));
assert.equal(getTradeNegotiationCloseDate("2030-10-30", "2030-10-31", "test"), "2030-10-31");
console.log(`Verified ${count} core trade article combinations, publication stages and multi-player completion stories.`);
