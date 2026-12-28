import type { Metadata } from "next";
import { Suspense } from "react";
import { Loading, RoomScreen } from "@/components/room/RoomScreen";
import { ROOM_CODE_PATTERN } from "@/lib/server/identity";
import { SITE_NAME } from "@/lib/site";

/** Names the room in shared links. Rooms last hours, so search engines are told not to list them. */
export async function generateMetadata({ params }: PageProps<"/room/[code]">): Promise<Metadata> {
  const code = (await params).code.toUpperCase();
  const robots = { index: false };
  return ROOM_CODE_PATTERN.test(code) ? { title: `Join room ${code} — ${SITE_NAME}`, robots } : { robots };
}

export default function RoomPage({ params }: PageProps<"/room/[code]">) {
  return (
    <Suspense fallback={<Loading />}>
      <Room params={params} />
    </Suspense>
  );
}

async function Room({ params }: Pick<PageProps<"/room/[code]">, "params">) {
  const { code } = await params;
  return <RoomScreen code={code.toUpperCase()} />;
}
