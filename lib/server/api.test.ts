import { beforeAll, describe, expect, it, vi } from "vitest";
import type { PlayerView } from "@/lib/game";
import { POST as create } from "@/app/api/rooms/route";
import { GET as getState } from "@/app/api/rooms/[code]/route";
import { POST as join } from "@/app/api/rooms/[code]/join/route";
import { POST as leave } from "@/app/api/rooms/[code]/leave/route";
import { PATCH as settings } from "@/app/api/rooms/[code]/settings/route";
import { POST as start } from "@/app/api/rooms/[code]/start/route";
import { POST as ready } from "@/app/api/rooms/[code]/ready/route";
import { POST as act } from "@/app/api/rooms/[code]/act/route";
import { POST as readyToVote } from "@/app/api/rooms/[code]/ready-to-vote/route";
import { POST as endDiscussion } from "@/app/api/rooms/[code]/end-discussion/route";
import { POST as advance } from "@/app/api/rooms/[code]/advance/route";
import { POST as transferHost } from "@/app/api/rooms/[code]/transfer-host/route";
import { POST as removePlayer } from "@/app/api/rooms/[code]/remove/route";
import { POST as playAgain } from "@/app/api/rooms/[code]/play-again/route";
import { POST as vote } from "@/app/api/rooms/[code]/vote/route";

/** Integration test of the real route handlers against the in-memory store. */

beforeAll(() => {
  vi.stubEnv("MAFIA_STORAGE", "memory");
});

const params = (code: string) => ({ params: Promise.resolve({ code }) });

function req(body: unknown, token?: string, method = "POST"): Request {
  return new Request("http://test/api", {
    method,
    headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

async function read<T>(response: Response): Promise<{ status: number; body: { ok: boolean; data: T; error: { code: string } } }> {
  return { status: response.status, body: await response.json() };
}

interface SeatBody {
  code: string;
  playerId: string;
  token: string;
  view: PlayerView;
}

async function setUpGame() {
  const host = (await read<SeatBody>(await create(req({ name: "Host" })))).body.data;
  const guests: SeatBody[] = [];
  for (const name of ["Ann", "Ben", "Cat", "Dan", "Eve"]) {
    guests.push((await read<SeatBody>(await join(req({ name }), params(host.code)))).body.data);
  }
  return { host, guests, seats: [host, ...guests] };
}

const poll = (code: string, token?: string) => getState(req(undefined, token, "GET"), params(code));

async function viewOf(code: string, token: string): Promise<PlayerView> {
  return (await read<PlayerView>(await poll(code, token))).body.data;
}

/** Plays a game through the routes until the town votes out the only mafia member. */
async function finishedGame() {
  const game = await setUpGame();
  const { host, seats } = game;
  await start(req({}, host.token), params(host.code));
  await advance(req(undefined, host.token), params(host.code)); // reveal → night
  await advance(req(undefined, host.token), params(host.code)); // night, nobody acted → day
  await endDiscussion(req(undefined, host.token), params(host.code));
  const views = await Promise.all(seats.map((s) => viewOf(host.code, s.token)));
  const mafia = seats.find((_, i) => views[i].me.role === "mafia")!;
  for (const seat of seats) {
    const choice = seat === mafia ? "skip" : mafia.playerId;
    await vote(req({ choice }, seat.token), params(host.code));
  }
  return game;
}

describe("API routes", () => {
  it("validates the request body", async () => {
    const { status, body } = await read(await create(req({ name: "" })));
    expect(status).toBe(400);
    expect(body.error.code).toBe("BAD_REQUEST");
  });

  it("creates a room and returns the host's seat without caching", async () => {
    const response = await create(req({ name: "Vito" }));
    const { status, body } = await read<SeatBody>(response);
    expect(status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(body.data.code).toMatch(/^[A-Z]{4}$/);
    expect(body.data.view.me).toMatchObject({ name: "Vito", isHost: true });
  });

  it("returns 404 for an unknown or malformed room code", async () => {
    for (const code of ["ZZZZ", "nope!"]) {
      const { status, body } = await read(await join(req({ name: "X" }), params(code)));
      expect(status).toBe(404);
      expect(body.error.code).toBe("NOT_FOUND");
    }
  });

  it("accepts a lower-case room code", async () => {
    const { host } = await setUpGame();
    const { status } = await read(await poll(host.code.toLowerCase(), host.token));
    expect(status).toBe(200);
  });

  it("returns 409 when the name is taken", async () => {
    const { host } = await setUpGame();
    const { status, body } = await read(await join(req({ name: "ann" }), params(host.code)));
    expect(status).toBe(409);
    expect(body.error.code).toBe("NAME_TAKEN");
  });

  it("returns 401 without a token", async () => {
    const { host } = await setUpGame();
    const { status } = await read(await poll(host.code));
    expect(status).toBe(401);
  });

  it("restores each player's own seat from their token", async () => {
    const { host, seats } = await setUpGame();
    for (const seat of seats) {
      const { body } = await read<PlayerView>(await poll(host.code, seat.token));
      expect(body.data.me.id).toBe(seat.playerId);
    }
  });

  it("lets a player leave, after which their token no longer works", async () => {
    const { host, guests } = await setUpGame();
    const { status, body } = await read(await leave(req(undefined, guests[0].token), params(host.code)));
    expect(status).toBe(200);
    expect(body.data).toEqual({ left: true });
    expect((await poll(host.code, guests[0].token)).status).toBe(401);
  });

  it("only the host may change settings (403)", async () => {
    const { host, guests } = await setUpGame();
    const res = await settings(req({ revealRoleOnElimination: false }, guests[0].token, "PATCH"), params(host.code));
    expect(res.status).toBe(403);
  });

  it("rejects unknown settings fields (400)", async () => {
    const { host } = await setUpGame();
    const res = await settings(req({ nightSeconds: 30 }, host.token, "PATCH"), params(host.code));
    expect(res.status).toBe(400);
  });

  it("lets the host turn timers off and change their lengths", async () => {
    const { host } = await setUpGame();
    const patch = { timersEnabled: false, durations: { discussion: 300 } };
    const { status, body } = await read<PlayerView>(await settings(req(patch, host.token, "PATCH"), params(host.code)));
    expect(status).toBe(200);
    expect(body.data.settings.timersEnabled).toBe(false);
    expect(body.data.settings.durations).toEqual({ night: 60, discussion: 300, vote: 60 });
  });

  it("rejects a timer length out of range (400)", async () => {
    const { host } = await setUpGame();
    const res = await settings(req({ durations: { vote: 5 } }, host.token, "PATCH"), params(host.code));
    const { status, body } = await read<unknown>(res);
    expect(status).toBe(400);
    expect(body.error.code).toBe("INVALID_SETTINGS");
  });

  it("sends the server's clock with every view", async () => {
    const before = Date.now();
    const { host } = await setUpGame();
    const view = await viewOf(host.code, host.token);
    expect(view.serverNow).toBeGreaterThanOrEqual(before);
    expect(view.serverNow).toBeLessThanOrEqual(Date.now());
  });

  it("rejects an invalid setup at start with a clear message (422)", async () => {
    const { host } = await setUpGame();
    await settings(req({ roleCounts: { mafia: 3, doctor: 0, detective: 0 } }, host.token, "PATCH"), params(host.code));
    const { status, body } = await read<unknown>(await start(req({}, host.token), params(host.code)));
    expect(status).toBe(422);
    expect(body.error.code).toBe("INVALID_SETUP");
  });

  it("no response ever contains another player's role", async () => {
    const { host, seats } = await setUpGame();
    await start(req({}, host.token), params(host.code));

    for (const seat of seats) {
      const view = await viewOf(host.code, seat.token);
      const ownRole = view.me.role;
      const known = Object.keys(view.knownRoles);
      if (ownRole === "mafia") {
        expect(Object.values(view.knownRoles).every((r) => r === "mafia")).toBe(true);
      } else {
        expect(known).toEqual([seat.playerId]);
      }
      expect(view.players.every((p) => !("role" in p))).toBe(true);
    }
  });

  it("lets the host end the reveal early with the advance route", async () => {
    const { host } = await setUpGame();
    await start(req({}, host.token), params(host.code));
    const { status, body } = await read<PlayerView>(await advance(req(undefined, host.token), params(host.code)));
    expect(status).toBe(200);
    expect(body.data.phase).toBe("night");
  });

  it("only the host may use the advance route (403)", async () => {
    const { host, guests } = await setUpGame();
    await start(req({}, host.token), params(host.code));
    const { status, body } = await read<unknown>(await advance(req(undefined, guests[0].token), params(host.code)));
    expect(status).toBe(403);
    expect(body.error.code).toBe("NOT_HOST");
  });

  it("has nothing to advance in the lobby (409)", async () => {
    const { host } = await setUpGame();
    const { status, body } = await read<unknown>(await advance(req(undefined, host.token), params(host.code)));
    expect(status).toBe(409);
    expect(body.error.code).toBe("WRONG_PHASE");
  });

  it("lets the host pass hosting to another player", async () => {
    const { host, guests } = await setUpGame();
    const res = await transferHost(req({ newHostId: guests[0].playerId }, host.token), params(host.code));
    const { status, body } = await read<PlayerView>(res);
    expect(status).toBe(200);
    expect(body.data.me.isHost).toBe(false);
    expect((await viewOf(host.code, guests[0].token)).me.isHost).toBe(true);
  });

  it("only the host may pass hosting on (403)", async () => {
    const { host, guests } = await setUpGame();
    const res = await transferHost(req({ newHostId: guests[1].playerId }, guests[0].token), params(host.code));
    expect(res.status).toBe(403);
  });

  it("rejects passing hosting to someone not in the room (400)", async () => {
    const { host } = await setUpGame();
    const { status, body } = await read<unknown>(await transferHost(req({ newHostId: "ghost" }, host.token), params(host.code)));
    expect(status).toBe(400);
    expect(body.error.code).toBe("INVALID_TARGET");
  });

  it("rejects a transfer without a player id (400)", async () => {
    const { host } = await setUpGame();
    const { status, body } = await read<unknown>(await transferHost(req({}, host.token), params(host.code)));
    expect(status).toBe(400);
    expect(body.error.code).toBe("BAD_REQUEST");
  });

  it("seats a player who joins mid-game at the next game, showing them nothing of this one", async () => {
    const { host } = await setUpGame();
    await start(req({}, host.token), params(host.code));

    const { status, body } = await read<SeatBody>(await join(req({ name: "Late" }), params(host.code)));
    expect(status).toBe(200);
    const late = body.data;
    expect(late.view.me.isWaiting).toBe(true);
    expect(late.view.knownRoles).toEqual({});
    expect((await viewOf(host.code, host.token)).waiting).toEqual([{ id: late.playerId, name: "Late" }]);

    await playAgain(req(undefined, host.token), params(host.code));
    const seated = await viewOf(host.code, late.token);
    expect(seated.phase).toBe("lobby");
    expect(seated.me.isWaiting).toBe(false);
    expect(seated.players.map((p) => p.name)).toContain("Late");
  });

  it("lets the host remove a player from the lobby, whose next poll says why", async () => {
    const { host, guests } = await setUpGame();
    const res = await removePlayer(req({ targetId: guests[0].playerId }, host.token), params(host.code));
    const { status, body } = await read<PlayerView>(res);
    expect(status).toBe(200);
    expect(body.data.players.map((p) => p.id)).not.toContain(guests[0].playerId);

    const removed = await poll(host.code, guests[0].token);
    expect(removed.status).toBe(401);
    expect((await removed.json()).error.message).toBe("The host removed you from this room.");
  });

  it("only the host may remove players (403)", async () => {
    const { host, guests } = await setUpGame();
    const res = await removePlayer(req({ targetId: guests[1].playerId }, guests[0].token), params(host.code));
    expect(res.status).toBe(403);
  });

  it("keeps a player removed mid-game at the table as a dead watcher", async () => {
    const { host, guests } = await setUpGame();
    await start(req({}, host.token), params(host.code));
    await removePlayer(req({ targetId: guests[0].playerId }, host.token), params(host.code));

    const view = await viewOf(host.code, guests[0].token);
    expect(view.me.alive).toBe(false);
    expect(view.events.at(-1)).toMatchObject({ kind: "removed", playerId: guests[0].playerId });
  });

  it("lets the host play again once the game is over", async () => {
    const { host, guests } = await finishedGame();
    expect((await viewOf(host.code, host.token)).phase).toBe("over");

    const { status, body } = await read<PlayerView>(await playAgain(req(undefined, host.token), params(host.code)));
    expect(status).toBe(200);
    expect(body.data.phase).toBe("lobby");
    expect(body.data.players).toHaveLength(6);
    expect(body.data.players.every((p) => p.alive)).toBe(true);
    expect(body.data.me.role).toBeNull();
    expect((await viewOf(host.code, guests[0].token)).knownRoles).toEqual({});
  });

  it("only the host may play again (403)", async () => {
    const { host, guests } = await finishedGame();
    const res = await playAgain(req(undefined, guests[0].token), params(host.code));
    expect(res.status).toBe(403);
  });

  it("lets the host restart a game in progress", async () => {
    const { host } = await setUpGame();
    await start(req({}, host.token), params(host.code));
    const { status, body } = await read<PlayerView>(await playAgain(req(undefined, host.token), params(host.code)));
    expect(status).toBe(200);
    expect(body.data.phase).toBe("lobby");
  });

  it("has no game to restart in the lobby (409)", async () => {
    const { host } = await setUpGame();
    const { status, body } = await read<unknown>(await playAgain(req(undefined, host.token), params(host.code)));
    expect(status).toBe(409);
    expect(body.error.code).toBe("WRONG_PHASE");
  });

  it("rejects a night action during the reveal phase", async () => {
    const { host, seats } = await setUpGame();
    await start(req({}, host.token), params(host.code));
    const views = await Promise.all(seats.map((s) => viewOf(host.code, s.token)));
    const villagerIndex = views.findIndex((v) => v.me.role === "villager");
    const res = await act(req({ targetId: seats[0].playerId }, seats[villagerIndex].token), params(host.code));
    expect(res.status).toBe(409); // still in the reveal phase
  });

  it("plays a full round: reveal, night, discussion and vote", async () => {
    const { host, seats } = await setUpGame();
    await start(req({}, host.token), params(host.code));

    let phase = "";
    for (const seat of seats) {
      phase = (await read<PlayerView>(await ready(req(undefined, seat.token), params(host.code)))).body.data.phase;
    }
    expect(phase).toBe("night");

    const nightViews = await Promise.all(seats.map((s) => viewOf(host.code, s.token)));
    for (const [i, view] of nightViews.entries()) {
      if (!view.night?.myRole) continue;
      const res = await act(req({ targetId: view.night.validTargetIds[0] }, seats[i].token), params(host.code));
      expect(res.status).toBe(200);
      phase = (await read<PlayerView>(res)).body.data.phase;
    }
    expect(phase).toBe("day");

    const dayViews = await Promise.all(seats.map((s) => viewOf(host.code, s.token)));
    for (const view of dayViews) {
      expect(view.investigations).toHaveLength(view.me.role === "detective" ? 1 : 0);
      expect(view.players.every((p) => !("role" in p))).toBe(true);
    }

    const voters = seats.filter((_, i) => dayViews[i].me.alive);
    for (const voter of voters) {
      const res = await readyToVote(req(undefined, voter.token), params(host.code));
      expect(res.status).toBe(200);
      phase = (await read<PlayerView>(res)).body.data.phase;
    }
    expect(phase).toBe("vote");

    for (const voter of voters) {
      const res = await vote(req({ choice: "skip" }, voter.token), params(host.code));
      expect(res.status).toBe(200);
      phase = (await read<PlayerView>(res)).body.data.phase;
    }
    expect(phase).toBe("night");
    const last = (await viewOf(host.code, host.token)).events.at(-1);
    expect(last).toMatchObject({ kind: "voteResult", outcome: "skipped" });
  });
});
