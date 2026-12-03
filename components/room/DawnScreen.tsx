import type { PlayerView } from "@/lib/game/types";
import type { RoomHandle } from "@/lib/client/useRoom";
import { Panel } from "@/components/ui/Panel";
import { HostAdvance } from "./HostAdvance";
import { NarratorNote, NightReportCard } from "./Narrator";

type Props = { view: PlayerView; room: RoomHandle };

/**
 * Narrated games only. The narrator sees how the night went and announces it;
 * phones show nothing of it until the narrator starts the discussion.
 */
export function DawnScreen({ view, room }: Props) {
  if (!view.me.isNarrator) {
    return (
      <Panel eyebrow="Dawn" title="Listen to the narrator">
        <p className="text-parchment">The night is over. The narrator will tell you what happened.</p>
      </Panel>
    );
  }
  const lastNight = view.nightReports.at(-1);
  return (
    <div className="space-y-5">
      <NarratorNote title="Announce the night">
        Tell the table what happened. Phones show who died once you start the discussion.
      </NarratorNote>
      {lastNight && <NightReportCard view={view} report={lastNight} />}
      <HostAdvance
        view={view}
        room={room}
        label="Start the discussion"
        hint="Once you've announced the night. If it decided the game, this ends it."
      />
    </div>
  );
}
