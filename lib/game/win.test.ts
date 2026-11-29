import { describe, expect, it } from "vitest";
import { act, nightWith } from "./test-utils";
import type { GameState, PlayerId } from "./types";
import { checkWinner } from "./win";

const kill = (state: GameState, ...ids: PlayerId[]): GameState => ({
  ...state,
  players: state.players.map((p) => (ids.includes(p.id) ? { ...p, alive: false } : p)),
});

const voting = (state: GameState): GameState => ({ ...state, phase: "vote" });

describe("checkWinner", () => {
  const game = () => nightWith(["mafia", "mafia", "villager", "villager", "villager", "villager", "villager"]);

  it("nobody has won at the start", () => {
    expect(checkWinner(game())).toBeNull();
  });

  it("village wins when all mafia are dead", () => {
    expect(checkWinner(kill(game(), "p1", "p2"))).toBe("village");
  });

  it("mafia win when living mafia equal living non-mafia", () => {
    expect(checkWinner(kill(game(), "p3", "p4", "p5"))).toBe("mafia");
  });

  it("mafia have not won while outnumbered", () => {
    expect(checkWinner(kill(game(), "p3", "p4"))).toBeNull();
  });
});

describe("win check after every elimination", () => {
  it("ends the game after a night kill that gives mafia parity", () => {
    const state = act(kill(nightWith(["mafia", "villager", "villager", "villager", "villager"]), "p2", "p3"), {
      type: "nightAction",
      playerId: "p1",
      targetId: "p4",
    });
    expect(state.phase).toBe("over");
    expect(state.winner).toBe("mafia");
    expect(state.phaseEndsAt).toBeNull();
  });

  it("still announces the kill that ended the game", () => {
    const state = act(kill(nightWith(["mafia", "villager", "villager", "villager", "villager"]), "p2", "p3"), {
      type: "nightAction",
      playerId: "p1",
      targetId: "p4",
    });
    expect(state.events.at(-1)).toMatchObject({ kind: "nightResult", killedId: "p4" });
  });

  describe("two players left and one is mafia", () => {
    // p1 mafia, p2 doctor, p3-p5 villagers
    const game = () => nightWith(["mafia", "doctor", "villager", "villager", "villager"]);

    it("mafia win, even if the survivor is the doctor", () => {
      expect(checkWinner(kill(game(), "p3", "p4", "p5"))).toBe("mafia");
    });

    it("mafia win as soon as a vote leaves two players", () => {
      let state = voting(kill(game(), "p4", "p5"));
      for (const id of ["p1", "p2"]) state = act(state, { type: "vote", playerId: id, choice: "p3" });
      state = act(state, { type: "vote", playerId: "p3", choice: "p1" });

      expect(state.players.filter((p) => p.alive).map((p) => p.id)).toEqual(["p1", "p2"]);
      expect(state.phase).toBe("over");
      expect(state.winner).toBe("mafia");
    });

    it("mafia win as soon as a night kill leaves two players", () => {
      let state = kill(game(), "p4", "p5");
      state = act(state, { type: "nightAction", playerId: "p2", targetId: "p2" });
      state = act(state, { type: "nightAction", playerId: "p1", targetId: "p3" });
      expect(state.phase).toBe("over");
      expect(state.winner).toBe("mafia");
    });
  });

  it("ends the game after a vote that eliminates the last mafia", () => {
    let state = voting(nightWith(["mafia", "villager", "villager", "villager", "villager"]));
    for (const id of ["p2", "p3", "p4", "p5"]) {
      state = act(state, { type: "vote", playerId: id, choice: "p1" });
    }
    state = act(state, { type: "vote", playerId: "p1", choice: "p2" });
    expect(state.phase).toBe("over");
    expect(state.winner).toBe("village");
  });

  it("goes on to the next phase while nobody has won", () => {
    const state = act(nightWith(["mafia", "villager", "villager", "villager", "villager"]), {
      type: "nightAction",
      playerId: "p1",
      targetId: "p2",
    });
    expect(state.phase).toBe("day");
    expect(state.winner).toBeNull();
  });
});
