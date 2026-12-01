import { actionRoute, emptyBody } from "@/lib/server/http";

/** Host only, from a finished game or one in progress: back to the lobby with the same players and settings. */
export const POST = actionRoute(emptyBody, (_body, playerId) => ({ type: "playAgain", playerId }));
