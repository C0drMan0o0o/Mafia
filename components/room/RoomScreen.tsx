"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import type { PlayerView } from "@/lib/game/types";
import { useRoom, type RoomHandle } from "@/lib/client/useRoom";
import { Notice } from "@/components/ui/Notice";
import { DayScreen } from "./DayScreen";
import { GameOverScreen } from "./GameOverScreen";
import { HostTransfer } from "./HostTransfer";
import { JoinRoomForm } from "./JoinRoomForm";
import { LobbyScreen } from "./LobbyScreen";
import { DawnScreen } from "./DawnScreen";
import { NarratorNightLog, NarratorRoles } from "./Narrator";
import { NightScreen } from "./NightScreen";
import { PhaseHeader } from "./PhaseHeader";
import { PlayerRoster } from "./PlayerRoster";
import { RecentRemovals, RemovePlayer } from "./RemovePlayer";
import { RestartGame } from "./RestartGame";
import { WaitingScreen } from "./WaitingScreen";
import { RoleReveal } from "./RoleReveal";

/** Container: owns the room subscription and lays out the screen for the current phase. */
export function RoomScreen({ code }: { code: string }) {
  const room = useRoom(code);

  if (room.status === "no-seat" || room.status === "lost") {
    return (
      <Shell>
        <div className="space-y-5 pt-10">
          {room.lostReason && <Notice tone="error">{room.lostReason}</Notice>}
          <JoinRoomForm initialCode={code} />
          <Link href="/" className="block text-center text-sm text-ash underline underline-offset-4">
            Back to the start
          </Link>
        </div>
      </Shell>
    );
  }

  const view = room.view;
  if (room.status === "loading" || !view) {
    return (
      <Shell>
        <Loading />
      </Shell>
    );
  }

  const isInPlay = view.phase !== "lobby" && view.phase !== "over" && !view.me.isWaiting;
  return (
    <Shell phase={view.phase}>
      <PhaseHeader view={view} clockOffset={room.clockOffset} />
      <div className="space-y-5 pb-8">
        {room.connectionError && <Notice tone="warning">Reconnecting… {room.connectionError}</Notice>}
        {room.actionError && (
          <Notice tone="error" onDismiss={room.clearActionError}>
            {room.actionError}
          </Notice>
        )}
        {isInPlay && <RecentRemovals view={view} />}
        <PhaseBody view={view} room={room} />
        {isInPlay && <NarratorRoles view={view} />}
        {isInPlay && <NarratorNightLog view={view} />}
        <HostTransfer view={view} room={room} />
        <RemovePlayer view={view} room={room} />
        <RestartGame view={view} room={room} />
        {isInPlay && <PlayerRoster view={view} />}
      </div>
    </Shell>
  );
}

function PhaseBody({ view, room }: { view: PlayerView; room: RoomHandle }) {
  if (view.me.isWaiting) return <WaitingScreen view={view} room={room} />;
  switch (view.phase) {
    case "lobby":
      return <LobbyScreen view={view} room={room} />;
    case "reveal":
      return <RoleReveal view={view} room={room} />;
    case "night":
      return <NightScreen view={view} room={room} />;
    case "dawn":
      return <DawnScreen view={view} room={room} />;
    case "day":
    case "vote":
      return <DayScreen view={view} room={room} />;
    case "over":
      return <GameOverScreen view={view} room={room} />;
  }
}

function Shell({ phase, children }: { phase?: string; children: ReactNode }) {
  return (
    <main className="mx-auto min-h-dvh w-full max-w-md px-4">
      {/* The page glow takes its colour from the phase (see globals.css). */}
      <div aria-hidden data-phase={phase} className="atmosphere" />
      {children}
    </main>
  );
}

export function Loading() {
  return (
    <div className="grid min-h-[60dvh] place-items-center">
      <p className="animate-flicker font-display text-2xl italic text-parchment">Finding your seat…</p>
    </div>
  );
}
