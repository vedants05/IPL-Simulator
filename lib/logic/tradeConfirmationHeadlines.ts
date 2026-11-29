import type { Player } from "../types";

interface HeadlineDeal {
  from: string;
  to: string;
  incoming: Player[];
  outgoing: Player[];
  arrivals: string;
  departures: string;
}

type Structure = (club: string, partner: string, focus: string) => string;
const structures: Structure[] = [
  (a, b, x) => `${a} and ${b} find common ground in ${x}`,
  (a, b, x) => `${a} get their deal as ${b} sign off on ${x}`,
  (a, b, x) => `Why ${a} and ${b} shook hands on ${x}`,
  (a, b, x) => `${a} look to their next XI after ${x} with ${b}`,
  (a, b, x) => `From the trade table to team selection, what ${x} means for ${a} and ${b}`,
  (a, b, x) => `${a} strike an agreement with ${b} over ${x}`,
  (a, b, x) => `${b} have a new selection puzzle after ${x} with ${a}`,
  (a, b, x) => `The teamsheets will tell the story of ${x} between ${a} and ${b}`,
  (a, b, x) => `${a} and ${b} make their next squad decisions a little more interesting with ${x}`,
  (a, b, x) => `How ${x} gives ${a} and ${b} different options`,
  (a, b, x) => `${b} take their side of ${x} as ${a} confirm the move`,
  (a, b, x) => `${a} go to market and come back with ${x} agreed with ${b}`,
  (a, b, x) => `One agreement, two new squad plans as ${a} and ${b} complete ${x}`,
  (a, b, x) => `${a} and ${b} put their squad plans into action with ${x}`,
  (a, b, x) => `Where do ${a} and ${b} go from here after ${x}?`,
  (a, b, x) => `Who gets the better fit after ${x} between ${a} and ${b}?`,
  (a, b, x) => `What will supporters make of ${x} between ${a} and ${b}?`,
  (a, b, x) => `${a} and ${b} redraw their selection plans after ${x}`,
];

type Lead = (deal: HeadlineDeal) => string;
const angles: { when: (deal: HeadlineDeal) => boolean; leads: Lead[] }[] = [
  { when: () => true, leads: [
    () => "an exchange of players", () => "a deal across the trade table",
    () => "a squad reshuffle", () => "a move agreed club to club",
    () => "a fresh piece of squad business", () => "a change of personnel on both sides",
  ] },
  { when: d => d.incoming.length === 1 && d.outgoing.length === 1, leads: [
    () => "a straight swap", () => "a one-for-one deal", () => "a direct exchange",
  ] },
  { when: d => d.incoming.length + d.outgoing.length > 2, leads: [
    () => "a package deal", d => `a ${d.incoming.length + d.outgoing.length}-player exchange`,
    () => "a deal that moves several squad pieces",
  ] },
  { when: d => d.incoming.length === 2 && d.incoming.every(p => p.nationality === "Indian" && p.age <= 24), leads: [
    () => "a move for a young Indian duo", () => "a deal for two young domestic players",
  ] },
  { when: d => d.incoming.some(p => Math.max(p.currentBatting, p.currentBowling) >= 90), leads: [
    () => "a marquee signing", () => "a trade for a leading IPL player",
  ] },
  { when: d => d.incoming.some(p => p.role === "WK-Batsman"), leads: [
    () => "a move that brings in another option behind the stumps",
  ] },
  { when: d => d.incoming.some(p => p.role === "Pace Bowler") && d.outgoing.some(p => p.role === "Spin Bowler"), leads: [
    () => "a switch from spin to seam", () => "a deal that trades spin for pace",
  ] },
  { when: d => d.incoming.some(p => p.role === "Spin Bowler") && d.outgoing.some(p => p.role === "Pace Bowler"), leads: [
    () => "a switch from seam to spin", () => "a deal that trades pace for spin",
  ] },
  { when: d => d.incoming.some(p => p.role === "All-Rounder"), leads: [
    () => "a move for more flexibility in the XI",
  ] },
  { when: d => d.incoming.every(p => p.age <= 24) && d.outgoing.every(p => p.age >= 32), leads: [
    () => "a deal that exchanges experience for youth", () => "a move towards a younger squad",
  ] },
  { when: () => true, leads: [
    d => `a deal for ${d.arrivals}`, d => `a trade that sends ${d.departures} to ${d.to}`,
    d => `an exchange involving ${d.arrivals} and ${d.departures}`,
  ] },
];

const deskEdits: Structure[] = [
  (a, b, x) => `${a} complete ${x} with ${b}`,
  (a, b, x) => `${b} sign off as ${a} wrap up ${x}`,
  (a, b, x) => `${a} get their trade done. What did ${b} get out of ${x}?`,
];

const followups = [
  "",
  " What changes on the teamsheet?",
  " Where do the newcomers fit?",
  " Who fills the gaps they leave?",
  " How might both sides use their arrivals?",
  " What does each club get out of it?",
  " Which gap gets filled first?",
  " What will the captains do with their new options?",
];

const allStructures = [...structures, ...deskEdits];
export const confirmationStructureCount = allStructures.reduce((count, render) =>
  count + (render("A", "B", "a deal").endsWith("?") ? 1 : followups.length), 0)
  * angles.reduce((count, angle) => count + angle.leads.length, 0);

export function confirmationHeadline(deal: HeadlineDeal, desk: number, hash: number, used: ReadonlySet<string> = new Set()): string {
  const { from, to, arrivals, departures } = deal;
  const direct = [
    `${from} and ${to} fill gaps with a squad swap`,
    deal.incoming.length === 1 ? `${from} get their man in exchange for ${departures}` : `${from} bring in ${deal.incoming.length} in exchange for ${departures}`,
    `${to} take ${departures} as ${from} land ${arrivals}`,
    `Two different squad needs bring ${from} and ${to} to the trade table`,
    `${from} have their answer. Now ${to} have a selection call to make`,
    `A change of dressing room for ${arrivals} as ${from} and ${to} agree terms`,
  ];
  if (deal.incoming.length === 2 && deal.incoming.every(p => p.nationality === "Indian" && p.age <= 24)) {
    direct.unshift(`${from} trade for young Indian duo`, `Two young Indian players head to ${from} in one deal`);
  }
  const matching = angles.filter(angle => angle.when(deal));
  const leads = matching.flatMap(angle => angle.leads.map(lead => lead(deal)));
  const selectedDesk = desk === 0 ? structures.slice(0, 6) : desk === 1 ? [...deskEdits, ...structures.slice(6, 12)] : structures.slice(12);
  const options = selectedDesk.flatMap(render => leads.flatMap(lead => followups.map(followup => {
    const headline = render(from, to, lead);
    return followup && !headline.endsWith("?") ? `${headline}.${followup}` : headline;
  })));
  if (hash % 3 === 0) {
    const shortHeadline = direct[Math.floor(hash / 3) % direct.length];
    if (!used.has(shortHeadline)) return shortHeadline;
  }
  if (hash % 5 < 3) {
    const plainOptions = selectedDesk.flatMap(render => leads.map(lead => render(from, to, lead)));
    const plainHeadline = plainOptions[Math.floor(hash / 5) % plainOptions.length];
    if (!used.has(plainHeadline)) return plainHeadline;
  }
  for (let index = 0; index < options.length; index++) {
    const title = options[(hash + index) % options.length];
    if (!used.has(title)) return title;
  }
  return `${from} welcome ${arrivals} in exchange for ${departures}`;
}
