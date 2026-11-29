import type { GameErrorCode, GameResult, GameState, Player, PlayerId } from "./types";

export function ok(state: GameState): GameResult {
  return { ok: true, state };
}

export function fail(code: GameErrorCode, message: string): GameResult {
  return { ok: false, error: { code, message } };
}

export function findPlayer(state: GameState, playerId: PlayerId): Player | undefined {
  return state.players.find((p) => p.id === playerId);
}
