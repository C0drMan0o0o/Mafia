import { describe, expect, it } from "vitest";
import {
  balanceHint,
  recommendedRoleCounts,
  validateRoleCounts,
  villagerCount,
} from "./roleSetup";
import type { RoleCounts } from "./types";

const counts = (mafia: number, doctor = 1, detective = 1): RoleCounts => ({
  mafia,
  doctor,
  detective,
});

describe("recommendedRoleCounts", () => {
  it.each([
    [5, 1],
    [7, 1],
    [8, 2],
    [11, 2],
    [12, 3],
    [16, 4],
  ])("gives %i players %i mafia, 1 doctor and 1 detective", (players, mafia) => {
    expect(recommendedRoleCounts(players)).toEqual(counts(mafia));
  });

  it("never recommends fewer than 1 mafia", () => {
    expect(recommendedRoleCounts(2).mafia).toBe(1);
  });

  it.each([5, 6, 7, 8, 9, 10, 12, 15, 20])(
    "recommends a valid setup for %i players",
    (players) => {
      expect(validateRoleCounts(recommendedRoleCounts(players), players)).toEqual([]);
    },
  );
});

describe("villagerCount", () => {
  it("fills the seats left after special roles", () => {
    expect(villagerCount(counts(2), 8)).toBe(4);
  });

  it("is zero when special roles fill every seat", () => {
    expect(villagerCount(counts(2, 2, 1), 5)).toBe(0);
  });
});

describe("validateRoleCounts", () => {
  it("accepts a standard setup", () => {
    expect(validateRoleCounts(counts(2), 8)).toEqual([]);
  });

  it.each([
    ["no doctors or detectives", counts(1, 0, 0)],
    ["two doctors and two detectives", counts(1, 2, 2)],
  ])("accepts %s", (_label, setup) => {
    expect(validateRoleCounts(setup, 6)).toEqual([]);
  });

  it("accepts a setup with no villagers", () => {
    expect(validateRoleCounts(counts(2, 2, 1), 5)).toEqual([]);
  });

  it("requires at least one mafia", () => {
    expect(validateRoleCounts(counts(0), 6)).toEqual(["noMafia"]);
  });

  it.each([-1, 3])("rejects %i doctors", (doctor) => {
    expect(validateRoleCounts(counts(1, doctor, 1), 8)).toEqual([
      "doctorsOutOfRange",
    ]);
  });

  it.each([-1, 3])("rejects %i detectives", (detective) => {
    expect(validateRoleCounts(counts(1, 1, detective), 8)).toEqual([
      "detectivesOutOfRange",
    ]);
  });

  it("rejects more special roles than players", () => {
    expect(validateRoleCounts(counts(2, 2, 2), 5)).toEqual([
      "tooManySpecialRoles",
    ]);
  });

  it("rejects mafia equal to everyone else", () => {
    expect(validateRoleCounts(counts(3), 6)).toEqual(["mafiaNotOutnumbered"]);
  });

  it("accepts mafia one short of everyone else", () => {
    expect(validateRoleCounts(counts(3), 7)).toEqual([]);
  });

  it("reports every problem at once", () => {
    expect(validateRoleCounts(counts(4, 3, 0), 6)).toEqual([
      "doctorsOutOfRange",
      "tooManySpecialRoles",
      "mafiaNotOutnumbered",
    ]);
  });

  it("rejects counts that aren't whole numbers", () => {
    expect(validateRoleCounts(counts(1.5), 8)).toEqual(["notWholeNumbers"]);
  });
});

describe("balanceHint", () => {
  it.each([
    [counts(1), 7, "villageFavoured"],
    [counts(1), 6, "balanced"],
    [counts(2), 8, "balanced"],
    [counts(2), 6, "balanced"],
    [counts(3), 8, "mafiaFavoured"],
  ] as const)("rates %o with %i players as %s", (setup, players, hint) => {
    expect(balanceHint(setup, players)).toBe(hint);
  });
});
