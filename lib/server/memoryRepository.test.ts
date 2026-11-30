import { describe, expect, it } from "vitest";
import { lobbyWith } from "@/lib/game/test-utils";
import { MemoryRoomRepository } from "./memoryRepository";
import type { StoredRoom } from "./repository";

function room(version = 1): StoredRoom {
  return { version, state: lobbyWith(4), tokenHashes: { p1: "hash-1" } };
}

describe("MemoryRoomRepository", () => {
  it("returns null for a room that does not exist", async () => {
    expect(await new MemoryRoomRepository().load("ZZZZ")).toBeNull();
  });

  it("creates a room and loads it back", async () => {
    const repo = new MemoryRoomRepository();
    expect(await repo.create(room())).toBe(true);
    expect(await repo.load("ABCD")).toEqual(room());
  });

  it("refuses to create a room whose code is taken", async () => {
    const repo = new MemoryRoomRepository();
    await repo.create(room());
    expect(await repo.create(room())).toBe(false);
  });

  it("saves when the expected version matches", async () => {
    const repo = new MemoryRoomRepository();
    await repo.create(room(1));
    expect(await repo.save(room(2), 1)).toBe(true);
    expect((await repo.load("ABCD"))?.version).toBe(2);
  });

  it("rejects a save from a stale version and keeps the stored room", async () => {
    const repo = new MemoryRoomRepository();
    await repo.create(room(1));
    await repo.save(room(2), 1);
    expect(await repo.save(room(3), 1)).toBe(false);
    expect((await repo.load("ABCD"))?.version).toBe(2);
  });

  it("rejects a save for a room that does not exist", async () => {
    expect(await new MemoryRoomRepository().save(room(2), 1)).toBe(false);
  });

  it("hands out copies, so callers cannot change the stored room", async () => {
    const repo = new MemoryRoomRepository();
    await repo.create(room());
    const loaded = await repo.load("ABCD");
    loaded!.tokenHashes.p1 = "tampered";
    expect((await repo.load("ABCD"))?.tokenHashes.p1).toBe("hash-1");
  });

  it("deletes a room", async () => {
    const repo = new MemoryRoomRepository();
    await repo.create(room());
    await repo.delete("ABCD");
    expect(await repo.load("ABCD")).toBeNull();
  });
});
