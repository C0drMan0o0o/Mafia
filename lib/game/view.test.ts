import { describe, expect, it } from "vitest";
import { eliminatedBy } from "./helpers";
import { act, lobbyWith, nightWith, T0 } from "./test-utils";
import type { GameEvent, GameState, Player, PlayerView, PublicPlayer, Role } from "./types";
import { toPlayerView } from "./view";

// p1 mafia, p2 mafia, p3 doctor, p4 detective, p5-p8 villagers
const ROLES: Role[] = ["mafia", "mafia", "doctor", "detective", "villager", "villager", "villager", "villager"];
const game = () => nightWith(ROLES);

function playersWithRoleField(v: PlayerView): PublicPlayer[] {
  return v.players.filter((p) => "role" in p);
}

/** Night and vote results arrive in later commits; build their events by hand. */
function withEliminations(state: GameState, events: GameEvent[]): GameState {
  const deadIds = events.map(eliminatedBy);
  return {
    ...state,
    events,
    players: state.players.map((p) => (deadIds.includes(p.id) ? { ...p, alive: false } : p)),
  };
}

describe("toPlayerView role secrecy", () => {
  it("public players never carry a role field", () => {
    for (const p of game().players) {
      expect(playersWithRoleField(toPlayerView(game(), p.id, T0))).toEqual([]);
    }
  });

  it("passing a full Player where a PublicPlayer is expected is a compile error", () => {
    const player: Player = game().players[0];
    // @ts-expect-error -- Player has a role; PublicPlayer forbids one.
    const leaked: PublicPlayer = player;
    expect(leaked.id).toBe("p1");
  });

  it("tells each player their own role and whether they host", () => {
    expect(toPlayerView(game(), "p1", T0).me).toEqual({
      id: "p1",
      name: "Player 1",
      role: "mafia",
      alive: true,
      isHost: true,
      isWaiting: false,
      isNarrator: false,
    });
    expect(toPlayerView(game(), "p5", T0).me.isHost).toBe(false);
  });

  it("a villager knows only their own role", () => {
    expect(toPlayerView(game(), "p5", T0).knownRoles).toEqual({ p5: "villager" });
  });

  it("the doctor and detective know only their own role", () => {
    expect(toPlayerView(game(), "p3", T0).knownRoles).toEqual({ p3: "doctor" });
    expect(toPlayerView(game(), "p4", T0).knownRoles).toEqual({ p4: "detective" });
  });

  it("mafia know who the other mafia are, and nothing else", () => {
    expect(toPlayerView(game(), "p1", T0).knownRoles).toEqual({ p1: "mafia", p2: "mafia" });
  });

  it("revealed eliminations become known to everyone", () => {
    const state = withEliminations(game(), [
      { kind: "nightResult", round: 1, killedId: "p5", savedId: null, revealedRole: "villager" },
      { kind: "voteResult", round: 1, outcome: "eliminated", eliminatedId: "p2", revealedRole: "mafia" },
      { kind: "removed", round: 2, playerId: "p7", revealedRole: "villager" },
    ]);
    expect(toPlayerView(state, "p6", T0).knownRoles).toEqual({
      p6: "villager",
      p5: "villager",
      p2: "mafia",
      p7: "villager",
    });
  });

  it("hidden eliminations stay secret", () => {
    const state = withEliminations(game(), [
      { kind: "voteResult", round: 1, outcome: "eliminated", eliminatedId: "p2", revealedRole: null },
      { kind: "removed", round: 2, playerId: "p1", revealedRole: null },
    ]);
    expect(toPlayerView(state, "p6", T0).knownRoles).toEqual({ p6: "villager" });
  });

  it("dead players still cannot see secret roles", () => {
    const state = withEliminations(game(), [
      { kind: "nightResult", round: 1, killedId: "p5", savedId: null, revealedRole: null },
    ]);
    expect(toPlayerView(state, "p5", T0).knownRoles).toEqual({ p5: "villager" });
  });

  it("detective results are visible only to the detective who investigated", () => {
    const state: GameState = {
      ...game(),
      investigations: [{ detectiveId: "p4", targetId: "p1", round: 1, isMafia: true }],
    };
    expect(toPlayerView(state, "p4", T0).investigations).toEqual([{ targetId: "p1", round: 1, isMafia: true }]);
    for (const id of ["p1", "p2", "p3", "p5"]) {
      expect(toPlayerView(state, id, T0).investigations).toEqual([]);
    }
  });

  it("everyone's role is shown once the game is over", () => {
    const over: GameState = { ...game(), phase: "over", winner: "mafia" };
    const known = toPlayerView(over, "p5", T0).knownRoles;
    expect(Object.keys(known)).toHaveLength(ROLES.length);
    expect(known.p1).toBe("mafia");
  });

  it("throws for a viewer who is not in the room", () => {
    expect(() => toPlayerView(game(), "stranger", T0)).toThrow();
  });
});

describe("reveal view", () => {
  it("shows who is ready only while roles are being revealed", () => {
    const revealing = act(act(lobbyWith(5), { type: "start", playerId: "p1" }), { type: "ready", playerId: "p2" });
    expect(toPlayerView(revealing, "p1", T0).readyIds).toEqual(["p2"]);
    expect(toPlayerView(lobbyWith(5), "p1", T0).readyIds).toEqual([]);
  });

  it("shows who is ready to vote during the discussion, and nobody once voting opens", () => {
    const day: GameState = { ...game(), phase: "day", readyIds: [] };
    const ready = act(day, { type: "readyToVote", playerId: "p6" });
    expect(toPlayerView(ready, "p1", T0).readyIds).toEqual(["p6"]);
    expect(toPlayerView({ ...ready, phase: "vote" }, "p1", T0).readyIds).toEqual([]);
  });
});

describe("lobby view", () => {
  it("shows role counts, villagers, balance and whether the game can start", () => {
    expect(toPlayerView(lobbyWith(8), "p2", T0).lobby).toEqual({
      roleCounts: { mafia: 2, doctor: 1, detective: 1 },
      villagers: 4,
      isCustom: false,
      issues: [],
      warnings: [],
      balance: "Balanced",
      canStart: true,
    });
  });

  it("explains why the game cannot start yet", () => {
    const lobby = toPlayerView(lobbyWith(3), "p1", T0).lobby;
    expect(lobby?.canStart).toBe(false);
    expect(lobby?.issues).toContain("Need at least 4 players (currently 3).");
  });

  it("follows the recommendation as players join while counts are not custom", () => {
    expect(toPlayerView(lobbyWith(7), "p1", T0).lobby?.roleCounts.mafia).toBe(1);
    expect(toPlayerView(lobbyWith(8), "p1", T0).lobby?.roleCounts.mafia).toBe(2);
  });

  it("keeps custom counts when players leave, and warns the host", () => {
    let state = act(lobbyWith(7), {
      type: "updateSettings",
      playerId: "p1",
      patch: { roleCounts: { mafia: 3, doctor: 0, detective: 0 } },
    });
    state = act(state, { type: "leave", playerId: "p7" });

    const lobby = toPlayerView(state, "p1", T0).lobby;
    expect(lobby?.roleCounts.mafia).toBe(3);
    expect(lobby?.isCustom).toBe(true);
    expect(lobby?.warnings).toEqual([
      "Players changed from 7 to 6 since the role counts were set. Please review them.",
    ]);
    expect(lobby?.canStart).toBe(false);
    expect(lobby?.issues).toContain("Mafia must be fewer than everyone else, or they win instantly.");
  });

  it("is only sent in the lobby", () => {
    expect(toPlayerView(game(), "p1", T0).lobby).toBeNull();
  });
});

describe("night view", () => {
  const night = (state: GameState, playerId: string, targetId: string) =>
    act(state, { type: "nightAction", playerId, targetId });

  it("tells each role what they can do, and villagers that they sleep", () => {
    expect(toPlayerView(game(), "p1", T0).night).toEqual({
      myRole: "mafia",
      myTargetId: null,
      validTargetIds: ["p3", "p4", "p5", "p6", "p7", "p8"],
      mafiaVotes: {},
      yetToAct: 4,
    });
    expect(toPlayerView(game(), "p5", T0).night).toEqual({
      myRole: null,
      myTargetId: null,
      validTargetIds: [],
      mafiaVotes: null,
      yetToAct: 4,
    });
  });

  it("tells everyone how many still have to act, but never who", () => {
    let state = night(game(), "p1", "p5");
    state = night(state, "p4", "p1");
    for (const p of state.players) {
      // p2 (mafia) and p3 (doctor)
      expect(toPlayerView(state, p.id, T0).night?.yetToAct).toBe(2);
    }
  });

  it("counts every mafia member again when they have all picked without agreeing", () => {
    let state = night(game(), "p1", "p5");
    state = night(state, "p2", "p6");
    // p1 and p2 (split mafia), p3 (doctor), p4 (detective)
    expect(toPlayerView(state, "p5", T0).night?.yetToAct).toBe(4);
  });

  it("does not count dead night roles as still to act", () => {
    const state: GameState = {
      ...game(),
      players: game().players.map((p) => (p.id === "p3" ? { ...p, alive: false } : p)),
    };
    expect(toPlayerView(state, "p5", T0).night?.yetToAct).toBe(3);
  });

  it("mafia night picks are visible only to mafia", () => {
    const state = night(game(), "p1", "p5");
    expect(toPlayerView(state, "p2", T0).night?.mafiaVotes).toEqual({ p1: "p5" });
    for (const id of ["p3", "p4", "p5", "p6"]) {
      expect(toPlayerView(state, id, T0).night?.mafiaVotes).toBeNull();
      expect(JSON.stringify(toPlayerView(state, id, T0))).not.toContain('"mafiaVotes":{');
    }
  });

  it("doctor protections are never in anyone else's view", () => {
    const state = night(game(), "p3", "p6");
    for (const p of state.players) {
      const v = toPlayerView(state, p.id, T0);
      expect(JSON.stringify(v)).not.toContain("protections");
      expect(v.night?.myTargetId).toBe(p.id === "p3" ? "p6" : null);
    }
  });

  it("shows a detective tonight's investigation as their current target", () => {
    const state = night(game(), "p4", "p1");
    expect(toPlayerView(state, "p4", T0).night?.myTargetId).toBe("p1");
  });

  it("dead players sleep", () => {
    const state = withEliminations(game(), [
      { kind: "nightResult", round: 1, killedId: "p3", savedId: null, revealedRole: null },
    ]);
    expect(toPlayerView(state, "p3", T0).night?.myRole).toBeNull();
  });

  it("is only sent at night", () => {
    expect(toPlayerView(lobbyWith(5), "p1", T0).night).toBeNull();
  });
});

describe("vote view", () => {
  const voting = (): GameState => ({ ...game(), phase: "vote" });

  it("shows everyone the votes so far, your own vote and who you can vote for", () => {
    const state = act(voting(), { type: "vote", playerId: "p5", choice: "p1" });
    expect(toPlayerView(state, "p6", T0).vote).toEqual({
      votes: { p5: "p1" },
      myVote: null,
      validTargetIds: ["p1", "p2", "p3", "p4", "p5", "p7", "p8"],
    });
    expect(toPlayerView(state, "p5", T0).vote?.myVote).toBe("p1");
  });

  it("gives dead players nobody to vote for", () => {
    const state = withEliminations(voting(), [
      { kind: "nightResult", round: 1, killedId: "p8", savedId: null, revealedRole: null },
    ]);
    expect(toPlayerView(state, "p8", T0).vote?.validTargetIds).toEqual([]);
  });

  it("is only sent during the vote", () => {
    expect(toPlayerView(game(), "p1", T0).vote).toBeNull();
  });
});

describe("waiting view", () => {
  const night = (state: GameState, playerId: string, targetId: string) =>
    act(state, { type: "nightAction", playerId, targetId });

  // Mid-game, after a night kill was announced and with a detective result on record.
  const midGame = (): GameState => {
    let state = night(game(), "p1", "p5");
    state = night(state, "p2", "p5");
    state = night(state, "p3", "p6");
    state = night(state, "p4", "p1");
    return act(state, { type: "join", playerId: "late", name: "Late" });
  };

  it("shows a player who joined mid-game who is at the table, and nothing of the game", () => {
    const view = toPlayerView(midGame(), "late", T0);

    expect(view.me).toEqual({ id: "late", name: "Late", role: null, alive: false, isHost: false, isWaiting: true, isNarrator: false });
    expect(view.players.map((p) => p.id)).toEqual(["p1", "p2", "p3", "p4", "p5", "p6", "p7", "p8"]);
    expect(view.knownRoles).toEqual({});
    expect(view.events).toEqual([]);
    expect(view.investigations).toEqual([]);
    expect(view.night).toBeNull();
    expect(view.vote).toBeNull();
  });

  it("lists waiting players for everyone at the table", () => {
    expect(toPlayerView(midGame(), "p3", T0).waiting).toEqual([{ id: "late", name: "Late" }]);
    expect(toPlayerView(midGame(), "p3", T0).me.isWaiting).toBe(false);
  });
});
