import { getView } from "@/lib/server/roomService";
import { bearerToken, respond, roomCode, serviceDeps, type CodeParams } from "@/lib/server/http";

/** Polled by clients. Returns only what the authenticated player may see. */
export function GET(request: Request, context: CodeParams) {
  return respond(async () => getView(serviceDeps(), await roomCode(context), bearerToken(request)));
}
