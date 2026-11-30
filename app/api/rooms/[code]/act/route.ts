import { z } from "zod";
import { actionRoute } from "@/lib/server/http";

const nightActionSchema = z.object({ targetId: z.string().min(1) });

/** Night action. What it means (kill, protect, investigate) depends on the caller's role. */
export const POST = actionRoute(nightActionSchema, ({ targetId }, playerId) => ({
  type: "nightAction",
  playerId,
  targetId,
}));
