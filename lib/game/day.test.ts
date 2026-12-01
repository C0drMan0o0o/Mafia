import { describe, expect, it } from "vitest";
import { tallyVotes } from "./day";
import { applyAction } from "./reducer";
import { act, ctx, errorCode, nightWith } from "./test-utils";
import type { GameState, PlayerId, VoteChoice } from "./types";

const ROLES = ["mafia", "mafia", "villager", "villager", "villager", "villager", "villager"] as const;

/** p1 mafia, p2 mafia, p3-p7 villagers: a 7-player game at the vote. */
function votingGame(settings = {}): GameState {
  return { ...nightWith([...ROLES], settings), phase: "vote" };
}

function voteAll(state: GameState, votes: Record<PlayerId, VoteChoice>): GameState {
  return Object.entries(votes).reduce(
    (s, [playerId, choice]) => act(s, { type: "vote", playerId, choice }),
    state,
  );
}

const voteError = (state: GameState, playerId: PlayerId, choice: VoteChoice) =>
  errorCode(applyAction(state, { type: "vote", playerId, choice }, ctx()));

const kill = (state: GameState, playerId: PlayerId): GameState => ({
  ...state,
  players: state.players.map((p) => (p.id === playerId ? { ...p, alive: false } : p)),
});

describe("tallyVotes", () => {
  it("eliminates the single most-voted player", () => {
    expect(tallyVotes({ a: "x", b: "x", c: "y" })).toEqual({ outcome: "eliminated", eliminatedId: "x" });
  });

  it("eliminates nobody on a tie", () => {
    expect(tallyVotes({ a: "x", b: "y" })).toEqual({ outcome: "tie", eliminatedId: null });
  });

  it("eliminates nobody when skip has the most votes", () => {
    expect(tallyVotes({ a: "skip", b: "skip", c: "x" })).toEqual({ outcome: "skipped", eliminatedId: null });
  });

  it("eliminates nobody when skip ties the leader", () => {
    expect(tallyVotes({ a: "skip", b: "x" })).toEqual({ outcome: "skipped", eliminatedId: null });
  });

  it("reports no votes", () => {
    expect(tallyVotes({})).toEqual({ outcome: "noVotes", eliminatedId: null });
  });
});

describe("discussion", () => {
  it("follows the night", () => {
    const morning = act(nightWith(["mafia", "villager", "villager", "villager", "villager"]), {
      type: "nightAction",
      playerId: "p1",
      targetId: "p3",
    });
    expect(morning.phase).toBe("day");
  });

  it("the host ends discussion and opens the vote", () => {
    const day: GameState = { ...votingGame(), phase: "day" };
    expect(errorCode(applyAction(day, { type: "endDiscussion", playerId: "p2" }, ctx()))).toBe("NOT_HOST");
    expect(act(day, { type: "endDiscussion", playerId: "p1" }).phase).toBe("vote");
  });

  it("can only be ended during the day", () => {
    expect(errorCode(applyAction(votingGame(), { type: "endDiscussion", playerId: "p1" }, ctx()))).toBe("WRONG_PHASE");
  });
});

describe("ready to vote", () => {
  const discussing = (): GameState => ({ ...votingGame(), phase: "day", readyIds: [] });
  const ready = (state: GameState, playerId: PlayerId) => act(state, { type: "readyToVote", playerId });
  const readyAll = (state: GameState, ids: PlayerId[]) => ids.reduce(ready, state);

  it("starts each discussion with nobody ready", () => {
    const morning = act(nightWith(["mafia", "villager", "villager", "villager", "villager"]), {
      type: "nightAction",
      playerId: "p1",
      targetId: "p3",
    });
    expect(morning.readyIds).toEqual([]);
  });

  it("opens the vote once every living player is ready, without the host", () => {
    const almost = readyAll(discussing(), ["p1", "p2", "p3", "p4", "p5", "p6"]);
    expect(almost.phase).toBe("day");
    expect(almost.readyIds).toEqual(["p1", "p2", "p3", "p4", "p5", "p6"]);

    const vote = ready(almost, "p7");
    expect(vote.phase).toBe("vote");
    expect(vote.votes).toEqual({});
  });

  it("does not wait for dead players", () => {
    const state = readyAll(kill(discussing(), "p7"), ["p1", "p2", "p3", "p4", "p5", "p6"]);
    expect(state.phase).toBe("vote");
  });

  it("counts a player who taps twice only once", () => {
    expect(ready(ready(discussing(), "p3"), "p3").readyIds).toEqual(["p3"]);
  });

  it("is only for living players, during the discussion", () => {
    const readyError = (state: GameState, playerId: PlayerId) =>
      errorCode(applyAction(state, { type: "readyToVote", playerId }, ctx()));
    expect(readyError(kill(discussing(), "p3"), "p3")).toBe("NOT_ALLOWED");
    expect(readyError(votingGame(), "p3")).toBe("WRONG_PHASE");
  });
});

describe("voting", () => {
  it("records each vote and lets players change their mind", () => {
    const state = voteAll(votingGame(), { p3: "p1", p4: "skip" });
    expect(state.votes).toEqual({ p3: "p1", p4: "skip" });
    expect(voteAll(state, { p3: "p2" }).votes.p3).toBe("p2");
  });

  it("resolves when every living player has voted, and moves to the next night", () => {
    const state = voteAll(votingGame(), {
      p1: "p3", p2: "p3", p3: "p1", p4: "p1", p5: "p1", p6: "skip", p7: "p1",
    });
    expect(state.players.find((p) => p.id === "p1")?.alive).toBe(false);
    expect(state.phase).toBe("night");
    expect(state.round).toBe(2);
    expect(state.votes).toEqual({});
    expect(state.events.at(-1)).toEqual({
      kind: "voteResult", round: 1, outcome: "eliminated", eliminatedId: "p1", revealedRole: "mafia",
    });
  });

  it("does not wait for dead players", () => {
    const state = voteAll(kill(votingGame(), "p7"), {
      p1: "p3", p2: "p3", p3: "p1", p4: "p1", p5: "p1", p6: "p1",
    });
    expect(state.phase).toBe("night");
  });

  it("a tie eliminates nobody", () => {
    const state = voteAll(votingGame(), {
      p1: "p3", p2: "p3", p3: "p1", p4: "p1", p5: "skip", p6: "p4", p7: "p5",
    });
    expect(state.players.every((p) => p.alive)).toBe(true);
    expect(state.events.at(-1)).toMatchObject({ outcome: "tie", eliminatedId: null });
  });

  it("a skip majority eliminates nobody", () => {
    const state = voteAll(votingGame(), {
      p1: "skip", p2: "skip", p3: "skip", p4: "skip", p5: "p1", p6: "p1", p7: "p2",
    });
    expect(state.players.every((p) => p.alive)).toBe(true);
    expect(state.events.at(-1)).toMatchObject({ outcome: "skipped" });
  });

  it("hides the eliminated player's role when the host turns reveals off", () => {
    const state = voteAll(votingGame({ revealRoleOnElimination: false }), {
      p1: "p3", p2: "p3", p3: "p1", p4: "p1", p5: "p1", p6: "p1", p7: "p1",
    });
    expect(state.events.at(-1)).toMatchObject({ eliminatedId: "p1", revealedRole: null });
  });

  it("players cannot vote for themselves or the dead", () => {
    const state = kill(votingGame(), "p7");
    expect(voteError(state, "p3", "p3")).toBe("INVALID_TARGET");
    expect(voteError(state, "p3", "p7")).toBe("INVALID_TARGET");
  });

  it("dead players cannot vote", () => {
    expect(voteError(kill(votingGame(), "p7"), "p7", "p1")).toBe("NOT_ALLOWED");
  });

  it("is rejected outside the vote phase", () => {
    const night: GameState = { ...votingGame(), phase: "night" };
    expect(voteError(night, "p3", "p1")).toBe("WRONG_PHASE");
  });
});
