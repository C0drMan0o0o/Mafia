import { Redis } from "@upstash/redis";
import { readRedisEnv, isMemoryStorageEnabled } from "./env";
import { MemoryRoomRepository } from "./memoryRepository";
import { RedisRoomRepository } from "./redisRepository";
import type { RoomRepository } from "./repository";

/**
 * Only the *client connection* is cached per server instance; game state always
 * lives in Redis. The dev-only memory store hangs off globalThis so it survives
 * hot reloads.
 */
const globalCache = globalThis as typeof globalThis & {
  __mafiaRepository?: RoomRepository;
};

export function getRoomRepository(): RoomRepository {
  if (!globalCache.__mafiaRepository) {
    globalCache.__mafiaRepository = isMemoryStorageEnabled()
      ? new MemoryRoomRepository()
      : createRedisRepository();
  }
  return globalCache.__mafiaRepository;
}

function createRedisRepository(): RoomRepository {
  const env = readRedisEnv();
  const redis = new Redis({
    url: env.UPSTASH_REDIS_REST_URL,
    token: env.UPSTASH_REDIS_REST_TOKEN,
    automaticDeserialization: false,
  });
  return new RedisRoomRepository(redis);
}
