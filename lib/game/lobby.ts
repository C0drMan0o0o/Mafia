import { DEFAULT_SETTINGS, MAX_NAME_LENGTH, MAX_PLAYERS } from "./constants";
import { fail, findPlayer, ok } from "./helpers";
import { enterNight, enterReveal } from "./phases";
import { assignRoles } from "./roles";
import { effectiveRoleCounts, roleCountRangeErrors, validateSetup } from "./setup";
import type { GameResult, GameState, PlayerId, Settings, SettingsPatch } from "./types";

export function createGame(code: string, hostId: PlayerId, hostName: string): GameResult {
  const name = normalizeName(hostName);
  if (name === null) return fail("INVALID_NAME", nameRules());
  return ok({
    code,
    hostId,
    players: [{ id: hostId, name, role: null, alive: true }],
    settings: DEFAULT_SETTINGS,
    phase: "lobby",
    phaseEndsAt: null,
    round: 0,
    night: { mafiaVotes: {}, protections: {}, investigated: [] },
    votes: {},
    revealReady: [],
    lastProtections: {},
    investigations: [],
    events: [],
    winner: null,
  });
}

export function joinGame(state: GameState, playerId: PlayerId, rawName: string): GameResult {
  if (state.phase !== "lobby") return fail("GAME_STARTED", "This game has already started.");
  const name = normalizeName(rawName);
  if (name === null) return fail("INVALID_NAME", nameRules());
  if (state.players.length >= MAX_PLAYERS) return fail("ROOM_FULL", `Rooms hold at most ${MAX_PLAYERS} players.`);
  if (findPlayer(state, playerId)) return fail("NOT_ALLOWED", "You are already in this room.");
  if (state.players.some((p) => p.name.toLowerCase() === name.toLowerCase())) {
    return fail("NAME_TAKEN", `Someone is already called "${name}".`);
  }
  return ok({ ...state, players: [...state.players, { id: playerId, name, role: null, alive: true }] });
}

/** Leaving is only possible in the lobby. The next player in line becomes host. */
export function leaveGame(state: GameState, playerId: PlayerId): GameResult {
  if (state.phase !== "lobby") return fail("WRONG_PHASE", "You can only leave from the lobby.");
  if (!findPlayer(state, playerId)) return fail("NOT_IN_ROOM", "You are not in this room.");
  const players = state.players.filter((p) => p.id !== playerId);
  const hostId = playerId === state.hostId ? (players[0]?.id ?? state.hostId) : state.hostId;
  return ok({ ...state, players, hostId });
}

/**
 * Host only, lobby only. Out-of-range counts are rejected here; checks that
 * depend on the player count run at start, since players may still come and go.
 */
export function updateSettings(state: GameState, playerId: PlayerId, patch: SettingsPatch): GameResult {
  if (playerId !== state.hostId) return fail("NOT_HOST", "Only the host can change settings.");
  if (state.phase !== "lobby") return fail("GAME_STARTED", "Settings are locked once the game starts.");

  if (patch.roleCounts) {
    const errors = roleCountRangeErrors(patch.roleCounts);
    if (errors.length > 0) return fail("INVALID_SETTINGS", errors.join(" "));
  }

  const settings: Settings = {
    ...state.settings,
    doctorCanSelfProtect: patch.doctorCanSelfProtect ?? state.settings.doctorCanSelfProtect,
    doctorCanRepeatProtect: patch.doctorCanRepeatProtect ?? state.settings.doctorCanRepeatProtect,
    revealRoleOnElimination: patch.revealRoleOnElimination ?? state.settings.revealRoleOnElimination,
    customRoleCounts:
      patch.roleCounts === undefined
        ? state.settings.customRoleCounts
        : patch.roleCounts === null
          ? null
          : { counts: patch.roleCounts, playerCountWhenSet: state.players.length },
  };
  return ok({ ...state, settings });
}

/** Re-validates on the server, deals roles and opens the role-reveal phase. */
export function startGame(
  state: GameState,
  playerId: PlayerId,
  now: number,
  random: () => number,
): GameResult {
  if (playerId !== state.hostId) return fail("NOT_HOST", "Only the host can start the game.");
  if (state.phase !== "lobby") return fail("GAME_STARTED", "The game has already started.");
  const counts = effectiveRoleCounts(state);
  const errors = validateSetup(state.players.length, counts);
  if (errors.length > 0) return fail("INVALID_SETUP", errors.join(" "));

  const dealt: GameState = {
    ...resetGameFields(state),
    players: assignRoles(state.players, counts, random),
  };
  return ok(enterReveal(dealt, now));
}

/** "I've seen my role." Night 1 starts once everyone is ready. */
export function markReady(state: GameState, playerId: PlayerId, now: number): GameResult {
  if (state.phase !== "reveal") return fail("WRONG_PHASE", "Roles are not being revealed.");
  if (!findPlayer(state, playerId)) return fail("NOT_IN_ROOM", "You are not in this room.");
  if (state.revealReady.includes(playerId)) return ok(state);
  const next = { ...state, revealReady: [...state.revealReady, playerId] };
  const everyoneReady = next.players.every((p) => next.revealReady.includes(p.id));
  return ok(everyoneReady ? enterNight(next, now) : next);
}

/** Clears everything from a previous game; players and settings stay. */
function resetGameFields(state: GameState): GameState {
  return {
    ...state,
    round: 0,
    night: { mafiaVotes: {}, protections: {}, investigated: [] },
    votes: {},
    revealReady: [],
    lastProtections: {},
    investigations: [],
    events: [],
    winner: null,
  };
}

/** Trims and collapses whitespace; null if the result isn't 1–20 characters. */
export function normalizeName(raw: string): string | null {
  const name = raw.trim().replace(/\s+/g, " ");
  return name.length >= 1 && name.length <= MAX_NAME_LENGTH ? name : null;
}

function nameRules(): string {
  return `Names must be 1–${MAX_NAME_LENGTH} characters.`;
}
