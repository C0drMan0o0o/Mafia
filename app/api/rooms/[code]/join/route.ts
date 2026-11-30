import { joinRoom } from "@/lib/server/roomService";
import { nameSchema, parseBody, respond, roomCode, serviceDeps, type CodeParams } from "@/lib/server/http";

export function POST(request: Request, context: CodeParams) {
  return respond(async () => {
    const code = await roomCode(context);
    const { name } = await parseBody(request, nameSchema);
    return joinRoom(serviceDeps(), code, name);
  });
}
