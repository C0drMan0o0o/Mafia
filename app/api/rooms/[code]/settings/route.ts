import { z } from "zod";
import { actionRoute } from "@/lib/server/http";

const count = z.number().int();
const seconds = z.number().int();

const settingsSchema = z.strictObject({
  roleCounts: z.object({ mafia: count, doctor: count, detective: count }).nullable().optional(),
  doctorCanSelfProtect: z.boolean().optional(),
  doctorCanRepeatProtect: z.boolean().optional(),
  revealRoleOnElimination: z.boolean().optional(),
  hostIsNarrator: z.boolean().optional(),
  timersEnabled: z.boolean().optional(),
  durations: z.strictObject({ night: seconds, discussion: seconds, vote: seconds }).partial().optional(),
});

/**
 * Host only (enforced by the engine, which also checks ranges). `roleCounts: null`
 * resets to recommended; `durations` changes only the lengths given.
 */
export const PATCH = actionRoute(settingsSchema, (patch, playerId) => ({
  type: "updateSettings",
  playerId,
  patch,
}));
