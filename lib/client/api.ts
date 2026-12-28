import type { PlayerView, SettingsPatch, VoteChoice } from "@/lib/game/types";

export interface Seat {
  code: string;
  playerId: string;
  token: string;
  view: PlayerView;
}

type Envelope<T> = { ok: true; data: T } | { ok: false; error: { code: string; message: string } };

export class ApiError extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

/** A poll with no answer by now is given up, so one stuck request can't stop the updates. */
export const POLL_TIMEOUT_MS = 10_000;

type RequestOptions = { method?: string; body?: unknown; token?: string; timeoutMs?: number };

async function request<T>(path: string, init: RequestOptions = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, {
      method: init.method ?? "GET",
      cache: "no-store",
      headers: {
        ...(init.body !== undefined ? { "content-type": "application/json" } : {}),
        ...(init.token ? { authorization: `Bearer ${init.token}` } : {}),
      },
      body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
      signal: init.timeoutMs !== undefined ? AbortSignal.timeout(init.timeoutMs) : undefined,
    });
  } catch {
    throw new ApiError("NETWORK", "Can't reach the server. Check your connection.", 0);
  }
  // The Vercel Firewall rate-limits creating and joining rooms per IP. Its
  // blocked responses carry this header instead of the app's envelope.
  if (response.headers.has("x-vercel-mitigated")) {
    throw new ApiError("RATE_LIMITED", "Too many tries from this network. Wait a minute, then try again.", response.status);
  }
  const envelope = (await response.json().catch(() => null)) as Envelope<T> | null;
  if (!envelope) throw new ApiError("INTERNAL", "Unexpected response from the server.", response.status);
  if (!envelope.ok) throw new ApiError(envelope.error.code, envelope.error.message, response.status);
  return envelope.data;
}

const room = (code: string, action = "") => `/api/rooms/${encodeURIComponent(code)}${action ? `/${action}` : ""}`;

/** Typed client for every API route. Actions return the caller's fresh view. */
export const api = {
  createRoom: (name: string) => request<Seat>("/api/rooms", { method: "POST", body: { name } }),
  joinRoom: (code: string, name: string) => request<Seat>(room(code, "join"), { method: "POST", body: { name } }),
  getState: (code: string, token: string) => request<PlayerView>(room(code), { token, timeoutMs: POLL_TIMEOUT_MS }),

  updateSettings: (code: string, token: string, patch: SettingsPatch) =>
    request<PlayerView>(room(code, "settings"), { method: "PATCH", token, body: patch }),
  start: (code: string, token: string) => request<PlayerView>(room(code, "start"), { method: "POST", token, body: {} }),
  ready: (code: string, token: string) => request<PlayerView>(room(code, "ready"), { method: "POST", token, body: {} }),
  act: (code: string, token: string, targetId: string) =>
    request<PlayerView>(room(code, "act"), { method: "POST", token, body: { targetId } }),
  readyToVote: (code: string, token: string) =>
    request<PlayerView>(room(code, "ready-to-vote"), { method: "POST", token, body: {} }),
  endDiscussion: (code: string, token: string) =>
    request<PlayerView>(room(code, "end-discussion"), { method: "POST", token, body: {} }),
  advance: (code: string, token: string) =>
    request<PlayerView>(room(code, "advance"), { method: "POST", token, body: {} }),
  transferHost: (code: string, token: string, newHostId: string) =>
    request<PlayerView>(room(code, "transfer-host"), { method: "POST", token, body: { newHostId } }),
  removePlayer: (code: string, token: string, targetId: string) =>
    request<PlayerView>(room(code, "remove"), { method: "POST", token, body: { targetId } }),
  vote: (code: string, token: string, choice: VoteChoice) =>
    request<PlayerView>(room(code, "vote"), { method: "POST", token, body: { choice } }),
  playAgain: (code: string, token: string) =>
    request<PlayerView>(room(code, "play-again"), { method: "POST", token, body: {} }),
  leave: (code: string, token: string) =>
    request<{ left: true }>(room(code, "leave"), { method: "POST", token, body: {} }),
};
