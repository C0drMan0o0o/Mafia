import { createGame } from "./lobby";
import { applyAction } from "./reducer";
import type { GameAction, GameContext, GameResult, GameState, Role, Settings } from "./types";

export const T0 = 1_000_000;

export function ctx(now = T0, random: () => number = () => 0): GameContext {
  return { now, random };
}

export function unwrap(result: GameResult): GameState {
  if (!result.ok) throw new Error(`Expected ok, got ${result.error.code}: ${result.error.message}`);
  return result.state;
}

export function errorCode(result: GameResult): string | null {
  return result.ok ? null : result.error.code;
}

export function act(state: GameState, action: GameAction, now = T0): GameState {
  return unwrap(applyAction(state, action, ctx(now)));
}

/** A lobby with players p1..pN; p1 is host. */
export function lobbyWith(playerCount: number): GameState {
  let state = unwrap(createGame("ABCD", "p1", "Player 1"));
  for (let i = 2; i <= playerCount; i++) {
    state = act(state, { type: "join", playerId: `p${i}`, name: `Player ${i}` });
  }
  return state;
}

/**
 * A game at night round 1 with roles dealt exactly as given (p1 gets roles[0]...).
 * Bypasses the shuffle so tests can reason about specific players.
 */
export function nightWith(roles: Role[], settings: Partial<Settings> = {}): GameState {
  const lobby = lobbyWith(roles.length);
  const merged = { ...lobby.settings, ...settings };
  return {
    ...lobby,
    settings: merged,
    players: lobby.players.map((p, i) => ({ ...p, role: roles[i], alive: true })),
    phase: "night",
    phaseEndsAt: merged.timersEnabled ? T0 + merged.durations.night * 1000 : null,
    round: 1,
  };
}
