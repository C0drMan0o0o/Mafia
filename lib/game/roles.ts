import { villagerCount } from "./setup";
import type { Player, Role, RoleCounts } from "./types";

/** Fisher–Yates shuffle that returns a new array. */
export function shuffle<T>(items: readonly T[], random: () => number): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

export function buildRoleDeck(playerCount: number, counts: RoleCounts): Role[] {
  return [
    ...Array<Role>(counts.mafia).fill("mafia"),
    ...Array<Role>(counts.doctor).fill("doctor"),
    ...Array<Role>(counts.detective).fill("detective"),
    ...Array<Role>(villagerCount(playerCount, counts)).fill("villager"),
  ];
}

/** Deals a freshly shuffled deck; every player starts alive. */
export function assignRoles(
  players: readonly Player[],
  counts: RoleCounts,
  random: () => number,
): Player[] {
  const deck = shuffle(buildRoleDeck(players.length, counts), random);
  return players.map((player, i) => ({ ...player, role: deck[i], alive: true }));
}
