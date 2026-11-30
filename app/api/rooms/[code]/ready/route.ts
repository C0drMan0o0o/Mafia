import { actionRoute, emptyBody } from "@/lib/server/http";

/** "I've seen my role." The night starts once everyone is ready. */
export const POST = actionRoute(emptyBody, (_body, playerId) => ({ type: "ready", playerId }));
