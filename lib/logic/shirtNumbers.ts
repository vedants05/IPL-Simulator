import type { Player } from "@/lib/types";
import verifiedShirtNumbers from "../../scripts/shirtNumbers.json";

type Member = Pick<Player, "id" | "age" | "currentTeamId" | "preferredShirtNumber"> & {
  name?: string;
  secondaryShirtNumber?: number;
  currentBatting?: number;
  currentBowling?: number;
  iplStats?: Pick<Player["iplStats"], "matches">;
};
type Roster = Record<string, Member>;

const normalizeName = (name: string) => name.toLowerCase().replace(/[^a-z0-9]/g, "");
const verifiedByName = new Map<string, number | undefined>();
for (const { name, number } of verifiedShirtNumbers) {
  const key = normalizeName(name);
  verifiedByName.set(key, verifiedByName.has(key) ? undefined : number);
}

export function preferredShirtNumberFor(player: Member) {
  const n = player.preferredShirtNumber;
  if (n != null && Number.isInteger(n) && n >= 0 && n <= 99) return n;
  return player.name ? verifiedByName.get(normalizeName(player.name)) : undefined;
}

function spare(player: Member, taken: Set<number>) {
  let start = 0;
  for (const ch of player.id) start = (start * 31 + ch.charCodeAt(0)) % 99;
  for (let i = 0; i < 99; i++) {
    const n = 1 + (start + i) % 99;
    if (!taken.has(n)) return n;
  }
  return 0;
}

function assignSquad(squad: Member[], numbers: Map<string, number>) {
  squad.sort((a, b) =>
    (b.iplStats?.matches ?? 0) - (a.iplStats?.matches ?? 0) ||
    b.age - a.age || a.id.localeCompare(b.id)
  );
  const taken = new Set<number>();
  const primaryHolders = new Map<number, Member>();
  const waiting: Member[] = [];
  for (const player of squad) {
    const n = preferredShirtNumberFor(player);
    if (n === undefined || taken.has(n)) {
      waiting.push(player);
    } else {
      taken.add(n);
      primaryHolders.set(n, player);
      numbers.set(player.id, n);
    }
  }
  const eligible = (player: Member) =>
    Math.max(player.currentBatting ?? Infinity, player.currentBowling ?? Infinity) <= 84;
  const availableAlternate = (player: Member) => {
    const number = player.secondaryShirtNumber;
    return number !== undefined && Number.isInteger(number) && number >= 0 && number <= 99 && !taken.has(number)
      ? number : undefined;
  };
  // Resolve verified alternates after reserving primaries and before handing out spares.
  for (const player of waiting) {
    const primary = preferredShirtNumberFor(player);
    if (primary === undefined) continue;
    const holder = primaryHolders.get(primary);
    if (!holder || !eligible(holder) || !eligible(player)) continue;
    const alternate = availableAlternate(player);
    if (alternate !== undefined) {
      taken.add(alternate);
      numbers.set(player.id, alternate);
      continue;
    }
    const holderAlternate = availableAlternate(holder);
    if (holderAlternate === undefined) continue;
    taken.add(holderAlternate);
    numbers.set(holder.id, holderAlternate);
    numbers.set(player.id, primary);
    primaryHolders.set(primary, player);
  }
  for (const player of waiting) {
    if (numbers.has(player.id)) continue;
    const n = spare(player, taken);
    taken.add(n);
    numbers.set(player.id, n);
  }
}

// Share assignments across photos and profiles for the same immutable store snapshot.
const cache = new WeakMap<Roster, Map<string, number>>();

export function shirtNumberFor(player: Member, players: Roster): number {
  if (!player.currentTeamId) return preferredShirtNumberFor(player) ?? spare(player, new Set());
  let numbers = cache.get(players);
  if (!numbers) {
    numbers = new Map();
    const squads = new Map<string, Member[]>();
    for (const member of Object.values(players)) {
      if (!member.currentTeamId) continue;
      const squad = squads.get(member.currentTeamId) ?? [];
      squad.push(member);
      squads.set(member.currentTeamId, squad);
    }
    for (const squad of Array.from(squads.values())) assignSquad(squad, numbers);
    cache.set(players, numbers);
  }
  const assigned = numbers.get(player.id);
  if (assigned !== undefined && players[player.id]?.currentTeamId === player.currentTeamId) return assigned;

  // Preview players can exist outside the saved roster.
  const preview = new Map<string, number>();
  assignSquad([...Object.values(players).filter(p =>
    p.currentTeamId === player.currentTeamId && p.id !== player.id
  ), player], preview);
  return preview.get(player.id)!;
}

export function shirtNumberLabel(player: Member, players: Roster) {
  const number = shirtNumberFor(player, players);
  if (preferredShirtNumberFor(player) === number) return String(number);
  if (player.secondaryShirtNumber === number) return `${number} (alternate)`;
  return `${number} (assigned)`;
}
