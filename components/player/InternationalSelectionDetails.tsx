import { internationalSelectionCompetition, type SelectionPerformance } from "@/lib/logic/internationalCareerStatus";
import type { InternationalCareerState } from "@/lib/logic/international";
import type { Player } from "@/lib/types";

export default function InternationalSelectionDetails({ player, career, players, performance, date, onOpenPlayer }: {
  player: Player;
  career?: InternationalCareerState | null;
  players: Record<string, Player>;
  performance: Record<string, SelectionPerformance>;
  date: string;
  onOpenPlayer: (id: string) => void;
}) {
  const selection = internationalSelectionCompetition(player, career, players, performance, date);
  if ("message" in selection) return <p className="py-2 font-space-mono text-[10px] text-text-secondary">{selection.message}</p>;
  const shownAhead = selection.ahead.length > 5 ? selection.ahead.slice(0, 3) : selection.ahead;
  const additionalAhead = selection.ahead.length - shownAhead.length;
  const groups = selection.selected
    ? [{ label: "Squad competition", rows: selection.squad }, { label: "Closest challengers", rows: selection.challengers }]
    : [{ label: additionalAhead ? "Leading candidates ahead" : "Players ahead for the next opening", rows: shownAhead }, { label: "Most vulnerable squad place", rows: selection.vulnerable ? [selection.vulnerable] : [] }];
  return (
    <div className="shrink-0 pt-2">
      <div className="mb-2 flex flex-wrap gap-2 font-space-mono text-[10px]">
        {selection.rankings.map(route => <span key={route.label} className="rounded border border-border px-2 py-1">
          {route.label} <strong>#{route.rank}</strong>
        </span>)}
      </div>
      <p className="mb-1 font-space-mono text-[9px] font-bold uppercase text-text-secondary">{selection.role}</p>
      <p className="mb-2 font-space-mono text-[10px] text-text-primary">{selection.selected
        ? "Currently selected in the national squad."
        : `${selection.ahead.length} ${selection.ahead.length === 1 ? "player ahead" : "players ahead"} for the next squad opening in this role.`}</p>
      <div data-expanded-width className="grid min-w-[440px] grid-cols-2 gap-3">
        {groups.map((group) => <section key={group.label} className="min-w-0">
          <h5 className="mb-1 border-b border-border pb-1 font-space-mono text-[9px] font-bold uppercase text-text-secondary">{group.label}</h5>
          {group.rows.length ? group.rows.map((candidate) => <button key={candidate.id} type="button"
            disabled={!candidate.playerId || candidate.playerId === player.id}
            onClick={() => candidate.playerId && onOpenPlayer(candidate.playerId)}
            className="mb-1 block w-full rounded border border-border bg-surface px-2 py-1 text-left enabled:hover:border-accent">
            <span className="flex items-baseline justify-between gap-2 whitespace-nowrap font-space-mono text-[10px] text-text-primary">
              <span className="font-bold">{candidate.name}</span>
              <span className="text-[9px] text-text-secondary">{candidate.age}yo · {candidate.rating}</span>
            </span>
            <span className="block font-space-mono text-[9px] text-text-secondary">{candidate.detail}</span>
          </button>) : <p className="font-space-mono text-[9px] text-text-secondary">None currently</p>}
          {!selection.selected && group.rows === shownAhead && additionalAhead > 0 && <p className="mt-1 font-space-mono text-[9px] text-text-secondary">+{additionalAhead} others ahead</p>}
        </section>)}
      </div>
      <p className="mt-2 font-space-mono text-[9px] leading-snug text-text-secondary">Comparison uses current ability, recent output and form within this role. Squad balance and captaincy also affect selection.</p>
    </div>
  );
}
