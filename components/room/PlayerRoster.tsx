import { Fragment } from "react";
import type { PlayerView, Role } from "@/lib/game/types";
import { publicRoles, ROLE_INFO } from "@/lib/client/roles";

type Props = { view: PlayerView; title?: string };

/** The alive / dead list, and anyone waiting to be dealt in at the next game. */
export function PlayerRoster({ view, title = "The table" }: Props) {
  const alive = view.players.filter((p) => p.alive);
  const dead = view.players.filter((p) => !p.alive);
  const roles = publicRoles(view);

  return (
    <section aria-label={title} className="rounded-2xl border border-bone/10 bg-coal/60 p-4">
      <h2 className="mb-3 flex items-baseline justify-between text-[0.7rem] font-semibold uppercase tracking-[0.25em] text-ash">
        <span>{title}</span>
        <span>
          {alive.length} alive{dead.length > 0 && ` · ${dead.length} dead`}
        </span>
      </h2>
      <ul className="flex flex-wrap gap-2">
        {alive.map((p) => (
          <PlayerChip
            key={p.id}
            name={p.name}
            isMe={p.id === view.me.id}
            isHost={p.isHost}
            isNarrator={p.isHost && view.phase === "lobby" && view.settings.hostIsNarrator}
            role={roles[p.id]}
          />
        ))}
        {dead.map((p) => (
          <PlayerChip key={p.id} name={p.name} isMe={p.id === view.me.id} isDead role={roles[p.id]} />
        ))}
      </ul>
      {view.narrator && (
        <p className="mt-3 text-xs text-ash">
          Narrated by{" "}
          <span className="text-parchment">
            {view.narrator.name}
            {view.narrator.id === view.me.id && " (you)"}
          </span>
        </p>
      )}
      {view.waiting.length > 0 && (
        <p className="mt-3 text-xs text-ash">
          Joining the next game:{" "}
          <span className="text-parchment">
            {view.waiting.map((w) => (w.id === view.me.id ? `${w.name} (you)` : w.name)).join(", ")}
          </span>
        </p>
      )}
    </section>
  );
}

type ChipProps = { name: string; isMe: boolean; isHost?: boolean; isNarrator?: boolean; isDead?: boolean; role?: Role };

function PlayerChip({ name, isMe, isHost, isNarrator, isDead, role }: ChipProps) {
  const notes = [
    ...(isMe ? [{ label: "You", tone: "text-brass" }] : []),
    ...(isNarrator ? [{ label: "Narrator", tone: "text-ash" }] : []),
    ...(role ? [ROLE_INFO[role]] : []),
  ];
  return (
    <li
      className={`flex items-baseline gap-1.5 rounded-full border px-3 py-1.5 text-sm ${
        isDead ? "border-transparent bg-ink/60 text-ash" : "border-bone/15 bg-smoke text-bone"
      } ${isMe ? "ring-1 ring-brass/60" : ""}`}
    >
      {isHost && <span aria-label="host" title="Host" className="text-brass">♛</span>}
      <span className={isDead ? "line-through decoration-blood/80" : ""}>{name}</span>
      {notes.length > 0 && (
        <span className="text-xs text-ash">
          (
          {notes.map(({ label, tone }, i) => (
            <Fragment key={label}>
              {i > 0 && " - "}
              <span className={tone}>{label}</span>
            </Fragment>
          ))}
          )
        </span>
      )}
      {isDead && <span className="sr-only">(dead)</span>}
    </li>
  );
}
