import type { GameErrorCode, GameResult, GameState, Player, PlayerId, Role } from "./types";

export function ok(state: GameState): GameResult {
  return { ok: true, state };
}

export function fail(code: GameErrorCode, message: string): GameResult {
  return { ok: false, error: { code, message } };
}

export function findPlayer(state: GameState, playerId: PlayerId): Player | undefined {
  return state.players.find((p) => p.id === playerId);
}

export function livingPlayers(state: GameState): Player[] {
  return state.players.filter((p) => p.alive);
}

export function livingWithRole(state: GameState, role: Role): Player[] {
  return state.players.filter((p) => p.alive && p.role === role);
}
