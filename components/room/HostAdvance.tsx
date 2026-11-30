"use client";

import type { PlayerView } from "@/lib/game/types";
import { api } from "@/lib/client/api";
import type { RoomHandle } from "@/lib/client/useRoom";
import { Button } from "@/components/ui/Button";

type Props = { view: PlayerView; room: RoomHandle; label: string; hint: string };

/**
 * The host's "move on" button: ends the phase now, as its timer would. Shown
 * with or without timers, so one player who never acts can't stall the table.
 */
export function HostAdvance({ view, room, label, hint }: Props) {
  if (!view.me.isHost) return null;
  return (
    <section aria-label="Host controls" className="rounded-2xl border border-dashed border-brass/40 p-4">
      <p className="mb-3 text-xs text-ash">
        <span className="font-semibold uppercase tracking-widest text-brass">Host</span> · {hint}
      </p>
      <Button
        block
        variant="secondary"
        isLoading={room.isPending}
        onClick={() => room.perform((token) => api.advance(view.code, token))}
      >
        {label}
      </Button>
    </section>
  );
}
