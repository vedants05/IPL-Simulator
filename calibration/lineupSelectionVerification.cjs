const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Module = require("node:module");
const ts = require("typescript");
const resolve = Module._resolveFilename;
Module._resolveFilename = function(request, parent, ...rest) {
  return resolve.call(this, request.startsWith("@/") ? path.join(process.cwd(), request.slice(2)) : request, parent, ...rest);
};
Module._extensions[".ts"] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, "utf8"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true },
}).outputText, filename);
const ai = require("../lib/logic/aiLineupSelector.ts");
const { validateLineup } = require("../lib/logic/lineupPlanner.ts");
const { setActiveWorldRules } = require("../lib/logic/worldRules.ts");
const { tuneAiLineupForPitch } = require("../lib/logic/aiPitchLineup.ts");
const { selectPreferredKeeper } = require("../lib/logic/wicketkeeping.ts");
const { projectBatFirstImpact } = require("../lib/logic/battingImpactPlan.ts");
const player = (id, batting, extras = {}) => ({ id, name: id, age: 27, role: "Batsman", nationality: "Indian", currentBatting: batting, currentBowling: 10, potentialBatting: batting, potentialBowling: 10, reputation: 5, ...extras });
const captain = player("captain", 83, { isOpener: true, isCoreBatter: true, hasBattedAt3: true, hasBattedAt4: true });
const keeper = player("keeper", 84, { role: "WK-Batsman", isOpener: true, onlyOpensOrBenched: true, nationality: "Overseas", wicketkeepingRating: 83 });
const star = player("star", 89, { role: "WK-Batsman", isOpener: true, isCoreBatter: true, hasBattedAt3: true, hasBattedAt4: true, hasBattedAt5: true, hasBattedAt6: true, hasBattedAt7: true });
const flexible = player("flexible", 84, { role: "All-Rounder", nationality: "Overseas", isCoreBatter: true, hasBattedAt3: true, hasBattedAt4: true, hasBattedAt5: true, hasBattedAt6: true, hasBattedAt7: true });
const young = player("young", 82, { isOpener: true, isCoreBatter: true, hasBattedAt3: true, hasBattedAt4: true });
const finisher = player("finisher", 80, { isFinisher: true, isCoreBatter: true, hasBattedAt5: true, hasBattedAt6: true, hasBattedAt7: true });
const reserve = player("reserve", 79, { role: "WK-Batsman", isCoreBatter: true, hasBattedAt3: true, hasBattedAt4: true, hasBattedAt5: true, hasBattedAt6: true, hasBattedAt7: true });
const bowlers = Array.from({ length: 6 }, (_, i) => player(`bowler${i}`, 30 + i, { role: i === 5 ? "Spin Bowler" : "Pace Bowler", currentBowling: 85 - i, potentialBowling: 85 - i }));
const squad = [captain, keeper, star, flexible, young, finisher, reserve, ...bowlers];
const plans = ai.buildAiMatchLineups(squad, { captainId: captain.id, viceCaptainId: young.id });
assert.equal(ai.validateLineupPlan(plans.battingFirst, squad, "battingFirst"), true);
assert.equal(ai.validateLineupPlan(plans.bowlingFirst, squad, "bowlingFirst"), true);
const bat = plans.battingFirst.startingXI;
assert.ok(bat.slice(0, 2).includes(keeper.id));
assert.ok(bat.slice(0, 2).includes(star.id), "stronger flexible opener should be considered ahead of the captain");
assert.ok(bat.indexOf(captain.id) >= 2);
const reluctantIncumbent = { ...captain, iplCaptaincyUninterestedThroughSeason: 2030 };
// An eighth specialist batter is useful when the Impact bowler can defend.
const battingAR = player("sixth-bowler", 76, { role: "All-Rounder", currentBowling: 76, isFinisher: true });
const extraBat = player("domestic-bat", 77, { hasBattedAt6: true, hasBattedAt7: true });
const depthSquad = [...squad, battingAR, extraBat];
const paired = ai.buildAiMatchLineups(depthSquad);
const lookup = new Map(depthSquad.map(p => [p.id, p]));
const battingSide = paired.battingFirst.startingXI.map(id => lookup.get(id));
assert.ok(battingSide.slice(0, 8).every(ai.countsForBattingDepth), "genuine batting through eight");
const fieldingSide = paired.bowlingFirst.startingXI.map(id => lookup.get(id));
assert.ok(fieldingSide.filter(ai.countsForBattingDepth).length >= 7, "seven batters before the chase substitution");
assert.ok(fieldingSide.filter(ai.isAiBowlingOption).length >= 5);
assert.equal(paired.bowlingFirst.impactPlayerId, paired.battingFirst.likelyOutgoingPlayerId);
assert.equal(paired.battingFirst.impactPlayerId, paired.bowlingFirst.likelyOutgoingPlayerId);
const replaceableBatter = paired.battingFirst.startingXI.map(id => lookup.get(id)).filter(p =>
  p.id !== paired.battingFirst.captainId && p.id !== paired.battingFirst.viceCaptainId &&
  p.reputation < 10 && !ai.isAiBowlingOption(p) && p.role !== "WK-Batsman" &&
  !p.isWicketkeeper && !p.isPartTimeWk);
if (replaceableBatter.length && paired.battingFirst.likelyOutgoingPlayerId) {
  assert.ok(replaceableBatter.some(p => p.id === paired.battingFirst.likelyOutgoingPlayerId),
    "a non-bowling batter without leadership or wicketkeeping should make way first");
}
assert.equal(ai.countsForBattingDepth({ ...battingAR, currentBatting: 45 }), false);
const gill = { ...captain, id: "shubman-gill", currentBatting: 90 };
const sudharsan = { ...young, id: "sai-sudharsan", currentBatting: 90 };
const porel = { ...keeper, id: "abishek-porel", nationality: "Indian", currentBatting: 78 };
const gtSquad = [gill, sudharsan, porel, { ...reserve, currentBatting: 72 }, flexible, finisher, extraBat, battingAR, ...bowlers];
const gtPlans = ai.buildAiMatchLineups(gtSquad, { captainId: gill.id });
for (const [mode, plan] of Object.entries(gtPlans)) {
  assert.deepEqual(plan.startingXI.slice(0, 2), [gill.id, sudharsan.id], "a weaker opening-only keeper cannot split a playable protected pair");
  assert.equal(ai.validateLineupPlan(plan, gtSquad, mode), true);
}
const onlyPorelKeeps = gtSquad.filter(p => p.id !== reserve.id);
const keeperRequiredPlan = ai.buildAiMatchLineups(onlyPorelKeeps, { captainId: gill.id }).battingFirst;
assert.ok(keeperRequiredPlan.startingXI.slice(0, 2).includes(porel.id), "preserve a legal XI when its only keeper must open");
assert.equal(ai.validateLineupPlan(keeperRequiredPlan, onlyPorelKeeps, "battingFirst"), true);
const core = player("core-order", 77, { isCoreBatter: true });
const specialistFinisher = { ...finisher, hasBattedAt5: false };
const orderFixture = [captain, keeper, flexible, reserve, extraBat, core, specialistFinisher, battingAR, ...bowlers.slice(0, 3)];
const lowerOrder = ai.orderStartingXI(orderFixture, [captain, keeper], "battingFirst");
// The two finishers have preferred places at six and seven. Test lower
// order depth separately when the all-rounder has no finishing assignment.
assert.deepEqual(lowerOrder.slice(5, 7).map(p => p.id).sort(), [battingAR.id, specialistFinisher.id].sort());
assert.equal(lowerOrder[7].id, extraBat.id);
const withoutFinishingRole = orderFixture.map(p => p === battingAR ? { ...p, isFinisher: false } : p);
assert.equal(ai.orderStartingXI(withoutFinishingRole, [captain, keeper], "battingFirst")[7].id, battingAR.id,
  "a suitable non-finishing all-rounder should bat at eight");
assert.ok(lowerOrder.indexOf(core) < lowerOrder.indexOf(specialistFinisher), "keep a suitable core batter ahead of a finisher");
assert.deepEqual(lowerOrder.map(p => p.id).sort(), orderFixture.map(p => p.id).sort(), "ordering must preserve the selected players");
const raghuvanshi = player("angkrish-raghuvanshi", 81, { isCoreBatter: true, hasBattedAt3: true, hasBattedAt4: true, hasBattedAt5: true });
const green = { ...flexible, id: "cameron-green", currentBatting: 84, currentBowling: 77 };
const spareBatter = player("pure-batter", 81, { isCoreBatter: true, hasBattedAt3: true });
const impactXI = [captain, keeper, green, young, finisher, reserve, spareBatter, battingAR, ...bowlers.slice(0, 3)];
const impactPlayers = Object.fromEntries([...impactXI, bowlers[3]].map(p => [p.id, p]));
const correctedImpact = projectBatFirstImpact(impactXI.map(p => p.id), impactXI.map(p => p.id), {
  impactSubs: [bowlers[3].id], plannedImpactPlayerId: bowlers[3].id,
  plannedOutgoingPlayerId: green.id, captainId: captain.id, viceCaptainId: young.id,
}, impactPlayers);
assert.ok(correctedImpact);
assert.ok([spareBatter.id,finisher.id].includes(correctedImpact.outgoing.id));
assert.notEqual(correctedImpact.outgoing.id,green.id);
const patidar = player("rajat-patidar", 88, { isCoreBatter: true, hasBattedAt4: true, hasBattedAt5: true });
const rcbXI = [captain, keeper, green, patidar, raghuvanshi, finisher, reserve, battingAR, ...bowlers.slice(0, 3)];
const rcbOrder = ai.orderStartingXI(rcbXI, [captain, keeper], "battingFirst");
assert.deepEqual(rcbOrder.slice(2, 5).map(p => p.id), [raghuvanshi.id, patidar.id, green.id]);
const { domesticBattingNeeds, domesticBattingPriority } = require("../lib/logic/auctionMarket.ts");
const needs = domesticBattingNeeds([battingAR, { ...keeper, nationality: "Overseas" }, { ...extraBat, currentBatting: 65, auctionBattingRating: 90 }]);
assert.equal(needs.starters, 5, "overseas keepers, bowling depth and inflated market ratings cannot fill domestic starting slots");
assert.equal(needs.domesticKeeper, true);
assert.ok(domesticBattingPriority({ ...keeper, nationality: "Indian" }, needs) > domesticBattingPriority(extraBat, needs));
const incumbentPlan = ai.buildAiMatchLineups([reluctantIncumbent, keeper, star, flexible, young, finisher, reserve, ...bowlers], { captainId: captain.id });
assert.equal(incumbentPlan.battingFirst.captainId, captain.id, "an available incumbent captain remains selected despite an old appointment-interest flag");
const adaptableOpener = { ...flexible, id: "adaptable-opener", currentBatting: 88, isOpener: true };
const openPriority = ai.buildAiMatchLineups([captain, keeper, star, adaptableOpener, young, finisher, reserve, ...bowlers], { captainId: captain.id });
assert.ok(openPriority.battingFirst.startingXI.includes(adaptableOpener.id), "the stronger flexible opener must remain in the XI");
assert.ok(openPriority.battingFirst.startingXI.includes(star.id), "a flexible opener remains in the XI when an opening-only player improves the team");
const headStyle = player("head-style", 89, { nationality: "Overseas", isOpener: true, onlyOpensOrBenched: true });
const abhishekStyle = player("abhishek-style", 93, { isOpener: true, hasBattedAt3: true });
const kishanStyle = player("kishan-style", 90, { role: "WK-Batsman", isOpener: true, hasBattedAt3: true, wicketkeepingRating: 85 });
const headSquad = [headStyle, abhishekStyle, kishanStyle, finisher, flexible, reserve, ...bowlers];
const headPlan = ai.buildAiMatchLineups(headSquad, { useProvisionalCaptain: false }).battingFirst;
assert.ok(headPlan.startingXI.slice(0, 2).includes(headStyle.id), "an elite opening-only batter should open when a flexible opener can bat at three");
assert.ok(headPlan.startingXI.slice(0, 2).includes(abhishekStyle.id));
assert.ok(headPlan.startingXI.indexOf(kishanStyle.id) >= 2, "the flexible keeper should stay in the XI below the openers");
assert.equal(ai.validateLineupPlan(headPlan, headSquad, "battingFirst"), true);
const ordered = ai.orderStartingXI([captain, keeper, star, flexible, young, finisher, reserve, ...bowlers.slice(0, 4)], [star, keeper]);
assert.ok(ordered.findIndex(p => p.id === flexible.id) < ordered.findIndex(p => p.id === finisher.id), "stronger core batter should precede the finisher");
const bowl = plans.bowlingFirst;
if (bowl.impactPlayerId && bowl.likelyOutgoingPlayerId && bowl.impactPlayerId === plans.battingFirst.likelyOutgoingPlayerId && bowl.likelyOutgoingPlayerId === plans.battingFirst.impactPlayerId) {
  const chase = [...bowl.startingXI];
  chase.splice(chase.indexOf(bowl.likelyOutgoingPlayerId), 1);
  chase.splice(bowl.impactBattingPosition - 1, 0, bowl.impactPlayerId);
  assert.deepEqual(chase, bat, "reciprocal impact plan should preserve the batting XI");
}
const duplicate = [...bat.slice(0, 10), bat[0]];
const candidates = squad.map(p => ({ id: p.id, nationality: p.nationality, role: p.role, batting: p.currentBatting, bowling: p.currentBowling, isWicketkeeper: p.role === "WK-Batsman" }));
assert.equal(validateLineup(duplicate, candidates).isValid, false);
assert.equal(ai.validateLineupPlan({ ...plans.battingFirst, startingXI: duplicate }, squad, "battingFirst"), false);
const openerOnly = player("opener-only", 76, { onlyOpensOrBenched: true, isCoreBatter: true });
assert.equal(ai.canPlayerBatAtPosition(openerOnly, 1), true);
assert.equal(ai.canPlayerBatAtPosition(openerOnly, 7), false);
assert.equal(validateLineup([keeper.id, captain.id, openerOnly.id, ...bat.slice(2, 10)], [...candidates, { id: openerOnly.id, nationality: openerOnly.nationality, role: openerOnly.role, batting: openerOnly.currentBatting, bowling: openerOnly.currentBowling, isWicketkeeper: false, onlyOpensOrBenched: true }]).isValid, false, "opening-only players cannot be placed in the middle order");
const onlyA = player("only-a", 78, { isOpener: true, onlyOpensOrBenched: true });
const onlyB = player("only-b", 77, { isOpener: true, onlyOpensOrBenched: true });
assert.equal(ai.findOptimalImpactBattingPosition([onlyA, onlyB, ...ordered.slice(2)], openerOnly, ordered[7], true), null, "do not invent an Impact position that displaces an opening-only batter");
const fourBowlerXI = [captain, keeper, star, flexible, young, finisher, reserve, bowlers[0], bowlers[1], bowlers[2], bowlers[5]];
const fourBowlerPlan = { startingXI: fourBowlerXI.map(p => p.id), impactPlayerId: bowlers[3].id, likelyOutgoingPlayerId: finisher.id, captainId: captain.id, viceCaptainId: young.id, usesProvisionalCaptain: false };
assert.equal(ai.validateLineupPlan(fourBowlerPlan, squad, "battingFirst"), true, "four starters plus a legal bowling impact player cover the bowling innings");
assert.equal(ai.validateLineupPlan({ ...fourBowlerPlan, impactPlayerId: null, likelyOutgoingPlayerId: null }, squad, "battingFirst"), false);
assert.equal(selectPreferredKeeper([{ ...reserve, wicketkeepingRating: 70 }, keeper])?.id, keeper.id, "prefer the better primary wicketkeeper");
setActiveWorldRules({ maxOverseasInXI: 2 });
const overseasSub = player("overseas-sub", 30, { nationality: "Overseas", role: "Pace Bowler", currentBowling: 85 });
const byId = Object.fromEntries([...squad, overseasSub].map(p => [p.id, p]));
assert.equal(projectBatFirstImpact(fourBowlerPlan.startingXI, fourBowlerPlan.startingXI, { impactSubs: [overseasSub.id] }, byId), null, "match projection must obey the configured overseas limit");
setActiveWorldRules(null);
const tuned = tuneAiLineupForPitch({ startingXI: bat, impactSubs: [], squad, mode: "battingFirst", pitch: { favours: ["spin-bowlers"] }, protectedIds: new Set([captain.id, young.id]) });
assert.equal(new Set(tuned.startingXI).size, 11);
assert.ok(tuned.startingXI.includes(captain.id));
assert.ok(ai.hasBaseBalance(tuned.startingXI.map(id => squad.find(p => p.id === id)), "battingFirst"));
setActiveWorldRules({ impactPlayerEnabled: false });
const noImpact = ai.buildAiMatchLineups(squad, { captainId: captain.id });
assert.equal(noImpact.battingFirst.impactPlayerId, null);
assert.equal(noImpact.bowlingFirst.impactPlayerId, null);
setActiveWorldRules(null);
const { addAiBowlingPlans } = require("../lib/logic/aiBowlingPlans.ts");
const { createTeamTactics } = require("../lib/logic/teamTactics.ts");
const matchPlan = { teamId: "test", isUserControlled: false, tactics: createTeamTactics(), battingFirst: { startingXI: fourBowlerPlan.startingXI, impactSubs: [bowlers[3].id], plannedImpactPlayerId: bowlers[3].id, plannedOutgoingPlayerId: finisher.id }, bowlingFirst: { startingXI: plans.bowlingFirst.startingXI, impactSubs: [] } };
const generated = addAiBowlingPlans(matchPlan, Object.fromEntries(squad.map(p => [p.id, p])));
const vulnerableOpponent = player("opposition-threat", 85, { currentBatting: 85, paceRating: 20, spinRating: 95 });
const tailored = addAiBowlingPlans(matchPlan, Object.fromEntries(squad.map(p => [p.id, p])), [vulnerableOpponent]);
assert.deepEqual(tailored.tactics.matchPlans, generated.tactics.matchPlans, "opponent-specific preferences do not replace general batting or bowling plans");
assert.ok(tailored.tactics.oppositionTargetBowlers[vulnerableOpponent.id], "a clear matchup can add an opponent-specific bowling preference");
for (const mode of ["battingFirst", "bowlingFirst"]) {
  const overs = generated.tactics.matchPlans[mode].overs;
  const battingCoverage = generated.tactics.matchPlans[mode].battingCoverage;
  assert.ok(Object.keys(battingCoverage).length >= 10, "AI plans must include individual batting instructions");
  assert.ok(Object.values(battingCoverage).every(phases => ["powerplay", "earlyMiddle", "lateMiddle", "death"].every(phase => phases[phase])), "each projected batter needs a mindset in each phase");
  assert.equal(overs.length, 20);
  assert.ok(overs.every(Boolean), "AI rotations should cover the innings");
  assert.ok(overs.some(slot => slot.mode === "fixed") && overs.some(slot => slot.mode === "preferred"), "AI rotations should include fixed spells and adaptable preferences");
  for (const slot of overs) assert.ok(overs.filter(other => other.playerId === slot.playerId).length <= 4);
  assert.ok(overs.every((slot, index) => index === 0 || slot.playerId !== overs[index - 1].playerId));
}
assert.ok(generated.tactics.matchPlans.battingFirst.overs.some(slot => slot.playerId === bowlers[3].id), "bat-first plan must include projected bowling Impact player");
assert.equal(matchPlan.tactics.matchPlans, undefined, "generation must not mutate saved tactics");
{
  const { appointAiTeamLeadership } = require("../lib/logic/aiLeadership.ts");
  const { reconcileCaptaincyDevelopment } = require("../lib/logic/captaincyDevelopment.ts");
  const { initializePlayerCareerState } = require("../lib/logic/careerLifecycle.ts");
  const common = plans.battingFirst.startingXI.filter(id => plans.bowlingFirst.startingXI.includes(id));
  const emergingId = common.find(id => squad.find(p => p.id === id).currentBatting >= 82);
  assert.ok(emergingId);
  const candidates = squad.map(p => {
    if (p.id !== emergingId) return { ...p, captaincy: 60 };
    const experienced = { ...p, captaincy: 50, iplStats: { ...p.iplStats, matches: 100 } };
    return reconcileCaptaincyDevelopment({ ...experienced,
      careerState: { ...initializePlayerCareerState(experienced, 2030), captaincyAptitude: 1 } });
  });
  const team = { id: "test", squad: candidates.map(p => p.id), retainedPlayers: [] };
  assert.equal(appointAiTeamLeadership(team, candidates, 2031).captainId, emergingId,
    "An experienced non-captain can become the best AI captain candidate");
  const incumbent = common.find(id => id !== emergingId);
  assert.equal(appointAiTeamLeadership({ ...team, captainContinuityId: incumbent }, candidates, 2031).captainId, incumbent,
    "The new ratings do not remove established captain continuity");
}
const { tailorAiBattingMindset } = require("../lib/logic/aiBowlingPlans.ts");
const veryAggressive = player("very-aggressive", 80, { battingAggression: 99, middleOversBatting: 49 });
for (const phase of ["powerplay", "earlyMiddle", "lateMiddle", "death"]) assert.equal(tailorAiBattingMindset(veryAggressive, phase, "steady", createTeamTactics()), "all-out", "extreme aggression should take precedence over a weak phase rating");
const measured = player("measured", 80, { battingAggression: 70 });
assert.equal(tailorAiBattingMindset(measured, "powerplay", "steady", createTeamTactics("Ultra Aggressive")), "attack");
assert.equal(tailorAiBattingMindset(measured, "powerplay", "steady", createTeamTactics("Anchor & Explode")), "protect");
const { generateAiBattingTargets, generateAiBattingTeamRules } = require("../lib/logic/aiBattingRules.ts");
const { generateAiFloaterRules } = require("../lib/logic/aiBattingRules.ts");
const { activeBattingTarget, applyBattingTarget, normalizeTacticalMatchPlan, selectSpecialBattingRule, applySpecialBattingRuleIntent } = require("../lib/logic/tacticalMatchPlan.ts");
const spinHitter = player("spin-hitter", 82, { battingAggression: 90, spinRating: 90, paceRating: 60 });
const paceWeak = player("pace-weak", 75, { battingAggression: 60, spinRating: 65, paceRating: 45 });
const unknown = player("unknown", 75, { battingAggression: 70 });
const generatedTargets = generateAiBattingTargets([spinHitter, paceWeak, unknown], createTeamTactics("Balanced"));
assert.deepEqual(activeBattingTarget(generatedTargets[spinHitter.id], "spin", 8), ["attack"]);
assert.equal(activeBattingTarget(generatedTargets[spinHitter.id], "spin", 6), undefined);
assert.equal(generatedTargets[unknown.id], undefined, "missing matchup ratings must not produce invented preferences");
assert.equal(applyBattingTarget(0.2, activeBattingTarget(generatedTargets[spinHitter.id], "spin", 8)), 0.2, "targeting cannot reduce an all-out batter's intent");
const paceHitter = player("pace-hitter", 80, { battingAggression: 70, paceRating: 90, spinRating: 55 });
assert.equal(generateAiBattingTargets([paceHitter], createTeamTactics(), { [paceHitter.id]: { powerplay: "attack" } })[paceHitter.id], undefined, "do not add an attack target when the powerplay is already attack");
assert.ok(generateAiBattingTargets([paceHitter], createTeamTactics(), { [paceHitter.id]: { powerplay: "steady" } })[paceHitter.id].pace, "add an attack target when it changes the phase intent");
assert.equal(generateAiBattingTargets([spinHitter], createTeamTactics(), { [spinHitter.id]: { earlyMiddle: "attack", lateMiddle: "all-out" } })[spinHitter.id], undefined, "skip a spin instruction when neither middle phase needs raising");
const cautiousRules = generateAiBattingTeamRules([spinHitter, paceWeak], createTeamTactics("Anchor & Explode"), false);
assert.ok(cautiousRules.some(rule => rule.kind === "rebuild"));
assert.ok(cautiousRules.every(rule => rule.priority <= 2), "early recovery should avoid an unconditional override");
assert.ok(!cautiousRules.some(rule => rule.kind === "chase-rate"));
const chasingRules = generateAiBattingTeamRules([spinHitter, paceWeak], createTeamTactics("Balanced"), true);
const activeChase = selectSpecialBattingRule(chasingRules, { over: 12, inningsBalls: 66, boundariesThisOver: 0, wickets: 1, requiredRate: 13 });
assert.equal(activeChase.kind, "chase-rate");
assert.ok(applySpecialBattingRuleIntent(-0.04, activeChase) > -0.04);
assert.deepEqual(normalizeTacticalMatchPlan({ ...generated.tactics.matchPlans.battingFirst, battingTargets: generatedTargets, battingTeamRules: cautiousRules }).battingTargets, generatedTargets, "generated instructions must survive plan normalization");
const deepAttack = Array.from({ length: 11 }, (_, i) => player(`attacking-${i}`, i < 8 ? 82 : 50, { battingAggression: i < 8 ? 90 : 45, isFinisher: i === 5 || i === 6 }));
const cautiousXI = Array.from({ length: 11 }, (_, i) => player(`cautious-${i}`, i === 0 ? 78 : i < 6 ? 72 : 42, { battingAggression: 45 }));
const aggressiveRules = generateAiBattingTeamRules(deepAttack, createTeamTactics("Ultra Aggressive"), false);
const cautiousFullRules = generateAiBattingTeamRules(cautiousXI, createTeamTactics("Anchor & Explode"), false);
assert.ok(aggressiveRules.some(rule => rule.kind === "boundary-target"));
assert.ok(aggressiveRules.some(rule => rule.kind === "finish"));
assert.ok(cautiousFullRules.some(rule => rule.kind === "rebuild"));
assert.ok(cautiousFullRules.some(rule => rule.kind === "shield-tail" && rule.priority === 3));
assert.ok(cautiousFullRules.some(rule => rule.kind === "settle-in"));
assert.ok(aggressiveRules.some(rule => rule.priority === 2));
assert.deepEqual(generateAiBattingTeamRules(deepAttack, createTeamTactics("Ultra Aggressive"), false), aggressiveRules, "identical inputs generate identical plans");
assert.ok(!aggressiveRules.some(rule => rule.kind === "chase-rate"), "a chase rule cannot be assigned when batting first");
assert.equal(selectSpecialBattingRule(cautiousFullRules, { over: 12, inningsBalls: 70, boundariesThisOver: 0, wickets: 7, strikerBatting: 80, partnerBatting: 40, partnerPosition: 10 }).kind, "shield-tail");
const { chooseFloater } = require("../lib/logic/tacticalMatchPlan.ts");
const { pitchCondition, PREPARATION_PRESETS, applyPitchPreparation } = require("../lib/logic/pitchPreparation.ts");
const baselinePitch = { id: "test-pitch", name: "Test", type: "Flat", characteristics: [], expectedFirstInningsScore: { min: 170, max: 190 }, favours: [], doesNotFavour: [] };
const { HOME_STADIUMS } = require("../lib/data/pitchCurator.ts");
const highway = HOME_STADIUMS.find(stadium => stadium.teamId === "KKR").pitches[0];
const pitchForecast = (pitch, preset) => applyPitchPreparation(pitch, { plan: PREPARATION_PRESETS[preset], startedOn: "2029-04-02" }, "2029-04-08");
assert.ok(pitchForecast(highway, "seam").expectedFirstInningsScore.min < highway.expectedFirstInningsScore.min);
assert.ok(pitchForecast(highway, "spin").expectedFirstInningsScore.min < pitchForecast(highway, "batting").expectedFirstInningsScore.min);
for (const stadium of HOME_STADIUMS) for (const pitch of stadium.pitches) for (const preset of ["balanced", "batting", "seam", "spin"]) {
  const result = pitchForecast(pitch, preset);
  assert.ok(Math.abs(result.expectedFirstInningsScore.min - pitch.expectedFirstInningsScore.min) <= 18, "preparation should preserve a pitch's natural character");
  assert.ok(result.expectedFirstInningsScore.min <= result.expectedFirstInningsScore.max);
}
const preparedOnce = { plan: PREPARATION_PRESETS.seam, startedOn: "2028-04-01" };
assert.ok(pitchCondition(baselinePitch, preparedOnce, "2028-04-03").sliders.moisture > pitchCondition(baselinePitch).sliders.moisture);
assert.ok(pitchCondition(baselinePitch, preparedOnce, "2028-04-03").sliders.compaction > pitchCondition(baselinePitch, preparedOnce, "2028-04-01").sliders.compaction);
assert.ok(pitchCondition(baselinePitch, { rolling: 2, watering: 1, cutting: 1 }).sliders.compaction > pitchCondition(baselinePitch).sliders.compaction, "old preparations retain their effects");
assert.equal(baselinePitch.expectedFirstInningsScore.min, 170, "preparation must not mutate the original pitch");
const floaterXI = Array.from({ length: 11 }, (_, i) => player(`floater-${i}`, i === 5 ? 85 : 70, { canFloat: i === 5, spinRating: 85, paceRating: 60, battingAggression: i === 5 ? 85 : 60, deathBatting: i === 5 ? 85 : 50 }));
const floaterRules = generateAiFloaterRules(floaterXI);
assert.equal(floaterRules.length, 1);
assert.equal(floaterRules[0].playerId, floaterXI[5].id);
assert.equal(floaterRules[0].kind, "finisher");
assert.equal(floaterRules[0].preferredBowling, "spin");
assert.equal(chooseFloater(floaterRules, floaterXI.map(p => p.id), 3, floaterXI.map(p => p.id), 84, 20, "spin", undefined, 2, { players: Object.fromEntries(floaterXI.map(p => [p.id, p])), recentWickets: 0 }), floaterXI[5].id);
assert.equal(generateAiFloaterRules(floaterXI.map(p => ({ ...p, canFloat: undefined }))).length, 0, "unassessed players are never automatically selected");
assert.equal(generateAiFloaterRules(floaterXI.map(p => ({ ...p, canFloat: false }))).length, 0, "players marked unsuitable are never automatically selected");
assert.equal(generateAiFloaterRules(floaterXI.map(p => ({ ...p, onlyOpensOrBenched: p.canFloat }))).length, 0, "opening-only batters cannot be promoted from the middle order");
const withFloater = addAiBowlingPlans(matchPlan, Object.fromEntries(squad.map(p => [p.id, p.id === finisher.id ? { ...p, canFloat: true, battingAggression: 85 } : p])));
const generatedFloater = withFloater.tactics.matchPlans.battingFirst.floaters;
assert.equal(generatedFloater.length, 1, "a suitable marked batter should produce a floater plan");
assert.ok(generatedFloater.every(rule => rule.playerId === finisher.id), "generated team plans cannot select an unmarked floater");
const unbalancedSquad = Array.from({ length: 11 }, (_, i) => player(`no-bowling-${i}`, 70 + i, { role: i === 0 ? "WK-Batsman" : "Batsman", isOpener: i < 2 }));
assert.ok(ai.buildAiMatchLineups(unbalancedSquad).battingFirst.validationIssues?.some(issue => issue.includes("valid XI")), "an impossible squad must report invalid balance");
require("./battingOrderVerification.ts");
console.log("Lineup selection, batting order, validation and impact checks passed.");
