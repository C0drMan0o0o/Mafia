import type { ReactNode } from "react";
import type { PlayerView } from "@/lib/game/types";
import { ROLE_INFO } from "@/lib/client/roles";
import { Panel } from "@/components/ui/Panel";

/**
 * The narrator's sheet: every player's role. Folded away until tapped, so
 * nobody glancing at the narrator's phone can read it.
 */
export function NarratorRoles({ view }: { view: PlayerView }) {
  if (!view.me.isNarrator) return null;
  return (
    <details className="group rounded-2xl border border-brass/30 bg-coal/60 p-4">
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between rounded-lg text-sm text-parchment focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brass [&::-webkit-details-marker]:hidden">
        <span>
          <span aria-hidden className="mr-2 text-brass">
            ✦
          </span>
          Every player&apos;s role
        </span>
        <span aria-hidden className="text-ash transition-transform group-open:rotate-90">
          ›
        </span>
      </summary>
      <ul aria-label="Roles at the table" className="mt-3 divide-y divide-bone/5">
        {view.players.map((p) => {
          const role = view.knownRoles[p.id];
          const info = role ? ROLE_INFO[role] : null;
          return (
            <li key={p.id} className="flex items-center justify-between py-2.5">
              <span className={p.alive ? "text-bone" : "text-ash line-through decoration-blood/70"}>
                {p.name}
                {!p.alive && <span className="sr-only"> (dead)</span>}
              </span>
              {info && <span className={`font-display text-lg italic ${info.tone}`}>{info.label}</span>}
            </li>
          );
        })}
      </ul>
    </details>
  );
}

/** What the narrator is doing this phase, in place of a player's card, night action or ballot. */
export function NarratorNote({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Panel eyebrow="You're narrating" title={title}>
      <p className="text-parchment">{children}</p>
    </Panel>
  );
}
