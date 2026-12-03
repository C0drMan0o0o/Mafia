"use client";

import { useState } from "react";
import type { PlayerView } from "@/lib/game/types";
import type { RoomHandle } from "@/lib/client/useRoom";
import { api } from "@/lib/client/api";
import { recentRemovals } from "@/lib/client/events";
import { Button } from "@/components/ui/Button";
import { Announcement } from "./Announcement";

type Props = { view: PlayerView; room: RoomHandle };
type Candidate = { id: string; name: string; isWaiting: boolean };

/**
 * Host only, with a confirm step. In the lobby it takes a player out of the
 * room; during a game it puts out a player who has left or whose phone died,
 * so the table isn't left waiting on them. A player waiting for the next game
 * can be taken out of the room at any point.
 */
export function RemovePlayer({ view, room }: Props) {
  const [pendingId, setPendingId] = useState<string | null>(null);
  if (!view.me.isHost) return null;

  const isInPlay = view.phase !== "lobby" && view.phase !== "over";
  const candidates = removable(view);
  if (candidates.length === 0) return null;
  const pending = candidates.find((p) => p.id === pendingId) ?? null;

  const confirm = async () => {
    if (!pending) return;
    const isDone = await room.perform((token) => api.removePlayer(view.code, token, pending.id));
    if (isDone) setPendingId(null);
  };

  return (
    <details className="group rounded-2xl border border-bone/10 bg-coal/60 p-4">
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between rounded-lg text-sm text-parchment focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brass [&::-webkit-details-marker]:hidden">
        <span>
          <span aria-hidden className="mr-2 text-ember">
            ✕
          </span>
          {isInPlay ? "Remove a player who has left" : "Remove a player"}
        </span>
        <span aria-hidden className="text-ash transition-transform group-open:rotate-90">
          ›
        </span>
      </summary>

      {pending ? (
        <div className="mt-3 space-y-3">
          <p className="text-sm text-bone">{confirmText(view, pending)}</p>
          <div className="grid grid-cols-2 gap-2">
            <Button variant="secondary" onClick={() => setPendingId(null)}>
              Cancel
            </Button>
            <Button isLoading={room.isPending} onClick={confirm}>
              Remove
            </Button>
          </div>
        </div>
      ) : (
        <>
          {isInPlay && (
            <p className="mt-3 text-xs text-ash">
              For someone who has left the table or whose phone has died. They&apos;re out, as if eliminated.
            </p>
          )}
          <ul className="mt-3 space-y-2">
            {candidates.map((p) => (
              <li key={p.id}>
                <button
                  type="button"
                  onClick={() => setPendingId(p.id)}
                  className="flex min-h-12 w-full items-center justify-between rounded-xl border border-bone/10 bg-smoke/70 px-4 text-left text-bone transition-colors hover:border-blood/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brass"
                >
                  <span>
                    {p.name}
                    {p.isWaiting && <span className="ml-2 text-xs uppercase tracking-wider text-ash">waiting</span>}
                  </span>
                  <span className="text-xs uppercase tracking-widest text-ember">Remove</span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </details>
  );
}

/** Seated players who can still be removed in this phase, then anyone waiting for the next game. */
function removable(view: PlayerView): Candidate[] {
  const seated =
    view.phase === "over"
      ? []
      : view.players.filter((p) => p.id !== view.me.id && (view.phase === "lobby" || p.alive));
  return [
    ...seated.map(({ id, name }) => ({ id, name, isWaiting: false })),
    ...view.waiting.map(({ id, name }) => ({ id, name, isWaiting: true })),
  ];
}

function confirmText(view: PlayerView, player: Candidate) {
  const name = <span className="font-semibold text-ember">{player.name}</span>;
  if (view.phase === "lobby" || player.isWaiting) {
    return <>Remove {name} from the room? They can join again with the code.</>;
  }
  const roleNote = view.settings.revealRoleOnElimination
    ? "Their role will be shown to everyone."
    : "Their role stays secret.";
  return (
    <>
      Take {name} out of the game? They&apos;re out for good, as if eliminated, and anything they did this phase is
      dropped. {roleNote}
    </>
  );
}

/** Players the host took out recently, so the table sees why someone is out. */
export function RecentRemovals({ view }: { view: PlayerView }) {
  return (
    <>
      {recentRemovals(view.events).map((event) => (
        <Announcement key={`${event.round}-${event.playerId}`} event={event} view={view} />
      ))}
    </>
  );
}
