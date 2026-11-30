"use client";

import type { PlayerView, SettingsPatch } from "@/lib/game/types";
import { api } from "@/lib/client/api";
import type { RoomHandle } from "@/lib/client/useRoom";
import { Panel } from "@/components/ui/Panel";
import { Toggle } from "@/components/ui/Toggle";

type Props = { view: PlayerView; room: RoomHandle };

/** Host-only house rules. */
export function RuleSettings({ view, room }: Props) {
  const s = view.settings;
  const update = (patch: SettingsPatch) => room.perform((token) => api.updateSettings(view.code, token, patch));

  return (
    <Panel eyebrow="Host · House rules">
      <div className="divide-y divide-bone/5">
        <Toggle
          label="Doctor can self-protect"
          checked={s.doctorCanSelfProtect}
          onChange={(v) => update({ doctorCanSelfProtect: v })}
        />
        <Toggle
          label="Doctor can repeat"
          description="Protect the same person two nights in a row"
          checked={s.doctorCanRepeatProtect}
          onChange={(v) => update({ doctorCanRepeatProtect: v })}
        />
        <Toggle
          label="Reveal roles on elimination"
          checked={s.revealRoleOnElimination}
          onChange={(v) => update({ revealRoleOnElimination: v })}
        />
      </div>
    </Panel>
  );
}
