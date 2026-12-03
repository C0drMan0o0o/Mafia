import { castVote, endDiscussion, markReadyToVote, resolveVote } from "./day";
import { fail, ok } from "./helpers";
import { joinGame, leaveGame, markReady, playAgain, startGame, transferHost, updateSettings } from "./lobby";
import { isNightComplete, resolveNight, submitNightAction } from "./night";
import { continueOrFinish, enterDay, enterNight, enterVote } from "./phases";
import { removePlayer } from "./removal";
import type { GameAction, GameContext, GameResult, GameState, PlayerId } from "./types";

/**
 * Moves the game on if the current phase's deadline has passed. There are no
 * background jobs on serverless, so whichever request arrives first after the
 * deadline performs the transition.
 *
 * The night is the exception: its timer only paces the table. The night waits
 * for every living mafia, doctor and detective, or for the host to end it.
 */
export function advanceIfExpired(state: GameState, now: number): GameState {
  if (state.phaseEndsAt === null || now < state.phaseEndsAt) return state;
  if (state.phase === "night" && !isNightComplete(state)) return state;
  return endPhase(state, now);
}

/**
 * Ends the current phase with whatever has been submitted so far: what a timer
 * running out does, and what the host's "move on" button does.
 */
function endPhase(state: GameState, now: number): GameState {
  switch (state.phase) {
    case "reveal":
      return enterNight(state, now);
    case "night":
      return resolveNight(state, now);
    case "dawn":
      return continueOrFinish(state, now, enterDay);
    case "day":
      return enterVote(state, now);
    case "vote":
      return resolveVote(state, now);
    default:
      return state;
  }
}

/** Host only. Lets a game move on when someone never acts, with or without timers. */
function advancePhase(state: GameState, playerId: PlayerId, now: number): GameResult {
  if (playerId !== state.hostId) return fail("NOT_HOST", "Only the host can move the game on.");
  if (state.phase === "lobby" || state.phase === "over") return fail("WRONG_PHASE", "There is no phase to end.");
  return ok(endPhase(state, now));
}

/**
 * The engine's single entry point: `(state, action) => newState`. Pure.
 * Time and randomness come in through `ctx`, so every outcome is reproducible.
 * An expired phase is moved on first, so a late action sees the phase it lands in.
 */
export function applyAction(state: GameState, action: GameAction, ctx: GameContext): GameResult {
  const current = advanceIfExpired(state, ctx.now);
  switch (action.type) {
    case "join":
      return joinGame(current, action.playerId, action.name);
    case "leave":
      return leaveGame(current, action.playerId);
    case "updateSettings":
      return updateSettings(current, action.playerId, action.patch);
    case "start":
      return startGame(current, action.playerId, ctx.now, ctx.random);
    case "ready":
      return markReady(current, action.playerId, ctx.now);
    case "nightAction":
      return submitNightAction(current, action.playerId, action.targetId, ctx.now);
    case "readyToVote":
      return markReadyToVote(current, action.playerId, ctx.now);
    case "endDiscussion":
      return endDiscussion(current, action.playerId, ctx.now);
    case "advancePhase":
      return advancePhase(current, action.playerId, ctx.now);
    case "transferHost":
      return transferHost(current, action.playerId, action.newHostId);
    case "removePlayer":
      return removePlayer(current, action.playerId, action.targetId, ctx.now);
    case "vote":
      return castVote(current, action.playerId, action.choice, ctx.now);
    case "playAgain":
      return playAgain(current, action.playerId);
  }
}
