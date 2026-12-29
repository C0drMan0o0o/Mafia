import { leaveRoom } from "@/lib/server/roomService";
import { bearerToken, respond, roomCode, serviceDeps, type CodeParams } from "@/lib/server/http";

/** In the lobby, once the game is over, or while waiting for the next one. The room is deleted once the last player leaves. */
export function POST(request: Request, context: CodeParams) {
  return respond(async () => {
    await leaveRoom(serviceDeps(), await roomCode(context), bearerToken(request));
    return { left: true };
  });
}
