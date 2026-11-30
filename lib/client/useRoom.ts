"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import type { PlayerView } from "@/lib/game/types";
import { ApiError } from "./api";
import { clockOffset as measureClockOffset } from "./countdown";
import { clearSeat, parseSeat, pinSeat, readSeatRaw, subscribeToSession, type StoredSeat } from "./session";
import { createPollingTransport } from "./transport";

/** Errors that mean this browser no longer has a valid seat in the room. */
const SEAT_LOST = new Set(["UNAUTHORIZED", "NOT_FOUND"]);

export type RoomStatus = "loading" | "no-seat" | "ready" | "lost";

export interface RoomHandle {
  status: RoomStatus;
  view: PlayerView | null;
  /** Server clock minus this device's clock (ms), for countdowns. */
  clockOffset: number;
  seat: StoredSeat | null;
  connectionError: string | null;
  lostReason: string | null;
  actionError: string | null;
  isPending: boolean;
  /** Runs an API call with this seat's token and shows the returned view. */
  perform: (call: (token: string) => Promise<PlayerView>) => Promise<boolean>;
  clearActionError: () => void;
}

export function isSeatLost(error: ApiError): boolean {
  return SEAT_LOST.has(error.code);
}

/** A poll sent before the player's last action finished may predate it, so it is dropped. */
export function isStale(requestedAt: number, lastActionAt: number): boolean {
  return requestedAt < lastActionAt;
}

/**
 * `rawSeat` is `undefined` until storage can be read (on the server and during
 * hydration), and `null` when this browser has no seat in the room.
 */
export function roomStatus(
  rawSeat: string | null | undefined,
  seat: StoredSeat | null,
  lostReason: string | null,
  hasView: boolean,
): RoomStatus {
  if (rawSeat === undefined) return "loading";
  if (!seat) return lostReason ? "lost" : "no-seat";
  return hasView ? "ready" : "loading";
}

export function useRoom(code: string): RoomHandle {
  const rawSeat = useSyncExternalStore(
    subscribeToSession,
    () => readSeatRaw(code),
    () => undefined,
  );
  const seat = useMemo(() => (rawSeat === undefined ? null : parseSeat(rawSeat)), [rawSeat]);
  const token = seat?.token ?? null;

  const [view, setView] = useState<PlayerView | null>(null);
  const [clockOffset, setClockOffset] = useState(0);
  const [connectionError, setConnectionError] = useState<string | null>(null);
  const [lostReason, setLostReason] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [isPending, setIsPending] = useState(false);
  const lastActionAt = useRef(0);

  useEffect(() => {
    if (rawSeat) pinSeat(code, rawSeat);
  }, [code, rawSeat]);

  const transport = useMemo(() => (token ? createPollingTransport(code, token) : null), [code, token]);

  useEffect(() => {
    if (!transport) return;
    return transport.subscribe({
      onView(next, { requestedAt, receivedAt }) {
        if (isStale(requestedAt, lastActionAt.current)) return;
        setView(next);
        setClockOffset(measureClockOffset(next.serverNow, receivedAt));
        setConnectionError(null);
      },
      onError(error) {
        if (isSeatLost(error)) {
          setLostReason(error.message);
          setView(null);
          clearSeat(code);
        } else {
          setConnectionError(error.message);
        }
      },
    });
  }, [transport, code]);

  const perform = useCallback(
    async (call: (token: string) => Promise<PlayerView>) => {
      if (!token) return false;
      setIsPending(true);
      setActionError(null);
      try {
        const next = await call(token);
        lastActionAt.current = Date.now();
        setView(next);
        setClockOffset(measureClockOffset(next.serverNow, lastActionAt.current));
        return true;
      } catch (error: unknown) {
        setActionError(error instanceof ApiError ? error.message : "Something went wrong.");
        transport?.refresh();
        return false;
      } finally {
        setIsPending(false);
      }
    },
    [token, transport],
  );

  const clearActionError = useCallback(() => setActionError(null), []);

  return {
    status: roomStatus(rawSeat, seat, lostReason, view !== null),
    view,
    clockOffset,
    seat,
    connectionError,
    lostReason,
    actionError,
    isPending,
    perform,
    clearActionError,
  };
}
