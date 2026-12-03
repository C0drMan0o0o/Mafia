import type { ReactNode } from "react";
import type { PlayerView } from "@/lib/game/types";

type Props = {
  view: PlayerView;
  targetIds: string[];
  /** Highlighted: the pick being made, or the one already sent. */
  selectedId: string | null;
  /** Marked with a dot: the pick the server has. */
  confirmedId: string | null;
  isDisabled?: boolean;
  accent: string;
  onSelect: (playerId: string) => void;
  /** Extra content per row, e.g. who else picked this player. */
  renderMeta?: (playerId: string) => ReactNode;
};

/** Large, one-thumb list of players to choose from. */
export function TargetList({ view, targetIds, selectedId, confirmedId, isDisabled, accent, onSelect, renderMeta }: Props) {
  const targets = view.players.filter((p) => targetIds.includes(p.id));
  return (
    <ul className="space-y-2">
      {targets.map((p) => {
        const isSelected = p.id === selectedId;
        return (
          <li key={p.id}>
            <button
              type="button"
              disabled={isDisabled}
              aria-pressed={isSelected}
              onClick={() => onSelect(p.id)}
              className={`flex min-h-14 w-full items-center justify-between gap-3 rounded-xl border px-4 text-left transition-[transform,border-color,background-color] duration-150 active:scale-[0.98] disabled:active:scale-100 ${
                isSelected ? accent : "border-bone/10 bg-smoke/70 hover:border-bone/30"
              }`}
            >
              <span className="text-lg text-bone">
                {p.name}
                {p.id === view.me.id && <span className="ml-2 text-xs uppercase tracking-wider text-brass">you</span>}
              </span>
              <span className="flex items-center gap-2 text-sm text-ash">
                {renderMeta?.(p.id)}
                {p.id === confirmedId && <span aria-hidden className="text-bone">●</span>}
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
