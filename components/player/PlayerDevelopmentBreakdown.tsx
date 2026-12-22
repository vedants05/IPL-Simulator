import type { Player, PlayerDevelopmentResult } from "@/lib/types";

const factors = [
  ["Development and opportunities", "opportunityGrowth"],
  ["Match performance", "performanceGrowth"],
  ["Poor form and inactivity", "formAndInactivityLoss"],
  ["Age-related decline", "agingLoss"],
  ["Potential reassessment", "potentialGrowth"],
  ["Potential reductions", "potentialLoss"],
] as const satisfies ReadonlyArray<readonly [string, keyof PlayerDevelopmentResult]>;

function signed(value: number, precision = 0) {
  const rounded = Number(value.toFixed(precision));
  if (rounded === 0) return precision === 0 ? "0" : "—";
  return `${rounded > 0 ? "+" : "−"}${Math.abs(rounded).toFixed(precision)}`;
}

function progress(value: number) {
  const points = Math.abs(value);
  if (points === 0) return "0.00";
  const displayed = points < 0.01 ? "<0.01" : points >= 0.995 ? "<1.00" : points.toFixed(2);
  return `${displayed} toward ${value > 0 ? "+1" : "−1"}`;
}

export function PlayerDevelopmentBreakdown({ player }: { player: Player }) {
  const state = player.careerState;
  const latest = state?.latestDevelopment;
  const evidence = latest && state?.developmentEvidence?.find(row => row.season === latest.season);
  const skills = ["batting", "bowling"] as const;
  const ceilingNote = latest && skills.filter((skill) => latest[skill].atAbilityCeiling)
    .map((skill) => `${skill === "batting" ? "Batting" : "Bowling"} was at its potential ceiling.`).join(" ");
  const banks = state ? [
    [state.battingDevelopmentBank ?? 0, state.bowlingDevelopmentBank ?? 0],
    [state.potentialBattingBank ?? 0, state.potentialBowlingBank ?? 0],
  ] : undefined;

  return <section aria-label="Player development" className="mt-2 border-t border-border pt-2 font-space-mono text-[9px]">
    <h5 className="mb-1 font-bold uppercase text-accent">
      {latest ? `${latest.season} Development Review` : "Development Progress"}
    </h5>
    {banks ? <table data-expanded-width className="w-full border-collapse text-left tabular-nums">
      <thead>
        <tr className="border-b border-border">
          <th scope="col" className="pr-3 font-normal text-text-secondary">{latest ? "Season review" : "Accumulated progress"}</th>
          <th scope="col" className="px-2 text-center">Batting</th>
          <th scope="col" className="pl-2 text-center">Bowling</th>
        </tr>
      </thead>
      <tbody>
        {evidence && <tr className="border-b border-border/50" title="This season compared with expectations for the player's ability, role and match conditions. The final review also considers earlier seasons, age and availability.">
          <th scope="row" className="whitespace-nowrap py-0.5 pr-3 font-normal">Season vs expectations</th>
          {skills.map(skill => {
            const { score, confidence } = evidence[skill];
            const label = !confidence ? "No sample" : confidence < .45 ? "Limited" :
              score >= 1.05 ? "Above" : score <= .95 ? "Below" : "Met";
            return <td key={skill} className="whitespace-nowrap px-2 text-center font-bold">{label}</td>;
          })}
        </tr>}
        {latest && ([
          ["Current ability change", "abilityChange"],
          ["Potential ability change", "potentialChange"],
        ] as const).map(([label, key]) => <tr key={key} className="border-b border-border/50">
          <th scope="row" className="whitespace-nowrap py-0.5 pr-3 font-normal">{label}</th>
          {skills.map((skill) => <td key={skill} className="px-2 text-center font-bold">{signed(latest[skill][key])}</td>)}
        </tr>)}
        {banks.map((values, index) => <tr key={index} className="border-b border-border/50"
          title="The fraction carried into the next review. If an increase rounded up, the remaining balance can be negative.">
          <th scope="row" className="whitespace-nowrap py-0.5 pr-3 font-normal">{index === 0 ? "Current ability progress" : "Potential ability progress"}</th>
          {values.map((amount, skill) => <td key={skill} className="whitespace-nowrap px-2 text-center">{progress(amount)}</td>)}
        </tr>)}
        {latest && <>
          <tr><th colSpan={3} className="border-b border-border py-1 text-left uppercase text-text-secondary">Factors before rating limits</th></tr>
          {factors.map(([label, key]) => <tr key={key} className="border-b border-border/50">
            <th scope="row" className="whitespace-nowrap py-0.5 pr-3 font-normal">{label}</th>
            {skills.map((skill) => <td key={skill} className="px-2 text-center">{signed(latest[skill][key], 2)}</td>)}
          </tr>)}
        </>}
      </tbody>
    </table> : null}
    {ceilingNote && <p className="mt-1 text-text-secondary">{ceilingNote}</p>}
    {!latest && <p className="mt-1 text-text-secondary">Season factors will appear after the next development review.</p>}
  </section>;
}
