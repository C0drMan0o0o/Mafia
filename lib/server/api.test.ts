import { beforeAll, describe, expect, it, vi } from "vitest";
import type { PlayerView } from "@/lib/game";
import { POST as create } from "@/app/api/rooms/route";
import { GET as getState } from "@/app/api/rooms/[code]/route";
import { POST as join } from "@/app/api/rooms/[code]/join/route";
import { POST as leave } from "@/app/api/rooms/[code]/leave/route";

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
});
