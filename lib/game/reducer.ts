import { fail } from "./helpers";
import { joinGame, leaveGame, updateSettings } from "./lobby";
import type { GameAction, GameContext, GameResult, GameState } from "./types";

/**
 * The engine's single entry point: `(state, action) => newState`. Pure.
 * Time and randomness come in through `ctx`, so every outcome is reproducible.
 */
// eslint-disable-next-line @typescript-eslint/no-unused-vars -- `start` uses ctx; it arrives in the next commit
export function applyAction(state: GameState, action: GameAction, ctx: GameContext): GameResult {
  switch (action.type) {
    case "join":
      return joinGame(state, action.playerId, action.name);
    case "leave":
      return leaveGame(state, action.playerId);
    case "updateSettings":
      return updateSettings(state, action.playerId, action.patch);
    // Each phase's actions arrive with the commit that builds that phase.
    default:
      return fail("NOT_ALLOWED", `"${action.type}" isn't supported yet.`);
  }
}
