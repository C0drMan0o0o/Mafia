import { z } from "zod";
import { actionRoute } from "@/lib/server/http";

const transferSchema = z.strictObject({ newHostId: z.string().min(1) });

/** Host only (enforced by the engine): hand host controls to another player in the room. */
export const POST = actionRoute(transferSchema, ({ newHostId }, playerId) => ({
  type: "transferHost",
  playerId,
  newHostId,
}));
