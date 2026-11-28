/**
 * Role distribution rules for the lobby: recommended defaults, validation
 * (enforced by the server, not just the UI) and an advisory balance hint.
 */
import type { RoleCounts } from "./types";

export const MIN_MAFIA = 1;
export const MAX_DOCTORS = 2;
export const MAX_DETECTIVES = 2;
const PLAYERS_PER_RECOMMENDED_MAFIA = 4;

/** Mafia-to-player ratios outside this range tilt the game to one side. */
const VILLAGE_FAVOURED_BELOW = 1 / 6;
const MAFIA_FAVOURED_ABOVE = 1 / 3;

export type RoleSetupError =
  | "notWholeNumbers"
  | "noMafia"
  | "doctorsOutOfRange"
  | "detectivesOutOfRange"
  | "tooManySpecialRoles"
  | "mafiaNotOutnumbered";

export const ROLE_SETUP_ERROR_MESSAGES: Readonly<Record<RoleSetupError, string>> = {
  notWholeNumbers: "Role counts must be whole numbers.",
  noMafia: `There must be at least ${MIN_MAFIA} mafia.`,
  doctorsOutOfRange: `Doctors must be between 0 and ${MAX_DOCTORS}.`,
  detectivesOutOfRange: `Detectives must be between 0 and ${MAX_DETECTIVES}.`,
  tooManySpecialRoles: "There are more special roles than players.",
  mafiaNotOutnumbered:
    "Mafia must be fewer than everyone else, or they win immediately.",
};

export type BalanceHint = "villageFavoured" | "balanced" | "mafiaFavoured";

/** About 1 mafia per 4 players, plus 1 doctor and 1 detective. */
export function recommendedRoleCounts(playerCount: number): RoleCounts {
  const mafia = Math.max(
    MIN_MAFIA,
    Math.floor(playerCount / PLAYERS_PER_RECOMMENDED_MAFIA),
  );
  return { mafia, doctor: 1, detective: 1 };
}

export function villagerCount(counts: RoleCounts, playerCount: number): number {
  return playerCount - counts.mafia - counts.doctor - counts.detective;
}

/** Returns every problem with the setup; an empty list means it's valid. */
export function validateRoleCounts(
  counts: RoleCounts,
  playerCount: number,
): readonly RoleSetupError[] {
  const { mafia, doctor, detective } = counts;
  if (![mafia, doctor, detective].every(Number.isInteger)) {
    return ["notWholeNumbers"];
  }

  const checks: ReadonlyArray<readonly [RoleSetupError, boolean]> = [
    ["noMafia", mafia < MIN_MAFIA],
    ["doctorsOutOfRange", !isInRange(doctor, 0, MAX_DOCTORS)],
    ["detectivesOutOfRange", !isInRange(detective, 0, MAX_DETECTIVES)],
    ["tooManySpecialRoles", villagerCount(counts, playerCount) < 0],
    ["mafiaNotOutnumbered", mafia >= playerCount - mafia],
  ];
  return checks.filter(([, failed]) => failed).map(([error]) => error);
}

/** Advice only: it never blocks the game from starting. */
export function balanceHint(counts: RoleCounts, playerCount: number): BalanceHint {
  const mafiaRatio = counts.mafia / playerCount;
  if (mafiaRatio < VILLAGE_FAVOURED_BELOW) return "villageFavoured";
  if (mafiaRatio > MAFIA_FAVOURED_ABOVE) return "mafiaFavoured";
  return "balanced";
}

function isInRange(value: number, min: number, max: number): boolean {
  return value >= min && value <= max;
}
