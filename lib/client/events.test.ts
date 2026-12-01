import { describe, expect, it } from "vitest";
import type { GameEvent } from "@/lib/game/types";
import { recentRemovals } from "./events";

const removed = (playerId: string, round: number): GameEvent => ({ kind: "removed", round, playerId, revealedRole: null });
const night = (round: number): GameEvent => ({ kind: "nightResult", round, killedId: null, savedId: null, revealedRole: null });
const vote = (round: number): GameEvent => ({
  kind: "voteResult",
  round,
  outcome: "skipped",
  eliminatedId: null,
  revealedRole: null,
});

describe("recentRemovals", () => {
  it("shows a removal before any result", () => {
    expect(recentRemovals([removed("p1", 0)])).toEqual([removed("p1", 0)]);
  });

  it("keeps showing a removal that ended the phase, beside that phase's result", () => {
    expect(recentRemovals([night(1), removed("p2", 1), vote(1)])).toEqual([removed("p2", 1)]);
  });

  it("shows a removal made after the latest result", () => {
    expect(recentRemovals([night(1), vote(1), removed("p3", 2)])).toEqual([removed("p3", 2)]);
  });

  it("drops a removal once a second result has followed it", () => {
    expect(recentRemovals([removed("p1", 0), night(1), vote(1)])).toEqual([]);
  });
});
