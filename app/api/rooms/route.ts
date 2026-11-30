import { createRoom } from "@/lib/server/roomService";
import { nameSchema, parseBody, respond, serviceDeps } from "@/lib/server/http";

/** Create a room. The caller becomes host and receives their secret token. */
export function POST(request: Request) {
  return respond(async () => {
    const { name } = await parseBody(request, nameSchema);
    return createRoom(serviceDeps(), name);
  });
}
