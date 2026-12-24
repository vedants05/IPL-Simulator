import assert from "node:assert/strict";
import { shirtNumberFor, shirtNumberLabel } from "../lib/logic/shirtNumbers";

function member(id: string, preferredShirtNumber?: number, matches = 0, age = 22, currentTeamId: string | null = "MI") {
  return { id, preferredShirtNumber, iplStats: { matches }, age, currentTeamId };
}
const squad = [
  member("junior", 18, 10, 33), member("senior", 18, 50),
  member("older", 0, 5, 29), member("younger", 0, 5),
  member("missing"), member("invalid", 100),
];
const roster = (list: typeof squad) => Object.fromEntries(list.map(p => [p.id, p]));
const players = roster([...squad, member("other", 18, 80, 30, "RCB")]);
const numbers = squad.map(p => shirtNumberFor(p, players));
assert.equal(numbers[1], 18);
assert.equal(numbers[2], 0);
assert.equal(shirtNumberFor(players.other, players), 18);
assert.equal(new Set(numbers).size, squad.length);
assert.deepEqual(squad.map(p => shirtNumberFor(p, roster([...squad].reverse()))), numbers);
assert.equal(shirtNumberFor(member("free", 0, 0, 20, null), players), 0);
assert.ok(!numbers.includes(shirtNumberFor(member("preview"), players)));
const full = Array.from({ length: 100 }, (_, i) => member(String(i), i < 50 ? undefined : i));
const all = roster(full);
const assigned = full.map(p => shirtNumberFor(p, all));
assert.equal(new Set(assigned).size, 100);
assert.ok(assigned.every((n, i) => n >= 0 && n <= 99 && (i < 50 || n === i)));

const savedRinku = { ...member("rinku-singh"), name: "Rinku Singh" };
const savedRoster = { [savedRinku.id]: savedRinku, missing: squad[4] };
assert.equal(shirtNumberLabel(savedRinku, savedRoster), "35");
assert.match(shirtNumberLabel(squad[4], savedRoster), / \(assigned\)$/);

const rated = { currentBatting: 84, currentBowling: 70 };
const veteran = { ...member("veteran", 56, 50), ...rated, secondaryShirtNumber: 90 };
const rookie = { ...member("rookie", 56), ...rated };
const clash = { veteran, rookie };
assert.equal(shirtNumberFor(veteran, clash), 90);
assert.equal(shirtNumberFor(rookie, clash), 56);
assert.equal(shirtNumberFor(veteran, { ...clash, rookie: { ...rookie, currentBatting: 85 } }), 56);
assert.equal(shirtNumberFor(veteran, { ...clash, teammate: member("teammate", 90) }), 56);
const bothAlternates = { ...clash, rookie: { ...rookie, secondaryShirtNumber: 13 } };
assert.equal(shirtNumberFor(veteran, bothAlternates), 56);
assert.equal(shirtNumberFor(bothAlternates.rookie, bothAlternates), 13);
