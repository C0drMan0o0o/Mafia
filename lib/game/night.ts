import {
  announcedRole,
  eliminate,
  fail,
  findPlayer,
  livingPlayers,
  livingWithRole,
  ok,
} from "./helpers";
import { continueOrFinish, enterDawn, enterDay } from "./phases";
import type { GameResult, GameState, NightRole, Player, PlayerId, Protection } from "./types";

/** The role a player acts as tonight, or null if they sleep. */
export function nightRoleOf(state: GameState, playerId: PlayerId): NightRole | null {
  const player = findPlayer(state, playerId);
  if (!player?.alive || player.role === null || player.role === "villager") return null;
  return player.role;
}

/** Single source of truth for night targets: used by validation and the view. */
export function validNightTargets(state: GameState, playerId: PlayerId): PlayerId[] {
  const role = nightRoleOf(state, playerId);
  const living = livingPlayers(state);
  switch (role) {
    case "mafia":
      return living.filter((p) => p.role !== "mafia").map((p) => p.id);
    case "doctor":
      return living
        .filter((p) => state.settings.doctorCanSelfProtect || p.id !== playerId)
        .filter((p) => state.settings.doctorCanRepeatProtect || !protectedLastNight(state, playerId, p.id))
        .map((p) => p.id);
    case "detective":
      return living.filter((p) => p.id !== playerId).map((p) => p.id);
    default:
      return [];
  }
}

function protectedLastNight(state: GameState, doctorId: PlayerId, targetId: PlayerId): boolean {
  const last = state.lastProtections[doctorId];
  return last !== undefined && last.round === state.round - 1 && last.targetId === targetId;
}

/** Mafia vote, doctor protection or detective investigation, depending on the actor's role. */
export function submitNightAction(
  state: GameState,
  playerId: PlayerId,
  targetId: PlayerId,
  now: number,
): GameResult {
  if (state.phase !== "night") return fail("WRONG_PHASE", "It is not night.");
  const role = nightRoleOf(state, playerId);
  if (role === null) return fail("NOT_ALLOWED", "You have no action tonight.");
  if (role === "detective" && state.night.investigated.includes(playerId)) {
    return fail("NOT_ALLOWED", "You already investigated someone tonight.");
  }
  if (!validNightTargets(state, playerId).includes(targetId)) {
    return fail("INVALID_TARGET", "You can't choose that player tonight.");
  }
  const next = recordNightAction(state, role, playerId, targetId);
  return ok(isNightComplete(next) ? resolveNight(next, now) : next);
}

function recordNightAction(
  state: GameState,
  role: NightRole,
  playerId: PlayerId,
  targetId: PlayerId,
): GameState {
  const { night } = state;
  if (role === "mafia") {
    return { ...state, night: { ...night, mafiaVotes: { ...night.mafiaVotes, [playerId]: targetId } } };
  }
  if (role === "doctor") {
    return { ...state, night: { ...night, protections: { ...night.protections, [playerId]: targetId } } };
  }
  const target = findPlayer(state, targetId);
  return {
    ...state,
    night: { ...night, investigated: [...night.investigated, playerId] },
    investigations: [
      ...state.investigations,
      { detectiveId: playerId, targetId, round: state.round, isMafia: target?.role === "mafia" },
    ],
  };
}

/**
 * Living mafia, doctors and detectives the night is still waiting for. Roles
 * with 0 members add nobody. The mafia are done once a strict majority of them
 * agree on one target, so a split keeps the night waiting.
 */
export function yetToActTonight(state: GameState): Player[] {
  const { protections, investigated } = state.night;
  return [
    ...mafiaYetToAct(state),
    ...livingWithRole(state, "doctor").filter((p) => !(p.id in protections)),
    ...livingWithRole(state, "detective").filter((p) => !investigated.includes(p.id)),
  ];
}

/** Until the mafia agree: those yet to pick, or all of them once everyone has picked without agreeing. */
function mafiaYetToAct(state: GameState): Player[] {
  if (mafiaTarget(state) !== null) return [];
  const mafia = livingWithRole(state, "mafia");
  const unpicked = mafia.filter((p) => !(p.id in state.night.mafiaVotes));
  return unpicked.length > 0 ? unpicked : mafia;
}

/** True once the mafia agree on a target and every living doctor and detective has acted. */
export function isNightComplete(state: GameState): boolean {
  return yetToActTonight(state).length === 0;
}

/** The player picked by a strict majority of living mafia, or null (ties, splits, no votes). */
export function mafiaTarget(state: GameState): PlayerId | null {
  const livingMafia = livingWithRole(state, "mafia").length;
  const tally = new Map<PlayerId, number>();
  for (const target of Object.values(state.night.mafiaVotes)) {
    tally.set(target, (tally.get(target) ?? 0) + 1);
  }
  for (const [target, votes] of tally) {
    if (votes * 2 > livingMafia) return target;
  }
  return null;
}

/**
 * Applies the mafia kill unless any doctor protected the target. The public
 * event says who died or who was saved, but never which doctor saved them.
 * In a narrated game dawn comes first, and the win waits until it ends, so
 * the narrator announces the night before any phone shows it.
 */
export function resolveNight(state: GameState, now: number): GameState {
  const target = mafiaTarget(state);
  const isProtected = target !== null && Object.values(state.night.protections).includes(target);
  const killedId = target !== null && !isProtected ? target : null;
  const savedId = isProtected ? target : null;

  const withProtections: GameState = {
    ...state,
    lastProtections: { ...state.lastProtections, ...protectionsThisRound(state) },
    nightLog: [
      ...state.nightLog,
      { round: state.round, mafiaVotes: state.night.mafiaVotes, protections: state.night.protections },
    ],
    events: [
      ...state.events,
      {
        kind: "nightResult",
        round: state.round,
        killedId,
        savedId,
        revealedRole: killedId ? announcedRole(state, killedId) : null,
      },
    ],
  };
  const afterKill = killedId ? eliminate(withProtections, killedId) : withProtections;
  return state.narrator ? enterDawn(afterKill) : continueOrFinish(afterKill, now, enterDay);
}

function protectionsThisRound(state: GameState): Record<PlayerId, Protection> {
  return Object.fromEntries(
    Object.entries(state.night.protections).map(([doctorId, targetId]) => [
      doctorId,
      { targetId, round: state.round },
    ]),
  );
}
