import assert from "node:assert/strict";
import type { Player } from "../lib/types";
import { generateAiFloaterRules } from "../lib/logic/aiBattingRules";
import { chooseFloater, normalizeTacticalMatchPlan, getFloaterRules } from "../lib/logic/tacticalMatchPlan";
import { promotedFloaterIntent } from "../lib/logic/floaterTactics";

const lineup = Array.from({ length: 11 }, (_, index) => ({ id: String(index), name: String(index),
  role: "Batsman", currentBatting: index < 3 ? 85 : 65, battingAggression: 60,
  deathBatting: 50, middleOversBatting: 50, battingConsistency: 60,
  canFloat: false,
})) as Player[];
Object.assign(lineup[5], { canFloat: true, currentBatting: 82, deathBatting: 90, battingAggression: 90, isFinisher: true });
Object.assign(lineup[6], { canFloat: true, currentBatting: 87, middleOversBatting: 85, battingConsistency: 90 });
const rules = generateAiFloaterRules(lineup);
assert.equal(rules.length, 2);
assert.equal(rules[0].kind, "finisher");
assert.equal(rules[1].kind, "stabiliser");
assert.deepEqual(getFloaterRules(normalizeTacticalMatchPlan({ floaters: rules })), rules);
const order = lineup.map(player => player.id);
const players = Object.fromEntries(lineup.map(player => [player.id, player]));
const choose = (balls: number, recentWickets: number, rate?: number, overs = 20, active = order) =>
  chooseFloater(rules, order, 3, active, balls, overs, "pace", rate, 2, { players, recentWickets });
assert.equal(choose(48, 2), "6", "Quick wickets bring forward the stabiliser");
assert.equal(choose(48, 0), undefined, "Normal innings follows the batting order");
assert.equal(choose(84, 2), "5", "Finishing window takes precedence over recovery");
assert.equal(choose(72, 2, 11), "5", "Urgent chase brings forward finisher and suppresses recovery");
assert.equal(choose(48, 2, 11), undefined, "Urgency does not send the finisher in arbitrarily early");
assert.equal(choose(42, 2, undefined, 10), "5", "Shortened innings scales finishing window");
assert.equal(choose(84, 0, undefined, 20, order.filter(id => id !== "5")), undefined, "Unavailable impact player cannot enter");
players[5] = { ...players[5], canFloat: false };
assert.equal(choose(84, 0), undefined, "Revoked eligibility disables a saved instruction");
players[5] = { ...players[5], canFloat: true };
const originalNext = players[3];
const originalMiddle = players[4];
players[3] = { ...players[3], currentBatting: 95, deathBatting: 50, battingAggression: 60 };
assert.equal(choose(84, 0), undefined, "A strong finisher cannot bypass an elite batter solely on death strength and aggression");
assert.equal(choose(84, 0, 15), undefined, "Chase urgency does not discard protection for elite batters");
players[3] = originalNext;
players[4] = { ...players[4], currentBatting: 95, deathBatting: 50, battingAggression: 60 };
assert.equal(choose(84, 0), undefined, "Protect a high-quality batter further along the overtaken group too");
players[4] = originalMiddle;
assert.equal(choose(84, 0), "5", "The finisher can still overtake clearly weaker batters");
players[3] = { ...players[3], currentBatting: 95, deathBatting: 95, battingAggression: 95 };
assert.equal(choose(84, 0), undefined, "Do not replace an even better natural finisher");
assert.equal(promotedFloaterIntent("finisher", -0.12, 0, 15, 20, 0, 2), 0.13);
assert.equal(promotedFloaterIntent("finisher", 0.20, 0, 15, 20, 0, 2), 0.20, "Never reduce all-out to attack");
assert.equal(promotedFloaterIntent("stabiliser", 0.13, 0, 8, 20, 2, 2), -0.12);
assert.equal(promotedFloaterIntent("stabiliser", 0.13, 6, 8, 20, 2, 2), 0.13, "Recovery expires after six balls");
assert.equal(promotedFloaterIntent("stabiliser", 0.13, 0, 8, 20, 2, 2, 11), 0.13, "Urgent chase releases recovery");
assert.equal(promotedFloaterIntent("stabiliser", 0.13, 0, 15, 20, 2, 2), 0.13, "Recovery expires at finishing stage");
assert.equal(generateAiFloaterRules(lineup.map(player => ({ ...player, canFloat: false }))).length, 0);
assert.deepEqual(generateAiFloaterRules(lineup), rules, "AI selections are deterministic");
console.log("Floater checks passed: two roles, contextual promotion, eligibility, unavailable players, shortened innings, intent expiry and save normalization.");
