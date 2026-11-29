import type { GameState } from "./types";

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
