import type { GameErrorCode, GameEvent, GameResult, GameState, Player, PlayerId, Role } from "./types";

export function ok(state: GameState): GameResult {
  return { ok: true, state };
}

export function fail(code: GameErrorCode, message: string): GameResult {
  return { ok: false, error: { code, message } };
}

export function findPlayer(state: GameState, playerId: PlayerId): Player | undefined {
  return state.players.find((p) => p.id === playerId);
}

/** Everyone with a seat in the room: the game's players, the narrator, and anyone waiting for the next game. */
export function roomMembers(state: GameState): { id: PlayerId; name: string }[] {
  return [...state.players, ...(state.narrator ? [state.narrator] : []), ...state.waiting];
}

export function livingPlayers(state: GameState): Player[] {
  return state.players.filter((p) => p.alive);
}

export function livingWithRole(state: GameState, role: Role): Player[] {
  return state.players.filter((p) => p.alive && p.role === role);
}

export function eliminate(state: GameState, playerId: PlayerId): GameState {
  return {
    ...state,
    players: state.players.map((p) => (p.id === playerId ? { ...p, alive: false } : p)),
  };
}

/** Role shown in the public announcement, honouring the host's reveal setting. */
export function announcedRole(state: GameState, playerId: PlayerId): Role | null {
  if (!state.settings.revealRoleOnElimination) return null;
  return findPlayer(state, playerId)?.role ?? null;
}

/** The player an event put out of the game, if any. */
export function eliminatedBy(event: GameEvent): PlayerId | null {
  switch (event.kind) {
    case "nightResult":
      return event.killedId;
    case "voteResult":
      return event.eliminatedId;
    case "removed":
      return event.playerId;
  }
}
