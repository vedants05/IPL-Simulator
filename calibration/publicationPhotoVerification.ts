import assert from "node:assert/strict";
import type { Player } from "../lib/types";
import type { MatchSimulationRecord } from "../lib/logic/matchSimulation";
import { fieldingHighlight, matchPhotoEvents, publicationPose, publicationPoses, socialPhoto, type PhotoEvent } from "../lib/logic/publicationPhoto";
import { studioPoses } from "../lib/logic/studioPhoto";

const batter = { id: "p", name: "Player", role: "Batsman", currentTeamId: "RR" } as Player;
const keeper = { ...batter, role: "WK-Batsman" } as Player;
const quick = { ...batter, role: "Pace Bowler", bowlingStyle: "Pacer", bowlingHand: "Right-hand" } as Player;
const spinner = { ...quick, role: "Spin Bowler", bowlingStyle: "Spinner" } as Player;
const base = { playerId: "p", teamId: "MI", opponentId: "CSK" };
const reached = new Set<string>();
function pool(player: Player, kind: PhotoEvent["kind"], extra: Partial<PhotoEvent> = {}) {
  const poses = publicationPoses(player, { ...base, kind, ...extra });
  poses.forEach(p => reached.add(p));
  return poses;
}
for (const kind of ["keeperCatch","stumping"] as const) {
  for (const player of [quick,spinner,batter]) assert.deepEqual(pool(player,kind),[]);
  assert.ok(pool(keeper,kind).length);
}
for (const player of [keeper,batter,{...quick,role:"Batsman" as const},{...quick,bowlingUsage:"does_not_bowl" as const},{...spinner,bowlingHand:null}])
  assert.deepEqual(pool(player,"bowling"),[]);
for (const spinStyle of ["leg_spin","off_spin","left_arm_wrist_spin","left_arm_orthodox","mystery_spin",undefined] as const) {
  const poses = pool({...spinner, spinStyle, bowlingHand:spinStyle?.startsWith("left_arm") ? "Left-hand" : "Right-hand"},"bowling");
  assert.equal(poses.includes("Wrist spin gather"),spinStyle === "leg_spin" || spinStyle === "left_arm_wrist_spin");
  assert.equal(poses.includes("High finger spin release"),spinStyle === "off_spin" || spinStyle === "left_arm_orthodox");
  assert.ok(!poses.some(p => /fast|sling|bound|follow-through/i.test(p)));
}
assert.ok(!pool(quick,"bowling",{wickets:3,lbw:true}).some(p => /spin|grip|sling/i.test(p)));
pool({...quick,name:"Matheesha Pathirana"},"bowling");
pool(quick,"bowling",{wickets:5});
pool(batter,"batting",{runs:100});
pool(batter,"batting",{runs:60});
pool(batter,"sale",{fee:5});
pool(quick,"debut");
for (const kind of ["award","orange","debut","dismissal","captain","catch","runOut","miss"] as const) pool(batter,kind);
assert.deepEqual(Array.from(reached).sort(), [...studioPoses.slice(0,58)].sort());
assert.equal(publicationPose("story",batter,{...base,kind:"sale"}),undefined);
const sim = {
  innings: [{battingTeamId:"CSK",bowlingTeamId:"MI",batting:[{name:"Test",id:"q",runs:78,balls:41,fielderId:"p",dismissalKind:"caught"}],bowling:[]}],
  lineups:{MI:{finalXI:["p","other"]}}, playerOfTheMatchId:"p",
} as unknown as MatchSimulationRecord;
const squad = {p:keeper,other:{...keeper,id:"other",wicketkeepingRating:99}};
assert.equal(fieldingHighlight(sim,squad)?.photo.kind,"catch");
assert.equal(fieldingHighlight(sim,{p:keeper})?.photo.kind,"keeperCatch");
assert.equal(matchPhotoEvents(sim,squad,"MI","CSK").get("award")?.teamId,"MI");
const sale = socialPhoto({id:"event:sale:2027:p",teamIds:["CSK"],evidence:{playerId:"p",feeCr:7.5},tag:"Auction",publishedAt:"",username:"",comment:"",platform:"instagram"});
assert.equal(sale?.teamId,"CSK");
assert.equal(sale?.fee,7.5);
console.log("All 58 publication poses covered, studio-only poses excluded. Role, subtype, match and auction checks passed.");
