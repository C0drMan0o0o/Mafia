import type { GameState, PlayerId } from "@/lib/game";

/** What is persisted per room. Token hashes stay server-side, outside the game state. */
export interface StoredRoom {
  version: number;
  state: GameState;
  tokenHashes: Record<PlayerId, string>;
}

/**
 * Storage seam. Business logic depends on this interface, so tests run against
 * an in-memory fake and production uses Redis.
 */
export interface RoomRepository {
  load(code: string): Promise<StoredRoom | null>;
  /** Returns false if a room with this code already exists. */
  create(room: StoredRoom): Promise<boolean>;
  /**
   * Compare-and-set: writes only if the stored version still equals
   * `expectedVersion`. Returns false on a concurrent modification.
   */
  save(room: StoredRoom, expectedVersion: number): Promise<boolean>;
  delete(code: string): Promise<void>;
}

/** Rooms expire after this long without a write. */
export const ROOM_TTL_SECONDS = 6 * 60 * 60;
