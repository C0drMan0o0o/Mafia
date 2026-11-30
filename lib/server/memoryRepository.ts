import type { RoomRepository, StoredRoom } from "./repository";

/**
 * In-memory repository with the same compare-and-set semantics as Redis.
 * Used by tests, and by `next dev` when MAFIA_STORAGE=memory. Never in production.
 */
export class MemoryRoomRepository implements RoomRepository {
  private readonly rooms = new Map<string, string>();

  async load(code: string): Promise<StoredRoom | null> {
    const raw = this.rooms.get(code);
    return raw ? (JSON.parse(raw) as StoredRoom) : null;
  }

  async create(room: StoredRoom): Promise<boolean> {
    if (this.rooms.has(room.state.code)) return false;
    this.rooms.set(room.state.code, JSON.stringify(room));
    return true;
  }

  /** Check and write happen synchronously, so this is atomic like the Redis script. */
  async save(room: StoredRoom, expectedVersion: number): Promise<boolean> {
    const raw = this.rooms.get(room.state.code);
    if (!raw || (JSON.parse(raw) as StoredRoom).version !== expectedVersion) return false;
    this.rooms.set(room.state.code, JSON.stringify(room));
    return true;
  }

  async delete(code: string): Promise<void> {
    this.rooms.delete(code);
  }
}
