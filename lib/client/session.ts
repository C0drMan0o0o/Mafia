/**
 * The player's seat (id + secret token) per room.
 *
 * Each tab keeps its own copy in sessionStorage, so several players can sit in
 * one browser (e.g. incognito tabs, which share localStorage) without a later
 * join taking over earlier tabs. localStorage holds the most recent seat as a
 * fallback, so reopening the room in a new tab or after a restart still works.
 */

export interface StoredSeat {
  playerId: string;
  token: string;
}

const SEAT_PREFIX = "mafia:seat:";
const NAME_KEY = "mafia:name";
const LAST_ROOM_KEY = "mafia:lastRoom";
const CHANGE_EVENT = "mafia:session";

/**
 * Left in a tab's sessionStorage when it gives up its seat, so the tab doesn't
 * fall back to the shared copy, which may be another player's seat in the room.
 */
const RELEASED = "";

const seatKey = (code: string) => `${SEAT_PREFIX}${code.toUpperCase()}`;

export function readSeatRaw(code: string): string | null {
  const key = seatKey(code);
  const own = sessionStorage.getItem(key);
  if (own === RELEASED) return null;
  return own ?? localStorage.getItem(key);
}

/** Ties this tab to the seat it is showing, so other tabs' joins can't change it. */
export function pinSeat(code: string, raw: string): void {
  const key = seatKey(code);
  if (sessionStorage.getItem(key) === null) sessionStorage.setItem(key, raw);
}

export function parseSeat(raw: string | null): StoredSeat | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as Partial<StoredSeat>;
    return typeof value.playerId === "string" && typeof value.token === "string"
      ? { playerId: value.playerId, token: value.token }
      : null;
  } catch {
    return null;
  }
}

export function saveSeat(code: string, seat: StoredSeat): void {
  const raw = JSON.stringify(seat);
  sessionStorage.setItem(seatKey(code), raw);
  localStorage.setItem(seatKey(code), raw);
  localStorage.setItem(LAST_ROOM_KEY, code.toUpperCase());
  notify();
}

/** Forgets this tab's seat; the shared fallback goes too only if it is the same seat. */
export function clearSeat(code: string): void {
  const key = seatKey(code);
  const mine = sessionStorage.getItem(key);
  sessionStorage.setItem(key, RELEASED);
  if (mine === null || localStorage.getItem(key) === mine) {
    localStorage.removeItem(key);
    if (localStorage.getItem(LAST_ROOM_KEY) === code.toUpperCase()) localStorage.removeItem(LAST_ROOM_KEY);
  }
  notify();
}

export function readLastRoom(): string | null {
  const code = localStorage.getItem(LAST_ROOM_KEY);
  return code && readSeatRaw(code) ? code : null;
}

export function readSavedName(): string {
  return localStorage.getItem(NAME_KEY) ?? "";
}

export function saveName(name: string): void {
  localStorage.setItem(NAME_KEY, name);
}

/** For useSyncExternalStore: fires on changes in this tab and in other tabs. */
export function subscribeToSession(callback: () => void): () => void {
  window.addEventListener("storage", callback);
  window.addEventListener(CHANGE_EVENT, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(CHANGE_EVENT, callback);
  };
}

function notify(): void {
  window.dispatchEvent(new Event(CHANGE_EVENT));
}
