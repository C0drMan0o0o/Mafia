import {
  announcedRole,
  eliminate,
  fail,
  findPlayer,
  livingPlayers,
  ok,
} from "./helpers";
import { continueOrFinish, enterNight, enterVote } from "./phases";
import type {
  GameEvent,
  GameResult,
  GameState,
  PlayerId,
  VoteChoice,
} from "./types";

export function endDiscussion(state: GameState, playerId: PlayerId, now: number): GameResult {
  if (playerId !== state.hostId) return fail("NOT_HOST", "Only the host can end the discussion.");
  if (state.phase !== "day") return fail("WRONG_PHASE", "There is no discussion to end.");
  return ok(enterVote(state, now));
}

/** A living player is done talking. The vote opens once every living player is, without waiting for the host. */
export function markReadyToVote(state: GameState, playerId: PlayerId, now: number): GameResult {
  if (state.phase !== "day") return fail("WRONG_PHASE", "There is no discussion going on.");
  if (!findPlayer(state, playerId)?.alive) return fail("NOT_ALLOWED", "Only living players take part in the discussion.");
  if (state.readyIds.includes(playerId)) return ok(state);
  const next = { ...state, readyIds: [...state.readyIds, playerId] };
  const everyoneReady = livingPlayers(next).every((p) => next.readyIds.includes(p.id));
  return ok(everyoneReady ? enterVote(next, now) : next);
}

export function validVoteTargets(state: GameState, voterId: PlayerId): PlayerId[] {
  if (!findPlayer(state, voterId)?.alive) return [];
  return livingPlayers(state)
    .filter((p) => p.id !== voterId)
    .map((p) => p.id);
}

export function castVote(
  state: GameState,
  voterId: PlayerId,
  choice: VoteChoice,
  now: number,
): GameResult {
  if (state.phase !== "vote") return fail("WRONG_PHASE", "Voting is not open.");
  if (!findPlayer(state, voterId)?.alive) return fail("NOT_ALLOWED", "Only living players can vote.");
  if (choice !== "skip" && !validVoteTargets(state, voterId).includes(choice)) {
    return fail("INVALID_TARGET", "You can't vote for that player.");
  }
  const next = { ...state, votes: { ...state.votes, [voterId]: choice } };
  return ok(isVoteComplete(next) ? resolveVote(next, now) : next);
}

export function isVoteComplete(state: GameState): boolean {
  return livingPlayers(state).every((p) => p.id in state.votes);
}

type VoteOutcome = Extract<GameEvent, { kind: "voteResult" }>["outcome"];

/**
 * The single most-voted player is eliminated. Nobody is eliminated when two
 * players tie for the most votes, or when "skip" has as many votes as the leader.
 */
export function tallyVotes(votes: Record<PlayerId, VoteChoice>): {
  outcome: VoteOutcome;
  eliminatedId: PlayerId | null;
} {
  const choices = Object.values(votes);
  if (choices.length === 0) return { outcome: "noVotes", eliminatedId: null };

  const skips = choices.filter((c) => c === "skip").length;
  const tally = new Map<PlayerId, number>();
  for (const choice of choices) {
    if (choice !== "skip") tally.set(choice, (tally.get(choice) ?? 0) + 1);
  }
  const top = Math.max(0, ...tally.values());
  const leaders = [...tally].filter(([, count]) => count === top).map(([id]) => id);

  if (skips >= top) return { outcome: "skipped", eliminatedId: null };
  if (leaders.length > 1) return { outcome: "tie", eliminatedId: null };
  return { outcome: "eliminated", eliminatedId: leaders[0] };
}

export function resolveVote(state: GameState, now: number): GameState {
  const { outcome, eliminatedId } = tallyVotes(state.votes);
  const withEvent: GameState = {
    ...state,
    events: [
      ...state.events,
      {
        kind: "voteResult",
        round: state.round,
        outcome,
        eliminatedId,
        revealedRole: eliminatedId ? announcedRole(state, eliminatedId) : null,
      },
    ],
  };
  const afterVote = eliminatedId ? eliminate(withEvent, eliminatedId) : withEvent;
  return continueOrFinish(afterVote, now, enterNight);
}
