"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { QRCodeSVG } from "qrcode.react";
import { MIN_PLAYERS } from "@/lib/game/constants";
import type { BalanceHint, PlayerView } from "@/lib/game/types";
import { api, ApiError } from "@/lib/client/api";
import { formatClock } from "@/lib/client/countdown";
import { pluralRole } from "@/lib/client/roles";
import { clearSeat } from "@/lib/client/session";
import { isSeatLost, type RoomHandle } from "@/lib/client/useRoom";
import { Button } from "@/components/ui/Button";
import { Notice } from "@/components/ui/Notice";
import { Panel } from "@/components/ui/Panel";
import { PlayerRoster } from "./PlayerRoster";
import { RoleSetup } from "./RoleSetup";
import { RuleSettings } from "./RuleSettings";

type Props = { view: PlayerView; room: RoomHandle };

export function LobbyScreen({ view, room }: Props) {
  const lobby = view.lobby;
  if (!lobby) return null;
  const isHost = view.me.isHost;
  const dealtCount = view.players.length - (view.settings.hostIsNarrator ? 1 : 0);
  const summary = [
    pluralRole("mafia", lobby.roleCounts.mafia),
    pluralRole("doctor", lobby.roleCounts.doctor),
    pluralRole("detective", lobby.roleCounts.detective),
    pluralRole("villager", Math.max(0, lobby.villagers)),
  ].join(" · ");

  return (
    <div className="space-y-5">
      <RoomCodeCard code={view.code} />
      <PlayerRoster view={view} title="Seated at the table" />

      <Panel eyebrow="This game" title={<span className="text-xl">{summary}</span>}>
        <BalanceChip balance={lobby.balance} />
        {!isHost && <p className="mt-3 text-sm text-ash">Who gets which role stays secret until the cards are dealt.</p>}
      </Panel>

      {lobby.warnings.map((w) => (
        <Notice key={w} tone="warning">
          {w}
        </Notice>
      ))}
      {dealtCount === MIN_PLAYERS && lobby.canStart && (
        <Notice tone="info">
          {MIN_PLAYERS}-player games are quick: usually one or two rounds. A doctor and a detective give the town its best
          chance.
        </Notice>
      )}
      {lobby.issues.length > 0 && (
        <Notice tone={isHost ? "error" : "info"}>
          <ul className="space-y-1">
            {lobby.issues.map((issue) => (
              <li key={issue}>{issue}</li>
            ))}
          </ul>
        </Notice>
      )}

      {isHost && <RoleSetup view={view} room={room} dealtCount={dealtCount} />}
      {isHost && <RuleSettings view={view} room={room} />}
      {!isHost && <RulesSummary view={view} />}

      <div className="space-y-2 pt-2 pb-[max(env(safe-area-inset-bottom),1rem)]">
        {isHost ? (
          <>
            <Button
              block
              disabled={!lobby.canStart}
              isLoading={room.isPending}
              onClick={() => room.perform((token) => api.start(view.code, token))}
            >
              Deal the cards
            </Button>
            {!lobby.canStart && lobby.issues[0] && (
              <p role="status" className="mt-2 text-center text-xs text-ember">
                Can&apos;t start yet: {lobby.issues[0]}
              </p>
            )}
          </>
        ) : (
          <p className="py-3 text-center font-display text-lg italic text-parchment">Waiting for the host to start…</p>
        )}
        <LeaveButton code={view.code} token={room.seat?.token ?? null} />
      </div>
    </div>
  );
}

type ShareResult = "shared" | "copied" | "manual";

/**
 * The share sheet and the clipboard only work on HTTPS (or localhost), so on a
 * phone loading the dev server over the LAN both fail; then the link is shown
 * for copying by hand.
 */
async function shareLink(url: string): Promise<ShareResult> {
  if (navigator.share) {
    try {
      await navigator.share({ title: "Join my Mafia game", url });
      return "shared";
    } catch (error: unknown) {
      if (error instanceof DOMException && error.name === "AbortError") return "shared";
    }
  }
  try {
    await navigator.clipboard.writeText(url);
    return "copied";
  } catch {
    return "manual";
  }
}

function RoomCodeCard({ code }: { code: string }) {
  const [result, setResult] = useState<ShareResult | null>(null);
  const url = typeof window === "undefined" ? "" : `${window.location.origin}/room/${code}`;

  const share = async () => {
    const next = await shareLink(url);
    setResult(next);
    if (next === "copied") setTimeout(() => setResult(null), 2000);
  };

  return (
    <section className="relative overflow-hidden rounded-3xl border border-brass/30 bg-gradient-to-br from-smoke to-coal p-6 text-center">
      <div aria-hidden className="absolute -top-16 left-1/2 size-48 -translate-x-1/2 rounded-full bg-brass/10 blur-3xl" />
      <p className="text-[0.7rem] font-semibold uppercase tracking-[0.35em] text-ash">Room code</p>
      <p className="mt-1 font-display text-6xl tracking-[0.2em] text-brass" aria-label={code.split("").join(" ")}>
        {code}
      </p>
      {url && (
        <>
          {/* Dark on light with a clear margin: some phone cameras can't read an inverted code. */}
          <QRCodeSVG
            value={url}
            title={`QR code to join room ${code}`}
            level="M"
            marginSize={4}
            bgColor="transparent"
            fgColor="currentColor"
            className="relative mx-auto mt-4 size-44 rounded-2xl bg-bone text-ink"
          />
          <p className="mt-3 text-sm text-parchment">Scan to join from another phone</p>
        </>
      )}
      <button
        type="button"
        onClick={share}
        className="mt-1 min-h-11 text-sm text-parchment underline decoration-brass/50 underline-offset-4 hover:text-bone"
      >
        {result === "copied" ? "Link copied" : "Share invite link"}
      </button>
      {result === "manual" && <p className="mt-1 select-all break-all text-sm text-bone">{url}</p>}
    </section>
  );
}

const BALANCE_STYLE: Record<BalanceHint, string> = {
  "Mafia-favoured": "border-blood/60 text-ember",
  Balanced: "border-brass/50 text-brass",
  "Village-favoured": "border-moss/50 text-moss",
};

function BalanceChip({ balance }: { balance: BalanceHint }) {
  return (
    <span
      className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-semibold uppercase tracking-widest ${BALANCE_STYLE[balance]}`}
    >
      <span aria-hidden>⚖</span> {balance}
    </span>
  );
}

function RulesSummary({ view }: { view: PlayerView }) {
  const s = view.settings;
  const rules = [
    ...(s.hostIsNarrator ? ["The host narrates: no card, and sees every role"] : []),
    s.doctorCanSelfProtect ? "Doctors may protect themselves" : "Doctors can't protect themselves",
    s.doctorCanRepeatProtect
      ? "Doctors may protect the same person twice in a row"
      : "No protecting the same person two nights running",
    s.revealRoleOnElimination ? "Roles are revealed on elimination" : "Roles stay hidden on elimination",
    s.timersEnabled
      ? `Timers: night ${formatClock(s.durations.night)} · discussion ${formatClock(s.durations.discussion)} · vote ${formatClock(s.durations.vote)}`
      : "No timers: the host moves the game on",
  ];
  return (
    <Panel eyebrow="House rules">
      <ul className="space-y-2 text-sm text-parchment">
        {rules.map((r) => (
          <li key={r} className="flex gap-2">
            <span aria-hidden className="text-brass">
              ✦
            </span>
            {r}
          </li>
        ))}
      </ul>
    </Panel>
  );
}

type LeaveProps = { code: string; token: string | null; warning?: string };

/**
 * Leaves the room, asking first when there is a `warning` to give. If the
 * server refuses (say the game just started), the seat is kept.
 */
export function LeaveButton({ code, token, warning }: LeaveProps) {
  const router = useRouter();
  const [isConfirming, setIsConfirming] = useState(false);
  const [isLeaving, setIsLeaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const leave = async () => {
    if (!token) return;
    setIsLeaving(true);
    setError(null);
    try {
      await api.leave(code, token);
    } catch (e: unknown) {
      const isGone = e instanceof ApiError && isSeatLost(e);
      if (!isGone) {
        setError(e instanceof ApiError ? e.message : "Something went wrong.");
        setIsLeaving(false);
        return;
      }
    }
    clearSeat(code);
    router.push("/");
  };

  return (
    <>
      {error && <Notice tone="error">{error}</Notice>}
      {isConfirming ? (
        <section aria-label="Leave the room" className="space-y-3 rounded-2xl border border-bone/10 bg-coal/60 p-4">
          <p className="text-sm text-bone">Leave the room? {warning}</p>
          <div className="grid grid-cols-2 gap-2">
            <Button variant="secondary" disabled={isLeaving} onClick={() => setIsConfirming(false)}>
              Cancel
            </Button>
            <Button isLoading={isLeaving} onClick={leave}>
              Leave
            </Button>
          </div>
        </section>
      ) : (
        <Button variant="ghost" block isLoading={isLeaving} onClick={warning ? () => setIsConfirming(true) : leave}>
          Leave room
        </Button>
      )}
    </>
  );
}
