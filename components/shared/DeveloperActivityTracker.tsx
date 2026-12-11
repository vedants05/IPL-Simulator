"use client";

import { useMemo, useState } from "react";
import { useGameStore } from "@/lib/store/gameStore";
import { describeStaffEmployment, groupInternationalRetirements, groupIplRetirements, groupRelationshipCreations, internationalRetirementActivities, mergeDeveloperActivity, recordedCareerActivities, staffReviewActivities, type DeveloperActivity, type DeveloperActivityCategory } from "@/lib/logic/developerActivity";
import { formatLongDisplayDate, formatDateKeysInText } from "@/lib/logic/displayDate";

const labels: Record<DeveloperActivityCategory, string> = { auction: "Auction & retentions", captaincy: "Captaincy", international: "International", staff: "Staff", trade: "Trades", development: "Player development", injuries: "Injuries", relationships: "Relationships", player: "Retirements", availability: "Availability" };

export default function DeveloperActivityTracker() {
  const saved = useGameStore(state => state.developerActivity);
  const staff = useGameStore(state => state.careerStaff);
  const teams = useGameStore(state => state.teams);
  const players = useGameStore(state => state.players);
  const archives = useGameStore(state => state.careerSeasonArchives);
  const retirements = useGameStore(state => state.careerRetirementHistory);
  const currentDate = useGameStore(state => state.currentDate);
  const currentSeason = useGameStore(state => state.currentSeason);
  const userTeamId = useGameStore(state => state.userTeamId);
  const auction = useGameStore(state => state.auction);
  const tradeRecords = useGameStore(state => state.tradeRecords);
  const tradeOffers = useGameStore(state => state.tradeOffers);
  const activeInjuries = useGameStore(state => state.activeInjuries);
  const injuryHistory = useGameStore(state => state.injuryHistory);
  const careerRelationships = useGameStore(state => state.careerRelationships);
  const [category, setCategory] = useState<DeveloperActivityCategory | "all">("all");
  const [query, setQuery] = useState("");
  const activities = useMemo(() => {
    const playerEvents: DeveloperActivity[] = retirements.map(record => ({ id: `ipl-retirement:${record.playerId}:${record.season}`, date: record.announcedOn, season: record.season, category: "player", title: `${record.name} retired from the IPL`, detail: `Age ${record.age} · ${record.reason.replace(/-/g, " ")} · rating ${record.rating}.` }));
    const recorded = recordedCareerActivities({ currentDate, currentSeason, userTeamId, auction, players, teams, tradeRecords, tradeOffers, activeInjuries, injuryHistory, careerRelationships, careerStaff: staff });
    const reviews = staffReviewActivities(staff, teams, archives);
    const staffUpdates = new Map([...staff.employmentHistory.map(event => describeStaffEmployment(event, staff, teams)), ...reviews].map(event => [event.id, event]));
    const all = mergeDeveloperActivity(saved, [...reviews, ...internationalRetirementActivities(players), ...playerEvents, ...recorded]);
    const worseningIds = new Set(all.filter(event => event.id.startsWith("injury-worsening:")).map(event => `injury:${event.id.slice("injury-worsening:".length)}`));
    return all.filter(event => !worseningIds.has(event.id) && (event.category !== "injuries" || event.id.startsWith("injury-worsening:") || (event.id.startsWith("injury:") && event.detail.includes("Injury worsened"))))
      .map(event => {
        const updated = staffUpdates.get(event.id);
        if (updated) return updated;
        if (event.category !== "staff") return event;
        if (event.id.startsWith("staff-dismissal:")) {
          const employment = staff.employmentHistory.find(item => `staff-dismissal:${item.id}` === event.id);
          if (employment?.roles.length && !event.detail.includes(" was dismissed as ")) {
            const roles = employment.roles.map(role => role.replace(/_/g, " "));
            const roleText = roles.length > 1 ? `${roles.slice(0, -1).join(", ")} and ${roles.at(-1)}` : roles[0];
            const person = staff.contracts[employment.staffId]?.fullName ?? employment.staffId;
            const review = /^Season review: finished (\d+)(?:, (\d+) wins?)?; expected position (\d+)\.$/.exec(event.detail);
            const ordinal = (n: number) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? "th" : ({ 1: "st", 2: "nd", 3: "rd" } as Record<number, string>)[n % 10] ?? "th"}`;
            const context = review ? `The team finished ${ordinal(Number(review[1]))}${review[2] ? ` with ${review[2]} ${review[2] === "1" ? "win" : "wins"}` : ""}, against an expected finish of ${ordinal(Number(review[3]))}.` : event.detail;
            return { ...event, detail: `${person} was dismissed as ${roleText}. ${context}` };
          }
        }
        const oldReview = /^Season review: finished (\d+)(?:, (\d+) wins?)?; expected position (\d+)\.$/.exec(event.detail);
        if (!oldReview) return event;
        const ordinal = (n: number) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? "th" : ({ 1: "st", 2: "nd", 3: "rd" } as Record<number, string>)[n % 10] ?? "th"}`;
        return { ...event, detail: `The dismissal followed a season review. The team finished ${ordinal(Number(oldReview[1]))}${oldReview[2] ? ` with ${oldReview[2]} ${oldReview[2] === "1" ? "win" : "wins"}` : ""}, against an expected finish of ${ordinal(Number(oldReview[3]))}.` };
      })
      .sort((a, b) => (b.date ?? `${b.season}-00-00`).localeCompare(a.date ?? `${a.season}-00-00`) || a.title.localeCompare(b.title));
  }, [saved, staff, teams, archives, players, retirements, currentDate, currentSeason, userTeamId, auction, tradeRecords, tradeOffers, activeInjuries, injuryHistory, careerRelationships]);
  const grouped = groupRelationshipCreations(groupIplRetirements(groupInternationalRetirements(activities), retirements), careerRelationships, players, staff, teams);
  const results = grouped.filter(event => (category === "all" || event.category === category) && `${event.title} ${event.detail} ${event.season}`.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()));
  return <div className="flex min-h-0 flex-1 flex-col gap-3">
    <div className="flex shrink-0 flex-wrap items-center gap-2">
      <input aria-label="Search activity" value={query} onChange={event => setQuery(event.target.value)} placeholder="Search people, clubs or seasons" className="min-w-48 flex-1 rounded border border-border bg-bg px-3 py-2 text-sm text-text-primary" />
      <span className="font-space-mono text-xs text-text-secondary">{results.length} events</span>
    </div>
    <div className="flex shrink-0 flex-wrap gap-1.5" aria-label="Activity sections">{([ ["all", "All"], ...Object.entries(labels) ] as Array<[DeveloperActivityCategory | "all", string]>).map(([key, label]) => <button key={key} type="button" aria-pressed={category === key} onClick={() => setCategory(key)} className={`rounded border px-2 py-1 font-space-mono text-[10px] font-bold ${category === key ? "border-accent bg-accent text-white" : "border-border bg-bg text-text-primary hover:border-accent"}`}>{label}</button>)}</div>
    <p className="shrink-0 text-xs text-text-secondary">Recorded outcomes and available reasons are shown. Some older activity predates the tracker.</p>
    <div className="min-h-0 flex-1 space-y-2 overflow-y-auto pr-1" aria-label="Activity history">
      {results.length ? results.map(event => <article key={event.id} className="rounded border border-border bg-bg p-3"><div className="flex flex-wrap items-center justify-between gap-2"><span className="font-space-mono text-[10px] font-bold uppercase text-accent">{labels[event.category]}</span><time className="font-space-mono text-[10px] text-text-secondary" dateTime={event.date}>{event.dateLabel ?? (event.date ? formatLongDisplayDate(new Date(`${event.date.slice(0, 10)}T00:00:00`)) : `${event.season} season`)}</time></div><h3 className="mt-1 text-sm font-bold text-text-primary">{formatDateKeysInText(event.title)}</h3><p className="mt-1 whitespace-pre-line text-xs leading-relaxed text-text-secondary">{formatDateKeysInText(event.detail)}</p></article>) : <p className="rounded border border-dashed border-border p-4 text-sm text-text-secondary">No matching activity recorded.</p>}
    </div>
  </div>;
}
