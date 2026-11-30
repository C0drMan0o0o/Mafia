import { z } from "zod";
import { actionRoute } from "@/lib/server/http";

const voteSchema = z.object({ choice: z.string().min(1) });

/** `choice` is a player id or "skip". */
export const POST = actionRoute(voteSchema, ({ choice }, playerId) => ({ type: "vote", playerId, choice }));
