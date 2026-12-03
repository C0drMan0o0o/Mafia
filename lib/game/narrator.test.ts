import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS } from "./constants";
import { applyAction } from "./reducer";
import { effectiveRoleCounts } from "./setup";
import { act, ctx, errorCode, lobbyWith } from "./test-utils";
import type { GameAction, GameState } from "./types";
import { toPlayerView } from "./view";

const narrating = (playerCount: number): GameState =>
  act(lobbyWith(playerCount), { type: "updateSettings", playerId: "p1", patch: { hostIsNarrator: true } });

const start = (state: GameState) => act(state, { type: "start", playerId: "p1" });

const attempt = (state: GameState, action: GameAction) => errorCode(applyAction(state, action, ctx()));

/** p1 narrates; p2–p5 are dealt in, and have all seen their roles. */
const narratedNight = (): GameState =>
  ["p2", "p3", "p4", "p5"].reduce((s, playerId) => act(s, { type: "ready", playerId }), start(narrating(5)));

describe("choosing to narrate", () => {
  it("is off by default: the host plays", () => {
    expect(DEFAULT_SETTINGS.hostIsNarrator).toBe(false);
    expect(start(lobbyWith(4)).players.find((p) => p.id === "p1")?.role).not.toBeNull();
  });

  it("is the host's choice", () => {
    expect(narrating(5).settings.hostIsNarrator).toBe(true);
    expect(attempt(lobbyWith(5), { type: "updateSettings", playerId: "p2", patch: { hostIsNarrator: true } })).toBe(
      "NOT_HOST",
    );
  });

  it("needs five people in the room, the narrator included", () => {
    const result = applyAction(narrating(4), { type: "start", playerId: "p1" }, ctx());

    expect(result.ok).toBe(false);
    expect(!result.ok && result.error).toEqual({
      code: "INVALID_SETUP",
      message: "Need at least 5 people, including the narrator (currently 4).",
    });
    expect(toPlayerView(narrating(4), "p1", 0).lobby?.canStart).toBe(false);
  });

  it("recommends roles for the players who get a card", () => {
    expect(effectiveRoleCounts(lobbyWith(8)).mafia).toBe(2);
    expect(effectiveRoleCounts(narrating(8)).mafia).toBe(1);
  });

  it("counts the players who get a card when custom role counts are set", () => {
    const state = act(narrating(6), {
      type: "updateSettings",
      playerId: "p1",
      patch: { roleCounts: { mafia: 1, doctor: 1, detective: 1 } },
    });
    expect(state.settings.customRoleCounts?.playerCountWhenSet).toBe(5);
  });
});

describe("a narrated game", () => {
  it("deals every player but the host a card", () => {
    const state = start(narrating(5));

    expect(state.narrator).toEqual({ id: "p1", name: "Player 1" });
    expect(state.players.map((p) => p.id)).toEqual(["p2", "p3", "p4", "p5"]);
    expect(state.players.every((p) => p.role !== null)).toBe(true);
    expect(state.phase).toBe("reveal");
  });

  it("starts the night once every player with a card has seen it", () => {
    expect(narratedNight().phase).toBe("night");
  });

  it("leaves the narrator out of the night, the discussion and the vote", () => {
    const night = narratedNight();
    expect(attempt(night, { type: "nightAction", playerId: "p1", targetId: "p2" })).not.toBeNull();

    const day: GameState = { ...night, phase: "day" };
    expect(attempt(day, { type: "readyToVote", playerId: "p1" })).toBe("NOT_ALLOWED");

    const vote: GameState = { ...night, phase: "vote" };
    expect(attempt(vote, { type: "vote", playerId: "p1", choice: "p2" })).toBe("NOT_ALLOWED");
  });

  it("keeps the host controls with the narrator", () => {
    expect(act(narratedNight(), { type: "advancePhase", playerId: "p1" }).phase).toBe("day");
  });

  it("won't let the narrator pass hosting on mid-game", () => {
    expect(attempt(narratedNight(), { type: "transferHost", playerId: "p1", newHostId: "p2" })).toBe("NOT_ALLOWED");
  });

  it("keeps the narrator's name taken for anyone joining mid-game", () => {
    expect(attempt(narratedNight(), { type: "join", playerId: "late", name: "player 1" })).toBe("NAME_TAKEN");
  });

  it("seats the narrator back at the table for the next game", () => {
    const state = act(narratedNight(), { type: "playAgain", playerId: "p1" });

    expect(state.narrator).toBeNull();
    expect(state.players.map((p) => p.id)).toEqual(["p1", "p2", "p3", "p4", "p5"]);
    expect(state.players.every((p) => p.role === null && p.alive)).toBe(true);
    expect(state.settings.hostIsNarrator).toBe(true);
  });
});

describe("the narrator's view", () => {
  it("shows the narrator every player's role, and no card of their own", () => {
    const state = narratedNight();
    const view = toPlayerView(state, "p1", 0);

    expect(view.me).toEqual({
      id: "p1",
      name: "Player 1",
      role: null,
      alive: false,
      isHost: true,
      isWaiting: false,
      isNarrator: true,
    });
    expect(view.knownRoles).toEqual(Object.fromEntries(state.players.map((p) => [p.id, p.role])));
  });

  it("gives the narrator nothing to do at night, and only the count still to act", () => {
    const night = toPlayerView(narratedNight(), "p1", 0).night;
    expect(night).toEqual({ myRole: null, myTargetId: null, validTargetIds: [], mafiaVotes: null, yetToAct: expect.any(Number) });
    expect(night?.yetToAct).toBeGreaterThan(0);
  });

  it("shows the narrator the public vote but no ballot", () => {
    const vote: GameState = { ...narratedNight(), phase: "vote", votes: { p2: "p3" } };
    expect(toPlayerView(vote, "p1", 0).vote).toEqual({ votes: { p2: "p3" }, myVote: null, validTargetIds: [] });
  });

  it("tells the players who is narrating, without giving away any extra roles", () => {
    const view = toPlayerView(narratedNight(), "p2", 0);

    expect(view.narrator).toEqual({ id: "p1", name: "Player 1" });
    expect(view.me.isNarrator).toBe(false);
    expect(view.players.some((p) => p.id === "p1")).toBe(false);
    // The test deal makes p2 the doctor, so their own role is all they know.
    expect(view.knownRoles).toEqual({ p2: "doctor" });
  });

  it("has no narrator in the lobby, even with narrating switched on", () => {
    expect(toPlayerView(narrating(5), "p1", 0).narrator).toBeNull();
  });
});
