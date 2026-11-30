import { actionRoute, emptyBody } from "@/lib/server/http";

/** Host only: end the current phase now, as if its timer had run out. */
export const POST = actionRoute(emptyBody, (_body, playerId) => ({ type: "advancePhase", playerId }));
