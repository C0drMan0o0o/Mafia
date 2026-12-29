"use client";

import type { PlayerView, PublicPlayer, Team } from "@/lib/game/types";
import { api } from "@/lib/client/api";
import { ROLE_INFO } from "@/lib/client/roles";
import type { RoomHandle } from "@/lib/client/useRoom";
import { Button } from "@/components/ui/Button";
import { Panel } from "@/components/ui/Panel";
import { Announcement } from "./Announcement";
import { LeaveButton } from "./LobbyScreen";

type Props = { view: PlayerView; room: RoomHandle };

interface TeamStyle {
  headline: string;
  name: string;
  tone: string;
  border: string;
  ring: string;
  glow: string;
}

const TEAM_STYLE: Record<Team, TeamStyle> = {
  mafia: {
    headline: "The Mafia win",
    name: "The Mafia",
    tone: "text-ember",
    border: "border-blood",
    ring: "ring-1 ring-blood/70",
    glow: "bg-blood/25",
  },
  village: {
    headline: "The Village wins",
    name: "The Village",
    tone: "text-brass",
    border: "border-brass",
    ring: "ring-1 ring-brass/60",
    glow: "bg-brass/20",
  },
};

export function GameOverScreen({ view, room }: Props) {
  const winner = view.winner;
  if (!winner) return null;

  const teamOf = (p: PublicPlayer): Team => (view.knownRoles[p.id] === "mafia" ? "mafia" : "village");
  const winners = view.players.filter((p) => teamOf(p) === winner);
  const losers = view.players.filter((p) => teamOf(p) !== winner);
  const didIWin = winners.some((p) => p.id === view.me.id);
  const lastEvent = view.events.at(-1);

  return (
    <div className="space-y-5">
      <ResultCard view={view} winner={winner} winners={winners} didIWin={didIWin} />
      {lastEvent && <Announcement event={lastEvent} view={view} />}
      <PlayAgain view={view} room={room} />

      <TeamList view={view} team={winner} players={winners} isWinner />
      <TeamList view={view} team={winner === "mafia" ? "village" : "mafia"} players={losers} isWinner={false} />
      <LeaveButton code={view.code} token={room.seat?.token ?? null} warning={leaveWarning(view)} />
    </div>
  );
}

function leaveWarning(view: PlayerView): string {
  const isAnyoneElseHere = view.players.some((p) => p.id !== view.me.id && !view.leftIds.includes(p.id));
  const hostNote = view.me.isHost && isAnyoneElseHere ? " Hosting passes to another player." : "";
  return `You won't be able to come back to these results.${hostNote}`;
}

/** The host deals a new game for the same table; everyone else waits for them. */
function PlayAgain({ view, room }: Props) {
  if (!view.me.isHost) {
    return <p className="py-2 text-center font-display text-lg italic text-parchment">Waiting for the host to deal again…</p>;
  }
  return (
    <Button
      block
      variant="brass"
      isLoading={room.isPending}
      onClick={() => room.perform((token) => api.playAgain(view.code, token))}
    >
      Play again with this table
    </Button>
  );
}

type ResultProps = { view: PlayerView; winner: Team; winners: PublicPlayer[]; didIWin: boolean };

/** The headline: your own result first, then which team won and why. */
function ResultCard({ view, winner, winners, didIWin }: ResultProps) {
  const style = TEAM_STYLE[winner];
  const names = winners.map((p) => (p.id === view.me.id ? `${p.name} (you)` : p.name)).join(", ");
  const headline = view.me.isNarrator ? "You narrated" : didIWin ? "You won" : "You lost";

  return (
    <section
      className={`relative animate-rise overflow-hidden rounded-3xl border-2 bg-gradient-to-b from-smoke to-coal px-6 py-10 text-center ${style.border}`}
    >
      <div aria-hidden className={`absolute inset-x-0 -top-24 mx-auto size-64 rounded-full blur-3xl ${style.glow}`} />
      <p className="text-[0.7rem] font-semibold uppercase tracking-[0.35em] text-ash">Game over</p>
      <h2 className={`mt-2 font-display text-6xl italic ${didIWin || view.me.isNarrator ? "text-brass" : "text-ash"}`}>
        {headline}
      </h2>
      <p className={`mt-4 font-display text-3xl ${style.tone}`}>{style.headline}</p>
      <p className="mx-auto mt-2 max-w-xs text-sm text-parchment">{winReason(view, winner)}</p>
      <p className="mt-5 text-sm text-ash">
        Winners: <span className="font-semibold text-bone">{names}</span>
      </p>
    </section>
  );
}

function winReason(view: PlayerView, winner: Team): string {
  if (winner === "village") return "Every member of the mafia has been eliminated.";
  const living = view.players.filter((p) => p.alive);
  const mafia = living.filter((p) => view.knownRoles[p.id] === "mafia").length;
  const others = living.length - mafia;
  if (living.length === 2) return "Only two players were left, and one of them was mafia.";
  return `${mafia} mafia against ${others} townsfolk left. The town can no longer outvote them.`;
}

type TeamListProps = { view: PlayerView; team: Team; players: PublicPlayer[]; isWinner: boolean };

function TeamList({ view, team, players, isWinner }: TeamListProps) {
  if (players.length === 0) return null;
  const style = TEAM_STYLE[team];
  return (
    <Panel
      eyebrow={isWinner ? "Winners" : "Defeated"}
      title={<span className={isWinner ? style.tone : "text-ash"}>{style.name}</span>}
      className={isWinner ? style.ring : ""}
    >
      <ul className="divide-y divide-bone/5">
        {players.map((p) => {
          const role = view.knownRoles[p.id];
          const info = role ? ROLE_INFO[role] : null;
          return (
            <li key={p.id} className="flex items-center justify-between py-3">
              <span className={p.alive ? "text-bone" : "text-ash"}>
                <span className={p.alive ? "" : "line-through decoration-blood/70"}>{p.name}</span>
                {p.id === view.me.id && (
                  <span className="ml-2 text-xs uppercase tracking-wider text-brass">you</span>
                )}
                {!p.alive && <span className="sr-only"> (dead)</span>}
                {view.leftIds.includes(p.id) && <span className="ml-2 text-xs uppercase tracking-wider text-ash">left</span>}
              </span>
              {info && <span className={`font-display text-lg italic ${info.tone}`}>{info.label}</span>}
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}
