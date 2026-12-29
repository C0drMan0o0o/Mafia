"use client";

import { useState } from "react";
import type { PlayerView } from "@/lib/game/types";
import { api } from "@/lib/client/api";
import type { RoomHandle } from "@/lib/client/useRoom";
import { Button } from "@/components/ui/Button";

type Props = { view: PlayerView; room: RoomHandle };

/** Host only: hand the host controls to another player, with a confirm step. Roles don't change. */
export function HostTransfer({ view, room }: Props) {
  const [pendingId, setPendingId] = useState<string | null>(null);
  if (!view.me.isHost || view.narrator) return null;

  const others = view.players.filter((p) => p.id !== view.me.id && !view.leftIds.includes(p.id));
  if (others.length === 0) return null;
  const pending = others.find((p) => p.id === pendingId) ?? null;

  const confirm = async () => {
    if (!pending) return;
    const isDone = await room.perform((token) => api.transferHost(view.code, token, pending.id));
    if (isDone) setPendingId(null);
  };

  return (
    <details className="group rounded-2xl border border-bone/10 bg-coal/60 p-4">
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between rounded-lg text-sm text-parchment focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brass [&::-webkit-details-marker]:hidden">
        <span>
          <span aria-hidden className="mr-2 text-brass">
            ♛
          </span>
          Pass hosting to someone else
        </span>
        <span aria-hidden className="text-ash transition-transform group-open:rotate-90">
          ›
        </span>
      </summary>

      {pending ? (
        <div className="mt-3 space-y-3">
          <p className="text-sm text-bone">
            Make <span className="font-semibold text-brass">{pending.name}</span> the host? You&apos;ll lose the host
            controls. Nobody&apos;s role changes.
          </p>
          <div className="grid grid-cols-2 gap-2">
            <Button variant="secondary" onClick={() => setPendingId(null)}>
              Cancel
            </Button>
            <Button variant="brass" isLoading={room.isPending} onClick={confirm}>
              Make host
            </Button>
          </div>
        </div>
      ) : (
        <ul className="mt-3 space-y-2">
          {others.map((p) => (
            <li key={p.id}>
              <button
                type="button"
                onClick={() => setPendingId(p.id)}
                className="flex min-h-12 w-full items-center justify-between rounded-xl border border-bone/10 bg-smoke/70 px-4 text-left text-bone transition-colors hover:border-brass/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brass"
              >
                <span className={p.alive ? "" : "text-ash"}>
                  {p.name}
                  {!p.alive && <span className="ml-2 text-xs uppercase tracking-wider">dead</span>}
                </span>
                <span className="text-xs uppercase tracking-widest text-brass">Make host</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </details>
  );
}
