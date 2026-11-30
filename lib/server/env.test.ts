import { describe, expect, it } from "vitest";
import { isMemoryStorageEnabled, readRedisEnv } from "./env";

describe("readRedisEnv", () => {
  it("returns the Upstash credentials when both are set", () => {
    const env = { UPSTASH_REDIS_REST_URL: "https://db.upstash.io", UPSTASH_REDIS_REST_TOKEN: "secret" };
    expect(readRedisEnv(env)).toEqual(env);
  });

  it("fails fast with a readable message when they are missing", () => {
    expect(() => readRedisEnv({})).toThrow(/Missing or invalid Upstash configuration/);
  });
});

describe("isMemoryStorageEnabled", () => {
  it("is opt-in for development", () => {
    expect(isMemoryStorageEnabled({ MAFIA_STORAGE: "memory", NODE_ENV: "development" })).toBe(true);
    expect(isMemoryStorageEnabled({ NODE_ENV: "development" })).toBe(false);
  });

  it("is never enabled in production", () => {
    expect(isMemoryStorageEnabled({ MAFIA_STORAGE: "memory", NODE_ENV: "production" })).toBe(false);
  });
});
