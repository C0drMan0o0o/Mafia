import type { PlayerId, PlayerView } from "@/lib/game/types";

type Props = { view: PlayerView; ids: PlayerId[]; className?: string };

/** Names the players the table is still waiting for. Renders nothing once nobody is left. */
export function WaitingOn({ view, ids, className = "" }: Props) {
  if (ids.length === 0) return null;
  const names = ids.map((id) => (id === view.me.id ? "you" : (view.players.find((p) => p.id === id)?.name ?? "?")));
  return (
    <p className={`text-xs text-ash ${className}`}>
      Waiting on <span className="text-parchment">{names.join(", ")}</span>
    </p>
  );
}

/** Ids of the players in `among` who are not in `done`. */
export function notYet(among: { id: PlayerId }[], done: PlayerId[]): PlayerId[] {
  return among.filter((p) => !done.includes(p.id)).map((p) => p.id);
}
