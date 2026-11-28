/**
 * Core types for the game engine.
 *
 * `GameState` is the server's full, secret state. Clients only ever receive a
 * `PlayerView`, built per player, which never contains another player's role.
 */

export type PlayerId = string;

export type Role = "mafia" | "doctor" | "detective" | "villager";

export type Phase = "lobby" | "night" | "discussion" | "voting" | "gameOver";

export type Winner = "village" | "mafia";

/** Counts the host sets in the lobby. Villagers fill the remaining seats. */
export interface RoleCounts {
  readonly mafia: number;
  readonly doctor: number;
  readonly detective: number;
}

export interface GameSettings {
  readonly roleCounts: RoleCounts;
  readonly doctorCanSelfProtect: boolean;
  /** When false, a doctor can't protect the same player two nights in a row. */
  readonly doctorCanRepeatProtect: boolean;
  /** Whether a player eliminated by day vote has their role announced. */
  readonly revealRoleOnElimination: boolean;
}

export interface Player {
  readonly id: PlayerId;
  readonly name: string;
  /** Null until the game starts and roles are assigned. */
  readonly role: Role | null;
  readonly isAlive: boolean;
}

export interface InvestigationResult {
  readonly round: number;
  readonly targetId: PlayerId;
  readonly isMafia: boolean;
}

/** Each map is keyed by the acting player's id. */
export interface NightActions {
  readonly mafiaVotes: Readonly<Record<PlayerId, PlayerId>>;
  readonly protections: Readonly<Record<PlayerId, PlayerId>>;
  readonly investigations: Readonly<Record<PlayerId, PlayerId>>;
}

/** Public announcements. They never say who a doctor protected. */
export type GameEvent =
  | {
      readonly type: "nightEnded";
      readonly round: number;
      readonly killedId: PlayerId | null;
    }
  | {
      readonly type: "dayEnded";
      readonly round: number;
      readonly eliminatedId: PlayerId | null;
      /** Null when nobody was eliminated or the host hides roles. */
      readonly revealedRole: Role | null;
    };

export interface GameState {
  readonly phase: Phase;
  readonly hostId: PlayerId;
  /** In join order. */
  readonly players: readonly Player[];
  readonly settings: GameSettings;
  /** 0 in the lobby; becomes 1 with the first night. */
  readonly round: number;
  readonly nightActions: NightActions;
  /** Keyed by voter. A null vote means "skip". */
  readonly dayVotes: Readonly<Record<PlayerId, PlayerId | null>>;
  /** Each doctor's target from the previous night, for the repeat rule. */
  readonly previousProtections: Readonly<Record<PlayerId, PlayerId>>;
  /** Keyed by detective. Each detective only ever sees their own list. */
  readonly investigationResults: Readonly<
    Record<PlayerId, readonly InvestigationResult[]>
  >;
  readonly events: readonly GameEvent[];
  readonly winner: Winner | null;
}

/**
 * Everything the engine accepts. `playerId` is the authenticated actor; the
 * API layer sets it from the player's token, never from the request body.
 */
export type GameAction =
  | { readonly type: "join"; readonly playerId: PlayerId; readonly name: string }
  | { readonly type: "leave"; readonly playerId: PlayerId }
  | {
      readonly type: "updateSettings";
      readonly playerId: PlayerId;
      readonly settings: GameSettings;
    }
  | { readonly type: "start"; readonly playerId: PlayerId }
  /** Mafia vote, doctor protection or detective investigation, by the actor's role. */
  | {
      readonly type: "nightAction";
      readonly playerId: PlayerId;
      readonly targetId: PlayerId;
    }
  /** Host only: moves from discussion to voting before the timer runs out. */
  | { readonly type: "endDiscussion"; readonly playerId: PlayerId }
  | {
      readonly type: "vote";
      readonly playerId: PlayerId;
      /** Null means "skip". */
      readonly targetId: PlayerId | null;
    };

/**
 * A player as other players see them. `role?: never` makes a full `Player`
 * unassignable here, so leaking roles into a view is a compile error.
 */
export interface PublicPlayer {
  readonly id: PlayerId;
  readonly name: string;
  readonly isAlive: boolean;
  readonly role?: never;
}

/** Secret information only the viewing player receives, shaped by their role. */
export type RoleInfo =
  | {
      readonly role: "mafia";
      readonly fellowMafiaIds: readonly PlayerId[];
      /** Tonight's picks by every living mafia member, keyed by voter. */
      readonly mafiaVotes: Readonly<Record<PlayerId, PlayerId>>;
    }
  | {
      readonly role: "doctor";
      readonly protectingId: PlayerId | null;
      readonly lastProtectedId: PlayerId | null;
    }
  | {
      readonly role: "detective";
      readonly investigatingId: PlayerId | null;
      readonly results: readonly InvestigationResult[];
    }
  | { readonly role: "villager" };

export interface PlayerView {
  readonly phase: Phase;
  readonly round: number;
  readonly hostId: PlayerId;
  readonly players: readonly PublicPlayer[];
  /** Role counts are public; who holds each role is not. */
  readonly settings: GameSettings;
  readonly events: readonly GameEvent[];
  readonly me: {
    readonly id: PlayerId;
    /** Null in the lobby, before roles are assigned. */
    readonly roleInfo: RoleInfo | null;
  };
  readonly winner: Winner | null;
  /** Everyone's role, sent only once the game is over. */
  readonly revealedRoles: Readonly<Record<PlayerId, Role>> | null;
}
