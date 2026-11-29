import type { GameState, Team } from "./types";
import { checkWinner } from "./win";

const EMPTY_NIGHT = { mafiaVotes: {}, protections: {}, investigated: [] };

export function enterReveal(state: GameState): GameState {
  return { ...state, phase: "reveal", revealReady: [] };
}

export function enterNight(state: GameState): GameState {
  return {
    ...state,
    phase: "night",
    round: state.round + 1,
    night: EMPTY_NIGHT,
    votes: {},
  };
}

export function enterDay(state: GameState): GameState {
  return { ...state, phase: "day", night: EMPTY_NIGHT };
}

export function enterVote(state: GameState): GameState {
  return { ...state, phase: "vote", votes: {} };
}

export function finishGame(state: GameState, winner: Team): GameState {
  return { ...state, phase: "over", phaseEndsAt: null, winner };
}

/** Runs the win check after any elimination, otherwise moves on to `next`. */
export function continueOrFinish(state: GameState, next: (state: GameState) => GameState): GameState {
  const winner = checkWinner(state);
  return winner ? finishGame(state, winner) : next(state);
}
