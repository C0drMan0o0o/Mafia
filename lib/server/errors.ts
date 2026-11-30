import type { GameErrorCode } from "@/lib/game";

export type AppErrorCode = GameErrorCode | "UNAUTHORIZED" | "BAD_REQUEST" | "CONFLICT" | "INTERNAL";

const STATUS: Record<AppErrorCode, number> = {
  BAD_REQUEST: 400,
  INVALID_NAME: 400,
  INVALID_SETTINGS: 400,
  INVALID_TARGET: 400,
  INVALID_SETUP: 422,
  UNAUTHORIZED: 401,
  NOT_HOST: 403,
  NOT_IN_ROOM: 403,
  NOT_ALLOWED: 403,
  NOT_FOUND: 404,
  NAME_TAKEN: 409,
  GAME_STARTED: 409,
  ROOM_FULL: 409,
  WRONG_PHASE: 409,
  CONFLICT: 409,
  INTERNAL: 500,
};

/** An expected failure with a user-facing message and an HTTP status. */
export class AppError extends Error {
  constructor(
    readonly code: AppErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "AppError";
  }

  get status(): number {
    return STATUS[this.code];
  }
}

export const roomNotFound = () =>
  new AppError("NOT_FOUND", "Room not found. Check the code — rooms expire after 6 hours of inactivity.");
