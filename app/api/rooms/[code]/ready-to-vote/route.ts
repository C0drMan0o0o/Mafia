import { actionRoute, emptyBody } from "@/lib/server/http";

/** "Ready to vote." The vote opens once every living player is ready. */
export const POST = actionRoute(emptyBody, (_body, playerId) => ({ type: "readyToVote", playerId }));
