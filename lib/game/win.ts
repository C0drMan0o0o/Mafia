import { livingPlayers } from "./helpers";
import type { GameState, Team } from "./types";

/**
 * Village wins when every mafia member is dead.
 * Mafia win once living mafia are at least as many as living non-mafia.
 */
export function checkWinner(state: GameState): Team | null {
  const living = livingPlayers(state);
  const mafia = living.filter((p) => p.role === "mafia").length;
  const others = living.length - mafia;
  if (mafia === 0) return "village";
  if (mafia >= others) return "mafia";
  return null;
}
