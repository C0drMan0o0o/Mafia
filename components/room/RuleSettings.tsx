"use client";

import { DURATION_LIMITS, MIN_PLAYERS } from "@/lib/game/constants";
import type { Durations, PlayerView, SettingsPatch } from "@/lib/game/types";
import { api } from "@/lib/client/api";
import { formatClock } from "@/lib/client/countdown";
import type { RoomHandle } from "@/lib/client/useRoom";
import { Panel } from "@/components/ui/Panel";
import { Stepper } from "@/components/ui/Stepper";
import { Toggle } from "@/components/ui/Toggle";

type Props = { view: PlayerView; room: RoomHandle };

const TIMER_STEP_SECONDS = 15;
const TIMER_LABELS: Record<keyof Durations, string> = {
  night: "Night",
  discussion: "Discussion",
  vote: "Vote",
};

/** Host-only house rules and phase timers. */
export function RuleSettings({ view, room }: Props) {
  const s = view.settings;
  const update = (patch: SettingsPatch) => room.perform((token) => api.updateSettings(view.code, token, patch));

  return (
    <Panel eyebrow="Host · House rules">
      <div className="divide-y divide-bone/5">
        <Toggle
          label="Narrate instead of playing"
          description={`You won't be dealt a card, and you'll see everyone's role. Needs ${MIN_PLAYERS + 1} people, you included.`}
          checked={s.hostIsNarrator}
          onChange={(v) => update({ hostIsNarrator: v })}
        />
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
        <Toggle
          label="Phase timers"
          description={
            s.timersEnabled
              ? "Each phase ends when its timer runs out"
              : "Phases end when everyone has acted, or when you move the game on"
          }
          checked={s.timersEnabled}
          onChange={(v) => update({ timersEnabled: v })}
        />
        {s.timersEnabled &&
          (Object.keys(TIMER_LABELS) as (keyof Durations)[]).map((key) => (
            <Stepper
              key={key}
              label={TIMER_LABELS[key]}
              value={s.durations[key]}
              min={DURATION_LIMITS[key].min}
              max={DURATION_LIMITS[key].max}
              step={TIMER_STEP_SECONDS}
              format={formatClock}
              disabled={room.isPending}
              onChange={(value) => update({ durations: { [key]: value } })}
            />
          ))}
      </div>
    </Panel>
  );
}
