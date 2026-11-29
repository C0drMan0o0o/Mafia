import { z } from "zod";

const redisEnvSchema = z.object({
  UPSTASH_REDIS_REST_URL: z.url({ message: "UPSTASH_REDIS_REST_URL must be a URL" }),
  UPSTASH_REDIS_REST_TOKEN: z.string().min(1, "UPSTASH_REDIS_REST_TOKEN is required"),
});

export type RedisEnv = z.infer<typeof redisEnvSchema>;

/** Fails fast with a readable message when the Upstash credentials are missing. */
export function readRedisEnv(env: Record<string, string | undefined> = process.env): RedisEnv {
  const parsed = redisEnvSchema.safeParse(env);
  if (!parsed.success) {
    const problems = parsed.error.issues.map((i) => i.message).join("; ");
    throw new Error(`Missing or invalid Upstash configuration: ${problems}. See .env.example.`);
  }
  return parsed.data;
}

/** Local-only escape hatch so the game can be tried without an Upstash account. */
export function isMemoryStorageEnabled(env: Record<string, string | undefined> = process.env): boolean {
  return env.MAFIA_STORAGE === "memory" && env.NODE_ENV !== "production";
}
