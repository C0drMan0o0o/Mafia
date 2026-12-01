import type { GameEvent, PlayerView } from "@/lib/game/types";
import { ROLE_INFO } from "@/lib/client/roles";

type Props = { event: GameEvent; view: PlayerView };

type Tone = "death" | "saved" | "neutral";

interface Description {
  headline: string;
  detail?: string;
  tone: Tone;
  /** True when this result is about the viewer, who sees "You were…". */
  isAboutMe: boolean;
}

const TONE_STYLE: Record<Tone, { border: string; text: string }> = {
  death: { border: "border-blood", text: "text-ember" },
  saved: { border: "border-moss", text: "text-moss" },
  neutral: { border: "border-bone/10", text: "text-bone" },
};

/**
 * Narrates one night or vote result, or a player the host removed. The affected player reads "You were
 * killed / saved / voted out"; everyone else reads it with that player's name.
 * Roles are revealed only when the host allows it, and a save never says
 * which doctor made it.
 */
export function Announcement({ event, view }: Props) {
  const { headline, detail, tone, isAboutMe } = describe(event, view);
  const role = event.revealedRole;
  const style = TONE_STYLE[tone];

  return (
    <article
      className={`animate-rise rounded-2xl bg-gradient-to-b from-smoke/90 to-coal/90 p-5 text-center ${
        isAboutMe ? `border-2 py-8 ${style.border}` : "border border-bone/10"
      }`}
    >
      <p className="text-[0.65rem] font-semibold uppercase tracking-[0.3em] text-ash">
        {eyebrow(event)}
      </p>
      <p
        className={`mt-2 font-display leading-snug ${
          isAboutMe ? `text-4xl italic ${style.text}` : `text-2xl ${tone === "neutral" ? "text-bone" : style.text}`
        }`}
      >
        {headline}
      </p>
      {role && (
        <p className="mt-2 text-sm text-parchment">
          {isAboutMe ? "You were" : "They were"}{" "}
          <span className={`font-semibold ${ROLE_INFO[role].tone}`}>{ROLE_INFO[role].label}</span>.
        </p>
      )}
      {detail && <p className="mt-2 text-sm text-ash">{detail}</p>}
    </article>
  );
}

function eyebrow(event: GameEvent): string {
  switch (event.kind) {
    case "nightResult":
      return `Night ${event.round}`;
    case "voteResult":
      return `Day ${event.round} vote`;
    case "removed":
      return "From the host";
  }
}

function describe(event: GameEvent, view: PlayerView): Description {
  const meId = view.me.id;
  const nameOf = (id: string) => view.players.find((p) => p.id === id)?.name ?? "Someone";

  if (event.kind === "nightResult") {
    if (event.killedId) {
      return event.killedId === meId
        ? { headline: "You were killed.", detail: "The mafia got you in the night. You're out: watch in silence.", tone: "death", isAboutMe: true }
        : { headline: `${nameOf(event.killedId)} was killed.`, detail: "Found dead at dawn.", tone: "death", isAboutMe: false };
    }
    if (event.savedId) {
      return event.savedId === meId
        ? { headline: "You were saved.", detail: "The mafia came for you, but a doctor protected you.", tone: "saved", isAboutMe: true }
        : { headline: `${nameOf(event.savedId)} was saved.`, detail: "The mafia came for them, but a doctor stepped in.", tone: "saved", isAboutMe: false };
    }
    return { headline: "The town wakes. Nobody died last night.", tone: "neutral", isAboutMe: false };
  }

  if (event.kind === "removed") {
    return event.playerId === meId
      ? { headline: "The host took you out of the game.", detail: "You're out: watch in silence.", tone: "death", isAboutMe: true }
      : { headline: `${nameOf(event.playerId)} is out of the game.`, detail: "The host removed them.", tone: "neutral", isAboutMe: false };
  }

  switch (event.outcome) {
    case "eliminated":
      return event.eliminatedId === meId
        ? { headline: "You were voted out.", detail: "You're out: watch in silence.", tone: "death", isAboutMe: true }
        : { headline: `The town voted out ${nameOf(event.eliminatedId ?? "")}.`, tone: "death", isAboutMe: false };
    case "tie":
      return { headline: "The vote was tied.", detail: "Nobody was eliminated.", tone: "neutral", isAboutMe: false };
    case "skipped":
      return { headline: "The town chose to skip.", detail: "Nobody was eliminated.", tone: "neutral", isAboutMe: false };
    case "noVotes":
      return { headline: "Nobody voted.", detail: "Nobody was eliminated.", tone: "neutral", isAboutMe: false };
  }
}
