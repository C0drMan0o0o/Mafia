import { describe, expect, it } from "vitest";
import { ApiError } from "./api";
import { isSeatLost, isStale, roomStatus } from "./useRoom";

const seat = { playerId: "p1", token: "tok" };
const raw = JSON.stringify(seat);

describe("roomStatus", () => {
  it("is loading until storage can be read", () => {
    expect(roomStatus(undefined, null, null, false)).toBe("loading");
  });

  it("asks to join when this browser has no seat", () => {
    expect(roomStatus(null, null, null, false)).toBe("no-seat");
  });

  it("asks to join when the stored seat is unreadable", () => {
    expect(roomStatus("{broken", null, null, false)).toBe("no-seat");
  });

  it("reports a lost seat with its reason", () => {
    expect(roomStatus(null, null, "Room not found.", false)).toBe("lost");
  });

  it("waits for the first view once a seat is restored", () => {
    expect(roomStatus(raw, seat, null, false)).toBe("loading");
  });

  it("is ready once a view arrives", () => {
    expect(roomStatus(raw, seat, null, true)).toBe("ready");
  });

  it("is ready again after rejoining a room whose seat was lost", () => {
    expect(roomStatus(raw, seat, "Room not found.", true)).toBe("ready");
  });
});

describe("isSeatLost", () => {
  it.each(["UNAUTHORIZED", "NOT_FOUND"])("forgets the seat on %s", (code) => {
    expect(isSeatLost(new ApiError(code, "", 401))).toBe(true);
  });

  it.each(["NETWORK", "INTERNAL", "CONFLICT", "WRONG_PHASE"])("keeps the seat on %s", (code) => {
    expect(isSeatLost(new ApiError(code, "", 0))).toBe(false);
  });
});

describe("isStale", () => {
  it("drops a poll sent before the last action finished", () => {
    expect(isStale(999, 1000)).toBe(true);
  });

  it("keeps a poll sent after the last action finished", () => {
    expect(isStale(1000, 1000)).toBe(false);
    expect(isStale(1001, 1000)).toBe(false);
  });

  it("keeps every poll before any action", () => {
    expect(isStale(0, 0)).toBe(false);
  });
});
