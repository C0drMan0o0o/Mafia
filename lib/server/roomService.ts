import {
  advanceIfExpired,
  applyAction,
  createGame,
  toPlayerView,
  type GameAction,
  type GameContext,
  type GameResult,
  type GameState,
  type PlayerId,
  type PlayerView,
} from "@/lib/game";
import { AppError, roomNotFound } from "./errors";
import {
  generatePlayerId,
  generateRoomCode,
  generateToken,
  hashToken,
  playerForToken,
  secureRandom,
} from "./identity";
import type { RoomRepository, StoredRoom } from "./repository";

export interface ServiceDeps {
  repo: RoomRepository;
  now: () => number;
  random: () => number;
  newCode: () => string;
  newPlayerId: () => PlayerId;
  newToken: () => string;
}

export function defaultDeps(repo: RoomRepository): ServiceDeps {
  return {
    repo,
    now: Date.now,
    random: secureRandom,
    newCode: generateRoomCode,
    newPlayerId: generatePlayerId,
    newToken: generateToken,
  };
}

export interface Seat {
  code: string;
  playerId: PlayerId;
  token: string;
  view: PlayerView;
}

const MAX_CODE_ATTEMPTS = 20;
const MAX_WRITE_ATTEMPTS = 8;

export async function createRoom(deps: ServiceDeps, name: string): Promise<Seat> {
  const playerId = deps.newPlayerId();
  const token = deps.newToken();
  for (let attempt = 0; attempt < MAX_CODE_ATTEMPTS; attempt++) {
    const code = deps.newCode();
    const state = unwrap(createGame(code, playerId, name));
    const room: StoredRoom = { version: 1, state, tokenHashes: { [playerId]: hashToken(token) } };
    if (await deps.repo.create(room)) {
      return { code, playerId, token, view: toPlayerView(state, playerId, deps.now()) };
    }
  }
  throw new AppError("INTERNAL", "Could not allocate a room code. Please try again.");
}

export async function joinRoom(deps: ServiceDeps, code: string, name: string): Promise<Seat> {
  const playerId = deps.newPlayerId();
  const token = deps.newToken();
  const { room } = await updateRoom(deps, code, (current) => {
    const state = unwrap(applyAction(current.state, { type: "join", playerId, name }, context(deps)));
    const tokenHashes = { ...current.tokenHashes, [playerId]: hashToken(token) };
    return { next: { ...current, state, tokenHashes }, playerId };
  });
  return { code, playerId, token, view: toPlayerView(room.state, playerId, deps.now()) };
}

/**
 * The shared pipeline for every authenticated action:
 * authenticate → load → apply (after advancing an expired phase) → save → per-player view.
 */
export async function performAction(
  deps: ServiceDeps,
  code: string,
  token: string,
  buildAction: (playerId: PlayerId) => GameAction,
): Promise<PlayerView> {
  const { room, playerId } = await updateRoom(deps, code, (current) => {
    const actorId = authenticate(current, token);
    const state = unwrap(applyAction(current.state, buildAction(actorId), context(deps)));
    return { next: { ...current, state }, playerId: actorId };
  });
  return toPlayerView(room.state, playerId, deps.now());
}

/** Leaving drops the player's token too, and deletes the room once it is empty. */
export async function leaveRoom(deps: ServiceDeps, code: string, token: string): Promise<void> {
  const { room } = await updateRoom(deps, code, (current) => {
    const playerId = authenticate(current, token);
    const state = unwrap(applyAction(current.state, { type: "leave", playerId }, context(deps)));
    const tokenHashes = Object.fromEntries(
      Object.entries(current.tokenHashes).filter(([id]) => id !== playerId),
    );
    return { next: { ...current, state, tokenHashes }, playerId };
  });
  if (room.state.players.length === 0) await deps.repo.delete(code);
}

/**
 * Polling endpoint: the same pipeline with no action. It is also what usually
 * moves a timed game on: the first poll after a deadline saves the next phase.
 * Otherwise it never writes.
 */
export async function getView(deps: ServiceDeps, code: string, token: string): Promise<PlayerView> {
  const { room, playerId } = await updateRoom(deps, code, (current) => {
    const viewerId = authenticate(current, token);
    const state = advanceIfExpired(current.state, deps.now());
    return { next: state === current.state ? current : { ...current, state }, playerId: viewerId };
  });
  return toPlayerView(room.state, playerId, deps.now());
}

interface RoomChange {
  next: StoredRoom;
  playerId: PlayerId;
}

/**
 * Optimistic concurrency: load, compute, compare-and-set on the version, and
 * retry from a fresh read if another request won the race. Returning the same
 * room object from `change` skips the write.
 */
async function updateRoom(
  deps: ServiceDeps,
  code: string,
  change: (room: StoredRoom) => RoomChange,
): Promise<{ room: StoredRoom; playerId: PlayerId }> {
  for (let attempt = 0; attempt < MAX_WRITE_ATTEMPTS; attempt++) {
    const current = await deps.repo.load(code);
    if (!current) throw roomNotFound();
    const { next, playerId } = change(current);
    if (next === current) return { room: current, playerId };
    const saved = { ...next, version: current.version + 1 };
    if (await deps.repo.save(saved, current.version)) return { room: saved, playerId };
  }
  throw new AppError("CONFLICT", "The room is busy. Please try again.");
}

/**
 * A player the host removed from the lobby keeps a token hash, so their next
 * request can say why their seat is gone. Leaving drops the hash instead.
 */
function authenticate(room: StoredRoom, token: string): PlayerId {
  const playerId = playerForToken(room.tokenHashes, token);
  if (!playerId) throw new AppError("UNAUTHORIZED", "Your seat in this room was not recognised. Join again.");
  const isSeated = [...room.state.players, ...room.state.waiting].some((p) => p.id === playerId);
  if (!isSeated) {
    throw new AppError("UNAUTHORIZED", "The host removed you from this room.");
  }
  return playerId;
}

function context(deps: ServiceDeps): GameContext {
  return { now: deps.now(), random: deps.random };
}

function unwrap(result: GameResult): GameState {
  if (!result.ok) throw new AppError(result.error.code, result.error.message);
  return result.state;
}
