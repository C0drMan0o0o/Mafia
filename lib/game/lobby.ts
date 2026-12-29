import { DEFAULT_SETTINGS, DURATION_LIMITS, MAX_NAME_LENGTH, MAX_PLAYERS } from "./constants";
import { fail, findPlayer, livingPlayers, ok, roomMembers, seatedPlayers } from "./helpers";
import { enterNight, enterReveal } from "./phases";
import { assignRoles } from "./roles";
import { effectiveRoleCounts, playersToDeal, roleCountRangeErrors, validateSetup } from "./setup";
import type { Durations, GameResult, GameState, PlayerId, Settings, SettingsPatch } from "./types";

export function createGame(code: string, hostId: PlayerId, hostName: string): GameResult {
  const name = normalizeName(hostName);
  if (name === null) return fail("INVALID_NAME", nameRules());
  return ok({
    code,
    hostId,
    players: [{ id: hostId, name, role: null, alive: true }],
    waiting: [],
    narrator: null,
    leftIds: [],
    settings: DEFAULT_SETTINGS,
    phase: "lobby",
    phaseEndsAt: null,
    round: 0,
    night: { mafiaVotes: {}, protections: {}, investigated: [] },
    votes: {},
    readyIds: [],
    lastProtections: {},
    investigations: [],
    nightLog: [],
    events: [],
    winner: null,
  });
}

/**
 * In the lobby the player takes a seat. Once a game is running they wait for
 * the next one: they count towards the room's size and their name is taken.
 */
export function joinGame(state: GameState, playerId: PlayerId, rawName: string): GameResult {
  const name = normalizeName(rawName);
  if (name === null) return fail("INVALID_NAME", nameRules());
  const everyone = roomMembers(state);
  if (everyone.length >= MAX_PLAYERS) return fail("ROOM_FULL", `Rooms hold at most ${MAX_PLAYERS} players.`);
  if (everyone.some((p) => p.id === playerId)) return fail("NOT_ALLOWED", "You are already in this room.");
  if (everyone.some((p) => p.name.toLowerCase() === name.toLowerCase())) {
    return fail("NAME_TAKEN", `Someone is already called "${name}".`);
  }
  if (state.phase !== "lobby") return ok({ ...state, waiting: [...state.waiting, { id: playerId, name }] });
  return ok({ ...state, players: [...state.players, { id: playerId, name, role: null, alive: true }] });
}

/**
 * Leaving is possible in the lobby, once a game is over, or at any time for a
 * player still waiting for the next game. The next player in line becomes host.
 */
export function leaveGame(state: GameState, playerId: PlayerId): GameResult {
  if (state.waiting.some((w) => w.id === playerId)) {
    return ok({ ...state, waiting: state.waiting.filter((w) => w.id !== playerId) });
  }
  if (state.phase === "over") return leaveFinishedGame(state, playerId);
  if (state.phase !== "lobby") return fail("WRONG_PHASE", "You can only leave from the lobby, or once the game is over.");
  if (!findPlayer(state, playerId)) return fail("NOT_IN_ROOM", "You are not in this room.");
  const players = state.players.filter((p) => p.id !== playerId);
  const hostId = playerId === state.hostId ? (players[0]?.id ?? state.hostId) : state.hostId;
  return ok({ ...state, players, hostId });
}

/**
 * The player stays in the results everyone else is looking at, but gives up
 * their seat. When the whole table has gone, nobody is left to play again, so
 * the lobby opens for whoever was waiting.
 */
function leaveFinishedGame(state: GameState, playerId: PlayerId): GameResult {
  if (!seatedPlayers(state).some((p) => p.id === playerId)) return fail("NOT_IN_ROOM", "You are not in this room.");
  const left: GameState = { ...state, leftIds: [...state.leftIds, playerId] };
  const nextHost = seatedPlayers(left)[0];
  if (!nextHost) return ok({ ...backToLobby(left), hostId: left.waiting[0]?.id ?? state.hostId });
  return ok({ ...left, hostId: playerId === state.hostId ? nextHost.id : state.hostId });
}

/** The host hands their controls to another player. Allowed in any phase; roles are untouched. */
export function transferHost(state: GameState, playerId: PlayerId, newHostId: PlayerId): GameResult {
  if (playerId !== state.hostId) return fail("NOT_HOST", "Only the host can pass on hosting.");
  if (state.narrator) {
    return fail("NOT_ALLOWED", "The narrator stays host until the table is back in the lobby.");
  }
  if (newHostId === playerId) return fail("NOT_ALLOWED", "You are already the host.");
  if (!seatedPlayers(state).some((p) => p.id === newHostId)) return fail("INVALID_TARGET", "That player isn't in this room.");
  return ok({ ...state, hostId: newHostId });
}

/**
 * Host only, lobby only. Out-of-range counts and timer lengths are rejected
 * here; checks that depend on the player count run at start, since players
 * may still come and go.
 */
export function updateSettings(state: GameState, playerId: PlayerId, patch: SettingsPatch): GameResult {
  if (playerId !== state.hostId) return fail("NOT_HOST", "Only the host can change settings.");
  if (state.phase !== "lobby") return fail("GAME_STARTED", "Settings are locked once the game starts.");

  if (patch.roleCounts) {
    const errors = roleCountRangeErrors(patch.roleCounts);
    if (errors.length > 0) return fail("INVALID_SETTINGS", errors.join(" "));
  }
  if (patch.durations) {
    const errors = durationRangeErrors(patch.durations);
    if (errors.length > 0) return fail("INVALID_SETTINGS", errors.join(" "));
  }

  const rules: Settings = {
    ...state.settings,
    doctorCanSelfProtect: patch.doctorCanSelfProtect ?? state.settings.doctorCanSelfProtect,
    doctorCanRepeatProtect: patch.doctorCanRepeatProtect ?? state.settings.doctorCanRepeatProtect,
    revealRoleOnElimination: patch.revealRoleOnElimination ?? state.settings.revealRoleOnElimination,
    hostIsNarrator: patch.hostIsNarrator ?? state.settings.hostIsNarrator,
    timersEnabled: patch.timersEnabled ?? state.settings.timersEnabled,
    durations: { ...state.settings.durations, ...patch.durations },
  };
  const settings: Settings = {
    ...rules,
    customRoleCounts:
      patch.roleCounts === undefined
        ? state.settings.customRoleCounts
        : patch.roleCounts === null
          ? null
          : { counts: patch.roleCounts, playerCountWhenSet: playersToDeal({ ...state, settings: rules }) },
  };
  return ok({ ...state, settings });
}

const DURATION_LABELS: Record<keyof Durations, string> = {
  night: "Night",
  discussion: "Discussion",
  vote: "Vote",
};

/** One readable message per timer length that isn't a whole number of seconds in range. */
function durationRangeErrors(durations: Partial<Durations>): string[] {
  return (Object.keys(DURATION_LIMITS) as (keyof Durations)[]).flatMap((key) => {
    const value = durations[key];
    const { min, max } = DURATION_LIMITS[key];
    if (value === undefined || (Number.isInteger(value) && value >= min && value <= max)) return [];
    return [`${DURATION_LABELS[key]} timer must be between ${min} and ${max} seconds.`];
  });
}

/**
 * Re-validates on the server, deals roles and opens the role-reveal phase. A
 * host who narrates leaves the table's players for the game, so no card,
 * night action, vote or win condition ever counts them.
 */
export function startGame(
  state: GameState,
  playerId: PlayerId,
  now: number,
  random: () => number,
): GameResult {
  if (playerId !== state.hostId) return fail("NOT_HOST", "Only the host can start the game.");
  if (state.phase !== "lobby") return fail("GAME_STARTED", "The game has already started.");
  const isNarrated = state.settings.hostIsNarrator;
  const counts = effectiveRoleCounts(state);
  const errors = validateSetup(playersToDeal(state), counts, isNarrated);
  if (errors.length > 0) return fail("INVALID_SETUP", errors.join(" "));

  const host = findPlayer(state, state.hostId);
  const narrator = isNarrated && host ? { id: host.id, name: host.name } : null;
  const dealt: GameState = {
    ...resetGameFields(state),
    narrator,
    players: assignRoles(
      state.players.filter((p) => p.id !== narrator?.id),
      counts,
      random,
    ),
  };
  return ok(enterReveal(dealt, now));
}

/** "I've seen my role." Night 1 starts once everyone still in the game is ready. */
export function markReady(state: GameState, playerId: PlayerId, now: number): GameResult {
  if (state.phase !== "reveal") return fail("WRONG_PHASE", "Roles are not being revealed.");
  if (!findPlayer(state, playerId)) return fail("NOT_IN_ROOM", "You are not in this room.");
  if (state.readyIds.includes(playerId)) return ok(state);
  const next = { ...state, readyIds: [...state.readyIds, playerId] };
  const everyoneReady = livingPlayers(next).every((p) => next.readyIds.includes(p.id));
  return ok(everyoneReady ? enterNight(next, now) : next);
}

/**
 * Host only, at any point in a game: "Play again" once it is over, "Restart"
 * before then. Back to the lobby with the same players and settings: the
 * narrator, if any, sits back down first, and anyone who joined during the
 * game takes their seat after the table.
 */
export function playAgain(state: GameState, playerId: PlayerId): GameResult {
  if (playerId !== state.hostId) return fail("NOT_HOST", "Only the host can start a new game.");
  if (state.phase === "lobby") return fail("WRONG_PHASE", "There is no game to restart yet.");
  return ok(backToLobby(state));
}

function backToLobby(state: GameState): GameState {
  return {
    ...resetGameFields(state),
    phase: "lobby",
    phaseEndsAt: null,
    players: roomMembers(state).map(({ id, name }) => ({ id, name, role: null, alive: true })),
    waiting: [],
    narrator: null,
  };
}

/** Clears everything from a previous game; players and settings stay. */
function resetGameFields(state: GameState): GameState {
  return {
    ...state,
    round: 0,
    night: { mafiaVotes: {}, protections: {}, investigated: [] },
    votes: {},
    readyIds: [],
    lastProtections: {},
    investigations: [],
    nightLog: [],
    events: [],
    winner: null,
    leftIds: [],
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
