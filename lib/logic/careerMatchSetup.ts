import type { Player } from "../types";
import { bowlingFirstPlaceholder } from "./aiLineupSelector";
import { buildAutomaticLineupSelection, playerToLineupCandidate, type AutomaticLineupSelection } from "./automaticLineupBuilder";
import { buildRecommendedImpactSubs, validateLineup } from "./lineupPlanner";
import { getFloaterRules } from "./tacticalMatchPlan";
import { normalizeTeamTactics } from "./teamTactics";
import { worldRules } from "./worldRules";

const scenarios = ["battingFirst", "bowlingFirst"] as const;
type SavedLineups = Partial<AutomaticLineupSelection> & { startingXI?: string[] };

export function repairCareerLineups(
  saved: SavedLineups,
  squad: Player[],
  players: Record<string, Player>,
  leadership: Parameters<typeof buildAutomaticLineupSelection>[1],
): AutomaticLineupSelection {
  const candidates = squad.map(playerToLineupCandidate);
  const byId = new Map(candidates.map(player => [player.id, player]));
  let automatic: AutomaticLineupSelection | undefined;
  const defaults = () => automatic ??= buildAutomaticLineupSelection(squad, leadership);
  const rules = worldRules();

  function repair(mode: typeof scenarios[number]) {
    const xiKey = `${mode}XI` as const;
    const subsKey = `${mode}ImpactSubs` as const;
    const inKey = `${mode}ImpactPlayerId` as const;
    const outKey = `${mode}OutgoingPlayerId` as const;
    const positionKey = `${mode}ImpactBattingPosition` as const;
    const savedXI = saved[xiKey] ?? saved.startingXI;
    if (!Array.isArray(savedXI) || !savedXI.some(id => byId.has(id))) {
      const plan = defaults();
      return { xi: plan[xiKey], subs: plan[subsKey], incoming: plan[inKey], outgoing: plan[outKey], position: plan[positionKey] };
    }
    const used = new Set<string>();
    let xi = Array.from({ length: 11 }, (_, index) => {
      const id = savedXI[index];
      if (!byId.has(id) || used.has(id)) return "";
      used.add(id);
      return id;
    });
    const savedSubs = Array.isArray(saved[subsKey]) ? saved[subsKey] : undefined;
    const openings = xi.flatMap((id, index) => id ? [] : [index]);
    if (openings.length) {
      // Search vacancies first. Prefer the departed player's role, then keep
      // existing reserves available when equally suitable signings exist.
      const options = openings.map(index => candidates.filter(player => !used.has(player.id)
        && (index < 2 || !player.onlyOpensOrBenched)).sort((a, b) => {
          const role = players[savedXI[index]]?.role;
          return Number(b.role === role) - Number(a.role === role)
            || Number(Boolean(savedSubs?.includes(a.id))) - Number(Boolean(savedSubs?.includes(b.id)))
            || Math.max(b.batting, b.bowling) - Math.max(a.batting, a.bowling);
        }));
      let attempts = 0;
      const fill = (depth: number, overseas: number): boolean => {
        if (++attempts > 5000) return false;
        if (depth === openings.length) return validateLineup(xi, candidates, mode).isValid;
        const index = openings[depth];
        for (const candidate of options[depth]) {
          if (attempts >= 5000) break;
          const nextOverseas = overseas + Number(candidate.nationality === "Overseas");
          if (used.has(candidate.id) || nextOverseas > rules.maxOverseasInXI) continue;
          used.add(candidate.id);
          xi[index] = candidate.id;
          if (fill(depth + 1, nextOverseas)) return true;
          used.delete(candidate.id);
        }
        xi[index] = "";
        return false;
      };
      if (!fill(0, xi.filter(id => byId.get(id)?.nationality === "Overseas").length)) {
        xi = [...defaults()[xiKey]];
        // If keeping all starters is impossible, retain the order of any
        // starters the legal replacement XI can still accommodate.
        savedXI.slice(0, 11).forEach((id, index) => {
          const from = xi.indexOf(id);
          if (from < index || index >= xi.length) return;
          const reordered = [...xi];
          [reordered[index], reordered[from]] = [reordered[from], reordered[index]];
          if (validateLineup(reordered, candidates, mode).isValid) xi = reordered;
        });
      }
    }
    const benchUsed = new Set(xi);
    const recommended = buildRecommendedImpactSubs(xi, candidates, mode);
    const benchSize = savedSubs ? Math.min(5, savedSubs.length) : 5;
    const subs = rules.impactPlayerEnabled ? Array.from({ length: benchSize }, (_, index) => {
      const id = savedSubs?.[index];
      if (!id) return "";
      if (!byId.has(id) || benchUsed.has(id)) return "";
      benchUsed.add(id);
      return id;
    }).map(id => {
      if (id) return id;
      const next = recommended.find(candidate => !benchUsed.has(candidate));
      if (next) benchUsed.add(next);
      return next ?? "";
    }).filter(Boolean) : [];
    const incoming = saved[inKey] && subs.includes(saved[inKey]) ? saved[inKey] : null;
    let outgoing = rules.impactPlayerEnabled && saved[outKey] && xi.includes(saved[outKey]) ? saved[outKey] : null;
    let position = rules.impactPlayerEnabled ? saved[positionKey] ?? null : null;
    if (mode === "bowlingFirst" && openings.length && position !== null) {
      const starters = xi.map(id => squad.find(player => player.id === id)!);
      const protectedIds = new Set([leadership?.captainId, leadership?.viceCaptainId].filter((id): id is string => Boolean(id)));
      const occupant = bowlingFirstPlaceholder(starters, protectedIds, position);
      outgoing = occupant?.id ?? null;
      position = occupant ? starters.indexOf(occupant) + 1 : null;
    }
    return { xi, subs, incoming, outgoing, position };
  }

  const bat = repair("battingFirst");
  const bowl = repair("bowlingFirst");
  return {
    battingFirstXI: bat.xi, battingFirstImpactSubs: bat.subs,
    battingFirstImpactPlayerId: bat.incoming, battingFirstOutgoingPlayerId: bat.outgoing,
    battingFirstImpactBattingPosition: bat.position,
    bowlingFirstXI: bowl.xi, bowlingFirstImpactSubs: bowl.subs,
    bowlingFirstImpactPlayerId: bowl.incoming, bowlingFirstOutgoingPlayerId: bowl.outgoing,
    bowlingFirstImpactBattingPosition: bowl.position,
  };
}

export function repairCareerTactics(value: unknown, legacy: unknown, squad: Player[], players: Record<string, Player>) {
  const tactics = normalizeTeamTactics(value, legacy);
  const squadIds = new Set(squad.map(player => player.id));
  function keepPlayers<T>(entries?: Record<string, T>): Record<string, T> | undefined {
    return entries && Object.fromEntries(Object.entries(entries).filter(([id]) => squadIds.has(id)));
  }
  for (const mode of scenarios) {
    const plan = tactics.matchPlans?.[mode];
    if (plan) {
      plan.overs = plan.overs.map(assignment => assignment && squadIds.has(assignment.playerId) ? assignment : null);
      plan.roles = keepPlayers(plan.roles) ?? {};
      plan.battingRules = keepPlayers(plan.battingRules);
      plan.battingCoverage = keepPlayers(plan.battingCoverage);
      plan.battingTargets = keepPlayers(plan.battingTargets);
      const floaters = getFloaterRules(plan).filter(rule => squadIds.has(rule.playerId));
      plan.floaters = floaters;
      plan.floater = floaters[0] ?? null;
    }
    for (const opponent of Object.values(tactics.opponentPlanChanges ?? {})) {
      const changes = opponent[mode];
      if (!changes) continue;
      changes.batting = keepPlayers(changes.batting) ?? {};
      changes.bowling = Object.fromEntries(Object.entries(changes.bowling)
        .filter(([, assignment]) => squadIds.has(assignment.playerId)));
    }
  }
  const activeOpponent = (id: string) => Boolean(players[id] && !players[id].isIplRetired && !squadIds.has(id));
  tactics.bowlerBattingInstructions = Object.fromEntries(Object.entries(tactics.bowlerBattingInstructions ?? {})
    .filter(([id]) => activeOpponent(id)));
  tactics.oppositionApproaches = Object.fromEntries(Object.entries(tactics.oppositionApproaches ?? {})
    .filter(([id]) => activeOpponent(id)));
  tactics.oppositionTargetBowlers = Object.fromEntries(Object.entries(tactics.oppositionTargetBowlers ?? {})
    .filter(([opponentId, bowlerId]) => activeOpponent(opponentId) && squadIds.has(bowlerId)));
  return tactics;
}
