import { z } from "zod";
import { actionRoute } from "@/lib/server/http";

const removeSchema = z.strictObject({ targetId: z.string().min(1) });

/** Host only (enforced by the engine): remove a player from the lobby, or take them out of a game in progress. */
export const POST = actionRoute(removeSchema, ({ targetId }, playerId) => ({
  type: "removePlayer",
  playerId,
  targetId,
}));
