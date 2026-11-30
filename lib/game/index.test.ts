import { describe, expect, it } from "vitest";
import {
  applyAction,
  createGame,
  toPlayerView,
  type GameAction,
  type GameResult,
  type GameState,
  type Role,
} from "./index";

const ctx = { now: 0, random: () => 0.5 };

function unwrap(result: GameResult): GameState {
  if (!result.ok) throw new Error(`${result.error.code}: ${result.error.message}`);
  return result.state;
}

const play = (state: GameState, ...actions: GameAction[]): GameState =>
  actions.reduce((s, action) => unwrap(applyAction(s, action, ctx)), state);

const idOf = (state: GameState, role: Role, nth = 0): string =>
  state.players.filter((p) => p.role === role)[nth].id;

describe("the public engine API", () => {
  it("plays a whole game from lobby to a village win", () => {
    let state = unwrap(createGame("ABCD", "p1", "Ana"));
    state = play(
      state,
      ...["Ben", "Cy", "Di", "Ed"].map((name, i): GameAction => ({ type: "join", playerId: `p${i + 2}`, name })),
      { type: "start", playerId: "p1" },
    );
    expect(state.phase).toBe("reveal");

    state = play(state, ...state.players.map((p): GameAction => ({ type: "ready", playerId: p.id })));
    expect(state.phase).toBe("night");

    const mafia = idOf(state, "mafia");
    const doctor = idOf(state, "doctor");
    const detective = idOf(state, "detective");
    const [victim, survivor] = [idOf(state, "villager", 0), idOf(state, "villager", 1)];

    state = play(
      state,
      { type: "nightAction", playerId: mafia, targetId: victim },
      { type: "nightAction", playerId: doctor, targetId: doctor },
      { type: "nightAction", playerId: detective, targetId: mafia },
    );
    expect(state.phase).toBe("day");
    expect(toPlayerView(state, detective, ctx.now).investigations).toEqual([{ targetId: mafia, round: 1, isMafia: true }]);

    state = play(
      state,
      { type: "endDiscussion", playerId: state.hostId },
      ...[doctor, detective, survivor].map((id): GameAction => ({ type: "vote", playerId: id, choice: mafia })),
      { type: "vote", playerId: mafia, choice: survivor },
    );

    expect(state.phase).toBe("over");
    expect(state.winner).toBe("village");
    expect(Object.keys(toPlayerView(state, victim, ctx.now).knownRoles)).toHaveLength(5);
  });
});
