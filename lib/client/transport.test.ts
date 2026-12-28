import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from "vitest";
import { lobbyWith, T0 } from "@/lib/game/test-utils";
import type { PlayerView } from "@/lib/game/types";
import { toPlayerView } from "@/lib/game/view";
import { ApiError, api } from "./api";
import {
  createPollingTransport,
  HIDDEN_POLL_INTERVAL_MS,
  MAX_RETRY_DELAY_MS,
  POLL_INTERVAL_MS,
  type RoomListener,
} from "./transport";

/** Just enough of `document` for the transport: visibility and its change event. */
class FakeDocument extends EventTarget {
  visibilityState: DocumentVisibilityState = "visible";
}

const VIEW: PlayerView = toPlayerView(lobbyWith(4), "p1", T0);

let doc: FakeDocument;
let getState: MockInstance<typeof api.getState>;

function listener() {
  return { onView: vi.fn<RoomListener["onView"]>(), onError: vi.fn<RoomListener["onError"]>() };
}

function setVisibility(state: DocumentVisibilityState): void {
  doc.visibilityState = state;
  doc.dispatchEvent(new Event("visibilitychange"));
}

/** A request the test resolves by hand, to hold a poll in flight. */
function deferred(): { promise: Promise<PlayerView>; resolve: (view: PlayerView) => void } {
  let resolve: (view: PlayerView) => void = () => {};
  const promise = new Promise<PlayerView>((r) => {
    resolve = r;
  });
  return { promise, resolve };
}

/** Lets pending promises settle without moving the clock. */
const flush = () => vi.advanceTimersByTimeAsync(0);

beforeEach(() => {
  vi.useFakeTimers();
  doc = new FakeDocument();
  vi.stubGlobal("document", doc);
  getState = vi.spyOn(api, "getState").mockResolvedValue(VIEW);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("polling", () => {
  it("polls as soon as someone subscribes and delivers the view", async () => {
    const l = listener();
    createPollingTransport("ABCD", "tok").subscribe(l);
    await flush();

    expect(getState).toHaveBeenCalledWith("ABCD", "tok");
    expect(l.onView).toHaveBeenCalledWith(VIEW, { requestedAt: Date.now(), receivedAt: Date.now() });
  });

  it("does nothing until someone subscribes", async () => {
    createPollingTransport("ABCD", "tok");
    await vi.advanceTimersByTimeAsync(POLL_INTERVAL_MS * 3);

    expect(getState).not.toHaveBeenCalled();
  });

  it("polls every 1.5 s while the tab is visible", async () => {
    createPollingTransport("ABCD", "tok").subscribe(listener());
    await flush();

    await vi.advanceTimersByTimeAsync(POLL_INTERVAL_MS - 1);
    expect(getState).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(getState).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(POLL_INTERVAL_MS);
    expect(getState).toHaveBeenCalledTimes(3);
  });

  it("accepts a custom interval", async () => {
    createPollingTransport("ABCD", "tok", 200).subscribe(listener());
    await flush();

    await vi.advanceTimersByTimeAsync(1000);

    expect(getState).toHaveBeenCalledTimes(6);
  });

  it("records when each request was sent and answered", async () => {
    const pending = deferred();
    getState.mockReturnValueOnce(pending.promise);
    const l = listener();
    createPollingTransport("ABCD", "tok").subscribe(l);
    const sentAt = Date.now();

    await vi.advanceTimersByTimeAsync(300);
    pending.resolve(VIEW);
    await flush();

    expect(l.onView).toHaveBeenCalledWith(VIEW, { requestedAt: sentAt, receivedAt: sentAt + 300 });
  });
});

describe("tab visibility", () => {
  it("slows to every 5 s while the tab is hidden", async () => {
    doc.visibilityState = "hidden";
    createPollingTransport("ABCD", "tok").subscribe(listener());
    await flush();

    await vi.advanceTimersByTimeAsync(HIDDEN_POLL_INTERVAL_MS - 1);
    expect(getState).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(getState).toHaveBeenCalledTimes(2);
  });

  it("polls straight away when the tab becomes visible again", async () => {
    doc.visibilityState = "hidden";
    createPollingTransport("ABCD", "tok").subscribe(listener());
    await flush();

    await vi.advanceTimersByTimeAsync(1000);
    setVisibility("visible");
    await flush();
    expect(getState).toHaveBeenCalledTimes(2);

    await vi.advanceTimersByTimeAsync(POLL_INTERVAL_MS);
    expect(getState).toHaveBeenCalledTimes(3);
  });

  it("doesn't poll early when the tab is hidden", async () => {
    createPollingTransport("ABCD", "tok").subscribe(listener());
    await flush();

    setVisibility("hidden");
    await flush();

    expect(getState).toHaveBeenCalledTimes(1);
  });
});

describe("errors", () => {
  it("passes API errors to listeners and keeps polling", async () => {
    const error = new ApiError("NOT_FOUND", "Room not found.", 404);
    getState.mockRejectedValueOnce(error);
    const l = listener();
    createPollingTransport("ABCD", "tok").subscribe(l);
    await flush();

    expect(l.onError).toHaveBeenCalledWith(error);
    await vi.advanceTimersByTimeAsync(POLL_INTERVAL_MS);
    expect(l.onView).toHaveBeenCalledOnce();
  });

  it("wraps anything else as INTERNAL", async () => {
    getState.mockRejectedValueOnce(new Error("boom"));
    const l = listener();
    createPollingTransport("ABCD", "tok").subscribe(l);
    await flush();

    const [error] = l.onError.mock.calls[0] ?? [];
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ code: "INTERNAL", status: 0 });
  });
});

describe("retries", () => {
  const offline = new ApiError("NETWORK", "Can't reach the server.", 0);

  /** Milliseconds between consecutive polls, over the time given. */
  async function gapsBetweenPolls(ms: number): Promise<number[]> {
    const sentAt: number[] = [];
    getState.mockImplementation(async () => {
      sentAt.push(Date.now());
      throw offline;
    });
    createPollingTransport("ABCD", "tok").subscribe(listener());
    await vi.advanceTimersByTimeAsync(ms);
    return sentAt.slice(1).map((at, i) => at - sentAt[i]);
  }

  it("waits longer after each failure in a row, up to a limit", async () => {
    vi.spyOn(Math, "random").mockReturnValue(1);

    expect((await gapsBetweenPolls(40_000)).slice(0, 5)).toEqual([1500, 3000, 6000, MAX_RETRY_DELAY_MS, MAX_RETRY_DELAY_MS]);
  });

  it("spreads retries out, but never polls faster than normal", async () => {
    vi.spyOn(Math, "random").mockReturnValue(0);

    expect((await gapsBetweenPolls(40_000)).slice(0, 5)).toEqual([1500, 1500, 3000, 4000, 4000]);
  });

  it("goes back to the normal pace after a success", async () => {
    vi.spyOn(Math, "random").mockReturnValue(1);
    getState.mockRejectedValueOnce(offline).mockRejectedValueOnce(offline);
    createPollingTransport("ABCD", "tok").subscribe(listener());
    await vi.advanceTimersByTimeAsync(1500 + 3000);
    expect(getState).toHaveBeenCalledTimes(3);

    await vi.advanceTimersByTimeAsync(POLL_INTERVAL_MS);

    expect(getState).toHaveBeenCalledTimes(4);
  });

  it("retries straight away when the tab becomes visible", async () => {
    getState.mockRejectedValue(offline);
    createPollingTransport("ABCD", "tok").subscribe(listener());
    await vi.advanceTimersByTimeAsync(30_000);
    const before = getState.mock.calls.length;

    setVisibility("visible");
    await flush();

    expect(getState).toHaveBeenCalledTimes(before + 1);
  });
});

describe("refresh", () => {
  it("polls now and restarts the interval", async () => {
    const transport = createPollingTransport("ABCD", "tok");
    transport.subscribe(listener());
    await flush();

    await vi.advanceTimersByTimeAsync(1000);
    transport.refresh();
    await flush();
    expect(getState).toHaveBeenCalledTimes(2);

    await vi.advanceTimersByTimeAsync(POLL_INTERVAL_MS - 1);
    expect(getState).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(1);
    expect(getState).toHaveBeenCalledTimes(3);
  });

  it("never sends a second request while one is in flight", async () => {
    const pending = deferred();
    getState.mockReturnValueOnce(pending.promise);
    const transport = createPollingTransport("ABCD", "tok");
    transport.subscribe(listener());

    transport.refresh();
    setVisibility("visible");
    await vi.advanceTimersByTimeAsync(POLL_INTERVAL_MS * 2);
    expect(getState).toHaveBeenCalledTimes(1);

    pending.resolve(VIEW);
    await flush();
    await vi.advanceTimersByTimeAsync(POLL_INTERVAL_MS);
    expect(getState).toHaveBeenCalledTimes(2);
  });
});

describe("subscribing", () => {
  it("shares one poll between listeners", async () => {
    const transport = createPollingTransport("ABCD", "tok");
    const first = listener();
    const second = listener();
    transport.subscribe(first);
    transport.subscribe(second);
    await flush();

    expect(getState).toHaveBeenCalledTimes(1);
    expect(first.onView).toHaveBeenCalledOnce();
    expect(second.onView).toHaveBeenCalledOnce();
  });

  it("keeps polling while any listener remains", async () => {
    const transport = createPollingTransport("ABCD", "tok");
    const unsubscribe = transport.subscribe(listener());
    const remaining = listener();
    transport.subscribe(remaining);
    await flush();

    unsubscribe();
    await vi.advanceTimersByTimeAsync(POLL_INTERVAL_MS);

    expect(remaining.onView).toHaveBeenCalledTimes(2);
  });

  it("stops polling and stops watching visibility when the last listener leaves", async () => {
    const unsubscribe = createPollingTransport("ABCD", "tok").subscribe(listener());
    await flush();

    unsubscribe();
    setVisibility("visible");
    await vi.advanceTimersByTimeAsync(POLL_INTERVAL_MS * 5);

    expect(getState).toHaveBeenCalledTimes(1);
  });

  it("drops a response that arrives after the last listener left", async () => {
    const pending = deferred();
    getState.mockReturnValueOnce(pending.promise);
    const l = listener();
    const unsubscribe = createPollingTransport("ABCD", "tok").subscribe(l);

    unsubscribe();
    pending.resolve(VIEW);
    await vi.advanceTimersByTimeAsync(POLL_INTERVAL_MS * 5);

    expect(l.onView).not.toHaveBeenCalled();
    expect(getState).toHaveBeenCalledTimes(1);
  });

  it("starts again when someone subscribes after everyone left", async () => {
    const transport = createPollingTransport("ABCD", "tok");
    transport.subscribe(listener())();
    await flush();

    const l = listener();
    transport.subscribe(l);
    await flush();

    expect(l.onView).toHaveBeenCalledOnce();
    await vi.advanceTimersByTimeAsync(POLL_INTERVAL_MS);
    expect(getState).toHaveBeenCalledTimes(3);
  });
});
