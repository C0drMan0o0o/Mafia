import type { Durations, Settings } from "./types";

export const MIN_PLAYERS = 4;
export const MAX_PLAYERS = 20;
export const MAX_NAME_LENGTH = 20;

export const ROLE_LIMITS = {
  mafia: { min: 1, max: MAX_PLAYERS },
  doctor: { min: 0, max: 2 },
  detective: { min: 0, max: 2 },
} as const;

/** Seconds. The reveal also ends early once everyone has seen their role. */
export const REVEAL_SECONDS = 60;

/** Host-settable phase lengths, in whole seconds. */
export const DURATION_LIMITS: Record<keyof Durations, { min: number; max: number }> = {
  night: { min: 15, max: 300 },
  discussion: { min: 15, max: 900 },
  vote: { min: 15, max: 300 },
};

export const DEFAULT_DURATIONS: Durations = {
  night: 60,
  discussion: 180,
  vote: 60,
};

export const DEFAULT_SETTINGS: Settings = {
  customRoleCounts: null,
  doctorCanSelfProtect: true,
  doctorCanRepeatProtect: true,
  revealRoleOnElimination: true,
  hostIsNarrator: false,
  timersEnabled: false,
  durations: DEFAULT_DURATIONS,
};

/** Mafia-to-player ratios used for the advisory balance hint. */
export const BALANCE_THRESHOLDS = {
  villageFavouredBelow: 0.2,
  mafiaFavouredAbove: 0.3,
} as const;

/** About one mafia member per this many players. */
export const PLAYERS_PER_MAFIA = 4;
