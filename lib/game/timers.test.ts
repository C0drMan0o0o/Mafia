import { describe, expect, it } from "vitest";
import { DEFAULT_DURATIONS, REVEAL_SECONDS } from "./constants";
import { advanceIfExpired, applyAction } from "./reducer";
import { act, ctx, errorCode, lobbyWith, nightWith, T0 } from "./test-utils";

const SECOND = 1000;
const FIVE_PLAYERS = ["mafia", "doctor", "villager", "villager", "villager"] as const;

describe("phase deadlines", () => {
  it("the reveal lasts a fixed time from the start", () => {
    const started = act(lobbyWith(5), { type: "start", playerId: "p1" });
    expect(started.phaseEndsAt).toBe(T0 + REVEAL_SECONDS * SECOND);
  });

  it("each later phase gets its own length from the settings", () => {
    const night = nightWith([...FIVE_PLAYERS]);
    const day = advanceIfExpired(night, night.phaseEndsAt!);
    const vote = advanceIfExpired(day, day.phaseEndsAt!);
    expect(day.phaseEndsAt).toBe(night.phaseEndsAt! + DEFAULT_DURATIONS.discussion * SECOND);
    expect(vote.phaseEndsAt).toBe(day.phaseEndsAt! + DEFAULT_DURATIONS.vote * SECOND);
  });

  it("the lobby has no deadline", () => {
    expect(lobbyWith(5).phaseEndsAt).toBeNull();
  });
});

describe("deadline-driven transitions", () => {
  it("does nothing before the deadline", () => {
    const state = nightWith([...FIVE_PLAYERS]);
    expect(advanceIfExpired(state, state.phaseEndsAt! - 1)).toBe(state);
  });

  it("reveal → night when the reveal timer runs out", () => {
    const started = act(lobbyWith(5), { type: "start", playerId: "p1" });
    const night = advanceIfExpired(started, started.phaseEndsAt!);
    expect(night.phase).toBe("night");
    expect(night.round).toBe(1);
    expect(night.phaseEndsAt).toBe(started.phaseEndsAt! + DEFAULT_DURATIONS.night * SECOND);
  });

  it("night resolves with whatever was submitted when the timer runs out", () => {
    const state = act(nightWith([...FIVE_PLAYERS]), { type: "nightAction", playerId: "p1", targetId: "p3" });
    const day = advanceIfExpired(state, state.phaseEndsAt! + 1);
    expect(day.phase).toBe("day");
    expect(day.players.find((p) => p.id === "p3")?.alive).toBe(false);
  });

  it("a night with no mafia pick kills nobody", () => {
    const state = nightWith([...FIVE_PLAYERS]);
    const day = advanceIfExpired(state, state.phaseEndsAt!);
    expect(day.phase).toBe("day");
    expect(day.players.every((p) => p.alive)).toBe(true);
  });

  it("day → vote → night as each timer runs out", () => {
    const night = nightWith([...FIVE_PLAYERS]);
    const day = advanceIfExpired(night, night.phaseEndsAt!);
    const vote = advanceIfExpired(day, day.phaseEndsAt!);
    expect(vote.phase).toBe("vote");
    const nextNight = advanceIfExpired(vote, vote.phaseEndsAt!);
    expect(nextNight.phase).toBe("night");
    expect(nextNight.round).toBe(2);
    expect(nextNight.events.at(-1)).toMatchObject({ kind: "voteResult", outcome: "noVotes" });
  });

  it("an action arriving after the deadline sees the phase it lands in", () => {
    const state = nightWith([...FIVE_PLAYERS]);
    const late = applyAction(
      state,
      { type: "nightAction", playerId: "p1", targetId: "p3" },
      ctx(state.phaseEndsAt! + 5),
    );
    expect(errorCode(late)).toBe("WRONG_PHASE");
  });

  it("the lobby and a finished game never move on", () => {
    const lobby = lobbyWith(5);
    expect(advanceIfExpired(lobby, Number.MAX_SAFE_INTEGER)).toBe(lobby);

    const over = act(nightWith(["mafia", "villager", "villager"]), {
      type: "nightAction",
      playerId: "p1",
      targetId: "p2",
    });
    expect(over.phase).toBe("over");
    expect(over.phaseEndsAt).toBeNull();
    expect(advanceIfExpired(over, Number.MAX_SAFE_INTEGER)).toBe(over);
  });
});

describe("timers turned off", () => {
  const untimedLobby = () =>
    act(lobbyWith(5), { type: "updateSettings", playerId: "p1", patch: { timersEnabled: false } });

  it("are on by default", () => {
    expect(lobbyWith(5).settings.timersEnabled).toBe(true);
  });

  it("give no phase a deadline", () => {
    let state = act(untimedLobby(), { type: "start", playerId: "p1" });
    expect(state.phase).toBe("reveal");
    expect(state.phaseEndsAt).toBeNull();
    for (const id of ["p1", "p2", "p3", "p4", "p5"]) state = act(state, { type: "ready", playerId: id });
    expect(state.phase).toBe("night");
    expect(state.phaseEndsAt).toBeNull();
  });

  it("never move the game on by themselves, however long players wait", () => {
    const started = act(untimedLobby(), { type: "start", playerId: "p1" });
    expect(advanceIfExpired(started, Number.MAX_SAFE_INTEGER)).toBe(started);
  });

  it("still end a phase as soon as everyone has acted", () => {
    const night = nightWith([...FIVE_PLAYERS], { timersEnabled: false });
    let state = act(night, { type: "nightAction", playerId: "p1", targetId: "p3" });
    state = act(state, { type: "nightAction", playerId: "p2", targetId: "p2" });
    expect(state.phase).toBe("day");
    expect(state.phaseEndsAt).toBeNull();
  });
});
