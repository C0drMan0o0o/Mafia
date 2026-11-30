import { castVote, endDiscussion, resolveVote } from "./day";
import { joinGame, leaveGame, markReady, startGame, updateSettings } from "./lobby";
import { resolveNight, submitNightAction } from "./night";
import { enterNight, enterVote } from "./phases";
import type { GameAction, GameContext, GameResult, GameState } from "./types";

/**
 * Moves the game on if the current phase's deadline has passed. There are no
 * background jobs on serverless, so whichever request arrives first after the
 * deadline performs the transition.
 */
export function advanceIfExpired(state: GameState, now: number): GameState {
  if (state.phaseEndsAt === null || now < state.phaseEndsAt) return state;
  return endPhase(state, now);
}

/** Ends the current phase with whatever has been submitted so far. */
function endPhase(state: GameState, now: number): GameState {
  switch (state.phase) {
    case "reveal":
      return enterNight(state, now);
    case "night":
      return resolveNight(state, now);
    case "day":
      return enterVote(state, now);
    case "vote":
      return resolveVote(state, now);
    default:
      return state;
  }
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
    case "endDiscussion":
      return endDiscussion(current, action.playerId, ctx.now);
    case "vote":
      return castVote(current, action.playerId, action.choice, ctx.now);
  }
}
