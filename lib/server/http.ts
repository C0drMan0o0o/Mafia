import { z } from "zod";
import { MAX_NAME_LENGTH, type GameAction, type PlayerId, type PlayerView } from "@/lib/game";
import { AppError, roomNotFound } from "./errors";
import { ROOM_CODE_PATTERN } from "./identity";
import { defaultDeps, performAction, type ServiceDeps } from "./roomService";
import { getRoomRepository } from "./storage";

/** Every response uses one envelope: `{ ok: true, data }` or `{ ok: false, error }`. */
export type ApiResponse<T> =
  | { ok: true; data: T }
  | { ok: false; error: { code: string; message: string } };

export interface CodeParams {
  params: Promise<{ code: string }>;
}

export const nameSchema = z.object({
  name: z.string().trim().min(1, "Enter a nickname.").max(MAX_NAME_LENGTH, `Nicknames are at most ${MAX_NAME_LENGTH} characters.`),
});

export function serviceDeps(): ServiceDeps {
  return defaultDeps(getRoomRepository());
}

/** Runs a handler and converts its result or error into the JSON envelope. */
export async function respond<T>(handler: () => Promise<T>): Promise<Response> {
  try {
    const data = await handler();
    return json<T>({ ok: true, data }, 200);
  } catch (error: unknown) {
    if (error instanceof AppError) {
      return json({ ok: false, error: { code: error.code, message: error.message } }, error.status);
    }
    console.error("[api] unexpected error", error);
    return json({ ok: false, error: { code: "INTERNAL", message: "Something went wrong. Please try again." } }, 500);
  }
}

function json<T>(body: ApiResponse<T>, status: number): Response {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

export async function roomCode({ params }: CodeParams): Promise<string> {
  const code = (await params).code.toUpperCase();
  if (!ROOM_CODE_PATTERN.test(code)) throw roomNotFound();
  return code;
}

export function bearerToken(request: Request): string {
  const header = request.headers.get("authorization") ?? "";
  const match = /^Bearer\s+(\S+)$/i.exec(header);
  if (!match) throw new AppError("UNAUTHORIZED", "Missing player token.");
  return match[1];
}

export async function parseBody<S extends z.ZodType>(request: Request, schema: S): Promise<z.infer<S>> {
  let raw: unknown;
  try {
    const text = await request.text();
    raw = text.trim() === "" ? undefined : JSON.parse(text);
  } catch {
    throw new AppError("BAD_REQUEST", "Request body must be JSON.");
  }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    throw new AppError("BAD_REQUEST", parsed.error.issues.map((i) => i.message).join(" "));
  }
  return parsed.data;
}

/**
 * Builds a route handler for an authenticated game action. Each route file
 * only declares how to validate its body and which engine action it maps to.
 */
export function actionRoute<S extends z.ZodType>(
  schema: S,
  toAction: (body: z.infer<S>, playerId: PlayerId) => GameAction,
) {
  return (request: Request, context: CodeParams): Promise<Response> =>
    respond<PlayerView>(async () => {
      const code = await roomCode(context);
      const token = bearerToken(request);
      const body = await parseBody(request, schema);
      return performAction(serviceDeps(), code, token, (playerId) => toAction(body, playerId));
    });
}

/** For actions with no payload; accepts an empty or `{}` body. */
export const emptyBody = z.object({}).optional().default({});
