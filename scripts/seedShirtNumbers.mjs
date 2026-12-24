// Run with node --env-file=.env.local scripts/seedShirtNumbers.mjs [--apply].
// Only populate empty preferences for matching roster IDs and names.
import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";

const source = JSON.parse(await readFile(new URL("./shirtNumbers.json", import.meta.url), "utf8"));
const url = new URL("/rest/v1/players", process.env.NEXT_PUBLIC_SUPABASE_URL);
const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const headers = { apikey: key, Authorization: "Bearer " + key };
async function roster() {
  const res = await fetch(url + "?select=id,name,leadership&order=id", { headers });
  if (!res.ok) throw new Error("Roster read failed: " + res.status);
  return new Map((await res.json()).map(p => [p.id, p]));
}
const before = await roster();
const approved = new Map();
const pending = new Map();
for (const {id, name, number, source: link} of source) {
  assert.ok(Number.isInteger(number) && number >= 0 && number <= 99);
  assert.ok(!approved.has(id) && /^https:\/\//.test(link));
  assert.equal(before.get(id)?.name, name);
  approved.set(id, number);
  if (before.get(id).leadership !== null) continue;
  if (!pending.has(number)) pending.set(number, []);
  pending.get(number).push(id);
}
console.log({ roster: before.size, sourced: approved.size, pending: Array.from(pending.values()).flat().length });
if (process.argv.includes("--apply")) {
  for (const [leadership, ids] of pending) {
    const response = await fetch(url + "?leadership=is.null&id=in.(" + ids.join(",") + ")&select=id,leadership", {
      method: "PATCH",
      headers: {...headers, "Content-Type": "application/json", Prefer: "return=representation"},
      body: JSON.stringify({leadership}),
    });
    if (!response.ok) throw new Error("Shirt number update failed: " + response.status);
    const rows = await response.json();
    assert.deepEqual(new Set(rows.map(row => row.id)), new Set(ids));
    assert.ok(rows.every(row => row.leadership === leadership));
  }
  const after = await roster();
  for (const [id, p] of before) {
    assert.equal(after.get(id)?.leadership, p.leadership ?? approved.get(id) ?? null, p.name);
  }
  console.log("Verified all rows. Blank:", Array.from(after.values()).filter(p => p.leadership === null).length);
}
