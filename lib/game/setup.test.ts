import { describe, expect, it } from "vitest";
import { MAX_PLAYERS, MIN_PLAYERS } from "./constants";
import {
  balanceHint,
  recommendedRoleCounts,
  roleCountRangeErrors,
  validateSetup,
  villagerCount,
} from "./setup";
import type { RoleCounts } from "./types";

const counts = (mafia: number, doctor = 1, detective = 1): RoleCounts => ({
  mafia,
  doctor,
  detective,
});

const INSTANT_MAFIA_WIN = "Mafia must be fewer than everyone else, or they win instantly.";

describe("recommendedRoleCounts", () => {
  it.each([
    [4, 1],
    [5, 1],
    [7, 1],
    [8, 2],
    [12, 3],
  ])("recommends ~1 mafia per 4 players for %i players", (players, mafia) => {
    expect(recommendedRoleCounts(players)).toEqual(counts(mafia));
  });

  it("never recommends fewer than 1 mafia", () => {
    expect(recommendedRoleCounts(1).mafia).toBe(1);
  });

  it("leaves out the detective below 4 players and the doctor below 3", () => {
    expect(recommendedRoleCounts(3)).toEqual(counts(1, 1, 0));
    expect(recommendedRoleCounts(2)).toEqual(counts(1, 0, 0));
  });

  it("always recommends a valid setup from the minimum player count upward", () => {
    for (let players = MIN_PLAYERS; players <= MAX_PLAYERS; players++) {
      expect(validateSetup(players, recommendedRoleCounts(players))).toEqual([]);
    }
  });
});

describe("villagerCount", () => {
  it("fills the seats left after special roles", () => {
    expect(villagerCount(8, counts(2))).toBe(4);
  });

  it("is zero when special roles fill every seat", () => {
    expect(villagerCount(5, counts(1, 2, 2))).toBe(0);
  });
});

describe("validateSetup", () => {
  it("accepts a standard setup", () => {
    expect(validateSetup(6, counts(1))).toEqual([]);
  });

  it("rejects fewer than 4 players", () => {
    expect(validateSetup(3, counts(1, 0, 0))).toEqual([
      "Need at least 4 players (currently 3).",
    ]);
  });

  it.each([counts(1), counts(1, 0, 0), counts(1, 2, 1)])(
    "accepts 4 players with %o",
    (setup) => {
      expect(validateSetup(4, setup)).toEqual([]);
    },
  );

  it("rejects 2 mafia among 4 players, since they would win instantly", () => {
    expect(validateSetup(4, counts(2, 0, 0))).toContain(INSTANT_MAFIA_WIN);
  });

  it.each([
    [counts(0), "Mafia count must be between 1 and 20."],
    [counts(1.5, 0, 0), "Mafia count must be between 1 and 20."],
    [counts(1, 3, 0), "Doctor count must be between 0 and 2."],
    [counts(1, -1, 0), "Doctor count must be between 0 and 2."],
    [counts(1, 0, 3), "Detective count must be between 0 and 2."],
  ])("rejects out-of-range counts %o", (setup, message) => {
    expect(validateSetup(8, setup)).toContain(message);
  });

  it("rejects more special roles than players", () => {
    expect(validateSetup(5, counts(2, 2, 2))).toContain(
      "6 special roles but only 5 players.",
    );
  });

  it("rejects mafia equal to non-mafia, since mafia would win instantly", () => {
    expect(validateSetup(6, counts(3, 0, 0))).toEqual([INSTANT_MAFIA_WIN]);
  });

  it("accepts mafia one fewer than non-mafia", () => {
    expect(validateSetup(7, counts(3, 0, 0))).toEqual([]);
  });

  it("accepts zero doctors and zero detectives (all villagers)", () => {
    expect(validateSetup(5, counts(1, 0, 0))).toEqual([]);
  });

  it("accepts zero villagers", () => {
    expect(validateSetup(5, counts(1, 2, 2))).toEqual([]);
  });

  it("reports every problem at once", () => {
    expect(validateSetup(3, counts(2, 3, 0))).toEqual([
      "Doctor count must be between 0 and 2.",
      "Need at least 4 players (currently 3).",
      "5 special roles but only 3 players.",
      INSTANT_MAFIA_WIN,
    ]);
  });
});

describe("roleCountRangeErrors", () => {
  it("is empty for in-range counts regardless of player count", () => {
    expect(roleCountRangeErrors(counts(5, 2, 2))).toEqual([]);
  });
});

describe("balanceHint", () => {
  it.each([
    [10, 1, "Village-favoured"],
    [8, 2, "Balanced"],
    [5, 1, "Balanced"],
    [7, 3, "Mafia-favoured"],
    [0, 0, "Balanced"],
  ] as const)("rates %i players with %i mafia as %s", (players, mafia, hint) => {
    expect(balanceHint(players, mafia)).toBe(hint);
  });
});
