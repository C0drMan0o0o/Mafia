import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryRoomRepository } from "./memoryRepository";
import { RedisRoomRepository } from "./redisRepository";
import { getRoomRepository } from "./storage";

/** getRoomRepository caches its choice on globalThis, so each test starts fresh. */
function clearCachedRepository() {
  delete (globalThis as { __mafiaRepository?: unknown }).__mafiaRepository;
}

describe("getRoomRepository", () => {
  beforeEach(clearCachedRepository);
  afterEach(() => {
    vi.unstubAllEnvs();
    clearCachedRepository();
  });

  it("uses the in-memory store when memory mode is on", () => {
    vi.stubEnv("MAFIA_STORAGE", "memory");
    expect(getRoomRepository()).toBeInstanceOf(MemoryRoomRepository);
  });

  it("uses Redis otherwise", () => {
    vi.stubEnv("MAFIA_STORAGE", "");
    vi.stubEnv("UPSTASH_REDIS_REST_URL", "https://db.upstash.io");
    vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", "secret");
    expect(getRoomRepository()).toBeInstanceOf(RedisRoomRepository);
  });

  it("fails fast when Redis is needed but not configured", () => {
    vi.stubEnv("MAFIA_STORAGE", "");
    vi.stubEnv("UPSTASH_REDIS_REST_URL", "");
    vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", "");
    expect(() => getRoomRepository()).toThrow(/Missing or invalid Upstash configuration/);
  });

  it("reuses the same repository across calls", () => {
    vi.stubEnv("MAFIA_STORAGE", "memory");
    expect(getRoomRepository()).toBe(getRoomRepository());
  });
});
