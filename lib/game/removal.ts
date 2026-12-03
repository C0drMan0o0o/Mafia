import { isVoteComplete, resolveVote } from "./day";
import { announcedRole, eliminate, fail, findPlayer, livingPlayers, ok } from "./helpers";
import { isNightComplete, resolveNight } from "./night";
import { continueOrFinish, enterNight, enterVote } from "./phases";
import type { GameResult, GameState, PlayerId } from "./types";

/**
 * Host only. In the lobby, or while waiting for the next game, the player
 * simply leaves the room. During a game they are out, as if eliminated, so a
 * player who has left the table or whose phone has died can't hold the game up.
 */
export function removePlayer(state: GameState, hostId: PlayerId, targetId: PlayerId, now: number): GameResult {
  if (hostId !== state.hostId) return fail("NOT_HOST", "Only the host can remove players.");
  if (state.waiting.some((w) => w.id === targetId)) {
    return ok({ ...state, waiting: state.waiting.filter((w) => w.id !== targetId) });
  }
  if (targetId === hostId) return fail("NOT_ALLOWED", "You can't remove yourself.");
  const target = findPlayer(state, targetId);
  if (!target) return fail("INVALID_TARGET", "That player isn't in this room.");

  switch (state.phase) {
    case "lobby":
      return ok({ ...state, players: state.players.filter((p) => p.id !== targetId) });
    case "over":
      return fail("WRONG_PHASE", "The game is over. You can remove players in the lobby after Play again.");
    default:
      if (!target.alive) return fail("NOT_ALLOWED", `${target.name} is already out of the game.`);
      return ok(takeOutOfGame(state, targetId, now));
  }
}

/**
 * Announces the removal, eliminates the player and drops everything they did
 * or that was aimed at them this phase. Then the win is checked, and the phase
 * ends if they were the last player it was waiting for.
 */
function takeOutOfGame(state: GameState, playerId: PlayerId, now: number): GameState {
  const announced: GameState = {
    ...state,
    events: [
      ...state.events,
      { kind: "removed", round: state.round, playerId, revealedRole: announcedRole(state, playerId) },
    ],
  };
  const out = forgetPlayer(eliminate(announced, playerId), playerId);
  return continueOrFinish(out, now, endPhaseIfComplete);
}

/** Their picks, protections, votes and ready taps go, and so do picks and votes for them. */
function forgetPlayer(state: GameState, playerId: PlayerId): GameState {
  const without = <T extends string>(record: Record<PlayerId, T>) =>
    Object.fromEntries(Object.entries(record).filter(([actor, target]) => actor !== playerId && target !== playerId));
  return {
    ...state,
    night: {
      ...state.night,
      mafiaVotes: without(state.night.mafiaVotes),
      protections: without(state.night.protections),
    },
    votes: without(state.votes),
    readyIds: state.readyIds.filter((id) => id !== playerId),
  };
}

/** The phase moves on if everyone still in the game has now acted, voted or tapped ready. */
function endPhaseIfComplete(state: GameState, now: number): GameState {
  const allReady = livingPlayers(state).every((p) => state.readyIds.includes(p.id));
  switch (state.phase) {
    case "reveal":
      return allReady ? enterNight(state, now) : state;
    case "night":
      return isNightComplete(state) ? resolveNight(state, now) : state;
    case "day":
      return allReady ? enterVote(state, now) : state;
    case "vote":
      return isVoteComplete(state) ? resolveVote(state, now) : state;
    default:
      return state;
  }
}
