import { z } from "zod";
import { actionRoute } from "@/lib/server/http";

const count = z.number().int();

const settingsSchema = z.strictObject({
  roleCounts: z.object({ mafia: count, doctor: count, detective: count }).nullable().optional(),
  doctorCanSelfProtect: z.boolean().optional(),
  doctorCanRepeatProtect: z.boolean().optional(),
  revealRoleOnElimination: z.boolean().optional(),
});

/** Host only (enforced by the engine). `roleCounts: null` resets to recommended. */
export const PATCH = actionRoute(settingsSchema, (patch, playerId) => ({
  type: "updateSettings",
  playerId,
  patch,
}));
