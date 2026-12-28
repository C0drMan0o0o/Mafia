import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError, api, POLL_TIMEOUT_MS } from "./api";

const fetchMock = vi.fn<typeof fetch>();

function respondWith(body: unknown, status = 200): void {
  fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(body), { status }));
}

function lastCall(): { path: string; init: RequestInit } {
  const [path, init] = fetchMock.mock.calls.at(-1) ?? [];
  return { path: String(path), init: init ?? {} };
}

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("request handling", () => {
  it("returns the data from a successful envelope", async () => {
    respondWith({ ok: true, data: { left: true } });

    await expect(api.leave("ABCD", "tok")).resolves.toEqual({ left: true });
  });

  it("sends the bearer token and never caches", async () => {
    respondWith({ ok: true, data: {} });

    await api.getState("ABCD", "secret-token");

    const { init } = lastCall();
    expect(init.method).toBe("GET");
    expect(init.cache).toBe("no-store");
    expect(init.headers).toEqual({ authorization: "Bearer secret-token" });
    expect(init.body).toBeUndefined();
  });

  it("sends a JSON body with a content type and no token when there is none", async () => {
    respondWith({ ok: true, data: {} });

    await api.createRoom("Ann");

    const { init } = lastCall();
    expect(init.headers).toEqual({ "content-type": "application/json" });
    expect(init.body).toBe(JSON.stringify({ name: "Ann" }));
  });

  it("throws an ApiError with the server's code, message and status", async () => {
    respondWith({ ok: false, error: { code: "NAME_TAKEN", message: "That name is taken." } }, 409);

    const error = await api.joinRoom("ABCD", "Ann").catch((e: unknown) => e);

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ code: "NAME_TAKEN", message: "That name is taken.", status: 409 });
  });

  it("reports a network failure as NETWORK with status 0", async () => {
    fetchMock.mockRejectedValueOnce(new TypeError("Failed to fetch"));

    await expect(api.getState("ABCD", "tok")).rejects.toMatchObject({ code: "NETWORK", status: 0 });
  });

  it("gives up on a poll that never answers, and reports it as NETWORK", async () => {
    const timeout = new AbortController();
    const timeoutSpy = vi.spyOn(AbortSignal, "timeout").mockReturnValue(timeout.signal);
    fetchMock.mockImplementationOnce(
      (_path, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => reject(init.signal?.reason));
        }),
    );

    const poll = api.getState("ABCD", "tok");
    timeout.abort(new DOMException("Timed out", "TimeoutError"));

    await expect(poll).rejects.toMatchObject({ code: "NETWORK", status: 0 });
    expect(timeoutSpy).toHaveBeenCalledWith(POLL_TIMEOUT_MS);
    timeoutSpy.mockRestore();
  });

  it("reports a request the Vercel firewall blocked as RATE_LIMITED with a readable message", async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ error: { code: "403", message: "Forbidden", id: "lhr1::abc" } }), {
        status: 403,
        headers: { "content-type": "application/json", "x-vercel-mitigated": "deny" },
      }),
    );

    const error = await api.joinRoom("ABCD", "Ann").catch((e: unknown) => e);

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({
      code: "RATE_LIMITED",
      message: "Too many tries from this network. Wait a minute, then try again.",
      status: 403,
    });
  });

  it("reports a response that isn't JSON as INTERNAL", async () => {
    fetchMock.mockResolvedValueOnce(new Response("<html>Bad gateway</html>", { status: 502 }));

    await expect(api.getState("ABCD", "tok")).rejects.toMatchObject({ code: "INTERNAL", status: 502 });
  });
});

describe("routes", () => {
  const cases: Array<[string, () => Promise<unknown>, string, string, unknown]> = [
    ["createRoom", () => api.createRoom("Ann"), "POST", "/api/rooms", { name: "Ann" }],
    ["joinRoom", () => api.joinRoom("ABCD", "Bo"), "POST", "/api/rooms/ABCD/join", { name: "Bo" }],
    ["getState", () => api.getState("ABCD", "t"), "GET", "/api/rooms/ABCD", undefined],
    [
      "updateSettings",
      () => api.updateSettings("ABCD", "t", { roleCounts: null }),
      "PATCH",
      "/api/rooms/ABCD/settings",
      { roleCounts: null },
    ],
    ["start", () => api.start("ABCD", "t"), "POST", "/api/rooms/ABCD/start", {}],
    ["ready", () => api.ready("ABCD", "t"), "POST", "/api/rooms/ABCD/ready", {}],
    ["act", () => api.act("ABCD", "t", "p2"), "POST", "/api/rooms/ABCD/act", { targetId: "p2" }],
    ["readyToVote", () => api.readyToVote("ABCD", "t"), "POST", "/api/rooms/ABCD/ready-to-vote", {}],
    ["endDiscussion", () => api.endDiscussion("ABCD", "t"), "POST", "/api/rooms/ABCD/end-discussion", {}],
    ["advance", () => api.advance("ABCD", "t"), "POST", "/api/rooms/ABCD/advance", {}],
    [
      "transferHost",
      () => api.transferHost("ABCD", "t", "p2"),
      "POST",
      "/api/rooms/ABCD/transfer-host",
      { newHostId: "p2" },
    ],
    ["removePlayer", () => api.removePlayer("ABCD", "t", "p2"), "POST", "/api/rooms/ABCD/remove", { targetId: "p2" }],
    ["vote", () => api.vote("ABCD", "t", "skip"), "POST", "/api/rooms/ABCD/vote", { choice: "skip" }],
    ["playAgain", () => api.playAgain("ABCD", "t"), "POST", "/api/rooms/ABCD/play-again", {}],
    ["leave", () => api.leave("ABCD", "t"), "POST", "/api/rooms/ABCD/leave", {}],
  ];

  it.each(cases)("%s calls %s %s", async (_name, call, method, path, body) => {
    respondWith({ ok: true, data: {} });

    await call();

    const { path: calledPath, init } = lastCall();
    expect(init.method).toBe(method);
    expect(calledPath).toBe(path);
    expect(init.body).toBe(body === undefined ? undefined : JSON.stringify(body));
  });

  it("escapes the room code in the path", async () => {
    respondWith({ ok: true, data: {} });

    await api.getState("A/B?", "t");

    expect(lastCall().path).toBe("/api/rooms/A%2FB%3F");
  });
});
