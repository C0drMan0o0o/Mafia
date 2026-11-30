import { actionRoute, emptyBody } from "@/lib/server/http";

/** Host only: end the discussion and open voting. */
export const POST = actionRoute(emptyBody, (_body, playerId) => ({ type: "endDiscussion", playerId }));
