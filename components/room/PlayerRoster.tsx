import type { PlayerView, Role } from "@/lib/game/types";
import { publicRoles, ROLE_INFO } from "@/lib/client/roles";

type Props = { view: PlayerView; title?: string };

/** The alive / dead list. */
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
          <PlayerChip key={p.id} name={p.name} isMe={p.id === view.me.id} isHost={p.isHost} role={roles[p.id]} />
        ))}
        {dead.map((p) => (
          <PlayerChip key={p.id} name={p.name} isMe={p.id === view.me.id} isDead role={roles[p.id]} />
        ))}
      </ul>
    </section>
  );
}

type ChipProps = { name: string; isMe: boolean; isHost?: boolean; isDead?: boolean; role?: Role };

function PlayerChip({ name, isMe, isHost, isDead, role }: ChipProps) {
  const roleInfo = role ? ROLE_INFO[role] : null;
  return (
    <li
      className={`flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm ${
        isDead ? "border-transparent bg-ink/60 text-ash line-through decoration-blood/80" : "border-bone/15 bg-smoke text-bone"
      } ${isMe ? "ring-1 ring-brass/60" : ""}`}
    >
      {isHost && <span aria-label="host" title="Host" className="text-brass">♛</span>}
      <span>{name}</span>
      {isMe && <span className="text-[0.65rem] uppercase tracking-wider text-brass no-underline">you</span>}
      {roleInfo && <span className={`text-[0.65rem] font-semibold uppercase tracking-wider no-underline ${roleInfo.tone}`}>{roleInfo.label}</span>}
      {isDead && <span className="sr-only">(dead)</span>}
    </li>
  );
}
