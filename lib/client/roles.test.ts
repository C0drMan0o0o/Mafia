import { describe, expect, it } from "vitest";
import { eliminatedBy } from "@/lib/game/helpers";
import { nightWith, T0 } from "@/lib/game/test-utils";
import type { GameEvent, GameState, Role } from "@/lib/game/types";
import { toPlayerView } from "@/lib/game/view";
import { pluralRole, publicRoles, ROLE_INFO } from "./roles";

// p1 and p2 mafia, p3 doctor, p4 detective, p5 and p6 villagers
const ROLES: Role[] = ["mafia", "mafia", "doctor", "detective", "villager", "villager"];

function withEvents(events: GameEvent[]): GameState {
  const state = nightWith(ROLES);
  const deadIds = events.map(eliminatedBy);
  return {
    ...state,
    events,
    players: state.players.map((p) => (deadIds.includes(p.id) ? { ...p, alive: false } : p)),
  };
}

const killedP5: GameEvent = { kind: "nightResult", round: 1, killedId: "p5", savedId: null, revealedRole: "villager" };
const votedOutP2: GameEvent = {
  kind: "voteResult",
  round: 1,
  outcome: "eliminated",
  eliminatedId: "p2",
  revealedRole: "mafia",
};

describe("publicRoles", () => {
  it("shows nothing before anyone is eliminated", () => {
    expect(publicRoles(toPlayerView(withEvents([]), "p3", T0))).toEqual({});
  });

  it("shows roles announced at night and at the vote", () => {
    const view = toPlayerView(withEvents([killedP5, votedOutP2]), "p3", T0);

    expect(publicRoles(view)).toEqual({ p5: "villager", p2: "mafia" });
  });

  it("shows the role of a player the host removed, when it was announced", () => {
    const removedP6: GameEvent = { kind: "removed", round: 2, playerId: "p6", revealedRole: "villager" };

    expect(publicRoles(toPlayerView(withEvents([removedP6]), "p3", T0))).toEqual({ p6: "villager" });
  });

  it("never shows your own role, even though you know it", () => {
    const view = toPlayerView(withEvents([]), "p3", T0);

    expect(view.me.role).toBe("doctor");
    expect(publicRoles(view)).not.toHaveProperty("p3");
  });

  it("never shows a mafia player their teammates", () => {
    const view = toPlayerView(withEvents([]), "p1", T0);

    expect(view.knownRoles).toHaveProperty("p2", "mafia");
    expect(publicRoles(view)).toEqual({});
  });

  it("shows nothing for eliminations when reveals are off", () => {
    const hidden: GameEvent[] = [
      { ...killedP5, revealedRole: null },
      { ...votedOutP2, revealedRole: null },
    ];

    expect(publicRoles(toPlayerView(withEvents(hidden), "p3", T0))).toEqual({});
  });

  it("skips nights where nobody died and votes that eliminated nobody", () => {
    const quiet: GameEvent[] = [
      { kind: "nightResult", round: 1, killedId: null, savedId: "p5", revealedRole: null },
      { kind: "voteResult", round: 1, outcome: "tie", eliminatedId: null, revealedRole: null },
    ];

    expect(publicRoles(toPlayerView(withEvents(quiet), "p3", T0))).toEqual({});
  });
});

describe("pluralRole", () => {
  it.each([
    ["mafia", 1, "1 Mafia"],
    ["mafia", 2, "2 Mafia"],
    ["doctor", 1, "1 Doctor"],
    ["doctor", 0, "0 Doctors"],
    ["detective", 2, "2 Detectives"],
    ["villager", 4, "4 Villagers"],
  ] as const)("%s × %i reads %s", (role, count, text) => {
    expect(pluralRole(role, count)).toBe(text);
  });
});

describe("ROLE_INFO", () => {
  it("describes every role", () => {
    const roles: Role[] = ["mafia", "doctor", "detective", "villager"];
    for (const role of roles) {
      expect(ROLE_INFO[role].label).not.toBe("");
      expect(ROLE_INFO[role].blurb).not.toBe("");
    }
  });
});
