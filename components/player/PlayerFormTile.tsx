"use client";

import type { Player } from "@/lib/types";
import { useState } from "react";
import ExpandableProfileTile from "./ExpandableProfileTile";

export interface FormMatch {
  id: string;
  matchNumber?: number;
  opponent: string;
  runs?: number;
  balls?: number;
  didNotBat: boolean;
  notOut: boolean;
  wickets?: number;
  conceded?: number;
  bowled: boolean;
}

const EXPANDED_MATCHES_PER_ROW = 8;

export default function PlayerFormTile({ matches, role, expandable = true }: { matches: FormMatch[]; role: Player["role"]; expandable?: boolean }) {
  const [battingVisible, setBattingVisible] = useState(true);
  const [bowlingVisible, setBowlingVisible] = useState(true);
  const renderChart = (expanded: boolean) => {
    const displayForm = expanded ? matches : matches.slice(0, 5);
    const formRunScale = Math.max(1, ...displayForm.map((match) => match.runs ?? 0));
    const formWicketScale = Math.max(1, ...displayForm.map((match) => match.wickets ?? 0));
    const hasBattingForm = displayForm.some((match) => match.runs != null || match.didNotBat);
    const hasBowlingForm = displayForm.some((match) => match.bowled);
    const showBattingForm = hasBattingForm && (expanded ? battingVisible : role === "Batsman" || role === "WK-Batsman" || role === "All-Rounder");
    const showBowlingForm = hasBowlingForm && (expanded ? bowlingVisible : role === "Pace Bowler" || role === "Spin Bowler" || role === "All-Rounder");
    const formDisplayMatches = [...displayForm].reverse();
    const connectBattingForm = role === "Batsman" || role === "WK-Batsman" || role === "All-Rounder";
    const connectBowlingForm = role === "Pace Bowler" || role === "Spin Bowler" || role === "All-Rounder";
    const matchesPerRow = expanded ? EXPANDED_MATCHES_PER_ROW : 5;
    const chartRows = Array.from({ length: Math.ceil(formDisplayMatches.length / matchesPerRow) }, (_, index) =>
      formDisplayMatches.slice(index * matchesPerRow, (index + 1) * matchesPerRow));

    return (
      <section data-expanded-height className="h-full min-w-0 overflow-hidden rounded border border-border bg-bg p-1.5" aria-label="Player form">
        <div className="flex items-center gap-3 border-b border-border px-1 pb-1 pr-5">
          <h4 className="font-space-mono text-[10px] font-bold uppercase text-text-primary">Form</h4>
          <div className="flex items-center gap-2 font-space-mono text-[7px] font-bold uppercase">
            {hasBattingForm && (expanded || showBattingForm) && (expanded
              ? <button type="button" aria-pressed={battingVisible} onClick={() => setBattingVisible((visible) => !visible)}
                  className={`flex items-center gap-1 rounded px-1 text-accent focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent ${battingVisible ? "" : "opacity-40"}`}>
                  <i className="h-2 w-2 rounded-sm bg-accent" /> Batting
                </button>
              : <span className="flex items-center gap-1 text-accent"><i className="h-2 w-2 rounded-sm bg-accent" /> Batting</span>)}
            {hasBowlingForm && (expanded || showBowlingForm) && (expanded
              ? <button type="button" aria-pressed={bowlingVisible} onClick={() => setBowlingVisible((visible) => !visible)}
                  className={`flex items-center gap-1 rounded px-1 text-sky-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent ${bowlingVisible ? "" : "opacity-40"}`}>
                  <i className="h-2 w-2 rounded-sm bg-sky-500" /> Bowling
                </button>
              : <span className="flex items-center gap-1 text-sky-500"><i className="h-2 w-2 rounded-sm bg-sky-500" /> Bowling</span>)}
          </div>
        </div>
        {chartRows.length > 0 ? chartRows.map((chartMatches) => {
          const columnCount = Math.max(5, expanded ? Math.min(matchesPerRow, displayForm.length) : chartMatches.length);
          const battingFormPoints = chartMatches.flatMap((match, index) =>
            showBattingForm && !match.didNotBat && match.runs != null && match.runs >= 0
              ? [{ x: 50 + index * 100 - (showBowlingForm && match.bowled ? 11 : 0), y: match.runs === 0 ? 62 : 62 - Math.max(6, Math.round(match.runs / formRunScale * 54)) }]
              : []);
          const bowlingFormPoints = chartMatches.flatMap((match, index) =>
            showBowlingForm && match.bowled
              ? [{ x: 50 + index * 100 + (showBattingForm && !match.didNotBat && match.runs != null && match.runs >= 0 ? 11 : 0), y: 62 - Math.max(6, Math.round((match.wickets ?? 0) / formWicketScale * 54)) }]
              : []);

          return (
          <div key={chartMatches[0].id} className={`relative mt-1 grid ${expanded ? "gap-0" : "gap-1"}`} style={{ gridTemplateColumns: `repeat(${columnCount}, minmax(0, 1fr))` }}>
            {chartMatches.map((match) => (
              <div key={match.id} className="min-w-0 rounded border border-border/70 bg-surface/70 px-1 py-1 text-center">
                <div className="flex min-h-5 items-center justify-center gap-1 whitespace-nowrap font-space-mono text-[8px] font-bold">
                  {showBattingForm && <span className="text-accent" title="Runs (balls)">{match.didNotBat ? "DNB" : match.runs != null ? <>{match.runs}{match.notOut && <sup className="relative -top-0.5 text-[7px]">*</sup>}({match.balls ?? 0})</> : "-"}</span>}
                  {showBowlingForm && <span className="text-sky-500" title="Wickets/runs conceded">{match.bowled ? `${match.wickets ?? 0}/${match.conceded ?? 0}` : "-"}</span>}
                </div>
                <div className={`flex h-[62px] items-end justify-center border-b border-border/70 ${expanded ? "" : "gap-1"}`}>
                  {showBattingForm && !match.didNotBat && match.runs != null && match.runs >= 0 && (
                    <div className={`shrink-0 rounded-t-sm bg-accent ${expanded ? "w-[22%]" : "w-4"}`} style={{ height: `${match.runs === 0 ? 0 : Math.max(6, Math.round(match.runs / formRunScale * 54))}px` }} title={`${match.runs}${match.notOut ? "*" : ""} runs (${match.balls ?? 0} balls)`} />
                  )}
                  {showBowlingForm && match.bowled && (
                    <div className={`shrink-0 rounded-t-sm bg-sky-500 ${expanded ? "w-[22%]" : "w-4"}`} style={{ height: `${Math.max(6, Math.round((match.wickets ?? 0) / formWicketScale * 54))}px` }} title={`${match.wickets ?? 0}/${match.conceded ?? 0} bowling`} />
                  )}
                </div>
                <div
                  className="flex min-h-5 items-center justify-center whitespace-nowrap text-center font-space-mono font-bold uppercase leading-tight text-text-secondary"
                  style={{ fontSize: `${Math.min(10, 150 / (`${match.matchNumber != null ? `M${match.matchNumber}` : "Match"} vs ${match.opponent}`).length)}px` }}
                >
                  {match.matchNumber != null ? `M${match.matchNumber}` : "Match"} vs {match.opponent}
                </div>
              </div>
            ))}
            <svg className="pointer-events-none absolute inset-x-0 top-[25px] z-10 h-[62px] w-full overflow-visible" viewBox={`0 0 ${columnCount * 100} 62`} preserveAspectRatio="none" aria-hidden="true">
              {connectBattingForm && battingFormPoints.length > 0 && <g stroke="var(--accent)" fill="var(--accent)">
                <polyline points={battingFormPoints.map(({ x, y }) => `${x},${y}`).join(" ")} fill="none" strokeWidth="1.8" strokeLinejoin="round" />
                {battingFormPoints.map(({ x, y }, index) => <circle key={index} cx={x} cy={y} r="3" stroke="var(--surface)" strokeWidth="1" />)}
              </g>}
              {connectBowlingForm && bowlingFormPoints.length > 0 && <g stroke="#0ea5e9" fill="#0ea5e9">
                <polyline points={bowlingFormPoints.map(({ x, y }) => `${x},${y}`).join(" ")} fill="none" strokeWidth="1.8" strokeLinejoin="round" />
                {bowlingFormPoints.map(({ x, y }, index) => <circle key={index} cx={x} cy={y} r="3" stroke="var(--surface)" strokeWidth="1" />)}
              </g>}
            </svg>
          </div>
          );
        }) : (
          <div className="px-2 py-3 text-center font-space-mono text-[9px] uppercase text-text-secondary">No appearances recorded this season</div>
        )}
      </section>
    );
  };
  if (!expandable) return renderChart(false);
  return <ExpandableProfileTile label="form" className="col-start-1 row-start-2 h-full min-w-0 self-start"
    expandedWidthMultiplier={Math.max(1, Math.min(matches.length, EXPANDED_MATCHES_PER_ROW) / 5)}
    fitExpandedHeight expansionScale={1.2}>
    {renderChart}
  </ExpandableProfileTile>;
}
