import type { Player, Team } from "../types";
import type { CareerStaffState, StaffEmploymentEvent } from "./staffContracts";
import type { AuctionState, TradeOffer, TradeRecord } from "../types";
import { INJURY_CATALOGUE, type PlayerInjury } from "./injuries";
import type { CareerRelationshipState } from "./careerRelationships";
import type { CareerRetirementRecord } from "./careerLifecycle";
import type { InternationalCareerState } from "./international";
import { getLastInternationalSelection } from "./internationalCareerStatus";
import { formatLongDisplayDate } from "./displayDate";
import { INTERNATIONAL_TEAMS, restoreInternationalPlayerName } from "./international";

export type DeveloperActivityCategory = "staff" | "international" | "captaincy" | "player" | "auction" | "trade" | "development" | "injuries" | "relationships" | "availability";
export interface DeveloperActivity {
  id: string;
  date?: string;
  season: number;
  category: DeveloperActivityCategory;
  title: string;
  detail: string;
  dateLabel?: string;
}

export function restoreInternationalActivityName(event: DeveloperActivity): DeveloperActivity {
  if (event.category !== "international") return event;
  const id = event.id.match(/(intl:[A-Z]+:\d+:\d+)$/)?.[1];
  if (!id) return event;
  const title = event.title.replace(/^(.+?)(?= (?:selected for|rested by|omitted from|close to|retired from)\b)/,
    name => restoreInternationalPlayerName(id, name));
  return title === event.title ? event : { ...event, title };
}

export function mergeDeveloperActivity(existing: DeveloperActivity[], entries: DeveloperActivity[]): DeveloperActivity[] {
  const byId = new Map(existing.map(event => [event.id, event]));
  entries.forEach(event => { if (!byId.has(event.id)) byId.set(event.id, event); });
  return Array.from(byId.values());
}

/** Group by reason while retaining dates alongside each set of player names. */
export function groupInternationalRetirements(events: DeveloperActivity[]): DeveloperActivity[] {
  const groups = new Map<string, { event: DeveloperActivity; dates: Map<string, string[]> }>();
  const output: DeveloperActivity[] = [];
  for (const event of events) {
    if (event.category !== "international" || !event.id.startsWith("t20i-retirement:") || !event.title.endsWith(" retired from T20Is")) { output.push(event); continue; }
    const reason = event.detail === "Retired after limited international selection." ? "selection" : event.detail === "Retired as their international career reached its later stages." ? "age" : null;
    if (!reason) { output.push(event); continue; }
    const key = reason;
    let group = groups.get(key);
    if (!group) {
      group = { event: { id: `t20i-group:${key}`, date: event.date, season: event.season, category: "international", title: reason === "selection" ? "T20I retirements · limited selection" : "T20I retirements · later career", detail: "" }, dates: new Map() };
      groups.set(key, group);
      output.push(group.event);
    }
    const dateKey = event.date ?? `season-${event.season}`;
    const names = group.dates.get(dateKey) ?? [];
    names.push(event.title.slice(0, -" retired from T20Is".length));
    group.dates.set(dateKey, names);
  }
  groups.forEach(group => {
    if (group.dates.size === 1) group.event.detail = Array.from(group.dates.values())[0].join(", ") + ".";
    else {
      group.event.date = undefined;
      group.event.dateLabel = "Multiple dates";
      group.event.detail = Array.from(group.dates.entries()).map(([key, names]) => {
        const date = /^\d{4}-\d{2}-\d{2}$/.test(key) ? new Date(`${key}T00:00:00`) : null;
        const label = date && !Number.isNaN(date.getTime()) ? formatLongDisplayDate(date) : key.replace("season-", "Season ");
        return `${label}: ${names.join(", ")}.`;
      }).join("\n");
    }
  });
  return output;
}

const retirementReasons: Record<CareerRetirementRecord["reason"], string> = {
  natural: "Career retirement", "three-unsold-auctions": "Three unsold auctions", "persistent-unsold": "Repeatedly unsold", "auction-continuation": "Chose not to continue after auction", "below-auction-standard": "Below auction standard", "player-pool-cap": "Player pool limit",
};

/** The recorded rating at retirement is the only consistent historical ability measure. */
export function groupIplRetirements(events: DeveloperActivity[], records: CareerRetirementRecord[]): DeveloperActivity[] {
  const recordsById = new Map(records.map(record => [`ipl-retirement:${record.playerId}:${record.season}`, record]));
  const groups = new Map<string, { event: DeveloperActivity; dates: Map<string, string[]> }>();
  const output: DeveloperActivity[] = [];
  for (const event of events) {
    const record = recordsById.get(event.id);
    if (event.category !== "player" || !record) { output.push(event); continue; }
    const elite = record.rating >= 85;
    const key = `${record.reason}:${elite ? "elite" : "other"}`;
    let group = groups.get(key);
    if (!group) {
      group = { event: { id: `ipl-retirements:${key}`, season: event.season, date: event.date, category: "player", title: `${elite ? "Elite players (85+)" : "Other players"} · ${retirementReasons[record.reason]}`, detail: "" }, dates: new Map() };
      groups.set(key, group); output.push(group.event);
    }
    const dateKey = event.date ?? `season-${event.season}`;
    const names = group.dates.get(dateKey) ?? [];
    names.push(`${record.name} (${record.age}yo, ${record.rating})`);
    group.dates.set(dateKey, names);
  }
  groups.forEach(group => {
    if (group.dates.size === 1) group.event.detail = Array.from(group.dates.values())[0].join(", ") + ".";
    else {
      group.event.date = undefined; group.event.dateLabel = "Multiple dates";
      group.event.detail = Array.from(group.dates.entries()).map(([key, names]) => {
        const date = /^\d{4}-\d{2}-\d{2}$/.test(key) ? new Date(`${key}T00:00:00`) : null;
        return `${date && !Number.isNaN(date.getTime()) ? formatLongDisplayDate(date) : key.replace("season-", "Season ")}: ${names.join(", ")}.`;
      }).join("\n");
    }
  });
  return output;
}

export function groupRelationshipCreations(events: DeveloperActivity[], relationships: CareerRelationshipState, players: Record<string, Player>, staff: CareerStaffState, teams: Record<string, Team>): DeveloperActivity[] {
  const groups = new Map<string, { event: DeveloperActivity; lines: string[] }>();
  const output: DeveloperActivity[] = [];
  for (const event of events) {
    if (event.category !== "relationships" || !event.id.startsWith("relationship-created:")) { output.push(event); continue; }
    const record = relationships.records[event.id.slice("relationship-created:".length)];
    if (!record) { output.push(event); continue; }
    const evidence = Array.from(new Set((record.milestones ?? []).filter(m => m.season === event.season && m.team && teams[m.team]).map(m => m.team!)));
    const personTeams = [record.subject, record.partner].map(person => {
      if (person.kind === "player") return new Set((players[person.id]?.iplHistory ?? []).filter(entry => Number(entry.season) === event.season && teams[entry.teamId]).map(entry => entry.teamId));
      const contract = Object.values(staff.contracts).find(c => c.staffSlug === person.id);
      return new Set(contract?.teamId && contract.status === "contracted" && (contract.startSeason ?? Infinity) <= event.season ? [contract.teamId] : []);
    });
    const common = Array.from(personTeams[0]).filter(teamId => personTeams[1].has(teamId));
    const teamId = evidence.length === 1 ? evidence[0] : evidence.length === 0 && common.length === 1 ? common[0] : null;
    const key = `${event.season}:${teamId ?? "unknown"}`;
    let group = groups.get(key);
    if (!group) {
      group = { event: { id: `relationship-club:${key}`, season: event.season, category: "relationships", title: `${teamId ? teams[teamId]?.name ?? teamId : "Club not recorded"} · relationships formed`, detail: "" }, lines: [] };
      groups.set(key, group); output.push(group.event);
    }
    group.lines.push(`${record.subject.name} & ${record.partner.name} — ${record.type.replace(/_/g, " ")}. ${record.reason}`);
  }
  groups.forEach(group => { group.event.detail = group.lines.join("\n"); });
  return output;
}

export function injuryWorseningActivity(injury: PlayerInjury, history: PlayerInjury[], teams: Record<string, Team>): DeveloperActivity | null {
  if (!injury.worsenedFromConditionId) return null;
  const previous = history.find(old => old.playerId === injury.playerId && old.conditionId === injury.worsenedFromConditionId && old.resolution === "worsened" && old.endedOn === injury.startedOn);
  const priorName = previous?.conditionName ?? INJURY_CATALOGUE.find(item => item.id === injury.worsenedFromConditionId)?.name;
  return { id: `injury-worsening:${injury.id}`, date: injury.startedOn, season: injury.season, category: "injuries", title: `${injury.playerName}'s injury worsened`, detail: `${teams[injury.teamId]?.name ?? injury.teamId}: ${priorName ? `${priorName} worsened to ${injury.conditionName}` : `The injury worsened to ${injury.conditionName}`}. Estimated return: ${injury.estimatedReturnEarliest} to ${injury.estimatedReturnLatest}.` };
}

export function internationalRetirementActivities(players: Record<string, Player>): DeveloperActivity[] {
  return Object.values(players).flatMap(player => {
    const retirement = player.t20iRetirement;
    if (retirement?.source !== "simulated" || (!retirement.season && !retirement.effectiveOn)) return [];
    return [{ id: `t20i-retirement:${player.id}:${retirement.effectiveOn ?? retirement.season}`, date: retirement.effectiveOn, season: retirement.season ?? Number(retirement.effectiveOn!.slice(0, 4)), category: "international" as const,
      title: `${player.name} retired from T20Is`, detail: retirement.reason === "selection" ? "Retired after limited international selection." : "Retired as their international career reached its later stages." }];
  });
}

export function internationalSelectionActivities(before: InternationalCareerState | null, after: InternationalCareerState, players: Record<string, Player> = {}): DeveloperActivity[] {
  if (!before) return [];
  const events: DeveloperActivity[] = [];
  for (const [countryId, national] of Object.entries(after.teams)) {
    const previous = before.teams[countryId];
    if (!previous) continue;
    for (const [seriesId, squad] of Object.entries(national.seriesSquads ?? {})) {
      if (previous.seriesSquads?.[seriesId]) continue;
      const fixture = after.fixtures.find(f => (f.seriesId === seriesId || (seriesId === `wc:${after.season}` && f.stage !== "bilateral")) && (f.teamA === countryId || f.teamB === countryId));
      const date = fixture?.date ?? after.reconciledOn;
      const rested = new Set(national.seriesRested?.[seriesId] ?? []);
      for (const id of squad) {
        const profile = after.profiles[id];
        if (!profile) continue;
        events.push({ id: `international-squad:${after.season}:${countryId}:${seriesId}:${id}`, date, season: after.season, category: "international", title: `${profile.name} selected for ${countryId}`, detail: `Selected for ${seriesId.startsWith("wc:") ? "the World Cup squad" : "the upcoming series"}.` });
      }
      for (const id of Array.from(rested)) {
        const profile = after.profiles[id];
        if (!profile) continue;
        events.push({ id: `international-rested:${after.season}:${countryId}:${seriesId}:${id}`, date, season: after.season, category: "international", title: `${profile.name} rested by ${countryId}`, detail: "The player was recorded as rested for this series." });
      }
      for (const id of previous.squad) {
        if (squad.includes(id) || rested.has(id)) continue;
        const profile = after.profiles[id];
        if (!profile) continue;
        events.push({ id: `international-omitted:${after.season}:${countryId}:${seriesId}:${id}`, date, season: after.season, category: "international", title: `${profile.name} omitted from ${countryId} squad`, detail: "Selected previously, but absent from this squad. A specific reason was not recorded." });
      }
      // Use the same selection-status estimator as player profiles, rather than
      // presenting an inferred ranking as an actual selector decision.
      const pool = Object.values(after.profiles).filter(profile => profile.countryId === countryId && profile.fullPlayerId && !squad.includes(profile.id) && !rested.has(profile.id) && players[profile.fullPlayerId]);
      const roles = Array.from(new Set(pool.map(profile => profile.role)));
      for (const role of roles) for (const profile of pool.filter(p => p.role === role).sort((a, b) => Math.max(b.batting, b.bowling) - Math.max(a.batting, a.bowling)).slice(0, 3)) {
        const full = profile.fullPlayerId ? players[profile.fullPlayerId] : undefined;
        if (!full || getLastInternationalSelection(full, after, date ?? after.reconciledOn ?? "9999-12-31").label !== "Nearly selected") continue;
        events.push({ id: `international-near:${after.season}:${countryId}:${seriesId}:${profile.id}`, date, season: after.season, category: "international", title: `${profile.name} close to ${countryId} selection`, detail: "Player-profile selection estimate: among the nearest available candidates outside the squad; this is not a recorded selector decision." });
      }
    }
  }
  return events;
}

export function describeStaffEmployment(event: StaffEmploymentEvent, staff: CareerStaffState, teams: Record<string, Team>): DeveloperActivity {
  const person = staff.contracts[event.staffId]?.fullName ?? event.staffId;
  const employer = event.teamId ? (teams[event.teamId]?.name ?? event.teamId)
    : event.nationalTeamId ? `${INTERNATIONAL_TEAMS.find(nation => nation.id === event.nationalTeamId)?.name ?? event.nationalTeamId} national team` : null;
  const roles = event.roles.map(role => role.replace(/_/g, " "));
  const roleText = roles.length ? roles.length === 1 ? roles[0] : `${roles.slice(0, -1).join(", ")} and ${roles.at(-1)}` : "staff member";
  const workplace = employer ?? "an employer that was not recorded";
  let title: string;
  let detail: string;
  if (event.reason === "retired") {
    title = `${person} retired from coaching`;
    detail = employer ? `${person} retired from their role as ${roleText} with ${employer}.` : `${person} retired from coaching. The event did not record their employer.`;
  } else if (event.kind === "appointed") {
    title = `${person} appointed${employer ? ` by ${employer}` : ""}`;
    detail = `${person} joined ${workplace} as ${roleText}.`;
  } else if (event.kind === "contract_renewed") {
    title = `${person} renewed their contract${employer ? ` with ${employer}` : ""}`;
    detail = `${person} renewed their contract as ${roleText} with ${workplace}.`;
  } else if (event.kind === "contract_expired" || event.reason === "contract_expired") {
    title = `${person}'s contract expired`;
    detail = `${person}'s contract as ${roleText} with ${workplace} expired.`;
  } else if (event.kind === "role_changed") {
    title = `${person} changed roles${employer ? ` at ${employer}` : ""}`;
    detail = `${person} is now ${roleText} with ${workplace}.${event.previousRoles?.length ? ` Their previous role was ${event.previousRoles.map(role => role.replace(/_/g, " ")).join(" and ")}.` : ""}`;
  } else {
    title = `${person} left${employer ? ` ${employer}` : " their position"}`;
    const reason = event.reason === "staff_resigned" ? "They resigned from the position." : event.reason === "club_sacked" ? "They were dismissed by the employer." : event.reason === "mutual_termination" ? "Their contract was ended by mutual agreement." : event.reason === "national_ineligible" ? "They were ineligible for the national team's coaching staff." : "The event did not record a reason for their departure.";
    detail = `${person} left their position as ${roleText} with ${workplace}. ${reason}`;
  }
  return { id: `staff-employment:${event.id}`, date: event.effectiveOn, season: event.season, category: "staff", title, detail };
}

export function staffReviewActivities(staff: CareerStaffState, teams: Record<string, Team>, archives: Array<{ season: number; standings: unknown[] }>): DeveloperActivity[] {
  return (staff.performanceReviews ?? []).flatMap(review => {
    const departures = [
      ...(review.headCoachDismissed && review.headCoachStaffId ? [review.headCoachStaffId] : []),
      ...review.assistantDismissals, ...review.specialistDismissals,
    ];
    return departures.flatMap(staffId => {
      const employment = staff.employmentHistory.find(event => event.staffId === staffId && event.teamId === review.teamId && event.season === review.season && event.reason === "club_sacked");
      if (!employment) return [];
      const standing = archives.find(archive => archive.season === review.season)?.standings.find(row => (row as { teamId?: string })?.teamId === review.teamId) as { won?: number } | undefined;
      const name = staff.contracts[staffId]?.fullName ?? staffId;
      const place = (n: number) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? "th" : ({ 1: "st", 2: "nd", 3: "rd" } as Record<number, string>)[n % 10] ?? "th"}`;
      const club = teams[review.teamId]?.name ?? review.teamId;
      const assistant = review.assistantDismissals.includes(staffId);
      const roles = employment.roles.map(role => role.replace(/_/g, " "));
      const roleText = roles.length > 1 ? `${roles.slice(0, -1).join(", ")} and ${roles.at(-1)}` : roles[0];
      const position = roleText ? ` as ${roleText}` : "";
      const prefix = assistant ? `${name} was dismissed${position} as part of the staff changes after the head coach left.` : `${name} was dismissed${position} following ${club}'s season review.`;
      return [{ id: `staff-dismissal:${employment.id}`, date: employment.effectiveOn, season: review.season, category: "staff" as const,
        title: `${name} dismissed by ${teams[review.teamId]?.name ?? review.teamId}`,
        detail: `${prefix} ${club} finished ${place(review.finalPosition)}${standing?.won !== undefined ? ` with ${standing.won} ${standing.won === 1 ? "win" : "wins"}` : ""}; their expected finish was ${place(review.expectedPosition)}.` }];
    });
  });
}

interface ActivitySnapshot {
  currentSeason: number; currentDate: string; userTeamId: string; players: Record<string, Player>; teams: Record<string, Team>;
  careerStaff: CareerStaffState; careerRelationships: CareerRelationshipState;
  auction: AuctionState | null; activeInjuries: Record<string, PlayerInjury>; injuryHistory: PlayerInjury[];
  tradeRecords: TradeRecord[]; tradeOffers: TradeOffer[];
}

function tradeActivityCopy(record: TradeRecord, name: (id: string) => string, club: (id: string) => string) {
  const from = club(record.fromTeamId), to = club(record.toTeamId);
  const outgoing = `${record.outgoingPlayerIds.map(name).join(", ")} → ${to}`;
  const incoming = record.incomingPlayerIds.length
    ? `; ${record.incomingPlayerIds.map(name).join(", ")} → ${from}` : "";
  return {
    title: incoming ? `${from} traded with ${to}` : `${from} traded ${record.outgoingPlayerIds.map(name).join(", ")} to ${to}`,
    detail: `${outgoing}${incoming}.${record.explanation ? ` ${record.explanation}` : ""}`,
  };
}

export function recordedCareerActivities(state: ActivitySnapshot): DeveloperActivity[] {
  const events: DeveloperActivity[] = [];
  const { currentSeason: season, players, teams } = state;
  const name = (id: string) => players[id]?.name ?? id;
  const club = (id: string | null) => id ? teams[id]?.name ?? id : "Free agent";
  for (const record of state.tradeRecords) events.push({
    id: `trade:${record.id}`, date: record.date, season: record.season, category: "trade",
    ...tradeActivityCopy(record, name, club),
  });
  for (const sale of state.auction?.saleHistory ?? []) events.push({ id: `auction-sale:${state.auction!.season}:${sale.lot}:${sale.playerId}:${sale.teamId}:${sale.price}`, season: state.auction!.season, category: "auction", title: `${name(sale.playerId)} bought by ${club(sale.teamId)}`, detail: `Price ₹${(sale.price / 100).toFixed(2)} Cr · auction lot ${sale.lot}. Exact date was not recorded.` });
  for (const injury of [...Object.values(state.activeInjuries), ...state.injuryHistory]) {
    const worsening = injuryWorseningActivity(injury, state.injuryHistory, teams);
    if (worsening) events.push(worsening);
    else events.push({ id: `injury:${injury.id}`, date: injury.startedOn, season: injury.season, category: "injuries", title: `${injury.playerName}: ${injury.conditionName}`, detail: `${club(injury.teamId)} · ${injury.source === "match" ? "Match injury" : "Injury outside a match"} · estimated return ${injury.estimatedReturnEarliest} to ${injury.estimatedReturnLatest}.` });
  }
  for (const event of state.careerStaff.employmentHistory) {
    if (event.reason === "club_sacked") continue;
    events.push(describeStaffEmployment(event, state.careerStaff, teams));
  }
  for (const relationship of Object.values(state.careerRelationships.records)) if (relationship.source === "career") events.push({ id: `relationship-created:${relationship.id}`, season: relationship.createdSeason || season, category: "relationships", title: `${relationship.subject.name} and ${relationship.partner.name}: relationship formed`, detail: `${relationship.type.replace(/_/g, " ")} · ${relationship.reason}` });
  return events;
}

/** Describe observed state changes; do not invent decision reasons absent from the save. */
export function activityFromTransition(before: ActivitySnapshot, after: ActivitySnapshot): DeveloperActivity[] {
  const events: DeveloperActivity[] = [];
  const season = after.currentSeason, date = after.currentDate;
  const add = (id: string, category: DeveloperActivityCategory, title: string, detail: string, when = date, eventSeason = season) => events.push({ id, category, title, detail, date: when, season: eventSeason });
  const name = (id: string) => after.players[id]?.name ?? before.players[id]?.name ?? id;
  const team = (id: string | null) => id ? after.teams[id]?.name ?? before.teams[id]?.name ?? id : "Free agent";
  if (before.careerStaff !== after.careerStaff) {
    const old = new Set(before.careerStaff.employmentHistory.map(event => event.id));
    for (const event of after.careerStaff.employmentHistory) if (!old.has(event.id)) {
      const reviewedDismissal = event.reason === "club_sacked" && (after.careerStaff.performanceReviews ?? []).some(review => review.season === event.season && review.teamId === event.teamId && (review.headCoachStaffId === event.staffId && review.headCoachDismissed || review.assistantDismissals.includes(event.staffId) || review.specialistDismissals.includes(event.staffId)));
      if (reviewedDismissal) continue; // The performance review supplies the richer dismissal event.
      events.push(describeStaffEmployment(event, after.careerStaff, after.teams));
    }
    const oldReviews = new Set((before.careerStaff.performanceReviews ?? []).map(review => `${review.teamId}:${review.season}`));
    for (const review of after.careerStaff.performanceReviews ?? []) if (!oldReviews.has(`${review.teamId}:${review.season}`)) {
      for (const id of review.specialistSurvivors ?? []) add(`staff-survivor:${review.teamId}:${review.season}:${id}`, "staff", `${after.careerStaff.contracts[id]?.fullName ?? id} remained at ${team(review.teamId)}`, "The specialist stayed after the head coach left; the review did not record a more specific reason.", date, review.season);
    }
  }
  if (before.teams !== after.teams) {
    for (const [id, next] of Object.entries(after.teams)) {
      const previous = before.teams[id];
      if (!previous) continue;
      const review = next.captainReview;
      if (review && (review.season !== previous.captainReview?.season || review.captainId !== previous.captainReview?.captainId)) {
        add(`captain-review-state:${id}:${review.season}:${review.captainId}`, "captaincy", `${name(review.captainId)}: ${next.shortName} captaincy review`, `${review.reason} Pressure ${review.pressure}; ${review.poorSeasons} consecutive seasons below expectations.`, date, review.season);
      }
      if (id !== after.userTeamId && before.currentSeason !== season && previous.captainReview?.replace && previous.captainContinuityId === next.captainContinuityId && previous.captainContinuityId) {
        add(`captain-stayed:${id}:${before.currentSeason}`, "captaincy", `${name(previous.captainContinuityId)} remained ${next.shortName} captain`, "A replacement was considered; no suitable successor was appointed.", date, before.currentSeason);
      }
    }
  }
  if (before.tradeRecords !== after.tradeRecords) {
    const ids = new Set(before.tradeRecords.map(r => r.id));
    for (const r of after.tradeRecords) if (!ids.has(r.id)) {
      const { title, detail } = tradeActivityCopy(r, name, team);
      add(`trade:${r.id}`, "trade", title, detail, r.date, r.season);
    }
  }
  if (before.tradeOffers !== after.tradeOffers) {
    const old = new Map(before.tradeOffers.map(offer => [offer.id, offer.status]));
    for (const offer of after.tradeOffers) if (old.get(offer.id) !== offer.status && offer.status !== "accepted") add(`offer:${offer.id}:${offer.status}`, "trade", `Trade ${offer.status}: ${team(offer.proposerTeamId)} and ${team(offer.recipientTeamId)}`, offer.explanation || "The game did not record a specific reason.", offer.date, offer.season);
  }
  if (before.auction !== after.auction && before.auction && after.auction && before.auction.season === after.auction.season) {
    if (before.auction.saleHistory !== after.auction.saleHistory) {
      const oldSales = new Set(before.auction.saleHistory.map(s => `${s.lot}:${s.playerId}:${s.teamId}:${s.price}`));
      for (const sale of after.auction.saleHistory) if (!oldSales.has(`${sale.lot}:${sale.playerId}:${sale.teamId}:${sale.price}`)) add(`auction-sale:${season}:${sale.lot}:${sale.playerId}:${sale.teamId}:${sale.price}`, "auction", `${name(sale.playerId)} bought by ${team(sale.teamId)}`, `Price ₹${(sale.price / 100).toFixed(2)} Cr · auction lot ${sale.lot}.`, date, after.auction.season);
    }
    if (before.auction.unsoldPlayerIds !== after.auction.unsoldPlayerIds) {
      const oldUnsold = new Set(before.auction.unsoldPlayerIds);
      for (const id of after.auction.unsoldPlayerIds) if (!oldUnsold.has(id)) add(`auction-unsold:${season}:${id}:${after.auction.acceleratedPass ?? 0}`, "auction", `${name(id)} went unsold`, "No successful bid was recorded in this auction pass.", date, after.auction.season);
    }
    if (before.auction.phase === "retention" && after.auction.phase !== "retention") for (const t of Object.values(after.teams)) {
      const oldSquad = before.teams[t.id]?.squad ?? [];
      for (const id of oldSquad) add(`retention:${season}:${t.id}:${id}`, "auction", `${name(id)} ${t.retainedPlayers.includes(id) ? "retained by" : "released by"} ${team(t.id)}`, after.players[id]?.megaTradeRetentionSeason === season ? "Protected by a pre-mega trade commitment." : "The retention decision did not record a specific reason.", date, after.auction.season);
    }
  }
  if (before.activeInjuries !== after.activeInjuries || before.injuryHistory !== after.injuryHistory) {
    const oldIds = new Set([...Object.values(before.activeInjuries), ...before.injuryHistory].map(injury => injury.id));
    for (const injury of [...Object.values(after.activeInjuries), ...after.injuryHistory]) if (!oldIds.has(injury.id)) {
      const worsening = injuryWorseningActivity(injury, [...after.injuryHistory, ...Object.values(before.activeInjuries)], after.teams);
      if (worsening) events.push(worsening);
      else add(`injury:${injury.id}`, "injuries", `${injury.playerName}: ${injury.conditionName}`, `${team(injury.teamId)} · ${injury.source === "match" ? "Match injury" : "Injury outside a match"} · estimated return ${injury.estimatedReturnEarliest} to ${injury.estimatedReturnLatest}.`, injury.startedOn, injury.season);
    }
    const oldHistory = new Set(before.injuryHistory.map(injury => `${injury.id}:${injury.endedOn ?? ""}`));
    for (const injury of after.injuryHistory) if (injury.endedOn && injury.resolution === "recovered" && !oldHistory.has(`${injury.id}:${injury.endedOn}`)) add(`injury-return:${injury.id}:${injury.endedOn}`, "injuries", `${injury.playerName} recovered`, `${injury.conditionName} · ${injury.matchesMissed} matches missed.`, injury.endedOn, injury.season);
  }
  if (before.players !== after.players) for (const [id, player] of Object.entries(after.players)) {
    const prior = before.players[id];
    if (!prior || prior === player) continue;
    const bat = player.currentBatting - prior.currentBatting, bowl = player.currentBowling - prior.currentBowling, captain = (player.captaincy ?? 0) - (prior.captaincy ?? 0);
    if (Math.abs(bat) >= 3 || Math.abs(bowl) >= 3 || (prior.captaincy != null && player.captaincy != null && Math.abs(captain) >= 3)) add(`development:${date}:${id}:${player.currentBatting}:${player.currentBowling}:${player.captaincy}`, "development", `${player.name}: ratings changed`, `Bat ${prior.currentBatting} → ${player.currentBatting} · Bowl ${prior.currentBowling} → ${player.currentBowling}${prior.captaincy != null && player.captaincy != null ? ` · Captaincy ${prior.captaincy} → ${player.captaincy}` : ""}.`);
    if (player.role !== prior.role) add(`role:${date}:${id}:${player.role}`, "development", `${player.name} changed role`, `${prior.role} → ${player.role}.`);
  }
  if (before.careerRelationships !== after.careerRelationships) for (const [id, relation] of Object.entries(after.careerRelationships.records)) {
    if (relation.source !== "career") continue;
    const prior = before.careerRelationships.records[id];
    if (!prior) add(`relationship-created:${id}`, "relationships", `${relation.subject.name} and ${relation.partner.name}: relationship formed`, `${relation.type.replace(/_/g, " ")} · ${relation.reason}`, date, relation.createdSeason);
    else if (Math.floor(relation.rating / 5) > Math.floor(prior.rating / 5)) add(`relationship-growth:${id}:${Math.floor(relation.rating / 5)}`, "relationships", `${relation.subject.name} and ${relation.partner.name} grew closer`, `Rating ${prior.rating} → ${relation.rating} · ${relation.reason}`, date, relation.lastActiveSeason);
  }
  return events;
}
