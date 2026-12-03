import { validVoteTargets } from "./day";
import { eliminatedBy, findPlayer } from "./helpers";
import { nightRoleOf, validNightTargets, yetToActTonight } from "./night";
import {
  balanceHint,
  effectiveRoleCounts,
  playersToDeal,
  validateSetup,
  villagerCount,
} from "./setup";
import type {
  GameState,
  LobbyView,
  Narrator,
  NightView,
  Player,
  PlayerId,
  PlayerView,
  PublicPlayer,
  Role,
  VoteView,
  WaitingPlayer,
} from "./types";

/**
 * Builds exactly what one player may see. Everything a client receives goes
 * through here; the raw `GameState` never leaves the server. `now` is sent back
 * as `serverNow` so clients can correct countdowns for their own clock.
 */
export function toPlayerView(state: GameState, viewerId: PlayerId, now: number): PlayerView {
  if (state.narrator?.id === viewerId) return narratorView(state, state.narrator, now);
  const viewer = findPlayer(state, viewerId);
  if (!viewer) {
    const waiting = state.waiting.find((w) => w.id === viewerId);
    if (waiting) return waitingView(state, waiting, now);
    throw new Error(`Player ${viewerId} is not in room ${state.code}`);
  }

  return {
    code: state.code,
    phase: state.phase,
    phaseEndsAt: state.phaseEndsAt,
    serverNow: now,
    round: state.round,
    me: {
      id: viewer.id,
      name: viewer.name,
      role: viewer.role,
      alive: viewer.alive,
      isHost: viewer.id === state.hostId,
      isWaiting: false,
      isNarrator: false,
    },
    players: state.players.map((p) => toPublicPlayer(p, state.hostId)),
    waiting: state.waiting,
    narrator: state.narrator,
    knownRoles: knownRolesFor(state, viewer),
    settings: state.settings,
    lobby: state.phase === "lobby" ? lobbyView(state) : null,
    readyIds: state.phase === "reveal" || state.phase === "day" ? state.readyIds : [],
    night: state.phase === "night" ? nightView(state, viewer) : null,
    vote: state.phase === "vote" ? voteView(state, viewer.id) : null,
    investigations: state.investigations
      .filter((i) => i.detectiveId === viewer.id)
      .map(({ targetId, round, isMafia }) => ({ targetId, round, isMafia })),
    events: state.events,
    winner: state.winner,
  };
}

/**
 * For a player waiting for the next game: who is at the table and nothing
 * else. No roles, results, picks or votes, since they aren't in this game.
 */
function waitingView(state: GameState, me: WaitingPlayer, now: number): PlayerView {
  return {
    code: state.code,
    phase: state.phase,
    phaseEndsAt: null,
    serverNow: now,
    round: state.round,
    me: { id: me.id, name: me.name, role: null, alive: false, isHost: false, isWaiting: true, isNarrator: false },
    players: state.players.map((p) => toPublicPlayer(p, state.hostId)),
    waiting: state.waiting,
    narrator: state.narrator,
    knownRoles: {},
    settings: state.settings,
    lobby: null,
    readyIds: [],
    night: null,
    vote: null,
    investigations: [],
    events: [],
    winner: null,
  };
}

/**
 * For a host who narrates: every player's role and the public state of each
 * phase, but no card, night action or ballot of their own.
 */
function narratorView(state: GameState, me: Narrator, now: number): PlayerView {
  return {
    code: state.code,
    phase: state.phase,
    phaseEndsAt: state.phaseEndsAt,
    serverNow: now,
    round: state.round,
    me: {
      id: me.id,
      name: me.name,
      role: null,
      alive: false,
      isHost: me.id === state.hostId,
      isWaiting: false,
      isNarrator: true,
    },
    players: state.players.map((p) => toPublicPlayer(p, state.hostId)),
    waiting: state.waiting,
    narrator: state.narrator,
    knownRoles: Object.fromEntries(state.players.flatMap((p) => (p.role ? [[p.id, p.role]] : []))),
    settings: state.settings,
    lobby: null,
    readyIds: state.phase === "reveal" || state.phase === "day" ? state.readyIds : [],
    night:
      state.phase === "night"
        ? { myRole: null, myTargetId: null, validTargetIds: [], mafiaVotes: null, yetToAct: yetToActTonight(state).length }
        : null,
    vote: state.phase === "vote" ? { votes: state.votes, myVote: null, validTargetIds: [] } : null,
    investigations: [],
    events: state.events,
    winner: state.winner,
  };
}

/** Field-by-field copy: never spread a `Player`, or its role would come along. */
export function toPublicPlayer(player: Player, hostId: PlayerId): PublicPlayer {
  return { id: player.id, name: player.name, alive: player.alive, isHost: player.id === hostId };
}

/**
 * Roles the viewer is entitled to: their own, fellow mafia (if mafia),
 * publicly revealed eliminations, and everyone once the game is over.
 */
export function knownRolesFor(state: GameState, viewer: Player): Partial<Record<PlayerId, Role>> {
  const known: Partial<Record<PlayerId, Role>> = {};
  const reveal = (p: Player) => {
    if (p.role) known[p.id] = p.role;
  };

  if (state.phase === "over") {
    state.players.forEach(reveal);
    return known;
  }
  reveal(viewer);
  if (viewer.role === "mafia") {
    state.players.filter((p) => p.role === "mafia").forEach(reveal);
  }
  for (const event of state.events) {
    const id = eliminatedBy(event);
    if (id && event.revealedRole) known[id] = event.revealedRole;
  }
  return known;
}

function lobbyView(state: GameState): LobbyView {
  const playerCount = playersToDeal(state);
  const counts = effectiveRoleCounts(state);
  const issues = validateSetup(playerCount, counts, state.settings.hostIsNarrator);
  const custom = state.settings.customRoleCounts;
  const warnings =
    custom && custom.playerCountWhenSet !== playerCount
      ? [
          `Players changed from ${custom.playerCountWhenSet} to ${playerCount} since the role counts were set. Please review them.`,
        ]
      : [];
  return {
    roleCounts: counts,
    villagers: villagerCount(playerCount, counts),
    isCustom: custom !== null,
    issues,
    warnings,
    balance: balanceHint(playerCount, counts.mafia),
    canStart: issues.length === 0,
  };
}

function nightView(state: GameState, viewer: Player): NightView {
  const myRole = nightRoleOf(state, viewer.id);
  return {
    myRole,
    myTargetId: currentNightTarget(state, viewer.id),
    validTargetIds: myRole ? validNightTargets(state, viewer.id) : [],
    mafiaVotes: viewer.role === "mafia" ? state.night.mafiaVotes : null,
    yetToAct: yetToActTonight(state).length,
  };
}

function currentNightTarget(state: GameState, playerId: PlayerId): PlayerId | null {
  const { mafiaVotes, protections } = state.night;
  const investigation = state.investigations.find(
    (i) => i.detectiveId === playerId && i.round === state.round,
  );
  return mafiaVotes[playerId] ?? protections[playerId] ?? investigation?.targetId ?? null;
}

function voteView(state: GameState, viewerId: PlayerId): VoteView {
  return {
    votes: state.votes,
    myVote: state.votes[viewerId] ?? null,
    validTargetIds: validVoteTargets(state, viewerId),
  };
}
