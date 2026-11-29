import { castVote, endDiscussion } from "./day";
import { joinGame, leaveGame, markReady, startGame, updateSettings } from "./lobby";
import { submitNightAction } from "./night";
import type { GameAction, GameContext, GameResult, GameState } from "./types";

/**
 * The engine's single entry point: `(state, action) => newState`. Pure.
 * Time and randomness come in through `ctx`, so every outcome is reproducible.
 */
export function applyAction(state: GameState, action: GameAction, ctx: GameContext): GameResult {
  switch (action.type) {
    case "join":
      return joinGame(state, action.playerId, action.name);
    case "leave":
      return leaveGame(state, action.playerId);
    case "updateSettings":
      return updateSettings(state, action.playerId, action.patch);
    case "start":
      return startGame(state, action.playerId, ctx.random);
    case "ready":
      return markReady(state, action.playerId);
    case "nightAction":
      return submitNightAction(state, action.playerId, action.targetId);
    case "endDiscussion":
      return endDiscussion(state, action.playerId);
    case "vote":
      return castVote(state, action.playerId, action.choice);
  }
}
