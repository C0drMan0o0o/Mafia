import { describe, expect, it } from "vitest";
import { AppError } from "./errors";
import { hashToken } from "./identity";
import { MemoryRoomRepository } from "./memoryRepository";
import type { RoomRepository, StoredRoom } from "./repository";
import {
  createRoom,
  getView,
  joinRoom,
  leaveRoom,
  performAction,
  type ServiceDeps,
} from "./roomService";

function testDeps(repo: RoomRepository = new MemoryRoomRepository(), codes = ["ROOM"]): ServiceDeps {
  let ids = 0;
  let tokens = 0;
  let codeIndex = 0;
  return {
    repo,
    now: () => 1_000_000,
    random: () => 0.42,
    newCode: () => codes[Math.min(codeIndex++, codes.length - 1)],
    newPlayerId: () => `player-${++ids}`,
    newToken: () => `token-${++tokens}`,
  };
}

async function expectAppError(promise: Promise<unknown>, code: string) {
  await expect(promise).rejects.toSatisfy((e: unknown) => e instanceof AppError && e.code === code);
}

async function fullLobby(deps: ServiceDeps, size = 5) {
  const host = await createRoom(deps, "Host");
  const guests = [];
  for (let i = 2; i <= size; i++) guests.push(await joinRoom(deps, host.code, `Guest ${i}`));
  return { host, guests };
}

/** A repository whose saves fail `failures` times before reaching the real store. */
function flakyRepository(inner: RoomRepository, failures: number): RoomRepository {
  let failuresLeft = failures;
  return {
    load: (code) => inner.load(code),
    create: (room) => inner.create(room),
    delete: (code) => inner.delete(code),
    save: async (room: StoredRoom, expected: number) => {
      if (failuresLeft-- > 0) return false;
      return inner.save(room, expected);
    },
  };
}

describe("createRoom / joinRoom", () => {
  it("creates a room and returns the host's seat and view", async () => {
    const seat = await createRoom(testDeps(), "Vito");
    expect(seat.code).toBe("ROOM");
    expect(seat.view.me).toMatchObject({ name: "Vito", isHost: true });
  });

  it("stores only a hash of the token", async () => {
    const repo = new MemoryRoomRepository();
    const seat = await createRoom(testDeps(repo), "Vito");
    const stored = await repo.load(seat.code);
    expect(JSON.stringify(stored)).not.toContain(seat.token);
    expect(stored?.tokenHashes[seat.playerId]).toBe(hashToken(seat.token));
  });

  it("retries with a new code when one is taken", async () => {
    const repo = new MemoryRoomRepository();
    await createRoom(testDeps(repo, ["AAAA"]), "First");
    const second = await createRoom(testDeps(repo, ["AAAA", "BBBB"]), "Second");
    expect(second.code).toBe("BBBB");
  });

  it("reports room-not-found and name-taken", async () => {
    const deps = testDeps();
    await expectAppError(joinRoom(deps, "NOPE", "X"), "NOT_FOUND");
    const { host } = await fullLobby(deps);
    await expectAppError(joinRoom(deps, host.code, "guest 2"), "NAME_TAKEN");
  });

  it("gives a player who joins a game in progress a waiting seat that keeps working", async () => {
    const deps = testDeps();
    const { host } = await fullLobby(deps);
    await performAction(deps, host.code, host.token, (playerId) => ({ type: "start", playerId }));

    const late = await joinRoom(deps, host.code, "Late");
    expect(late.view.me.isWaiting).toBe(true);
    expect((await getView(deps, host.code, late.token)).me.id).toBe(late.playerId);
  });

  it("keeps a narrating host's seat once the cards are dealt without them", async () => {
    const deps = testDeps();
    const { host } = await fullLobby(deps);
    await performAction(deps, host.code, host.token, (playerId) => ({
      type: "updateSettings",
      playerId,
      patch: { hostIsNarrator: true },
    }));
    await performAction(deps, host.code, host.token, (playerId) => ({ type: "start", playerId }));

    const view = await getView(deps, host.code, host.token);
    expect(view.me).toMatchObject({ id: host.playerId, isHost: true, isNarrator: true });
    expect(Object.keys(view.knownRoles)).toHaveLength(4);
  });
});

describe("authentication", () => {
  it("rejects an unknown token", async () => {
    const deps = testDeps();
    const { code } = await createRoom(deps, "Vito");
    await expectAppError(getView(deps, code, "forged"), "UNAUTHORIZED");
  });

  it("restores the same seat from a stored token (reload / reconnect)", async () => {
    const deps = testDeps();
    const { host, guests } = await fullLobby(deps);
    const view = await getView(deps, host.code, guests[0].token);
    expect(view.me.id).toBe(guests[0].playerId);
  });

  it("only the host can start", async () => {
    const deps = testDeps();
    const { host, guests } = await fullLobby(deps);
    await expectAppError(
      performAction(deps, host.code, guests[0].token, (playerId) => ({ type: "start", playerId })),
      "NOT_HOST",
    );
  });

  it("a player who left can no longer act with their token", async () => {
    const deps = testDeps();
    const { host, guests } = await fullLobby(deps);
    await leaveRoom(deps, host.code, guests[0].token);
    await expectAppError(getView(deps, host.code, guests[0].token), "UNAUTHORIZED");
  });

  it("deletes the room when the last player leaves", async () => {
    const repo = new MemoryRoomRepository();
    const deps = testDeps(repo);
    const seat = await createRoom(deps, "Solo");
    await leaveRoom(deps, seat.code, seat.token);
    expect(await repo.load(seat.code)).toBeNull();
  });

  it("lets the table leave a finished game one by one, then deletes the room", async () => {
    const repo = new MemoryRoomRepository();
    const deps = testDeps(repo);
    const { host, guests } = await fullLobby(deps, 4);
    const lobby = (await repo.load(host.code))!;
    const over = { ...lobby.state, phase: "over" as const, winner: "village" as const };
    await repo.save({ ...lobby, version: lobby.version + 1, state: over }, lobby.version);

    await leaveRoom(deps, host.code, host.token);
    await expectAppError(getView(deps, host.code, host.token), "UNAUTHORIZED");
    expect((await getView(deps, host.code, guests[0].token)).me.isHost).toBe(true);

    for (const guest of guests) await leaveRoom(deps, host.code, guest.token);
    expect(await repo.load(host.code)).toBeNull();
  });
});

describe("polling", () => {
  const start = (playerId: string) => ({ type: "start", playerId }) as const;

  it("does not write to the room before a deadline", async () => {
    const repo = new MemoryRoomRepository();
    const deps = testDeps(repo);
    const { host } = await fullLobby(deps);
    await performAction(deps, host.code, host.token, start);
    const before = (await repo.load(host.code))?.version;
    await getView(deps, host.code, host.token);
    expect((await repo.load(host.code))?.version).toBe(before);
  });

  it("a poll after the deadline advances the phase and saves it once", async () => {
    const repo = new MemoryRoomRepository();
    let now = 1_000_000;
    const deps: ServiceDeps = { ...testDeps(repo), now: () => now };
    const { host, guests } = await fullLobby(deps);
    await performAction(deps, host.code, host.token, (playerId) => ({
      type: "updateSettings",
      playerId,
      patch: { timersEnabled: true },
    }));
    const revealing = await performAction(deps, host.code, host.token, start);
    const before = (await repo.load(host.code))!.version;

    now = revealing.phaseEndsAt! + 1;
    const view = await getView(deps, host.code, guests[0].token);
    expect(view.phase).toBe("night");
    expect((await repo.load(host.code))?.version).toBe(before + 1);

    await getView(deps, host.code, host.token);
    expect((await repo.load(host.code))?.version).toBe(before + 1);
  });

  it("sends the server's clock with every view", async () => {
    let now = 1_000_000;
    const deps: ServiceDeps = { ...testDeps(), now: () => now };
    const { host } = await fullLobby(deps);
    now = 1_234_567;
    expect((await getView(deps, host.code, host.token)).serverNow).toBe(1_234_567);
  });
});

describe("concurrency", () => {
  it("two players joining at the same moment both get seats", async () => {
    const deps = testDeps();
    const host = await createRoom(deps, "Host");
    const [a, b] = await Promise.all([
      joinRoom(deps, host.code, "Alice"),
      joinRoom(deps, host.code, "Bob"),
    ]);
    const view = await getView(deps, host.code, host.token);
    expect(view.players.map((p) => p.name).sort()).toEqual(["Alice", "Bob", "Host"]);
    expect(a.playerId).not.toBe(b.playerId);
  });

  it("retries after losing a compare-and-set race", async () => {
    const inner = new MemoryRoomRepository();
    const deps = testDeps(flakyRepository(inner, 2));
    const host = await createRoom(deps, "Host");
    const seat = await joinRoom(deps, host.code, "Alice");
    expect(seat.view.players).toHaveLength(2);
    expect((await inner.load(host.code))?.version).toBe(2);
  });

  it("gives up with CONFLICT if the room never stops changing", async () => {
    const deps = testDeps(flakyRepository(new MemoryRoomRepository(), Infinity));
    const host = await createRoom(deps, "Host");
    await expectAppError(joinRoom(deps, host.code, "Alice"), "CONFLICT");
  });
});
