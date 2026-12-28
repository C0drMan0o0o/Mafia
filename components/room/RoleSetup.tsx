"use client";

import type { PlayerView, RoleCounts } from "@/lib/game/types";
import { ROLE_LIMITS } from "@/lib/game/constants";
import { api } from "@/lib/client/api";
import { ROLE_INFO } from "@/lib/client/roles";
import type { RoomHandle } from "@/lib/client/useRoom";
import { Panel } from "@/components/ui/Panel";
import { Stepper } from "@/components/ui/Stepper";

type Props = { view: PlayerView; room: RoomHandle; dealtCount: number };

/** Host-only role distribution for the `dealtCount` players who get a card. Every change is validated again on the server. */
export function RoleSetup({ view, room, dealtCount }: Props) {
  const lobby = view.lobby;
  if (!lobby) return null;
  const counts = lobby.roleCounts;

  const setCounts = (next: RoleCounts) =>
    room.perform((token) => api.updateSettings(view.code, token, { roleCounts: next }));
  const reset = () => room.perform((token) => api.updateSettings(view.code, token, { roleCounts: null }));

  return (
    <Panel
      eyebrow="Host · Role distribution"
      title="Who's at the table"
      action={
        lobby.isCustom ? (
          <button type="button" onClick={reset} className="min-h-11 text-sm text-brass underline underline-offset-4 hover:text-bone">
            Reset to recommended
          </button>
        ) : (
          <span className="text-xs uppercase tracking-widest text-ash">Recommended</span>
        )
      }
    >
      <div className="divide-y divide-bone/5">
        {(["mafia", "doctor", "detective"] as const).map((role) => (
          <Stepper
            key={role}
            label={ROLE_INFO[role].plural}
            tone={ROLE_INFO[role].tone}
            value={counts[role]}
            min={ROLE_LIMITS[role].min}
            max={Math.min(ROLE_LIMITS[role].max, Math.max(dealtCount, ROLE_LIMITS[role].min))}
            disabled={room.isPending}
            onChange={(value) => setCounts({ ...counts, [role]: value })}
          />
        ))}
        <div className="flex items-center justify-between py-3">
          <span className={`font-medium ${ROLE_INFO.villager.tone}`}>Villagers</span>
          <span className={`min-w-12 pr-14 text-center font-display text-2xl tabular-nums ${lobby.villagers < 0 ? "text-ember" : ""}`}>
            {lobby.villagers}
          </span>
        </div>
      </div>
      <p className="mt-2 text-xs text-ash">Villagers fill every remaining seat.</p>
    </Panel>
  );
}
