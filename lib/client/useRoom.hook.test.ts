// @vitest-environment jsdom
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from "vitest";
import { lobbyWith, T0 } from "@/lib/game/test-utils";
import type { PlayerView } from "@/lib/game/types";
import { toPlayerView } from "@/lib/game/view";
import { ApiError, api } from "./api";
import { readSeatRaw, saveSeat } from "./session";
import { useRoom } from "./useRoom";

const CODE = "ABCD";
const SEAT = { playerId: "p1", token: "tok-ann" };
const SEAT_KEY = `mafia:seat:${CODE}`;

/** Distinct views, so tests can tell which response the hook is showing. */
const FIRST = toPlayerView(lobbyWith(4), "p1", T0);
const POLLED = toPlayerView(lobbyWith(5), "p1", T0);
const AFTER_ACTION = toPlayerView(lobbyWith(6), "p1", T0);

let getState: MockInstance<typeof api.getState>;

function deferred(): { promise: Promise<PlayerView>; resolve: (view: PlayerView) => void } {
  let resolve: (view: PlayerView) => void = () => {};
  const promise = new Promise<PlayerView>((r) => {
    resolve = r;
  });
  return { promise, resolve };
}

/** Makes the transport poll now, as it does when the tab becomes visible. */
function pollNow(): void {
  act(() => {
    document.dispatchEvent(new Event("visibilitychange"));
  });
}

async function renderReady() {
  saveSeat(CODE, SEAT);
  const hook = renderHook(() => useRoom(CODE));
  await waitFor(() => expect(hook.result.current.status).toBe("ready"));
  return hook;
}

beforeEach(() => {
  Object.defineProperty(document, "visibilityState", { value: "visible", configurable: true });
  getState = vi.spyOn(api, "getState").mockResolvedValue(FIRST);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  sessionStorage.clear();
  localStorage.clear();
});

describe("restoring the seat", () => {
  it("asks to join when this browser has no seat, without polling", () => {
    const { result } = renderHook(() => useRoom(CODE));

    expect(result.current.status).toBe("no-seat");
    expect(result.current.seat).toBeNull();
    expect(getState).not.toHaveBeenCalled();
  });

  it("restores the seat after a reload and shows the first view", async () => {
    saveSeat(CODE, SEAT);

    const { result } = renderHook(() => useRoom(CODE));

    expect(result.current.status).toBe("loading");
    await waitFor(() => expect(result.current.status).toBe("ready"));
    expect(result.current.seat).toEqual(SEAT);
    expect(result.current.view).toBe(FIRST);
    expect(getState).toHaveBeenCalledWith(CODE, SEAT.token);
  });

  it("restores the seat in a new tab and pins it to that tab", async () => {
    localStorage.setItem(SEAT_KEY, JSON.stringify(SEAT));

    const { result } = renderHook(() => useRoom(CODE));

    await waitFor(() => expect(result.current.status).toBe("ready"));
    expect(sessionStorage.getItem(SEAT_KEY)).toBe(JSON.stringify(SEAT));
  });

  it("stops polling when the screen goes away", async () => {
    const { unmount } = await renderReady();

    unmount();
    pollNow();

    expect(getState).toHaveBeenCalledTimes(1);
  });
});

describe("a lost seat", () => {
  it("forgets the seat and keeps the reason when the room is gone", async () => {
    getState.mockRejectedValueOnce(new ApiError("NOT_FOUND", "Room not found.", 404));
    saveSeat(CODE, SEAT);

    const { result } = renderHook(() => useRoom(CODE));

    await waitFor(() => expect(result.current.status).toBe("lost"));
    expect(result.current.lostReason).toBe("Room not found.");
    expect(result.current.view).toBeNull();
    expect(readSeatRaw(CODE)).toBeNull();
  });

  it("forgets a seat whose token the server no longer accepts", async () => {
    const { result } = await renderReady();
    getState.mockRejectedValueOnce(new ApiError("UNAUTHORIZED", "Your seat is no longer valid.", 401));

    pollNow();

    await waitFor(() => expect(result.current.status).toBe("lost"));
    expect(result.current.view).toBeNull();
  });

  it("doesn't take over another player's seat in the same browser", async () => {
    const { result } = await renderReady();
    const otherTabsSeat = { playerId: "p2", token: "tok-bo" };
    localStorage.setItem(SEAT_KEY, JSON.stringify(otherTabsSeat));
    getState.mockRejectedValueOnce(new ApiError("UNAUTHORIZED", "Your seat is no longer valid.", 401));

    pollNow();

    await waitFor(() => expect(result.current.status).toBe("lost"));
    expect(result.current.seat).toBeNull();
    expect(sessionStorage.getItem(SEAT_KEY)).not.toBe(JSON.stringify(otherTabsSeat));
    expect(getState).not.toHaveBeenCalledWith(CODE, otherTabsSeat.token);
  });

  it("is ready again after joining with a new seat", async () => {
    getState.mockRejectedValueOnce(new ApiError("NOT_FOUND", "Room not found.", 404));
    saveSeat(CODE, SEAT);
    const { result } = renderHook(() => useRoom(CODE));
    await waitFor(() => expect(result.current.status).toBe("lost"));

    act(() => saveSeat(CODE, { playerId: "p5", token: "tok-new" }));

    await waitFor(() => expect(result.current.status).toBe("ready"));
    expect(getState).toHaveBeenLastCalledWith(CODE, "tok-new");
  });
});

describe("connection problems", () => {
  it("keeps the seat and the last view, and clears the error once polls succeed again", async () => {
    const { result } = await renderReady();
    getState.mockRejectedValueOnce(new ApiError("NETWORK", "Can't reach the server.", 0));

    pollNow();
    await waitFor(() => expect(result.current.connectionError).toBe("Can't reach the server."));
    expect(result.current.status).toBe("ready");
    expect(readSeatRaw(CODE)).not.toBeNull();

    pollNow();
    await waitFor(() => expect(result.current.connectionError).toBeNull());
  });
});

describe("server clock", () => {
  it("measures how far the server's clock is from this device's on each view", async () => {
    const before = Date.now();
    getState.mockResolvedValue({ ...FIRST, serverNow: before + 30_000 });

    const { result } = await renderReady();

    const offset = result.current.clockOffset;
    expect(offset).toBeLessThanOrEqual(30_000);
    expect(offset).toBeGreaterThan(30_000 - (Date.now() - before) - 1);
  });

  it("measures it again from the view an action returns", async () => {
    const { result } = await renderReady();
    const now = Date.now();

    await act(async () => {
      await result.current.perform(async () => ({ ...AFTER_ACTION, serverNow: now - 5_000 }));
    });

    expect(result.current.clockOffset).toBeLessThanOrEqual(-5_000);
    expect(result.current.clockOffset).toBeGreaterThan(-5_000 - (Date.now() - now) - 1);
  });
});

describe("perform", () => {
  it("shows the view the action returns", async () => {
    const { result } = await renderReady();
    const call = vi.fn().mockResolvedValue(AFTER_ACTION);

    let isDone = false;
    await act(async () => {
      isDone = await result.current.perform(call);
    });

    expect(isDone).toBe(true);
    expect(call).toHaveBeenCalledWith(SEAT.token);
    expect(result.current.view).toBe(AFTER_ACTION);
    expect(result.current.isPending).toBe(false);
  });

  it("is pending while the action runs", async () => {
    const { result } = await renderReady();
    const pending = deferred();

    let done: Promise<boolean> = Promise.resolve(false);
    act(() => {
      done = result.current.perform(() => pending.promise);
    });
    expect(result.current.isPending).toBe(true);

    await act(async () => {
      pending.resolve(AFTER_ACTION);
      await done;
    });
    expect(result.current.isPending).toBe(false);
  });

  it("ignores a poll that was sent before the action finished", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const { result } = await renderReady();
    const slowPoll = deferred();
    getState.mockReturnValueOnce(slowPoll.promise);
    pollNow();
    vi.setSystemTime(Date.now() + 50);

    await act(async () => {
      await result.current.perform(() => Promise.resolve(AFTER_ACTION));
    });
    await act(async () => {
      slowPoll.resolve(POLLED);
      await slowPoll.promise;
    });

    expect(result.current.view).toBe(AFTER_ACTION);
  });

  it("accepts polls sent after the action", async () => {
    const { result } = await renderReady();
    await act(async () => {
      await result.current.perform(() => Promise.resolve(AFTER_ACTION));
    });
    getState.mockResolvedValueOnce(POLLED);

    pollNow();

    await waitFor(() => expect(result.current.view).toBe(POLLED));
  });

  it("shows the server's message when an action fails, and refreshes", async () => {
    const { result } = await renderReady();
    const callsBefore = getState.mock.calls.length;

    let isDone = true;
    await act(async () => {
      isDone = await result.current.perform(() =>
        Promise.reject(new ApiError("WRONG_PHASE", "The vote is already closed.", 409)),
      );
    });

    expect(isDone).toBe(false);
    expect(result.current.actionError).toBe("The vote is already closed.");
    expect(getState.mock.calls.length).toBe(callsBefore + 1);

    act(() => result.current.clearActionError());
    expect(result.current.actionError).toBeNull();
  });

  it("shows a generic message for unexpected failures", async () => {
    const { result } = await renderReady();

    await act(async () => {
      await result.current.perform(() => Promise.reject(new Error("boom")));
    });

    expect(result.current.actionError).toBe("Something went wrong.");
  });

  it("does nothing without a seat", async () => {
    const { result } = renderHook(() => useRoom(CODE));
    const call = vi.fn();

    let isDone = true;
    await act(async () => {
      isDone = await result.current.perform(call);
    });

    expect(isDone).toBe(false);
    expect(call).not.toHaveBeenCalled();
  });
});
