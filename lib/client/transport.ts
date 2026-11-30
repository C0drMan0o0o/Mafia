import type { PlayerView } from "@/lib/game/types";
import { api, ApiError } from "./api";

/**
 * How room updates reach the client. The UI only depends on this interface,
 * so polling can be swapped for WebSockets (or SSE) without touching
 * components or game logic.
 */
export interface RoomTransport {
  subscribe(listener: RoomListener): () => void;
  /** Ask for an update now, e.g. right after the tab becomes visible. */
  refresh(): void;
}

export interface ViewTiming {
  /** When the request was sent; lets callers drop responses older than their own actions. */
  requestedAt: number;
  receivedAt: number;
}

export interface RoomListener {
  onView(view: PlayerView, timing: ViewTiming): void;
  onError(error: ApiError): void;
}

export const POLL_INTERVAL_MS = 1500;
export const HIDDEN_POLL_INTERVAL_MS = 5000;

export function createPollingTransport(code: string, token: string, intervalMs = POLL_INTERVAL_MS): RoomTransport {
  const listeners = new Set<RoomListener>();
  let timer: ReturnType<typeof setTimeout> | null = null;
  let inFlight = false;
  let stopped = true;

  const schedule = () => {
    if (stopped) return;
    const delay = document.visibilityState === "hidden" ? HIDDEN_POLL_INTERVAL_MS : intervalMs;
    timer = setTimeout(poll, delay);
  };

  const poll = async () => {
    if (inFlight || stopped) return;
    if (timer) clearTimeout(timer);
    inFlight = true;
    const requestedAt = Date.now();
    try {
      const view = await api.getState(code, token);
      const timing = { requestedAt, receivedAt: Date.now() };
      listeners.forEach((l) => l.onView(view, timing));
    } catch (error: unknown) {
      const apiError = error instanceof ApiError ? error : new ApiError("INTERNAL", "Unexpected error.", 0);
      listeners.forEach((l) => l.onError(apiError));
    } finally {
      inFlight = false;
      schedule();
    }
  };

  const onVisible = () => {
    if (document.visibilityState === "visible") void poll();
  };

  return {
    subscribe(listener) {
      listeners.add(listener);
      if (stopped) {
        stopped = false;
        document.addEventListener("visibilitychange", onVisible);
        void poll();
      }
      return () => {
        listeners.delete(listener);
        if (listeners.size === 0) {
          stopped = true;
          if (timer) clearTimeout(timer);
          document.removeEventListener("visibilitychange", onVisible);
        }
      };
    },
    refresh() {
      void poll();
    },
  };
}
