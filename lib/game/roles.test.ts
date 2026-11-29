import { describe, expect, it } from "vitest";
import { assignRoles, buildRoleDeck, shuffle } from "./roles";
import type { Player } from "./types";

describe("buildRoleDeck", () => {
  it("holds the special roles and fills the rest with villagers", () => {
    expect(buildRoleDeck(6, { mafia: 2, doctor: 1, detective: 0 })).toEqual([
      "mafia",
      "mafia",
      "doctor",
      "villager",
      "villager",
      "villager",
    ]);
  });
});

describe("shuffle", () => {
  it("is deterministic for a given random source and keeps every item", () => {
    const items = [1, 2, 3, 4, 5];
    const once = shuffle(items, () => 0.3);

    expect(shuffle(items, () => 0.3)).toEqual(once);
    expect([...once].sort()).toEqual(items);
  });

  it("does not change the input", () => {
    const items = [1, 2, 3];
    shuffle(items, () => 0);
    expect(items).toEqual([1, 2, 3]);
  });
});

describe("assignRoles", () => {
  it("gives every player a role and brings everyone back to life", () => {
    const players: Player[] = ["a", "b", "c", "d"].map((id) => ({ id, name: id, role: null, alive: false }));
    const dealt = assignRoles(players, { mafia: 1, doctor: 1, detective: 1 }, () => 0);

    expect(dealt.map((p) => p.id)).toEqual(["a", "b", "c", "d"]);
    expect(dealt.every((p) => p.alive && p.role !== null)).toBe(true);
  });
});
