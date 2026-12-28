"use client";

import { useState, useSyncExternalStore, type KeyboardEvent } from "react";
import Link from "next/link";
import { MAX_PLAYERS, MIN_PLAYERS } from "@/lib/game/constants";
import { readLastRoom, subscribeToSession } from "@/lib/client/session";
import { JoinRoomForm } from "@/components/room/JoinRoomForm";

type Tab = "join" | "create";

export function HomeScreen() {
  const [tab, setTab] = useState<Tab>("join");
  const lastRoom = useSyncExternalStore(subscribeToSession, readLastRoom, () => null);

  /** Left and right arrows move between the two tabs, wrapping round. */
  const switchOnArrow = (event: KeyboardEvent) => {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    const next = tab === "join" ? "create" : "join";
    setTab(next);
    document.getElementById(`tab-${next}`)?.focus();
  };

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col px-5 pt-[max(env(safe-area-inset-top),2.5rem)] pb-[max(env(safe-area-inset-bottom),1.5rem)]">
      <div aria-hidden className="atmosphere" />

      <header className="animate-rise pt-6">
        <p className="text-[0.7rem] font-semibold uppercase tracking-[0.4em] text-ash">A party game for {MIN_PLAYERS}–{MAX_PLAYERS} players</p>
        <h1 className="mt-3 font-display text-[clamp(4.5rem,24vw,7rem)] leading-[0.85] italic text-bone [font-variant-ligatures:none]">
          Maf<span className="text-ember">i</span>a
        </h1>
        <p className="mt-5 max-w-[19rem] text-lg leading-snug text-parchment">
          Someone at this table is lying. Find them before nightfall finds you.
        </p>
      </header>

      {lastRoom && (
        <Link
          href={`/room/${lastRoom}`}
          className="mt-8 flex min-h-14 items-center justify-between rounded-2xl border border-brass/40 bg-brass/10 px-5 text-bone transition hover:bg-brass/15"
        >
          <span>
            Return to room <span className="font-display text-xl tracking-[0.2em] text-brass">{lastRoom}</span>
          </span>
          <span aria-hidden>→</span>
        </Link>
      )}

      <section className="mt-auto pt-10" aria-label="Start playing">
        <div role="tablist" aria-label="Join or create" className="mb-5 grid grid-cols-2 rounded-xl border border-bone/10 bg-coal p-1">
          {(["join", "create"] as const).map((t) => (
            <button
              key={t}
              type="button"
              role="tab"
              id={`tab-${t}`}
              aria-selected={tab === t}
              aria-controls="start-panel"
              tabIndex={tab === t ? 0 : -1}
              onClick={() => setTab(t)}
              onKeyDown={switchOnArrow}
              className={`min-h-11 rounded-lg text-sm font-semibold uppercase tracking-widest transition-colors ${
                tab === t ? "bg-smoke text-bone shadow" : "text-ash hover:text-parchment"
              }`}
            >
              {t === "join" ? "Join a room" : "Host a game"}
            </button>
          ))}
        </div>
        <div
          id="start-panel"
          role="tabpanel"
          aria-labelledby={`tab-${tab}`}
          className="rounded-2xl border border-bone/10 bg-coal/80 p-5 shadow-[0_30px_60px_-30px_rgb(0_0_0/0.9)] backdrop-blur-sm"
        >
          <JoinRoomForm key={tab} mode={tab} />
          {tab === "create" && (
            <p className="mt-3 text-center text-xs text-ash">You&apos;ll get a 4-letter code to share with the table.</p>
          )}
        </div>
      </section>
    </main>
  );
}
