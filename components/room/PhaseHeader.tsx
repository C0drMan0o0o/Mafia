"use client";

import { useState } from "react";
import type { Phase, PlayerView } from "@/lib/game/types";
import { ROLE_INFO } from "@/lib/client/roles";
import { Countdown } from "./Countdown";

function phaseTitle(phase: Phase, round: number): string {
  switch (phase) {
    case "lobby":
      return "Lobby";
    case "reveal":
      return "Roles dealt";
    case "night":
      return `Night ${round}`;
    case "dawn":
      return `Dawn ${round}`;
    case "day":
      return `Day ${round} · Talk`;
    case "vote":
      return `Day ${round} · Vote`;
    case "over":
      return "Game over";
  }
}

type Props = { view: PlayerView; clockOffset: number };

/** Top of every game screen: room code, phase and round, your name, the countdown, and a hold-to-peek role chip. */
export function PhaseHeader({ view, clockOffset }: Props) {
  return (
    <header className="-mx-4 mb-5 border-b border-bone/10 px-4 pt-[max(env(safe-area-inset-top),0.75rem)] pb-3">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[0.65rem] font-semibold uppercase tracking-[0.3em] text-ash">
            Room <span className="text-brass">{view.code}</span>
          </p>
          <h1 className="truncate font-display text-xl italic text-parchment">{phaseTitle(view.phase, view.round)}</h1>
        </div>
        <div className="flex shrink-0 items-center gap-3">
          <Countdown endsAt={view.phaseEndsAt} clockOffset={clockOffset} />
          {view.me.role && view.phase !== "over" && <RolePeek view={view} />}
          {view.me.isNarrator && (
            <span className="rounded-full border border-brass/40 px-3 py-1.5 text-xs font-semibold uppercase tracking-wider text-brass">
              Narrator
            </span>
          )}
        </div>
      </div>
      <p className="mt-3 truncate font-display text-4xl leading-tight text-bone" aria-label={`You are ${view.me.name}`}>
        {view.me.name}
      </p>
    </header>
  );
}

const isPeekKey = (key: string) => key === " " || key === "Enter";

/** Press and hold (or hold Space / Enter) to see your role; release to hide it again. */
function RolePeek({ view }: { view: PlayerView }) {
  const [isOpen, setIsOpen] = useState(false);
  const role = view.me.role;
  if (!role) return null;
  const info = ROLE_INFO[role];
  return (
    <button
      type="button"
      onPointerDown={() => setIsOpen(true)}
      onPointerUp={() => setIsOpen(false)}
      onPointerLeave={() => setIsOpen(false)}
      onPointerCancel={() => setIsOpen(false)}
      onKeyDown={(e) => isPeekKey(e.key) && setIsOpen(true)}
      onKeyUp={(e) => isPeekKey(e.key) && setIsOpen(false)}
      onBlur={() => setIsOpen(false)}
      onContextMenu={(e) => e.preventDefault()}
      aria-label={isOpen ? `Your role: ${info.label}` : "Hold to see your role"}
      className={`min-h-11 min-w-24 select-none whitespace-nowrap rounded-full border px-3 text-xs font-semibold uppercase tracking-wider transition-colors [-webkit-touch-callout:none] ${
        isOpen ? `${info.accent} ${info.tone}` : "border-bone/15 bg-smoke text-ash"
      }`}
    >
      {isOpen ? info.label : "Hold · Role"}
    </button>
  );
}
