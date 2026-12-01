import { describe, expect, it } from "vitest";
import { DEFAULT_DURATIONS, REVEAL_SECONDS } from "./constants";
import { advanceIfExpired, applyAction } from "./reducer";
import { act, ctx, errorCode, lobbyWith, nightWith, T0 } from "./test-utils";
import type { GameState } from "./types";

const SECOND = 1000;
const FIVE_PLAYERS = ["mafia", "doctor", "villager", "villager", "villager"] as const;

/** Timers are off by default; these tests turn them on. */
const timedLobby = () =>
  act(lobbyWith(5), { type: "updateSettings", playerId: "p1", patch: { timersEnabled: true } });
const timedNight = (roles: Parameters<typeof nightWith>[0]) => nightWith(roles, { timersEnabled: true });

/** The host ends the night: the night timer alone never does while someone still has to act. */
const hostEndsNight = (night: GameState, now: number) => act(night, { type: "advancePhase", playerId: "p1" }, now);

describe("phase deadlines", () => {
  it("the reveal lasts a fixed time from the start", () => {
    const started = act(timedLobby(), { type: "start", playerId: "p1" });
    expect(started.phaseEndsAt).toBe(T0 + REVEAL_SECONDS * SECOND);
  });

  it("each later phase gets its own length from the settings", () => {
    const night = timedNight([...FIVE_PLAYERS]);
    const day = hostEndsNight(night, night.phaseEndsAt!);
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
    const state = timedNight([...FIVE_PLAYERS]);
    expect(advanceIfExpired(state, state.phaseEndsAt! - 1)).toBe(state);
  });

  it("reveal → night when the reveal timer runs out", () => {
    const started = act(timedLobby(), { type: "start", playerId: "p1" });
    const night = advanceIfExpired(started, started.phaseEndsAt!);
    expect(night.phase).toBe("night");
    expect(night.round).toBe(1);
    expect(night.phaseEndsAt).toBe(started.phaseEndsAt! + DEFAULT_DURATIONS.night * SECOND);
  });

  it("the night waits past its timer for every living mafia, doctor and detective", () => {
    const night = timedNight(["mafia", "doctor", "detective", "villager", "villager", "villager"]);
    let state = act(night, { type: "nightAction", playerId: "p1", targetId: "p4" });
    state = act(state, { type: "nightAction", playerId: "p2", targetId: "p5" });
    const late = state.phaseEndsAt! + 60 * SECOND;
    expect(advanceIfExpired(state, late)).toBe(state);

    const day = act(state, { type: "nightAction", playerId: "p3", targetId: "p1" }, late);
    expect(day.phase).toBe("day");
    expect(day.players.find((p) => p.id === "p4")?.alive).toBe(false);
  });

  it("the night waits for a mafia member who hasn't picked, even when the others have", () => {
    const night = timedNight(["mafia", "mafia", "villager", "villager", "villager", "villager", "villager"]);
    const state = act(night, { type: "nightAction", playerId: "p1", targetId: "p3" });
    expect(advanceIfExpired(state, Number.MAX_SAFE_INTEGER)).toBe(state);
  });

  it("a night the host ends with no mafia pick kills nobody", () => {
    const state = timedNight([...FIVE_PLAYERS]);
    const day = hostEndsNight(state, state.phaseEndsAt!);
    expect(day.phase).toBe("day");
    expect(day.players.every((p) => p.alive)).toBe(true);
  });

  it("day → vote → night as each timer runs out", () => {
    const night = timedNight([...FIVE_PLAYERS]);
    const day = hostEndsNight(night, night.phaseEndsAt!);
    const vote = advanceIfExpired(day, day.phaseEndsAt!);
    expect(vote.phase).toBe("vote");
    const nextNight = advanceIfExpired(vote, vote.phaseEndsAt!);
    expect(nextNight.phase).toBe("night");
    expect(nextNight.round).toBe(2);
    expect(nextNight.events.at(-1)).toMatchObject({ kind: "voteResult", outcome: "noVotes" });
  });

  it("an action arriving after the deadline sees the phase it lands in", () => {
    const night = timedNight([...FIVE_PLAYERS]);
    const day = hostEndsNight(night, T0);
    const vote = advanceIfExpired(day, day.phaseEndsAt!);
    const late = applyAction(vote, { type: "vote", playerId: "p2", choice: "p3" }, ctx(vote.phaseEndsAt! + 5));
    expect(errorCode(late)).toBe("WRONG_PHASE");
  });

  it("the lobby and a finished game never move on", () => {
    const lobby = lobbyWith(5);
    expect(advanceIfExpired(lobby, Number.MAX_SAFE_INTEGER)).toBe(lobby);

    const over = act(timedNight(["mafia", "villager", "villager"]), {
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

  it("are off by default", () => {
    expect(lobbyWith(5).settings.timersEnabled).toBe(false);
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

describe("host moves the game on", () => {
  const advance = (playerId = "p1") => ({ type: "advancePhase", playerId }) as const;
  const untimedNight = () => nightWith([...FIVE_PLAYERS], { timersEnabled: false });

  it("ends the reveal and starts the night", () => {
    const started = act(lobbyWith(5), { type: "start", playerId: "p1" });
    const night = act(started, advance());
    expect(night.phase).toBe("night");
    expect(night.round).toBe(1);
  });

  it("ends the night with whatever was submitted", () => {
    const state = act(untimedNight(), { type: "nightAction", playerId: "p1", targetId: "p3" });
    const day = act(state, advance());
    expect(day.phase).toBe("day");
    expect(day.players.find((p) => p.id === "p3")?.alive).toBe(false);
  });

  it("ends the discussion and opens the vote", () => {
    const day = act(untimedNight(), advance());
    expect(act(day, advance()).phase).toBe("vote");
  });

  it("closes the vote with the votes cast so far", () => {
    const vote: GameState = { ...untimedNight(), phase: "vote" };
    const state = act(vote, { type: "vote", playerId: "p2", choice: "p1" });
    const over = act(state, advance());
    expect(over.phase).toBe("over");
    expect(over.winner).toBe("village");
  });

  it("works before a running timer is up, starting the next phase's timer from now", () => {
    const night = timedNight([...FIVE_PLAYERS]);
    const early = T0 + 5 * SECOND;
    const day = act(night, advance(), early);
    expect(day.phase).toBe("day");
    expect(day.phaseEndsAt).toBe(early + DEFAULT_DURATIONS.discussion * SECOND);
  });

  it("is host only", () => {
    expect(errorCode(applyAction(untimedNight(), advance("p2"), ctx()))).toBe("NOT_HOST");
  });

  it("is not available in the lobby or after the game", () => {
    expect(errorCode(applyAction(lobbyWith(5), advance(), ctx()))).toBe("WRONG_PHASE");
    const over: GameState = { ...untimedNight(), phase: "over" };
    expect(errorCode(applyAction(over, advance(), ctx()))).toBe("WRONG_PHASE");
  });
});
