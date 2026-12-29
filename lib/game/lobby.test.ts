import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS, MAX_NAME_LENGTH } from "./constants";
import { createGame, normalizeName } from "./lobby";
import { applyAction } from "./reducer";
import { toPlayerView } from "./view";
import { act, ctx, errorCode, lobbyWith, nightWith, T0, unwrap } from "./test-utils";
import type { GameState, SettingsPatch } from "./types";

/** Lobby rules don't care how the game started, only that it has. */
const started = (state: GameState): GameState => ({ ...state, phase: "night", round: 1 });

const updateSettings = (playerId: string, patch: SettingsPatch) =>
  ({ type: "updateSettings", playerId, patch }) as const;

describe("createGame", () => {
  it("creates a lobby with the host as the only player", () => {
    const state = unwrap(createGame("ABCD", "host", "  Vito  "));

    expect(state.code).toBe("ABCD");
    expect(state.phase).toBe("lobby");
    expect(state.phaseEndsAt).toBeNull();
    expect(state.hostId).toBe("host");
    expect(state.players).toEqual([{ id: "host", name: "Vito", role: null, alive: true }]);
  });

  it("starts with the default house rules and recommended role counts", () => {
    expect(unwrap(createGame("ABCD", "host", "Vito")).settings).toEqual(DEFAULT_SETTINGS);
    expect(DEFAULT_SETTINGS.customRoleCounts).toBeNull();
    expect(DEFAULT_SETTINGS.timersEnabled).toBe(false);
    expect(DEFAULT_SETTINGS.doctorCanRepeatProtect).toBe(true);
  });

  it("rejects an empty or overlong name", () => {
    expect(errorCode(createGame("ABCD", "h", "   "))).toBe("INVALID_NAME");
    expect(errorCode(createGame("ABCD", "h", "x".repeat(MAX_NAME_LENGTH + 1)))).toBe("INVALID_NAME");
  });
});

describe("normalizeName", () => {
  it("trims and collapses inner whitespace", () => {
    expect(normalizeName("  Don   Vito \t Corleone ")).toBe("Don Vito Corleone");
  });

  it("accepts a name of the maximum length", () => {
    expect(normalizeName("x".repeat(MAX_NAME_LENGTH))).toHaveLength(MAX_NAME_LENGTH);
  });
});

describe("join", () => {
  it("adds players in join order", () => {
    expect(lobbyWith(3).players.map((p) => p.id)).toEqual(["p1", "p2", "p3"]);
  });

  it("rejects a name that is already taken, ignoring case", () => {
    const result = applyAction(lobbyWith(1), { type: "join", playerId: "p2", name: "player 1" }, ctx());
    expect(errorCode(result)).toBe("NAME_TAKEN");
  });

  it("rejects a player who is already in the room", () => {
    const result = applyAction(lobbyWith(2), { type: "join", playerId: "p2", name: "Again" }, ctx());
    expect(errorCode(result)).toBe("NOT_ALLOWED");
  });

  it("puts a player who joins a game in progress on the waiting list, not at the table", () => {
    const state = act(started(lobbyWith(5)), { type: "join", playerId: "p9", name: "Late" });
    expect(state.waiting).toEqual([{ id: "p9", name: "Late" }]);
    expect(state.players.map((p) => p.id)).not.toContain("p9");
  });

  it("refuses a name taken by a waiting player", () => {
    const state = act(started(lobbyWith(5)), { type: "join", playerId: "p9", name: "Late" });
    expect(errorCode(applyAction(state, { type: "join", playerId: "p10", name: "late" }, ctx()))).toBe("NAME_TAKEN");
  });

  it("counts waiting players towards the room's size", () => {
    let state = started(lobbyWith(19));
    state = act(state, { type: "join", playerId: "x1", name: "Late" });
    expect(errorCode(applyAction(state, { type: "join", playerId: "x2", name: "Later" }, ctx()))).toBe("ROOM_FULL");
  });

  it("rejects a 21st player", () => {
    const result = applyAction(lobbyWith(20), { type: "join", playerId: "x", name: "Extra" }, ctx());
    expect(errorCode(result)).toBe("ROOM_FULL");
  });

  it("does not change the previous state", () => {
    const before = lobbyWith(1);
    act(before, { type: "join", playerId: "p2", name: "Ben" });
    expect(before.players).toHaveLength(1);
  });
});

describe("leave", () => {
  it("removes the player and keeps the host", () => {
    const state = act(lobbyWith(3), { type: "leave", playerId: "p2" });
    expect(state.players.map((p) => p.id)).toEqual(["p1", "p3"]);
    expect(state.hostId).toBe("p1");
  });

  it("passes host to the next player when the host leaves", () => {
    const state = act(lobbyWith(3), { type: "leave", playerId: "p1" });
    expect(state.hostId).toBe("p2");
    expect(state.players.map((p) => p.id)).toEqual(["p2", "p3"]);
  });

  it("leaves an empty lobby when the last player goes", () => {
    expect(act(lobbyWith(1), { type: "leave", playerId: "p1" }).players).toEqual([]);
  });

  it("rejects a player who is not in the room", () => {
    expect(errorCode(applyAction(lobbyWith(2), { type: "leave", playerId: "p9" }, ctx()))).toBe("NOT_IN_ROOM");
  });

  it("is not allowed once the game started", () => {
    const result = applyAction(started(lobbyWith(5)), { type: "leave", playerId: "p2" }, ctx());
    expect(errorCode(result)).toBe("WRONG_PHASE");
  });

  it("is allowed mid-game for a player still waiting for the next game", () => {
    const waiting = act(started(lobbyWith(5)), { type: "join", playerId: "p9", name: "Late" });
    expect(act(waiting, { type: "leave", playerId: "p9" }).waiting).toEqual([]);
  });
});

describe("leave once the game is over", () => {
  /** A finished game: p1 host and villager, p2 mafia and voted out, p3 and p4 villagers. */
  function finished(): GameState {
    const game = nightWith(["villager", "mafia", "villager", "villager"]);
    const players = game.players.map((p) => (p.id === "p2" ? { ...p, alive: false } : p));
    return { ...game, players, phase: "over", winner: "village" };
  }
  const leave = (state: GameState, playerId: string) => act(state, { type: "leave", playerId });
  const join = (state: GameState, playerId: string, name: string) => act(state, { type: "join", playerId, name });
  const playAgain = (state: GameState, playerId: string) => act(state, { type: "playAgain", playerId });

  it("keeps the result as it was for everyone else, and marks who left", () => {
    const before = finished();
    const after = leave(before, "p3");

    expect(after).toEqual({ ...before, leftIds: ["p3"] });
    expect(toPlayerView(after, "p1", T0)).toEqual({ ...toPlayerView(before, "p1", T0), leftIds: ["p3"] });
  });

  it("passes hosting to the next player still in the room", () => {
    const state = leave(leave(finished(), "p2"), "p1");

    expect(state.hostId).toBe("p3");
    expect(toPlayerView(state, "p3", T0).me.isHost).toBe(true);
  });

  it("leaves them out of the next game", () => {
    const lobby = playAgain(leave(finished(), "p3"), "p1");

    expect(lobby.players.map((p) => p.id)).toEqual(["p1", "p2", "p4"]);
    expect(lobby.leftIds).toEqual([]);
  });

  it("can't be done twice, and hosting can't be passed to someone who left", () => {
    const state = leave(finished(), "p3");

    expect(errorCode(applyAction(state, { type: "leave", playerId: "p3" }, ctx()))).toBe("NOT_IN_ROOM");
    expect(errorCode(applyAction(state, { type: "transferHost", playerId: "p1", newHostId: "p3" }, ctx()))).toBe(
      "INVALID_TARGET",
    );
  });

  it("frees their nickname, so they can come back for the next game", () => {
    const back = join(leave(finished(), "p3"), "p9", "Player 3");

    expect(playAgain(back, "p1").players.map((p) => p.name)).toEqual(["Player 1", "Player 2", "Player 4", "Player 3"]);
  });

  it("shows a waiting player only who is still at the table", () => {
    const state = leave(join(finished(), "p9", "Late"), "p3");

    expect(toPlayerView(state, "p9", T0).players.map((p) => p.id)).toEqual(["p1", "p2", "p4"]);
  });

  it("opens the lobby for the waiting players once the whole table has left", () => {
    const waiting = join(join(finished(), "p8", "Late"), "p9", "Later");
    const state = ["p1", "p2", "p3", "p4"].reduce(leave, waiting);

    expect(state.phase).toBe("lobby");
    expect(state.players.map((p) => p.id)).toEqual(["p8", "p9"]);
    expect(state.hostId).toBe("p8");
    expect(state.waiting).toEqual([]);
  });

  it("lets a narrator leave: a player becomes host, and saves stay secret", () => {
    const narrated: GameState = {
      ...finished(),
      hostId: "n",
      narrator: { id: "n", name: "Nora" },
      events: [{ kind: "nightResult", round: 1, killedId: null, savedId: "p3", revealedRole: null }],
    };
    const state = leave(narrated, "n");

    expect(state.hostId).toBe("p1");
    expect(toPlayerView(state, "p1", T0).events).toMatchObject([{ savedId: null }]);
    expect(playAgain(state, "p1").players.map((p) => p.id)).toEqual(["p1", "p2", "p3", "p4"]);
  });
});

describe("settings", () => {
  it("only the host can change settings", () => {
    const result = applyAction(lobbyWith(5), updateSettings("p2", { revealRoleOnElimination: false }), ctx());
    expect(errorCode(result)).toBe("NOT_HOST");
  });

  it("are locked once the game starts", () => {
    const result = applyAction(started(lobbyWith(5)), updateSettings("p1", { revealRoleOnElimination: false }), ctx());
    expect(errorCode(result)).toBe("GAME_STARTED");
  });

  it("changes only the fields in the patch", () => {
    const state = act(lobbyWith(5), updateSettings("p1", { doctorCanSelfProtect: false }));
    expect(state.settings).toEqual({ ...DEFAULT_SETTINGS, doctorCanSelfProtect: false });
  });

  it("stores custom role counts with the player count at the time", () => {
    const state = act(lobbyWith(6), updateSettings("p1", { roleCounts: { mafia: 2, doctor: 0, detective: 1 } }));
    expect(state.settings.customRoleCounts).toEqual({
      counts: { mafia: 2, doctor: 0, detective: 1 },
      playerCountWhenSet: 6,
    });
  });

  it("keeps custom counts when players join or leave", () => {
    const custom = act(lobbyWith(7), updateSettings("p1", { roleCounts: { mafia: 3, doctor: 0, detective: 0 } }));
    const state = act(custom, { type: "leave", playerId: "p7" });
    expect(state.settings.customRoleCounts).toEqual(custom.settings.customRoleCounts);
  });

  it("rejects out-of-range role counts on the server", () => {
    const result = applyAction(
      lobbyWith(6),
      updateSettings("p1", { roleCounts: { mafia: 1, doctor: 3, detective: 0 } }),
      ctx(),
    );
    expect(result).toEqual({
      ok: false,
      error: { code: "INVALID_SETTINGS", message: "Doctor count must be between 0 and 2." },
    });
  });

  it("accepts counts that only become invalid for the current player count", () => {
    const state = act(lobbyWith(4), updateSettings("p1", { roleCounts: { mafia: 2, doctor: 1, detective: 1 } }));
    expect(state.settings.customRoleCounts?.counts.mafia).toBe(2);
  });

  it("turns timers off and on", () => {
    const off = act(lobbyWith(5), updateSettings("p1", { timersEnabled: false }));
    expect(off.settings.timersEnabled).toBe(false);
    expect(act(off, updateSettings("p1", { timersEnabled: true })).settings.timersEnabled).toBe(true);
  });

  it("changes only the timer lengths given", () => {
    const state = act(lobbyWith(5), updateSettings("p1", { durations: { discussion: 300 } }));
    expect(state.settings.durations).toEqual({ ...DEFAULT_SETTINGS.durations, discussion: 300 });
  });

  it("accepts timer lengths at the edges of their ranges", () => {
    const state = act(lobbyWith(5), updateSettings("p1", { durations: { night: 15, discussion: 900, vote: 300 } }));
    expect(state.settings.durations).toEqual({ night: 15, discussion: 900, vote: 300 });
  });

  it("rejects timer lengths out of range, naming each one", () => {
    const result = applyAction(lobbyWith(5), updateSettings("p1", { durations: { night: 14, vote: 301 } }), ctx());
    expect(result).toEqual({
      ok: false,
      error: {
        code: "INVALID_SETTINGS",
        message: "Night timer must be between 15 and 300 seconds. Vote timer must be between 15 and 300 seconds.",
      },
    });
  });

  it("rejects timer lengths that aren't whole seconds", () => {
    const result = applyAction(lobbyWith(5), updateSettings("p1", { durations: { discussion: 60.5 } }), ctx());
    expect(errorCode(result)).toBe("INVALID_SETTINGS");
  });

  it("resets to recommended counts with roleCounts: null", () => {
    const custom = act(lobbyWith(6), updateSettings("p1", { roleCounts: { mafia: 2, doctor: 0, detective: 0 } }));
    const state = act(custom, updateSettings("p1", { roleCounts: null }));
    expect(state.settings.customRoleCounts).toBeNull();
  });
});

describe("playAgain", () => {
  const again = (playerId = "p1") => ({ type: "playAgain", playerId }) as const;

  /** A finished game: p1 (mafia) was voted out, so the village won. */
  const finished = () => {
    const lobby = act(lobbyWith(6), updateSettings("p1", { roleCounts: { mafia: 1, doctor: 2, detective: 0 }, timersEnabled: false }));
    const begun = act(lobby, { type: "start", playerId: "p1" });
    const over: GameState = {
      ...begun,
      phase: "over",
      round: 2,
      winner: "village",
      players: begun.players.map((p, i) => ({ ...p, alive: i !== 0 })),
      events: [{ kind: "voteResult", round: 2, outcome: "eliminated", eliminatedId: "p1", revealedRole: "mafia" }],
      investigations: [{ detectiveId: "p2", targetId: "p1", round: 1, isMafia: true }],
    };
    return { lobby, over };
  };

  it("returns to the lobby with the same players, host and settings", () => {
    const { lobby, over } = finished();
    const next = act(over, again());
    expect(next.phase).toBe("lobby");
    expect(next.phaseEndsAt).toBeNull();
    expect(next.players.map((p) => p.name)).toEqual(lobby.players.map((p) => p.name));
    expect(next.hostId).toBe(over.hostId);
    expect(next.settings).toEqual(lobby.settings);
  });

  it("clears roles, deaths and everything that happened in the last game", () => {
    const next = act(finished().over, again());
    expect(next.players.every((p) => p.role === null && p.alive)).toBe(true);
    expect(next.round).toBe(0);
    expect(next.events).toEqual([]);
    expect(next.investigations).toEqual([]);
    expect(next.winner).toBeNull();
    expect(toPlayerView(next, "p2", T0).knownRoles).toEqual({});
  });

  it("seats the players who joined during the game, after the rest of the table", () => {
    const over = act(finished().over, { type: "join", playerId: "late", name: "Late" });
    const next = act(over, again());
    expect(next.waiting).toEqual([]);
    expect(next.players.at(-1)).toEqual({ id: "late", name: "Late", role: null, alive: true });
  });

  it("deals roles again on the next start", () => {
    const next = act(act(finished().over, again()), { type: "start", playerId: "p1" });
    expect(next.phase).toBe("reveal");
    expect(next.players.every((p) => p.role !== null)).toBe(true);
  });

  it("only the host can play again", () => {
    expect(errorCode(applyAction(finished().over, again("p2"), ctx()))).toBe("NOT_HOST");
  });

  it("restarts a game still in progress, back to the lobby", () => {
    const begun = act(lobbyWith(5), { type: "start", playerId: "p1" });
    const next = act(begun, again());
    expect(next.phase).toBe("lobby");
    expect(next.players.every((p) => p.role === null && p.alive)).toBe(true);
  });

  it("has no game to restart in the lobby", () => {
    expect(errorCode(applyAction(lobbyWith(5), again(), ctx()))).toBe("WRONG_PHASE");
  });
});

describe("transferHost", () => {
  const transfer = (playerId: string, newHostId: string) => ({ type: "transferHost", playerId, newHostId }) as const;

  it("hands host controls to another player", () => {
    const state = act(lobbyWith(5), transfer("p1", "p3"));
    expect(state.hostId).toBe("p3");
    expect(toPlayerView(state, "p3", T0).me.isHost).toBe(true);
    expect(toPlayerView(state, "p1", T0).me.isHost).toBe(false);
  });

  it("the old host loses host actions and the new host gains them", () => {
    const state = act(lobbyWith(5), transfer("p1", "p2"));
    expect(errorCode(applyAction(state, { type: "start", playerId: "p1" }, ctx()))).toBe("NOT_HOST");
    expect(act(state, { type: "start", playerId: "p2" }).phase).toBe("reveal");
  });

  it("works mid-game without changing anyone's role or the phase", () => {
    const begun = act(lobbyWith(5), { type: "start", playerId: "p1" });
    const next = act(begun, transfer("p1", "p4"));
    expect(next.hostId).toBe("p4");
    expect(next.players).toEqual(begun.players);
    expect(next.phase).toBe(begun.phase);
  });

  it("can go to a dead player, who keeps only the host controls", () => {
    const night = act(lobbyWith(5), { type: "start", playerId: "p1" });
    const withDead = { ...night, players: night.players.map((p) => (p.id === "p5" ? { ...p, alive: false } : p)) };
    expect(act(withDead, transfer("p1", "p5")).hostId).toBe("p5");
  });

  it("only the host can pass it on", () => {
    expect(errorCode(applyAction(lobbyWith(5), transfer("p2", "p3"), ctx()))).toBe("NOT_HOST");
  });

  it("rejects passing it to yourself or to someone not in the room", () => {
    expect(errorCode(applyAction(lobbyWith(5), transfer("p1", "p1"), ctx()))).toBe("NOT_ALLOWED");
    expect(errorCode(applyAction(lobbyWith(5), transfer("p1", "ghost"), ctx()))).toBe("INVALID_TARGET");
  });
});

describe("start", () => {
  const start = { type: "start", playerId: "p1" } as const;

  it("only the host can start", () => {
    expect(errorCode(applyAction(lobbyWith(5), { type: "start", playerId: "p2" }, ctx()))).toBe("NOT_HOST");
  });

  it("rejects starting twice", () => {
    const state = act(lobbyWith(5), start);
    expect(errorCode(applyAction(state, start, ctx()))).toBe("GAME_STARTED");
  });

  it("rejects starting with fewer than 4 players, explaining why", () => {
    expect(applyAction(lobbyWith(3), start, ctx())).toEqual({
      ok: false,
      error: {
        code: "INVALID_SETUP",
        message: "Need at least 4 players (currently 3).",
      },
    });
  });

  it("starts a 4-player game with the recommended 1 mafia, 1 doctor, 1 detective", () => {
    const state = act(lobbyWith(4), start);
    expect(state.phase).toBe("reveal");
    expect(state.players.map((p) => p.role).sort()).toEqual(["detective", "doctor", "mafia", "villager"]);
  });

  it("rejects an invalid custom setup on the server even if the UI was bypassed", () => {
    const state = act(lobbyWith(5), updateSettings("p1", { roleCounts: { mafia: 2, doctor: 2, detective: 2 } }));
    expect(errorCode(applyAction(state, start, ctx()))).toBe("INVALID_SETUP");
  });

  it("deals the configured counts and enters the reveal phase", () => {
    const custom = act(lobbyWith(9), updateSettings("p1", { roleCounts: { mafia: 2, doctor: 2, detective: 2 } }));
    const state = act(custom, start);

    const roles = state.players.map((p) => p.role);
    expect(roles.filter((r) => r === "mafia")).toHaveLength(2);
    expect(roles.filter((r) => r === "doctor")).toHaveLength(2);
    expect(roles.filter((r) => r === "detective")).toHaveLength(2);
    expect(roles.filter((r) => r === "villager")).toHaveLength(3);
    expect(state.phase).toBe("reveal");
    expect(state.readyIds).toEqual([]);
  });

  it("uses the injected random source, so different seeds deal different roles", () => {
    const lobby = lobbyWith(8);
    const a = unwrap(applyAction(lobby, start, ctx(T0, () => 0)));
    const b = unwrap(applyAction(lobby, start, ctx(T0, () => 0.99)));
    expect(a.players.map((p) => p.role)).not.toEqual(b.players.map((p) => p.role));
  });
});

describe("reveal", () => {
  const revealing = () => act(lobbyWith(5), { type: "start", playerId: "p1" });

  it("moves to night 1 once everyone is ready", () => {
    let state = revealing();
    for (const id of ["p1", "p2", "p3", "p4"]) state = act(state, { type: "ready", playerId: id });
    expect(state.phase).toBe("reveal");

    state = act(state, { type: "ready", playerId: "p5" });
    expect(state.phase).toBe("night");
    expect(state.round).toBe(1);
  });

  it("counts a player who taps ready twice only once", () => {
    const once = act(revealing(), { type: "ready", playerId: "p2" });
    expect(act(once, { type: "ready", playerId: "p2" }).readyIds).toEqual(["p2"]);
  });

  it("rejects a player who is not in the room", () => {
    expect(errorCode(applyAction(revealing(), { type: "ready", playerId: "p9" }, ctx()))).toBe("NOT_IN_ROOM");
  });

  it("is rejected outside the reveal phase", () => {
    expect(errorCode(applyAction(lobbyWith(5), { type: "ready", playerId: "p1" }, ctx()))).toBe("WRONG_PHASE");
  });
});
