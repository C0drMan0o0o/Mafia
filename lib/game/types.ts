/**
 * Core data model for the Mafia engine.
 *
 * Two families of types live here:
 *  - Server-side state (`GameState`, `Player`) which contains every secret.
 *  - Client-facing views (`PlayerView`, `PublicPlayer`) built by `toPlayerView`.
 *
 * `PublicPlayer` declares `role?: never`, so passing a `Player` (which has a
 * role) where a `PublicPlayer` is expected is a compile error rather than a
 * silent leak.
 */

export type PlayerId = string;

export type Role = "mafia" | "doctor" | "detective" | "villager";

/** "dawn" only happens when the host narrates: the night is over, and phones wait while the narrator announces it. */
export type Phase = "lobby" | "reveal" | "night" | "dawn" | "day" | "vote" | "over";

export type Team = "mafia" | "village";

export interface RoleCounts {
  mafia: number;
  doctor: number;
  detective: number;
}

/** Phase lengths in seconds. */
export interface Durations {
  night: number;
  discussion: number;
  vote: number;
}

export interface CustomRoleCounts {
  counts: RoleCounts;
  /** Player count at the moment the host set these numbers. */
  playerCountWhenSet: number;
}

export interface Settings {
  /** `null` means "follow the recommended counts for the current player count". */
  customRoleCounts: CustomRoleCounts | null;
  doctorCanSelfProtect: boolean;
  doctorCanRepeatProtect: boolean;
  revealRoleOnElimination: boolean;
  /** The host runs the game instead of playing: no card, and they see every role. */
  hostIsNarrator: boolean;
  /** When false, phases have no deadline: they end once everyone has acted, or when the host moves on. */
  timersEnabled: boolean;
  durations: Durations;
}

export interface Player {
  id: PlayerId;
  name: string;
  role: Role | null;
  alive: boolean;
}

/** Joined while a game was running: dealt in at the next game, and sees nothing of this one. */
export interface WaitingPlayer {
  id: PlayerId;
  name: string;
}

/** A host who narrates: in the room and still host, but holding no card, so not one of the game's players. */
export interface Narrator {
  id: PlayerId;
  name: string;
}

export type VoteChoice = PlayerId | "skip";

export interface Investigation {
  detectiveId: PlayerId;
  targetId: PlayerId;
  round: number;
  isMafia: boolean;
}

export interface NightState {
  mafiaVotes: Record<PlayerId, PlayerId>;
  protections: Record<PlayerId, PlayerId>;
  /** Detectives who already investigated this night. */
  investigated: PlayerId[];
}

/** What the mafia and doctors picked one night, kept for the narrator's log. */
export interface NightRecord {
  round: number;
  mafiaVotes: Record<PlayerId, PlayerId>;
  protections: Record<PlayerId, PlayerId>;
}

export interface Protection {
  targetId: PlayerId;
  round: number;
}

export type GameEvent =
  | {
      kind: "nightResult";
      round: number;
      killedId: PlayerId | null;
      /** The mafia's target when a doctor protected them. Public; the doctor stays secret. */
      savedId: PlayerId | null;
      revealedRole: Role | null;
    }
  | {
      kind: "voteResult";
      round: number;
      outcome: "eliminated" | "tie" | "skipped" | "noVotes";
      eliminatedId: PlayerId | null;
      revealedRole: Role | null;
    }
  | {
      /** The host took a player out mid-game, usually because they left or their phone died. */
      kind: "removed";
      round: number;
      playerId: PlayerId;
      revealedRole: Role | null;
    };

export interface GameState {
  code: string;
  hostId: PlayerId;
  players: Player[];
  /** Always empty in the lobby: waiting players join the table when it returns there. */
  waiting: WaitingPlayer[];
  /** Set from the deal until the table is back in the lobby, when the narrator takes their seat again. */
  narrator: Narrator | null;
  /** Who left after this game ended. They stay in the results, but hold no seat and aren't in the next game. */
  leftIds: PlayerId[];
  settings: Settings;
  phase: Phase;
  /** Epoch ms. Whichever request arrives after this moves the game on; null when the phase has no deadline. */
  phaseEndsAt: number | null;
  round: number;
  night: NightState;
  votes: Record<PlayerId, VoteChoice>;
  /** Who pressed this phase's ready button: "I've seen my role" in the reveal, "Ready to vote" in the discussion. */
  readyIds: PlayerId[];
  lastProtections: Record<PlayerId, Protection>;
  investigations: Investigation[];
  /** One record per finished night of this game. */
  nightLog: NightRecord[];
  events: GameEvent[];
  winner: Team | null;
}

export interface GameContext {
  now: number;
  /** Returns a float in [0, 1). Injected so role assignment is testable. */
  random: () => number;
}

export type GameAction =
  | { type: "join"; playerId: PlayerId; name: string }
  | { type: "leave"; playerId: PlayerId }
  | { type: "updateSettings"; playerId: PlayerId; patch: SettingsPatch }
  | { type: "start"; playerId: PlayerId }
  | { type: "ready"; playerId: PlayerId }
  | { type: "nightAction"; playerId: PlayerId; targetId: PlayerId }
  | { type: "readyToVote"; playerId: PlayerId }
  | { type: "endDiscussion"; playerId: PlayerId }
  /** Host only: end the current phase now, as if its timer had run out. */
  | { type: "advancePhase"; playerId: PlayerId }
  | { type: "transferHost"; playerId: PlayerId; newHostId: PlayerId }
  /** Host only: in the lobby the player leaves the room; during a game they are out, as if eliminated. */
  | { type: "removePlayer"; playerId: PlayerId; targetId: PlayerId }
  /** Host only: back to the lobby, from a finished game or one still in progress. */
  | { type: "playAgain"; playerId: PlayerId }
  | { type: "vote"; playerId: PlayerId; choice: VoteChoice };

export interface SettingsPatch {
  /** `null` resets to the recommended counts. */
  roleCounts?: RoleCounts | null;
  doctorCanSelfProtect?: boolean;
  doctorCanRepeatProtect?: boolean;
  revealRoleOnElimination?: boolean;
  hostIsNarrator?: boolean;
  timersEnabled?: boolean;
  /** Seconds; only the lengths given change. */
  durations?: Partial<Durations>;
}

export type GameErrorCode =
  | "NOT_FOUND"
  | "NOT_HOST"
  | "NOT_IN_ROOM"
  | "NAME_TAKEN"
  | "INVALID_NAME"
  | "ROOM_FULL"
  | "GAME_STARTED"
  | "INVALID_SETUP"
  | "INVALID_SETTINGS"
  | "WRONG_PHASE"
  | "NOT_ALLOWED"
  | "INVALID_TARGET";

export interface GameError {
  code: GameErrorCode;
  message: string;
}

export type GameResult =
  | { ok: true; state: GameState }
  | { ok: false; error: GameError };

// ---------------------------------------------------------------------------
// Client-facing view
// ---------------------------------------------------------------------------

export interface PublicPlayer {
  id: PlayerId;
  name: string;
  alive: boolean;
  isHost: boolean;
  /** Never present: makes `Player -> PublicPlayer` assignment a type error. */
  role?: never;
}

export type BalanceHint = "Mafia-favoured" | "Balanced" | "Village-favoured";

export interface LobbyView {
  roleCounts: RoleCounts;
  villagers: number;
  isCustom: boolean;
  issues: string[];
  warnings: string[];
  balance: BalanceHint;
  canStart: boolean;
}

export type NightRole = "mafia" | "doctor" | "detective";

export interface NightView {
  /** What this viewer may do tonight, or null if they sleep. */
  myRole: NightRole | null;
  myTargetId: PlayerId | null;
  validTargetIds: PlayerId[];
  /** Mafia only: every living mafia member's current pick. */
  mafiaVotes: Record<PlayerId, PlayerId> | null;
  /** How many living mafia, doctors and detectives still have to act. A count only: names would give their roles away. */
  yetToAct: number;
}

export interface VoteView {
  votes: Record<PlayerId, VoteChoice>;
  myVote: VoteChoice | null;
  validTargetIds: PlayerId[];
}

/** The narrator's account of one night: every pick, and how it ended. */
export interface NightReport {
  round: number;
  /** Each mafia member's pick. */
  mafiaVotes: Record<PlayerId, PlayerId>;
  /** Each doctor's protection. */
  protections: Record<PlayerId, PlayerId>;
  investigations: Omit<Investigation, "round">[];
  /** Null while the night is still going. */
  outcome: { killedId: PlayerId | null; savedId: PlayerId | null } | null;
}

export interface PlayerView {
  code: string;
  phase: Phase;
  phaseEndsAt: number | null;
  /** The server's clock (epoch ms) when this view was built. */
  serverNow: number;
  round: number;
  me: {
    id: PlayerId;
    name: string;
    role: Role | null;
    alive: boolean;
    isHost: boolean;
    isWaiting: boolean;
    isNarrator: boolean;
  };
  players: PublicPlayer[];
  /** Players who joined mid-game and will be dealt in at the next game. */
  waiting: WaitingPlayer[];
  /** Who is narrating this game; null in the lobby and when the host plays. */
  narrator: Narrator | null;
  /** Players who left after the game ended; still in `players`, for the results. */
  leftIds: PlayerId[];
  /** Roles this viewer is allowed to know, keyed by player id. */
  knownRoles: Partial<Record<PlayerId, Role>>;
  settings: Settings;
  lobby: LobbyView | null;
  readyIds: PlayerId[];
  night: NightView | null;
  vote: VoteView | null;
  /** Detective only: this viewer's own investigation results. */
  investigations: Omit<Investigation, "detectiveId">[];
  /** Narrator only: every night so far, tonight's live. Empty for everyone else. */
  nightReports: NightReport[];
  events: GameEvent[];
  winner: Team | null;
}
