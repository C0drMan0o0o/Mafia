import { describe, expect, it } from "vitest";
import { isNightComplete, mafiaTarget, validNightTargets } from "./night";
import { applyAction } from "./reducer";
import { act, ctx, errorCode, nightWith } from "./test-utils";
import type { GameState, PlayerId } from "./types";

const night = (state: GameState, playerId: PlayerId, targetId: PlayerId) =>
  act(state, { type: "nightAction", playerId, targetId });

const nightError = (state: GameState, playerId: PlayerId, targetId: PlayerId) =>
  errorCode(applyAction(state, { type: "nightAction", playerId, targetId }, ctx()));

const kill = (state: GameState, playerId: PlayerId): GameState => ({
  ...state,
  players: state.players.map((p) => (p.id === playerId ? { ...p, alive: false } : p)),
});

/** The night after `state`, with `doctorId` having protected `targetId` the night before. */
const nextNight = (state: GameState, round: number, doctorId: PlayerId, targetId: PlayerId): GameState => ({
  ...state,
  round,
  night: { mafiaVotes: {}, protections: {}, investigated: [] },
  lastProtections: { [doctorId]: { targetId, round: 1 } },
});

describe("mafia", () => {
  const twoMafia = () => nightWith(["mafia", "mafia", "villager", "villager", "villager", "villager", "villager"]);

  it("records each mafia member's pick", () => {
    const state = night(twoMafia(), "p1", "p3");
    expect(state.night.mafiaVotes).toEqual({ p1: "p3" });
  });

  it("can target any living non-mafia player", () => {
    const state = kill(twoMafia(), "p7");
    expect(validNightTargets(state, "p1")).toEqual(["p3", "p4", "p5", "p6"]);
  });

  it("cannot target a fellow mafia member", () => {
    expect(nightError(twoMafia(), "p1", "p2")).toBe("INVALID_TARGET");
  });

  it("can change their pick until the night ends", () => {
    const state = night(night(twoMafia(), "p1", "p3"), "p1", "p4");
    expect(state.night.mafiaVotes.p1).toBe("p4");
  });

  it("needs a strict majority of living mafia: a 1–1 split picks nobody", () => {
    const state = night(night(twoMafia(), "p1", "p3"), "p2", "p4");
    expect(mafiaTarget(state)).toBeNull();
  });

  it("picks nobody without any votes", () => {
    expect(mafiaTarget(twoMafia())).toBeNull();
  });

  it("2 of 3 mafia agreeing is a majority", () => {
    let state = nightWith(["mafia", "mafia", "mafia", "villager", "villager", "villager", "villager", "villager", "villager"]);
    state = night(state, "p1", "p5");
    state = night(state, "p2", "p5");
    state = night(state, "p3", "p6");
    expect(mafiaTarget(state)).toBe("p5");
  });

  it("counts only living mafia towards the majority", () => {
    const state = night(kill(twoMafia(), "p2"), "p1", "p3");
    expect(mafiaTarget(state)).toBe("p3");
  });

  it("villagers and dead players cannot act", () => {
    const state = nightWith(["mafia", "doctor", "detective", "villager", "villager", "villager"]);
    expect(nightError(state, "p4", "p5")).toBe("NOT_ALLOWED");
    expect(nightError(kill(state, "p2"), "p2", "p5")).toBe("NOT_ALLOWED");
  });

  it("is rejected outside the night", () => {
    const day: GameState = { ...twoMafia(), phase: "day" };
    expect(nightError(day, "p1", "p3")).toBe("WRONG_PHASE");
  });
});

describe("doctor", () => {
  const withDoctor = (settings = {}) =>
    nightWith(["mafia", "doctor", "villager", "villager", "villager", "villager"], settings);

  it("protects a living player and can change their choice", () => {
    const state = night(night(withDoctor(), "p2", "p3"), "p2", "p4");
    expect(state.night.protections).toEqual({ p2: "p4" });
  });

  it("cannot protect a dead player", () => {
    expect(nightError(kill(withDoctor(), "p3"), "p2", "p3")).toBe("INVALID_TARGET");
  });

  it("can protect themselves when the host allows it", () => {
    expect(night(withDoctor({ doctorCanSelfProtect: true }), "p2", "p2").night.protections.p2).toBe("p2");
  });

  it("cannot protect themselves when the host disallows it", () => {
    expect(nightError(withDoctor({ doctorCanSelfProtect: false }), "p2", "p2")).toBe("INVALID_TARGET");
  });

  it("cannot protect the same player two nights in a row by default", () => {
    const state = nextNight(withDoctor(), 2, "p2", "p4");
    expect(nightError(state, "p2", "p4")).toBe("INVALID_TARGET");
    expect(night(state, "p2", "p5").night.protections.p2).toBe("p5");
  });

  it("may protect the same player again after skipping a night", () => {
    const state = nextNight(withDoctor(), 3, "p2", "p4");
    expect(night(state, "p2", "p4").night.protections.p2).toBe("p4");
  });

  it("can repeat protection when the host allows it", () => {
    const state = nextNight(withDoctor({ doctorCanRepeatProtect: true }), 2, "p2", "p4");
    expect(night(state, "p2", "p4").night.protections.p2).toBe("p4");
  });

  it("with two doctors, each protects independently", () => {
    let state = nightWith(["mafia", "doctor", "doctor", "villager", "villager", "villager", "villager"]);
    state = night(state, "p2", "p5");
    state = night(state, "p3", "p4");
    expect(state.night.protections).toEqual({ p2: "p5", p3: "p4" });
  });
});

describe("detective", () => {
  const withDetective = () => nightWith(["mafia", "detective", "villager", "villager", "villager", "villager"]);

  it("learns Mafia / Not Mafia immediately", () => {
    expect(night(withDetective(), "p2", "p1").investigations).toEqual([
      { detectiveId: "p2", targetId: "p1", round: 1, isMafia: true },
    ]);
  });

  it("can investigate only once per night", () => {
    expect(nightError(night(withDetective(), "p2", "p3"), "p2", "p1")).toBe("NOT_ALLOWED");
  });

  it("cannot investigate themselves", () => {
    expect(nightError(withDetective(), "p2", "p2")).toBe("INVALID_TARGET");
  });

  it("with two detectives, each gets their own result", () => {
    let state = nightWith(["mafia", "detective", "detective", "villager", "villager", "villager", "villager"]);
    state = night(state, "p2", "p1");
    state = night(state, "p3", "p4");
    expect(state.investigations).toEqual([
      { detectiveId: "p2", targetId: "p1", round: 1, isMafia: true },
      { detectiveId: "p3", targetId: "p4", round: 1, isMafia: false },
    ]);
  });
});

describe("isNightComplete", () => {
  it("waits for every living night role", () => {
    let state = nightWith(["mafia", "doctor", "detective", "detective", "villager", "villager", "villager"]);
    state = night(state, "p1", "p5");
    state = night(state, "p2", "p6");
    state = night(state, "p3", "p5");
    expect(isNightComplete(state)).toBe(false);

    expect(isNightComplete(night(state, "p4", "p6"))).toBe(true);
  });

  it("skips roles nobody has: with zero doctors or detectives only the mafia act", () => {
    const state = nightWith(["mafia", "villager", "villager", "villager", "villager"]);
    expect(isNightComplete(night(state, "p1", "p3"))).toBe(true);
  });

  it("does not wait for dead night roles", () => {
    const state = kill(nightWith(["mafia", "doctor", "villager", "villager", "villager"]), "p2");
    expect(isNightComplete(night(state, "p1", "p3"))).toBe(true);
  });
});
