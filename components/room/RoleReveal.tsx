"use client";

import { useState } from "react";
import type { PlayerView } from "@/lib/game/types";
import { api } from "@/lib/client/api";
import { ROLE_INFO } from "@/lib/client/roles";
import type { RoomHandle } from "@/lib/client/useRoom";
import { Button } from "@/components/ui/Button";
import { HostAdvance } from "./HostAdvance";
import { NarratorNote } from "./Narrator";
import { notYet, WaitingOn } from "./WaitingOn";

type Props = { view: PlayerView; room: RoomHandle };

/** Face-down card: tap to flip, tap again to hide, so nobody nearby can peek. */
export function RoleReveal({ view, room }: Props) {
  const [isFaceUp, setIsFaceUp] = useState(false);
  const [hasSeen, setHasSeen] = useState(false);
  if (view.me.isNarrator) return <NarratorReveal view={view} room={room} />;
  const role = view.me.role;
  if (!role) return null;
  const info = ROLE_INFO[role];
  const isReady = view.readyIds.includes(view.me.id);
  const teammates = view.players.filter((p) => p.id !== view.me.id && view.knownRoles[p.id] === "mafia");

  const flip = () => {
    setIsFaceUp((v) => !v);
    setHasSeen(true);
  };

  return (
    <div className="flex flex-col items-center gap-6 pt-2">
      <p className="text-center text-sm text-ash">Shield your screen, then tap the card.</p>

      <button
        type="button"
        onClick={flip}
        aria-pressed={isFaceUp}
        aria-label={isFaceUp ? "Hide your role" : "Reveal your role"}
        className="group relative aspect-[5/7] w-full max-w-72 rounded-3xl [perspective:1200px] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brass"
      >
        <div
          className={`relative size-full transition-transform duration-700 ease-[var(--ease-out-expo)] [transform-style:preserve-3d] ${
            isFaceUp ? "[transform:rotateY(180deg)]" : ""
          }`}
        >
          <CardBack />
          <div
            className={`absolute inset-0 flex flex-col items-center justify-center gap-4 rounded-3xl border-2 p-6 text-center [backface-visibility:hidden] [transform:rotateY(180deg)] ${info.accent} bg-coal`}
          >
            <p className="text-[0.65rem] font-semibold uppercase tracking-[0.35em] text-ash">You are</p>
            <p className={`font-display text-5xl italic ${info.tone}`}>{info.label}</p>
            <p className="text-sm leading-relaxed text-parchment">{info.blurb}</p>
            {teammates.length > 0 && (
              <p className="text-sm text-ember">
                Your family: <span className="font-semibold">{teammates.map((t) => t.name).join(", ")}</span>
              </p>
            )}
          </div>
        </div>
      </button>

      <div className="w-full space-y-2">
        <Button
          block
          variant={isReady ? "secondary" : "primary"}
          disabled={!hasSeen || isReady}
          isLoading={room.isPending}
          onClick={() => {
            setIsFaceUp(false);
            void room.perform((token) => api.ready(view.code, token));
          }}
        >
          {isReady ? "Ready — waiting for others" : "I've seen my role"}
        </Button>
        <RevealProgress view={view} />
      </div>

      <StartNightNow view={view} room={room} />
    </div>
  );
}

/** No card for the narrator: just who has seen theirs, and the button to start the night. */
function NarratorReveal({ view, room }: Props) {
  return (
    <div className="space-y-5 pt-2">
      <NarratorNote title="Cards are being dealt">
        Everyone else is looking at their card. Night falls once they&apos;ve all seen it. Your sheet of every
        player&apos;s role is below.
      </NarratorNote>
      <RevealProgress view={view} />
      <StartNightNow view={view} room={room} />
    </div>
  );
}

function RevealProgress({ view }: { view: PlayerView }) {
  return (
    <>
      <p className="text-center text-xs text-ash">
        {view.readyIds.length} of {view.players.length} ready · night falls when everyone is
        {view.phaseEndsAt !== null && ", or when time is up"}
      </p>
      <WaitingOn view={view} ids={notYet(view.players, view.readyIds)} className="text-center" />
    </>
  );
}

function StartNightNow({ view, room }: Props) {
  return (
    <div className="w-full">
      <HostAdvance
        view={view}
        room={room}
        label="Start the night now"
        hint="Anyone not ready yet can still hold the role chip to check their role."
      />
    </div>
  );
}

function CardBack() {
  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center rounded-3xl border border-brass/40 bg-[radial-gradient(circle_at_50%_35%,var(--color-soot),var(--color-ink)_75%)] shadow-[0_30px_60px_-20px_rgb(0_0_0/0.9)] [backface-visibility:hidden]">
      <div className="absolute inset-3 rounded-2xl border border-brass/20" />
      <p className="font-display text-6xl text-brass/80" aria-hidden>
        ♠
      </p>
      <p className="mt-3 text-xs font-semibold uppercase tracking-[0.4em] text-brass/70">Tap to reveal</p>
    </div>
  );
}
