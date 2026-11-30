import type { ReactNode } from "react";

type Tone = "error" | "warning" | "info";

const TONES: Record<Tone, string> = {
  error: "border-ember/50 bg-blood/15 text-bone",
  warning: "border-brass/50 bg-brass/10 text-bone",
  info: "border-bone/15 bg-smoke/70 text-parchment",
};

const ICONS: Record<Tone, string> = { error: "✕", warning: "!", info: "i" };

type Props = { tone?: Tone; children: ReactNode; onDismiss?: () => void };

export function Notice({ tone = "info", children, onDismiss }: Props) {
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={`flex items-start gap-3 rounded-xl border px-4 py-3 text-sm leading-snug animate-rise ${TONES[tone]}`}
    >
      <span aria-hidden className="mt-px grid size-5 shrink-0 place-items-center rounded-full border border-current text-[0.65rem] font-bold">
        {ICONS[tone]}
      </span>
      <div className="flex-1">{children}</div>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          className="-my-2.5 -mr-3 grid size-11 shrink-0 place-items-center rounded-full text-ash hover:text-bone focus-visible:outline-2 focus-visible:outline-brass"
          aria-label="Dismiss"
        >
          ✕
        </button>
      )}
    </div>
  );
}
