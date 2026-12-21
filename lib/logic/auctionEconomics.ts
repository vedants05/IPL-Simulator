import type { Player } from "../types";

// Expected acquisition cost in lakhs. Retention and auction plans use the
// same replacement curve. It is a forecast, never a bidding limit.
export function replacementEstimate(p: Player, scale: number, relative?: number) {
  const skill = Math.max(p.currentBatting,p.currentBowling);
  const potential = Math.max(p.potentialBatting,p.potentialBowling);
  const growth = Math.max(0,potential-skill)/(1+Math.exp((p.age-24)/2));
  const scarcity = p.nationality==="Indian" ? 1.15 : 1;
  const rating=.6*skill+.4*(relative??skill);
  const cost=scale*scarcity*(45+2.5*Math.max(0,rating-70)**2+growth**2*.65);
  const previous=p.iplHistory?.at(-1);
  const prior=previous?.purseLakhs ? scale*13000*previous.price/previous.purseLakhs : cost;
  return Math.round(Math.max(p.basePrice,cost*(1+.12*Math.tanh(prior/cost-1))));
}
