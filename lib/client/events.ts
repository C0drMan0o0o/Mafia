import type { GameEvent } from "@/lib/game/types";

export type Removal = Extract<GameEvent, { kind: "removed" }>;

/**
 * Players the host removed since the night or vote result before the latest
 * one. A removal that ends a phase is followed straight away by that phase's
 * result, so it stays up through the next phase too, or the table would never
 * see why someone is out.
 */
export function recentRemovals(events: GameEvent[]): Removal[] {
  const resultIndexes = events.flatMap((e, i) => (e.kind === "removed" ? [] : [i]));
  const since = resultIndexes.at(-2) ?? -1;
  return events.slice(since + 1).filter((e): e is Removal => e.kind === "removed");
}
