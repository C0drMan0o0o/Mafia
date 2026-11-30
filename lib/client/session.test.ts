import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  clearSeat,
  parseSeat,
  pinSeat,
  readLastRoom,
  readSavedName,
  readSeatRaw,
  saveName,
  saveSeat,
  subscribeToSession,
} from "./session";

/** A minimal in-memory Web Storage, so these tests run without a browser. */
class MemoryStorage implements Storage {
  private items = new Map<string, string>();
  get length() {
    return this.items.size;
  }
  clear() {
    this.items.clear();
  }
  getItem(key: string) {
    return this.items.get(key) ?? null;
  }
  key(index: number) {
    return [...this.items.keys()][index] ?? null;
  }
  removeItem(key: string) {
    this.items.delete(key);
  }
  setItem(key: string, value: string) {
    this.items.set(key, value);
  }
}

let tab: MemoryStorage;
let shared: MemoryStorage;
let win: EventTarget;

const ann = { playerId: "p1", token: "token-ann" };
const bo = { playerId: "p2", token: "token-bo" };

/** Opens another tab in the same browser: its own sessionStorage, the same localStorage. */
function switchToNewTab(): void {
  tab = new MemoryStorage();
  vi.stubGlobal("sessionStorage", tab);
}

beforeEach(() => {
  tab = new MemoryStorage();
  shared = new MemoryStorage();
  win = new EventTarget();
  vi.stubGlobal("sessionStorage", tab);
  vi.stubGlobal("localStorage", shared);
  vi.stubGlobal("window", win);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("parseSeat", () => {
  it("reads a stored seat", () => {
    expect(parseSeat(JSON.stringify(ann))).toEqual(ann);
  });

  it("drops extra fields", () => {
    expect(parseSeat(JSON.stringify({ ...ann, name: "Ann" }))).toEqual(ann);
  });

  it.each([
    ["nothing stored", null],
    ["an empty string", ""],
    ["broken JSON", "{not json"],
    ["JSON null", "null"],
    ["a missing token", JSON.stringify({ playerId: "p1" })],
    ["a token that isn't a string", JSON.stringify({ playerId: "p1", token: 7 })],
  ])("returns null for %s", (_label, raw) => {
    expect(parseSeat(raw)).toBeNull();
  });
});

describe("saving and reading seats", () => {
  it("stores the seat in this tab and as the shared fallback", () => {
    saveSeat("abcd", ann);

    expect(parseSeat(tab.getItem("mafia:seat:ABCD"))).toEqual(ann);
    expect(parseSeat(shared.getItem("mafia:seat:ABCD"))).toEqual(ann);
  });

  it("reads a seat whatever the case of the code", () => {
    saveSeat("ABCD", ann);

    expect(parseSeat(readSeatRaw("abcd"))).toEqual(ann);
  });

  it("restores the seat in a new tab from the shared fallback", () => {
    saveSeat("ABCD", ann);

    switchToNewTab();

    expect(parseSeat(readSeatRaw("ABCD"))).toEqual(ann);
  });

  it("keeps each tab's own seat when two players join from one browser", () => {
    saveSeat("ABCD", ann);
    const annTab = tab;
    switchToNewTab();
    saveSeat("ABCD", bo);

    expect(parseSeat(readSeatRaw("ABCD"))).toEqual(bo);
    tab = annTab;
    vi.stubGlobal("sessionStorage", annTab);
    expect(parseSeat(readSeatRaw("ABCD"))).toEqual(ann);
  });

  it("returns null when this browser has no seat in the room", () => {
    expect(readSeatRaw("ABCD")).toBeNull();
  });
});

describe("pinSeat", () => {
  it("pins the fallback seat to a tab that has none", () => {
    saveSeat("ABCD", ann);
    switchToNewTab();

    pinSeat("ABCD", JSON.stringify(ann));
    shared.setItem("mafia:seat:ABCD", JSON.stringify(bo));

    expect(parseSeat(readSeatRaw("ABCD"))).toEqual(ann);
  });

  it("never replaces the seat a tab already has", () => {
    saveSeat("ABCD", ann);

    pinSeat("ABCD", JSON.stringify(bo));

    expect(parseSeat(readSeatRaw("ABCD"))).toEqual(ann);
  });
});

describe("clearSeat", () => {
  it("forgets the seat in this tab and the shared fallback", () => {
    saveSeat("ABCD", ann);

    clearSeat("abcd");

    expect(readSeatRaw("ABCD")).toBeNull();
    expect(shared.getItem("mafia:seat:ABCD")).toBeNull();
    expect(readLastRoom()).toBeNull();
  });

  it("leaves another tab's newer seat in the shared fallback", () => {
    saveSeat("ABCD", ann);
    const annTab = tab;
    switchToNewTab();
    saveSeat("ABCD", bo);
    vi.stubGlobal("sessionStorage", annTab);

    clearSeat("ABCD");

    expect(parseSeat(shared.getItem("mafia:seat:ABCD"))).toEqual(bo);
    expect(shared.getItem("mafia:lastRoom")).toBe("ABCD");
  });

  it("never falls back to another player's seat in the tab that left", () => {
    saveSeat("ABCD", ann);
    const annTab = tab;
    switchToNewTab();
    saveSeat("ABCD", bo);
    vi.stubGlobal("sessionStorage", annTab);

    clearSeat("ABCD");

    expect(readSeatRaw("ABCD")).toBeNull();
    expect(readLastRoom()).toBeNull();
  });

  it("never pins another player's seat in the tab that left", () => {
    saveSeat("ABCD", ann);
    shared.setItem("mafia:seat:ABCD", JSON.stringify(bo));
    clearSeat("ABCD");

    pinSeat("ABCD", JSON.stringify(bo));

    expect(readSeatRaw("ABCD")).toBeNull();
  });

  it("lets the tab that left take a new seat", () => {
    saveSeat("ABCD", ann);
    clearSeat("ABCD");

    saveSeat("ABCD", bo);

    expect(parseSeat(readSeatRaw("ABCD"))).toEqual(bo);
  });

  it("still restores the shared seat in a brand-new tab", () => {
    saveSeat("ABCD", ann);
    const annTab = tab;
    switchToNewTab();
    saveSeat("ABCD", bo);
    vi.stubGlobal("sessionStorage", annTab);
    clearSeat("ABCD");

    switchToNewTab();

    expect(parseSeat(readSeatRaw("ABCD"))).toEqual(bo);
  });

  it("keeps the last room when it is a different room", () => {
    saveSeat("ABCD", ann);
    saveSeat("WXYZ", bo);

    clearSeat("ABCD");

    expect(readLastRoom()).toBe("WXYZ");
  });
});

describe("readLastRoom", () => {
  it("returns the most recent room with a seat", () => {
    saveSeat("abcd", ann);

    expect(readLastRoom()).toBe("ABCD");
  });

  it("returns null when the last room's seat is gone", () => {
    saveSeat("ABCD", ann);
    tab.clear();
    shared.removeItem("mafia:seat:ABCD");

    expect(readLastRoom()).toBeNull();
  });
});

describe("saved name", () => {
  it("is empty until a name is saved", () => {
    expect(readSavedName()).toBe("");
  });

  it("remembers the last name used", () => {
    saveName("Ann");

    expect(readSavedName()).toBe("Ann");
  });
});

describe("subscribeToSession", () => {
  it("fires when this tab saves or clears a seat", () => {
    const callback = vi.fn();
    subscribeToSession(callback);

    saveSeat("ABCD", ann);
    clearSeat("ABCD");

    expect(callback).toHaveBeenCalledTimes(2);
  });

  it("fires when another tab changes storage", () => {
    const callback = vi.fn();
    subscribeToSession(callback);

    win.dispatchEvent(new Event("storage"));

    expect(callback).toHaveBeenCalledOnce();
  });

  it("stops firing once unsubscribed", () => {
    const callback = vi.fn();
    const unsubscribe = subscribeToSession(callback);

    unsubscribe();
    saveSeat("ABCD", ann);
    win.dispatchEvent(new Event("storage"));

    expect(callback).not.toHaveBeenCalled();
  });
});
