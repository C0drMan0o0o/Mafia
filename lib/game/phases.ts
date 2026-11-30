import { REVEAL_SECONDS } from "./constants";
import type { GameState, Team } from "./types";
import { checkWinner } from "./win";

const SECOND = 1000;

const EMPTY_NIGHT = { mafiaVotes: {}, protections: {}, investigated: [] };

/** The deadline (epoch ms) for a phase that starts at `now` and lasts `seconds`. */
function deadline(now: number, seconds: number): number {
  return now + seconds * SECOND;
}

export function enterReveal(state: GameState, now: number): GameState {
  return {
    ...state,
    phase: "reveal",
    phaseEndsAt: deadline(now, REVEAL_SECONDS),
    revealReady: [],
  };
}

export function enterNight(state: GameState, now: number): GameState {
  return {
    ...state,
    phase: "night",
    phaseEndsAt: deadline(now, state.settings.durations.night),
    round: state.round + 1,
    night: EMPTY_NIGHT,
    votes: {},
  };
}

export function enterDay(state: GameState, now: number): GameState {
  return {
    ...state,
    phase: "day",
    phaseEndsAt: deadline(now, state.settings.durations.discussion),
    night: EMPTY_NIGHT,
  };
}

export function enterVote(state: GameState, now: number): GameState {
  return {
    ...state,
    phase: "vote",
    phaseEndsAt: deadline(now, state.settings.durations.vote),
    votes: {},
  };
}

export function finishGame(state: GameState, winner: Team): GameState {
  return { ...state, phase: "over", phaseEndsAt: null, winner };
}

/** Runs the win check after any elimination, otherwise moves on to `next`. */
export function continueOrFinish(
  state: GameState,
  now: number,
  next: (state: GameState, now: number) => GameState,
): GameState {
  const winner = checkWinner(state);
  return winner ? finishGame(state, winner) : next(state, now);
}
