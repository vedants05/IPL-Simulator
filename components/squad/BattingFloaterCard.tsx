"use client";

import { useEffect, useId, useState } from "react";
import { Info } from "lucide-react";
import { floaterRuleError, MAX_BATTING_FLOATERS, type FloaterRule } from "@/lib/logic/tacticalMatchPlan";
import type { Player } from "@/lib/types";
import { describeFloaterRule } from "@/lib/logic/floaterTactics";

const selectStyle = "h-[18px] w-full min-w-0 rounded border border-border bg-surface px-1.5 text-[11px] text-text-primary";
const labelStyle = "grid min-w-0 gap-px font-space-mono text-[9px] leading-none text-text-secondary";
const inlineLabelStyle = `${labelStyle} grid-cols-[auto_minmax(0,1fr)] items-center gap-x-1`;
const numbers = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, index) => from + index);

export default function BattingFloaterCard({ players, order, rules, chasing, onChange }: {
  players: readonly Player[];
  order: readonly string[];
  rules: readonly FloaterRule[];
  chasing: boolean;
  onChange: (rules: FloaterRule[]) => void;
}) {
  const [active, setActive] = useState(0);
  const [draft, setDraft] = useState<FloaterRule | null>(null);
  const [error, setError] = useState("");
  const [showDetails, setShowDetails] = useState(false);
  const detailsId = useId();
  useEffect(() => { setDraft(null); setError(""); }, [rules]);
  const rule = draft ?? rules[active] ?? null;
  const candidates = players.flatMap(player => {
    const slot = order.indexOf(player.id) + 1;
    return slot > 3 && (player.canFloat === true || rules.some(rule => rule.playerId === player.id)) ? [{ player, slot }] : [];
  }).sort((a, b) => Number(b.player.canFloat === true) - Number(a.player.canFloat === true) || a.slot - b.slot);
  const selected = candidates.find(({ player }) => player.id === rule?.playerId);
  const maxSlot = selected ? selected.slot - 1 : 3;
  const minSlot = rule?.trigger === "wickets" ? (rule.wickets ?? 3) + 2 : 3;
  const earliest = Math.max(minSlot, Math.min(rule?.earliestPosition ?? 4, maxSlot));
  const latest = Math.min(rule?.latestPosition ?? 6, maxSlot);
  const save = (candidate: FloaterRule) => {
    const slot = order.indexOf(candidate.playerId) + 1;
    const maxPosition = slot - 1;
    const wickets = Math.max(1, Math.min(candidate.wickets ?? 3, maxPosition - 2));
    const minimum = candidate.trigger === "wickets" ? wickets + 2 : 3;
    const earliestPosition = Math.min(maxPosition, Math.max(minimum, candidate.earliestPosition));
    const next = { ...candidate, ...(candidate.trigger === "wickets" ? { wickets } : {}), earliestPosition,
      latestPosition: Math.min(maxPosition, Math.max(earliestPosition, candidate.latestPosition)) };
    const problem = floaterRuleError(next, order, rules.filter((_, index) => index !== active));
    setError(problem ?? "");
    if (problem) { setDraft(next); return; }
    setDraft(null);
    onChange(active < rules.length ? rules.map((value, index) => index === active ? next : value) : [...rules, next]);
  };
  const update = (patch: Partial<FloaterRule>) => {
    if (rule && selected) save({ ...rule, ...patch });
  };
  const remove = () => {
    setDraft(null); setError("");
    onChange(rules.filter((_, index) => index !== active));
    setActive(Math.max(0, active - 1));
  };

  return (
    <section aria-label="Batting floater" className="relative flex w-full max-w-[270px] flex-col rounded-lg border border-border bg-surface px-2.5 py-1.5"
      style={{ backgroundImage: "linear-gradient(145deg, rgb(244 63 94 / 0.12), transparent 75%)", boxShadow: "inset 0 2px 0 rgb(251 113 133 / 0.7)" }}>
      <div className="mb-1 flex items-center justify-between gap-1">
        <h3 className="flex items-center gap-1 font-anton text-sm uppercase leading-tight" title="Up to three non-conflicting floaters. Moves up at the next eligible wicket."><span aria-hidden="true" className="h-1.5 w-1.5 shrink-0 rounded-full bg-rose-400" />Batting floaters</h3>
        <div className="flex items-center gap-0.5">
          {rule && selected && (
            <button type="button" aria-label="Floater details" aria-expanded={showDetails} aria-controls={detailsId}
              onClick={() => setShowDetails(open => !open)}
              onKeyDown={event => {
                if (event.key === "Escape") setShowDetails(false);
              }}
              className="flex h-4 w-4 items-center justify-center rounded-sm border border-border hover:border-accent">
              <Info size={12} aria-hidden="true" />
            </button>
          )}
          {rules.map((value, index) => <button key={value.playerId} type="button" aria-label={`Edit floater ${index + 1}`} aria-pressed={active === index}
            title={players.find(player => player.id === value.playerId)?.name}
            onClick={() => { setActive(index); setDraft(null); setError(""); }}
            className={`h-4 w-4 rounded-sm border text-[9px] ${active === index ? "border-accent bg-accent/15 text-text-primary" : "border-border text-text-secondary"}`}>{index + 1}</button>)}
          <button type="button" aria-label="Add floater" disabled={rules.length >= MAX_BATTING_FLOATERS || (active >= rules.length && rules.length > 0)}
            onClick={() => { setActive(rules.length); setDraft(null); setError(""); }} className="h-4 w-4 rounded-sm border border-border text-xs disabled:opacity-30">+</button>
          <button type="button" aria-label="Remove selected floater" disabled={!rule} onClick={remove} className="h-4 w-4 rounded-sm border border-border text-xs disabled:opacity-30">×</button>
        </div>
      </div>
      {error && <p role="alert" className="mb-1 text-[9px] leading-tight text-red-600 dark:text-red-400">{error} Draft not applied.</p>}
        {rule && selected && (rule.earliestPosition > maxSlot || rule.protectCollapse) && (
          <p className="text-[9px] leading-tight text-text-secondary">
            {rule.earliestPosition > maxSlot
              ? "This player has moved up. Set a new slot range to enable promotion."
              : "Early collapse protection applies."}
          </p>
        )}
      <div className="grid grid-cols-2 content-start gap-x-2 gap-y-0.5">
        <label className={`${inlineLabelStyle} col-span-2`}>
          Player
          <select className={selectStyle} value={rule?.playerId ?? ""} onChange={event => {
            const candidate = candidates.find(({ player }) => player.id === event.target.value);
            if (!candidate) return remove();
            save({
              playerId: candidate.player.id,
              earliestPosition: Math.min(4, candidate.slot - 1),
              latestPosition: Math.min(6, candidate.slot - 1),
              fromOver: 14, trigger: "over", requiredRate: 10,
            });
          }}>
            <option value="">No floater</option>
            {rule && !selected && <option value={rule.playerId}>Unavailable in this batting order</option>}
            {candidates.map(({ player, slot }) => <option key={player.id} value={player.id} disabled={player.canFloat !== true || rules.some((other, index) => index !== active && other.playerId === player.id)}>No. {slot} · {player.name}{player.canFloat ? " · Floater" : " · Inactive"}</option>)}
          </select>
        </label>
        {rule && selected && <>
          <label className={`${inlineLabelStyle} col-span-2`}>Purpose
            <select className={selectStyle} value={rule.kind ?? "custom"} onChange={event => {
              const kind = event.target.value;
              update(kind === "custom" ? { kind: undefined } : { kind: kind as "finisher" | "stabiliser", trigger: "over",
                fromOver: kind === "finisher" ? 14 : 4, untilOver: kind === "finisher" ? 20 : 13,
                protectCollapse: kind === "finisher" });
            }}><option value="custom">Custom promotion</option><option value="finisher">Finish aggressively</option><option value="stabiliser">Stabilise the innings</option></select>
          </label>
          <label className={`${inlineLabelStyle} col-span-2`}>
            Trigger
            <select disabled={Boolean(rule.kind)} className={selectStyle} value={rule.trigger} onChange={event => update({ trigger: event.target.value as FloaterRule["trigger"] })}>
              <option value="over">Any bowling</option>
              <option value="spin">Spin</option>
              <option value="pace">Pace</option>
              <option value="wickets">Wickets down</option>
              {(chasing || rule.trigger === "required-rate") && <option value="required-rate">Chase pressure</option>}
            </select>
          </label>
          <label className={labelStyle}>
            From over
            <select className={selectStyle} value={rule.fromOver} onChange={event => {
              const fromOver = Number(event.target.value);
              update({ fromOver, untilOver: Math.max(fromOver, rule.untilOver ?? 20) });
            }}>
              {numbers(1, 20).map(over => <option key={over} value={over}>{over}</option>)}
            </select>
          </label>
          <label className={labelStyle}>
            Through over
            <select className={selectStyle} value={rule.untilOver ?? 20} onChange={event => update({ untilOver: Number(event.target.value) })}>
              {numbers(rule.fromOver, 20).map(over => <option key={over} value={over}>{over}</option>)}
            </select>
          </label>
          <label className={labelStyle}>
            Earliest slot
            <select className={selectStyle} value={earliest} onChange={event => {
              const earliestPosition = Number(event.target.value);
              update({ earliestPosition, latestPosition: Math.max(earliestPosition, latest) });
            }}>
              {numbers(minSlot, maxSlot).map(slot => <option key={slot} value={slot}>No. {slot}</option>)}
            </select>
          </label>
          <label className={labelStyle}>
            Latest slot
            <select className={selectStyle} value={latest} onChange={event => update({ latestPosition: Number(event.target.value) })}>
              {numbers(earliest, maxSlot).map(slot => <option key={slot} value={slot}>No. {slot}</option>)}
            </select>
          </label>
          {rule.trigger === "wickets" && <label className={inlineLabelStyle}>
            Wickets down
            <select className={selectStyle} value={rule.wickets ?? 3} onChange={event => update({ wickets: Number(event.target.value) })}>
              {numbers(1, Math.max(1, maxSlot - 2)).map(wickets => <option key={wickets} value={wickets}>{wickets}+</option>)}
            </select>
          </label>}
          {rule.trigger === "required-rate" && <label className={inlineLabelStyle}>
            Required RPO
            <select className={selectStyle} value={rule.requiredRate} onChange={event => update({ requiredRate: Number(event.target.value) })}>
              {numbers(1, 30).map(rate => <option key={rate} value={rate}>{rate}+</option>)}
            </select>
          </label>}
        </>}
      </div>
      {rule && selected && (
        <p id={detailsId} hidden={!showDetails}
          className="absolute inset-x-0 bottom-full z-20 mb-1 rounded border border-border bg-surface p-2 text-xs leading-snug text-text-primary shadow-lg">
          {selected.player.canFloat !== true ? "Inactive: this player is no longer eligible to float." : describeFloaterRule(rule, selected.player.name)}
        </p>
      )}
    </section>
  );
}
