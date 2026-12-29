import { Redis } from "@upstash/redis";
import type { GameState, PlayerId } from "@/lib/game";
import { ROOM_TTL_SECONDS, type RoomRepository, type StoredRoom } from "./repository";

/**
 * Each room is a Redis hash `room:{CODE}` with two fields:
 *   version – incremented on every write
 *   data    – JSON of { state, tokenHashes }
 * Writes go through Lua scripts so the version check and the write are atomic.
 */

const LOAD = `return redis.call('HMGET', KEYS[1], 'version', 'data')`;

const CREATE = `
if redis.call('EXISTS', KEYS[1]) == 1 then return 0 end
redis.call('HSET', KEYS[1], 'version', ARGV[1], 'data', ARGV[2])
redis.call('EXPIRE', KEYS[1], ARGV[3])
return 1`;

const COMPARE_AND_SET = `
if redis.call('HGET', KEYS[1], 'version') ~= ARGV[1] then return 0 end
redis.call('HSET', KEYS[1], 'version', ARGV[2], 'data', ARGV[3])
redis.call('EXPIRE', KEYS[1], ARGV[4])
return 1`;

interface RoomPayload {
  state: GameState;
  tokenHashes: Record<PlayerId, string>;
}

const keyFor = (code: string) => `room:${code}`;

const serialize = (room: StoredRoom): string =>
  JSON.stringify({ state: room.state, tokenHashes: room.tokenHashes } satisfies RoomPayload);

export class RedisRoomRepository implements RoomRepository {
  constructor(private readonly redis: Redis) {}

  async load(code: string): Promise<StoredRoom | null> {
    const [version, data] = await this.redis.eval<[], [string | null, string | null]>(LOAD, [keyFor(code)], []);
    if (version === null || data === null) return null;
    const payload = JSON.parse(data) as RoomPayload;
    // Rooms saved before players could join mid-game, before hosts could
    // narrate, before the night log, or before players could leave a finished
    // game, lack those fields.
    const saved = payload.state;
    const state = {
      ...saved,
      waiting: saved.waiting ?? [],
      narrator: saved.narrator ?? null,
      nightLog: saved.nightLog ?? [],
      leftIds: saved.leftIds ?? [],
      settings: { ...saved.settings, hostIsNarrator: saved.settings.hostIsNarrator ?? false },
    };
    return { version: Number(version), ...payload, state };
  }

  async create(room: StoredRoom): Promise<boolean> {
    const result = await this.redis.eval(
      CREATE,
      [keyFor(room.state.code)],
      [String(room.version), serialize(room), String(ROOM_TTL_SECONDS)],
    );
    return Number(result) === 1;
  }

  async save(room: StoredRoom, expectedVersion: number): Promise<boolean> {
    const result = await this.redis.eval(
      COMPARE_AND_SET,
      [keyFor(room.state.code)],
      [String(expectedVersion), String(room.version), serialize(room), String(ROOM_TTL_SECONDS)],
    );
    return Number(result) === 1;
  }

  async delete(code: string): Promise<void> {
    await this.redis.del(keyFor(code));
  }
}
