"use client";

import { useState, type ReactNode } from "react";
import type { PlayerView } from "@/lib/game/types";
import { Button } from "@/components/ui/Button";
import { TargetList } from "./TargetList";

/**
 * A pick the player has tapped but not yet confirmed. `shownId` is what to
 * highlight: the pending pick if there is one, otherwise what was last sent.
 */
export function useDraftPick(confirmedId: string | null) {
  const [draftId, setDraftId] = useState<string | null>(null);
  const pendingId = draftId !== null && draftId !== confirmedId ? draftId : null;
  return { pendingId, shownId: pendingId ?? confirmedId, choose: setDraftId, clear: () => setDraftId(null) };
}

type ConfirmProps = { prompt: string; isPending: boolean; onCancel: () => void; onConfirm: () => void };

/** Sends a pick only once the player confirms it, so a slip of the thumb can't kill, save or vote. */
export function ConfirmPick({ prompt, isPending, onCancel, onConfirm }: ConfirmProps) {
  return (
    <div
      role="group"
      aria-label="Confirm your pick"
      className="sticky bottom-[max(env(safe-area-inset-bottom),1rem)] z-10 mt-4 animate-rise rounded-2xl border border-brass/40 bg-ink/95 p-3 shadow-[0_20px_50px_-20px_rgb(0_0_0/0.9)]"
    >
      <p className="mb-3 text-center text-sm text-bone">{prompt}</p>
      <div className="grid grid-cols-2 gap-2">
        <Button variant="secondary" onClick={onCancel}>
          Cancel
        </Button>
        <Button isLoading={isPending} onClick={onConfirm}>
          Confirm
        </Button>
      </div>
    </div>
  );
}

type PickProps = {
  view: PlayerView;
  targetIds: string[];
  confirmedId: string | null;
  isPending: boolean;
  accent: string;
  /** The question to confirm, e.g. "Protect Cara?". */
  promptFor: (name: string) => string;
  /** Sends the pick; resolves true once the server has it. */
  onConfirm: (playerId: string) => Promise<boolean>;
  renderMeta?: (playerId: string) => ReactNode;
};

/** A target list where tapping a player only selects them, and Confirm sends the pick. */
export function PickTargets({ view, targetIds, confirmedId, isPending, accent, promptFor, onConfirm, renderMeta }: PickProps) {
  const pick = useDraftPick(confirmedId);
  const pendingId = pick.pendingId;
  const nameOf = (id: string) => view.players.find((p) => p.id === id)?.name ?? "?";

  const confirm = async () => {
    if (pendingId && (await onConfirm(pendingId))) pick.clear();
  };

  return (
    <>
      <TargetList
        view={view}
        targetIds={targetIds}
        selectedId={pick.shownId}
        confirmedId={confirmedId}
        isDisabled={isPending}
        accent={accent}
        onSelect={pick.choose}
        renderMeta={renderMeta}
      />
      {pendingId && (
        <ConfirmPick prompt={promptFor(nameOf(pendingId))} isPending={isPending} onCancel={pick.clear} onConfirm={confirm} />
      )}
    </>
  );
}
