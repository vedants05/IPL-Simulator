import assert from "node:assert/strict";
import { opponentAdvice } from "../components/scouting/opponentAdvice";
import { createTeamTactics, normalizeTeamTactics, type TeamTactics } from "../lib/logic/teamTactics";
import type { Player } from "../lib/types";

const batter = { id:"a", name:"Opener", currentBatting:70, paceRating:85, spinRating:30 } as Player;
const bowler = { id:"b", name:"Spinner", currentBowling:90, bowlingStyle:"Spinner", bowlingEconomyControl:85 } as Player;
const totals = new Map([["a",{name:"Opener",balls:90,runs:150,wickets:0,conceded:0,bowled:0,appearances:4}]]);
const make = (base:TeamTactics) => opponentAdvice([batter],[{...bowler,id:"c"}],[bowler],
  [batter,{...batter,id:"d"},{...batter,id:"e"}],totals,base,true,80);
const initial = createTeamTactics();
const rows = make(initial);
assert.equal(rows.length,3);
let changed = initial;
for (const row of rows) changed = normalizeTeamTactics(row.apply(changed));
assert.ok(make(changed).every(r=>r.active));
const undone = rows[0].undo(changed);
assert.equal(undone.oppositionTargetBowlers?.a,undefined);
assert.equal(undone.oppositionApproaches?.a,"defensive");
assert.equal(undone.bowlerBattingInstructions?.c.overs[0],"rotate");
assert.equal(make({...initial,oppositionTargetBowlers:{a:"existing"}}).length,2);
assert.equal(opponentAdvice([],[],[],[],new Map(),initial,false,50).length,0);
console.log("Opponent advice checks passed");
