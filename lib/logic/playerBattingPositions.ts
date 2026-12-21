import type { Player } from "../types";

type BattingPositionPlayer = Pick<Player,
  | "role"
  | "currentBatting"
  | "isOpener"
  | "onlyOpensOrBenched"
  | "hasBattedAt3"
  | "hasBattedAt4"
  | "hasBattedAt5"
  | "hasBattedAt6"
  | "hasBattedAt7"
  | "isFinisher"
>;

export const MIN_NON_BATTER_POSITION_RATING = 65;

export function getBattingRoleFit(
  player: Pick<Player, "isCoreBatter" | "isFinisher" | "hasBattedAt5">,
  position: number,
): number {
  if (position === 3 || position === 4) return player.isCoreBatter && !player.isFinisher ? 2 : 0;
  if (position === 5) return player.isFinisher ? Number(!!player.hasBattedAt5) : Number(!!player.isCoreBatter);
  if (position === 6 || position === 7) return player.isFinisher ? 2 : 0;
  return 0;
}

export function correctWillJacksOpeningRole<T extends Player>(player: T): T {
  if (player.id !== "will-jacks" || (!player.isOpener && !player.onlyOpensOrBenched)) return player;
  return { ...player, isOpener: false, onlyOpensOrBenched: false };
}

export function correctNarineBattingPosition<T extends Player>(player: T): T {
  return player.id === "sunil-narine" && player.hasBattedAt3 ? { ...player, hasBattedAt3: false } : player;
}

export function correctNumberSevenBattingPosition<T extends Player>(player: T): T {
  return (player.id === "naman-dhir" || player.id === "mitchell-santner")
    && !player.hasBattedAt7 && canReceiveBattingPositions(player)
    ? { ...player, hasBattedAt7: true }
    : player;
}

export function canReceiveBattingPositions(
  player: Pick<Player, "role" | "currentBatting">,
): boolean {
  return player.role === "Batsman"
    || player.role === "WK-Batsman"
    || player.currentBatting >= MIN_NON_BATTER_POSITION_RATING;
}

export function enforceBattingPositionEligibility<T extends Player>(player: T): T {
  if (canReceiveBattingPositions(player)) return player;
  return {
    ...player,
    isOpener: false,
    onlyOpensOrBenched: false,
    isFinisher: false,
    isCoreBatter: false,
    hasBattedAt3: false,
    hasBattedAt4: false,
    hasBattedAt5: false,
    hasBattedAt6: false,
    hasBattedAt7: false,
  };
}

export function getTopSevenBattingPositions(player: BattingPositionPlayer): number[] {
  if (!canReceiveBattingPositions(player)) return [];
  const positions = new Set<number>();
  if (player.isOpener || player.onlyOpensOrBenched) {
    positions.add(1);
    positions.add(2);
  }
  if (player.hasBattedAt3) positions.add(3);
  if (player.hasBattedAt4) positions.add(4);
  if (player.hasBattedAt5) positions.add(5);
  if (player.hasBattedAt6 || player.isFinisher) positions.add(6);
  if (player.hasBattedAt7 || player.isFinisher) positions.add(7);
  return Array.from(positions).sort((left, right) => left - right);
}

export function formatTopSevenBattingPositions(player: BattingPositionPlayer): string {
  const positions = getTopSevenBattingPositions(player);
  if (positions.length === 0) return player.currentBatting > 55 ? "Lower order batter" : "Tailender";

  const labels: string[] = [];
  if (positions.includes(1) || positions.includes(2)) labels.push("Opener");
  labels.push(
    ...positions
      .filter((position) => position >= 3)
      .map((position) => `#${position}`),
  );
  return labels.join(", ");
}
