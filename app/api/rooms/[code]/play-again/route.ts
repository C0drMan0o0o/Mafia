import { actionRoute, emptyBody } from "@/lib/server/http";

/** Host only, once the game is over: back to the lobby with the same players and settings. */
export const POST = actionRoute(emptyBody, (_body, playerId) => ({ type: "playAgain", playerId }));
