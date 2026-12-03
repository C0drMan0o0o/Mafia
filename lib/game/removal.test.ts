import { describe, expect, it } from "vitest";
import { applyAction } from "./reducer";
import { act, ctx, errorCode, lobbyWith, nightWith } from "./test-utils";
import type { GameState, PlayerId, Role } from "./types";

const remove = (state: GameState, targetId: PlayerId, playerId: PlayerId = "p1") =>
  act(state, { type: "removePlayer", playerId, targetId });

const removeError = (state: GameState, targetId: PlayerId, playerId: PlayerId = "p1") =>
  errorCode(applyAction(state, { type: "removePlayer", playerId, targetId }, ctx()));

const isAlive = (state: GameState, playerId: PlayerId) => state.players.find((p) => p.id === playerId)?.alive;

// p1 host and villager, p2 and p3 mafia, p4 doctor, p5 detective, p6–p8 villagers
const ROLES: Role[] = ["villager", "mafia", "mafia", "doctor", "detective", "villager", "villager", "villager"];

describe("removing a player in the lobby", () => {
  it("takes them out of the room", () => {
    const state = remove(lobbyWith(5), "p3");
    expect(state.players.map((p) => p.id)).toEqual(["p1", "p2", "p4", "p5"]);
  });

  it("is for the host only", () => {
    expect(removeError(lobbyWith(5), "p3", "p2")).toBe("NOT_HOST");
  });

  it("can't remove the host", () => {
    expect(removeError(lobbyWith(5), "p1")).toBe("NOT_ALLOWED");
  });

  it("rejects a player who isn't in the room", () => {
    expect(removeError(lobbyWith(5), "ghost")).toBe("INVALID_TARGET");
  });
});

describe("removing a player during a game", () => {
  it("puts them out and announces it, with their role when roles are revealed", () => {
    const state = remove(nightWith(ROLES), "p6");

    expect(isAlive(state, "p6")).toBe(false);
    expect(state.events.at(-1)).toEqual({ kind: "removed", round: 1, playerId: "p6", revealedRole: "villager" });
  });

  it("keeps their role secret when roles aren't revealed", () => {
    const state = remove(nightWith(ROLES, { revealRoleOnElimination: false }), "p6");
    expect(state.events.at(-1)).toMatchObject({ kind: "removed", revealedRole: null });
  });

  it("rejects a player who is already out", () => {
    const state = remove(nightWith(ROLES), "p6");
    expect(removeError(state, "p6")).toBe("NOT_ALLOWED");
  });

  it("takes a player waiting for the next game off the waiting list, at any point", () => {
    const waiting = act(nightWith(ROLES), { type: "join", playerId: "late", name: "Late" });
    const state = remove(waiting, "late");
    expect(state.waiting).toEqual([]);
    expect(state.phase).toBe("night");
    expect(state.events).toEqual([]);
  });

  it("isn't possible once the game is over", () => {
    expect(removeError({ ...nightWith(ROLES), phase: "over", winner: "village" }, "p6")).toBe("WRONG_PHASE");
  });

  it("lets the remaining mafia kill on their own", () => {
    // p2 picks p7; p3 never will. Without p3, p2 alone is a majority.
    let state = nightWith(["villager", "mafia", "mafia", "villager", "villager", "villager", "villager"]);
    state = act(state, { type: "nightAction", playerId: "p2", targetId: "p7" });

    state = remove(state, "p3");

    expect(state.phase).toBe("day");
    expect(isAlive(state, "p7")).toBe(false);
  });

  it("ends the night when they were the last player it was waiting for", () => {
    let state = nightWith(ROLES);
    state = act(state, { type: "nightAction", playerId: "p2", targetId: "p6" });
    state = act(state, { type: "nightAction", playerId: "p3", targetId: "p6" });
    state = act(state, { type: "nightAction", playerId: "p4", targetId: "p7" });

    state = remove(state, "p5"); // the detective never acted

    expect(state.phase).toBe("day");
    expect(isAlive(state, "p6")).toBe(false);
  });

  it("drops the mafia's picks for them, so the mafia pick again", () => {
    let state = nightWith(ROLES);
    state = act(state, { type: "nightAction", playerId: "p2", targetId: "p6" });

    state = remove(state, "p6");

    expect(state.phase).toBe("night");
    expect(state.night.mafiaVotes).toEqual({});
  });

  it("drops their own night action", () => {
    let state = nightWith(ROLES);
    state = act(state, { type: "nightAction", playerId: "p4", targetId: "p6" });

    state = remove(state, "p4");

    expect(state.night.protections).toEqual({});
  });

  it("starts the first night once everyone else has seen their role", () => {
    const reveal: GameState = { ...nightWith(ROLES), phase: "reveal", round: 0, readyIds: ["p1", "p2", "p3", "p4", "p5", "p6", "p7"] };

    const state = remove(reveal, "p8");

    expect(state.phase).toBe("night");
    expect(state.round).toBe(1);
  });

  it("opens the vote once everyone else is ready", () => {
    const day: GameState = { ...nightWith(ROLES), phase: "day", readyIds: ["p1", "p2", "p3", "p4", "p5", "p6", "p7"] };

    expect(remove(day, "p8").phase).toBe("vote");
  });

  it("drops their vote and votes for them, then counts the vote once everyone else has voted", () => {
    const vote: GameState = {
      ...nightWith(ROLES),
      phase: "vote",
      votes: { p1: "p8", p2: "p8", p3: "p8", p4: "p2", p5: "p2", p6: "p2", p7: "skip" },
    };

    const afterRemoval = remove(vote, "p8");
    expect(afterRemoval.phase).toBe("vote");
    expect(afterRemoval.votes).toEqual({ p4: "p2", p5: "p2", p6: "p2", p7: "skip" });

    // p2 voted for p8, so p2 votes again too.
    const revotes = { p1: "p2", p2: "skip", p3: "skip" } as const;
    const state = Object.entries(revotes).reduce(
      (s, [playerId, choice]) => act(s, { type: "vote", playerId, choice }),
      afterRemoval,
    );
    expect(state.events.at(-1)).toMatchObject({ kind: "voteResult", eliminatedId: "p2" });
  });

  it("ends the game when it decides the winner", () => {
    const state = remove(nightWith(["villager", "mafia", "villager", "villager", "villager"]), "p2");

    expect(state.phase).toBe("over");
    expect(state.winner).toBe("village");
  });
});
