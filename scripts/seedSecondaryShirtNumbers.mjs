// Run with node --env-file=.env.local scripts/seedSecondaryShirtNumbers.mjs [--apply].
import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";

const records = JSON.parse(await readFile(new URL("./secondaryShirtNumbers.json", import.meta.url), "utf8"));
const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const url = new URL("/rest/v1/players", process.env.NEXT_PUBLIC_SUPABASE_URL);
const headers = { apikey: key, Authorization: "Bearer " + key, "Content-Type": "application/json", Prefer: "return=representation" };
const normalize = name => name.toLowerCase().replace(/[^a-z0-9]/g, "");

async function roster() {
  const result = await fetch(url + "?select=id,name,leadership,loyalty", { headers });
  assert.ok(result.ok, `Roster read failed: ${result.status}`);
  return result.json();
}

const before = await roster();
const changes = new Map();
for (const player of before) {
  if (player.leadership === null || player.loyalty !== null) continue;
  const name = normalize(player.name);
  if (before.filter(other => normalize(other.name) === name).length !== 1) continue;
  const alternate = records[name]?.find(({ number }) => number !== player.leadership);
  if (alternate) changes.set(player.id, alternate.number);
}
console.log(`Compared ${before.length} players. Verified alternate candidates: ${changes.size}.`);
if (process.argv.includes("--apply")) {
  for (const player of before) {
    if (!changes.has(player.id)) continue;
    const number = changes.get(player.id);
    const result = await fetch(url + `?id=eq.${player.id}&loyalty=is.null&leadership=eq.${player.leadership}&select=id,loyalty`, {
      method: "PATCH", headers, body: JSON.stringify({ loyalty: number }),
    });
    assert.ok(result.ok, `${player.name}: ${result.status}`);
    assert.deepEqual(await result.json(), [{ id: player.id, loyalty: number }]);
    console.log(`${player.name} ${player.leadership} → ${number}`);
  }
  const after = new Map((await roster()).map(player => [player.id, player]));
  for (const player of before) {
    assert.equal(after.get(player.id).leadership, player.leadership);
    assert.equal(after.get(player.id).loyalty, changes.get(player.id) ?? player.loyalty);
  }
}
