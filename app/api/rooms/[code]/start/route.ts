import { actionRoute, emptyBody } from "@/lib/server/http";

/** Host only. The engine re-validates the role setup before dealing roles. */
export const POST = actionRoute(emptyBody, (_body, playerId) => ({ type: "start", playerId }));
