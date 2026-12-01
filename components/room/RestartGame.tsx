"use client";

import { useState } from "react";
import type { PlayerView } from "@/lib/game/types";
import type { RoomHandle } from "@/lib/client/useRoom";
import { api } from "@/lib/client/api";
import { Button } from "@/components/ui/Button";

type Props = { view: PlayerView; room: RoomHandle };

/** Host only, mid-game: end this game for everyone and go back to the lobby, with a confirm step. */
export function RestartGame({ view, room }: Props) {
  const [isConfirming, setIsConfirming] = useState(false);
  if (!view.me.isHost || view.phase === "lobby" || view.phase === "over") return null;

  return (
    <section aria-label="Restart the game" className="rounded-2xl border border-bone/10 bg-coal/60 p-4">
      {isConfirming ? (
        <div className="space-y-3">
          <p className="text-sm text-bone">
            End this game for everyone and go back to the lobby? Nobody&apos;s role is revealed. Same table and
            settings; the cards are dealt again when you start.
          </p>
          <div className="grid grid-cols-2 gap-2">
            <Button variant="secondary" onClick={() => setIsConfirming(false)}>
              Cancel
            </Button>
            <Button
              isLoading={room.isPending}
              onClick={() => room.perform((token) => api.playAgain(view.code, token))}
            >
              Restart
            </Button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setIsConfirming(true)}
          className="flex min-h-11 w-full items-center rounded-lg text-left text-sm text-parchment focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brass"
        >
          <span aria-hidden className="mr-2 text-ember">
            ↺
          </span>
          Restart the game
        </button>
      )}
    </section>
  );
}
