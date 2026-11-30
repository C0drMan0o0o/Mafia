import { leaveRoom } from "@/lib/server/roomService";
import { bearerToken, respond, roomCode, serviceDeps, type CodeParams } from "@/lib/server/http";

/** Lobby only. The room is deleted once the last player leaves. */
export function POST(request: Request, context: CodeParams) {
  return respond(async () => {
    await leaveRoom(serviceDeps(), await roomCode(context), bearerToken(request));
    return { left: true };
  });
}
