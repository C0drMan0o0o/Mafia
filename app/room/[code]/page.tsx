import { Suspense } from "react";
import { Loading, RoomScreen } from "@/components/room/RoomScreen";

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
