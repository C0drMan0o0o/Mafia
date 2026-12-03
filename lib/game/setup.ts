/**
 * Role distribution rules for the lobby: recommended defaults, validation
 * (enforced by the server, not just the UI) and an advisory balance hint.
 */
import {
  BALANCE_THRESHOLDS,
  MIN_PLAYERS,
  PLAYERS_PER_MAFIA,
  ROLE_LIMITS,
} from "./constants";
import type { BalanceHint, GameState, RoleCounts } from "./types";

/** Sensible defaults: ~1 mafia per 4 players, one doctor, one detective. */
export function recommendedRoleCounts(playerCount: number): RoleCounts {
  return {
    mafia: Math.max(1, Math.floor(playerCount / PLAYERS_PER_MAFIA)),
    doctor: playerCount >= 3 ? 1 : 0,
    detective: playerCount >= 4 ? 1 : 0,
  };
}

export function villagerCount(playerCount: number, counts: RoleCounts): number {
  return playerCount - counts.mafia - counts.doctor - counts.detective;
}

/** In the lobby: how many players would be dealt a card. A host who narrates doesn't get one. */
export function playersToDeal(state: GameState): number {
  return state.players.length - (state.settings.hostIsNarrator ? 1 : 0);
}

/** The counts that would be used if the game started right now. */
export function effectiveRoleCounts(state: GameState): RoleCounts {
  return state.settings.customRoleCounts?.counts ?? recommendedRoleCounts(playersToDeal(state));
}

/** Absolute range checks that do not depend on the player count. */
export function roleCountRangeErrors(counts: RoleCounts): string[] {
  const errors: string[] = [];
  for (const role of ["mafia", "doctor", "detective"] as const) {
    const value = counts[role];
    const { min, max } = ROLE_LIMITS[role];
    if (!Number.isInteger(value) || value < min || value > max) {
      errors.push(`${capitalize(role)} count must be between ${min} and ${max}.`);
    }
  }
  return errors;
}

/**
 * Every reason the game cannot start with these counts. Empty means valid.
 * `playerCount` is the players who get a card; a narrating host is on top.
 * This runs on the server for `start`, and its messages are shown in the lobby.
 */
export function validateSetup(playerCount: number, counts: RoleCounts, hasNarrator = false): string[] {
  const errors = roleCountRangeErrors(counts);
  if (playerCount < MIN_PLAYERS) {
    errors.push(
      hasNarrator
        ? `Need at least ${MIN_PLAYERS + 1} people, including the narrator (currently ${playerCount + 1}).`
        : `Need at least ${MIN_PLAYERS} players (currently ${playerCount}).`,
    );
  }
  const special = counts.mafia + counts.doctor + counts.detective;
  if (special > playerCount) {
    errors.push(`${special} special roles but only ${playerCount} players.`);
  }
  const nonMafia = playerCount - counts.mafia;
  if (counts.mafia >= nonMafia) {
    errors.push("Mafia must be fewer than everyone else, or they win instantly.");
  }
  return errors;
}

/** Advice only: never blocks the game. */
export function balanceHint(playerCount: number, mafia: number): BalanceHint {
  if (playerCount === 0) return "Balanced";
  const ratio = mafia / playerCount;
  if (ratio < BALANCE_THRESHOLDS.villageFavouredBelow) return "Village-favoured";
  if (ratio > BALANCE_THRESHOLDS.mafiaFavouredAbove) return "Mafia-favoured";
  return "Balanced";
}

function capitalize(word: string): string {
  return word.charAt(0).toUpperCase() + word.slice(1);
}
