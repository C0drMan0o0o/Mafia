import type { PlayerView } from "@/lib/game/types";
import type { RoomHandle } from "@/lib/client/useRoom";
import { Panel } from "@/components/ui/Panel";
import { LeaveButton } from "./LobbyScreen";
import { PlayerRoster } from "./PlayerRoster";

type Props = { view: PlayerView; room: RoomHandle };

/** For a player who joined while a game was running: they sit out until the host starts the next one. */
export function WaitingScreen({ view, room }: Props) {
  const situation = view.phase === "over" ? "This game has just finished." : "A game is already under way at this table.";
  return (
    <div className="space-y-5">
      <Panel eyebrow="You're in the room" title="Waiting for the next game">
        <p className="text-parchment">
          {situation} You&apos;ll be dealt in when the host starts the next one. Until then you won&apos;t see any
          roles, picks, votes or results.
        </p>
      </Panel>
      <PlayerRoster view={view} title="At the table" />
      <LeaveButton code={view.code} token={room.seat?.token ?? null} />
    </div>
  );
}
