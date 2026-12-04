"use client";

import type { PlayerView, VoteChoice, VoteView } from "@/lib/game/types";
import { api } from "@/lib/client/api";
import type { RoomHandle } from "@/lib/client/useRoom";
import { Button } from "@/components/ui/Button";
import { Panel } from "@/components/ui/Panel";
import { Announcement } from "./Announcement";
import { ConfirmPick, useDraftPick } from "./ConfirmPick";
import { HostAdvance } from "./HostAdvance";
import { NarratorNote } from "./Narrator";
import { CaseFile } from "./NightScreen";
import { TargetList } from "./TargetList";
import { notYet, WaitingOn } from "./WaitingOn";

type Props = { view: PlayerView; room: RoomHandle };

/** Discussion (phase "day") and voting (phase "vote"). */
export function DayScreen({ view, room }: Props) {
  // When the host narrates, they announced the night themselves.
  const lastNight = view.narrator ? undefined : [...view.events].reverse().find((e) => e.kind === "nightResult");
  return (
    <div className="space-y-5">
      {lastNight && lastNight.round === view.round && <Announcement event={lastNight} view={view} />}
      {view.phase === "day" ? <Discussion view={view} room={room} /> : <Vote view={view} room={room} />}
      {view.phase === "vote" && (
        <HostAdvance view={view} room={room} label="Close the vote" hint="Counts the votes cast so far." />
      )}
      <CaseFile view={view} />
    </div>
  );
}

function Discussion({ view, room }: Props) {
  const living = view.players.filter((p) => p.alive);
  const isReady = view.readyIds.includes(view.me.id);
  return (
    <Panel eyebrow={`Discussion · ${view.readyIds.length} of ${living.length} ready`} title="Who among you is lying?">
      <p className="text-parchment">
        Talk it out. When everyone is ready to vote{view.phaseEndsAt !== null && ", or time is up"}, every living
        player votes to eliminate someone — or to skip.
      </p>
      {view.me.isNarrator ? (
        <p className="mt-3 text-sm text-ash">You&apos;re narrating: keep the talk moving, and open the vote when the table is ready.</p>
      ) : view.me.alive ? (
        <Button
          block
          variant={isReady ? "secondary" : "primary"}
          disabled={isReady}
          className="mt-5"
          isLoading={room.isPending}
          onClick={() => room.perform((token) => api.readyToVote(view.code, token))}
        >
          {isReady ? "Ready — waiting for others" : "Ready to vote"}
        </Button>
      ) : (
        <p className="mt-3 text-sm text-ash">You are dead: listen, but say nothing.</p>
      )}
      <WaitingOn view={view} ids={notYet(living, view.readyIds)} className="mt-3" />
      {view.me.isHost && (
        <Button
          variant="secondary"
          block
          className="mt-5"
          isLoading={room.isPending}
          onClick={() => room.perform((token) => api.endDiscussion(view.code, token))}
        >
          End discussion and vote now
        </Button>
      )}
    </Panel>
  );
}

function Vote({ view, room }: Props) {
  const vote = view.vote;
  if (!vote) return null;
  if (view.me.isNarrator) return <NarratorVote view={view} />;
  if (!view.me.alive) return <DeadVoteNotice view={view} />;
  return <Ballot view={view} room={room} vote={vote} />;
}

/** Tapping a name or Skip only selects it; the vote is cast once the player confirms. */
function Ballot({ view, room, vote }: Props & { vote: VoteView }) {
  const pick = useDraftPick(vote.myVote);
  const pendingChoice = pick.pendingId;
  const confirm = async () => {
    if (!pendingChoice) return;
    const isCast = await room.perform((token) => api.vote(view.code, token, pendingChoice));
    if (isCast) pick.clear();
  };
  const nameOf = (id: string) => (id === view.me.id ? "you" : (view.players.find((p) => p.id === id)?.name ?? "?"));
  const votersFor = (choice: VoteChoice) =>
    Object.entries(vote.votes)
      .filter(([, c]) => c === choice)
      .map(([voterId]) => nameOf(voterId));
  const living = view.players.filter((p) => p.alive);
  const voted = Object.keys(vote.votes).length;
  const skippers = votersFor("skip");

  return (
    <Panel eyebrow={`Vote · ${voted} of ${living.length} cast`} title="Who should leave town?">
      <TargetList
        view={view}
        targetIds={vote.validTargetIds}
        selectedId={pick.shownId === "skip" ? null : pick.shownId}
        confirmedId={vote.myVote === "skip" ? null : vote.myVote}
        isDisabled={room.isPending}
        accent="border-brass bg-brass/10"
        onSelect={pick.choose}
        renderMeta={(id) => <VoteTally names={votersFor(id)} />}
      />
      <button
        type="button"
        disabled={room.isPending}
        aria-pressed={pick.shownId === "skip"}
        onClick={() => pick.choose("skip")}
        className={`mt-3 flex min-h-14 w-full items-center justify-between rounded-xl border border-dashed px-4 transition active:scale-[0.98] disabled:active:scale-100 ${
          pick.shownId === "skip"
            ? "border-brass bg-brass/10 text-bone"
            : "border-bone/20 text-parchment hover:border-bone/40"
        }`}
      >
        <span className="text-lg">Skip</span>
        <VoteTally names={skippers} />
      </button>
      {pendingChoice && (
        <ConfirmPick
          prompt={pendingChoice === "skip" ? "Skip this vote?" : `Vote to eliminate ${nameOf(pendingChoice)}?`}
          isPending={room.isPending}
          onCancel={pick.clear}
          onConfirm={confirm}
        />
      )}
      <p className="mt-4 text-xs text-ash">
        Votes are public. A tie, or skip matching the leader, eliminates nobody. You can change your vote until everyone
        has voted.
      </p>
      <WaitingOn view={view} ids={notYet(living, Object.keys(vote.votes))} className="mt-2" />
    </Panel>
  );
}

/** The narrator has no ballot, but follows the public tally to run the vote at the table. */
function NarratorVote({ view }: { view: PlayerView }) {
  const votes = view.vote?.votes ?? {};
  const living = view.players.filter((p) => p.alive);
  const nameOf = (id: string) => view.players.find((p) => p.id === id)?.name ?? "?";
  const votersFor = (choice: VoteChoice) =>
    Object.entries(votes)
      .filter(([, c]) => c === choice)
      .map(([voterId]) => nameOf(voterId));
  const rows = [...living.map((p) => ({ key: p.id, label: p.name })), { key: "skip", label: "Skip" }];

  return (
    <div className="space-y-5">
      <NarratorNote title="The town is voting">
        {Object.keys(votes).length} of {living.length} votes cast. Votes are public, so you can read out the tally.
      </NarratorNote>
      <ul className="space-y-2">
        {rows.map((row) => (
          <li
            key={row.key}
            className="flex min-h-12 items-center justify-between rounded-xl border border-bone/10 bg-smoke/70 px-4 text-bone"
          >
            <span>{row.label}</span>
            <VoteTally names={votersFor(row.key)} />
          </li>
        ))}
      </ul>
      <WaitingOn view={view} ids={notYet(living, Object.keys(votes))} />
    </div>
  );
}

/** Dead players don't get the ballot at all, only that the vote is happening. */
function DeadVoteNotice({ view }: { view: PlayerView }) {
  const living = view.players.filter((p) => p.alive);
  const voterIds = Object.keys(view.vote?.votes ?? {});
  return (
    <Panel eyebrow={`Vote · ${voterIds.length} of ${living.length} cast`} title="The town is voting">
      <p className="text-parchment">You&apos;re dead, so you can&apos;t vote. Watch in silence and don&apos;t give anything away.</p>
      <WaitingOn view={view} ids={notYet(living, voterIds)} className="mt-3" />
    </Panel>
  );
}

function VoteTally({ names }: { names: string[] }) {
  if (names.length === 0) return null;
  return (
    <span className="flex items-center gap-2">
      <span className="max-w-36 truncate text-xs">{names.join(", ")}</span>
      <span className="grid min-w-7 place-items-center rounded-full bg-brass/20 px-2 py-0.5 font-display text-base text-brass">
        {names.length}
      </span>
    </span>
  );
}
