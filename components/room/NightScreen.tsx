"use client";

import type { NightView, PlayerView } from "@/lib/game/types";
import { api } from "@/lib/client/api";
import { ROLE_INFO } from "@/lib/client/roles";
import type { RoomHandle } from "@/lib/client/useRoom";
import { Panel } from "@/components/ui/Panel";
import { Announcement } from "./Announcement";
import { HostAdvance } from "./HostAdvance";
import { NarratorNote, NightReportCard } from "./Narrator";
import { PickTargets } from "./ConfirmPick";

type Props = { view: PlayerView; room: RoomHandle };
type RoleProps = Props & { night: NightView };

export function NightScreen({ view, room }: Props) {
  const night = view.night;
  if (!night) return null;
  // Night N follows day N - 1's vote, so its result opens the night.
  const lastVote = [...view.events].reverse().find((e) => e.kind === "voteResult");
  return (
    <div className="space-y-5">
      {lastVote && lastVote.round === view.round - 1 && <Announcement event={lastVote} view={view} />}
      <NightBody view={view} room={room} night={night} />
      <NightProgress yetToAct={night.yetToAct} />
      <HostAdvance
        view={view}
        room={room}
        label="End the night"
        hint="Anyone who hasn't acted yet loses their turn tonight. If the mafia haven't agreed, nobody dies."
      />
    </div>
  );
}

/** How many still have to act, never who: their names would give their roles away. */
function NightProgress({ yetToAct }: { yetToAct: number }) {
  if (yetToAct === 0) return null;
  return (
    <p className="text-center text-xs text-ash">
      Waiting on <span className="text-parchment">{yetToAct === 1 ? "1 player" : `${yetToAct} players`}</span> to act.
      Dawn breaks once everyone has.
    </p>
  );
}

function NightBody({ view, room, night }: RoleProps) {
  if (view.me.isNarrator) {
    const tonight = view.nightReports.at(-1);
    return (
      <div className="space-y-5">
        <NarratorNote title="The town sleeps">
          The night plays out on the players&apos; phones. Dawn breaks once the mafia, doctors and detectives have all
          acted, and nobody sees how it went until you announce it.
        </NarratorNote>
        {tonight && <NightReportCard view={view} report={tonight} />}
      </div>
    );
  }
  if (!view.me.alive) return <DeadWatcher />;

  switch (night.myRole) {
    case "mafia":
      return <MafiaNight view={view} room={room} night={night} />;
    case "doctor":
      return <DoctorNight view={view} room={room} night={night} />;
    case "detective":
      return <DetectiveNight view={view} room={room} night={night} />;
    default:
      return <Sleeping />;
  }
}

function nightActionFor({ view, room }: Props) {
  return (targetId: string) => room.perform((token) => api.act(view.code, token, targetId));
}

function MafiaNight({ view, room, night }: RoleProps) {
  const act = nightActionFor({ view, room });
  const nameOf = (id: string) => view.players.find((p) => p.id === id)?.name ?? "?";
  const family = view.players.filter((p) => p.alive && view.knownRoles[p.id] === "mafia");
  const votes = night.mafiaVotes ?? {};
  const pickersOf = (targetId: string) =>
    Object.entries(votes)
      .filter(([, t]) => t === targetId)
      .map(([mafiaId]) => (mafiaId === view.me.id ? "you" : nameOf(mafiaId)));
  const hasMajority = night.validTargetIds.some((id) => pickersOf(id).length * 2 > family.length);
  const isSplit = family.length > 1 && Object.keys(votes).length === family.length && !hasMajority;

  return (
    <Panel
      eyebrow="Mafia · Choose tonight's victim"
      title={<span className={ROLE_INFO.mafia.tone}>Who sleeps with the fishes?</span>}
    >
      <p className="mb-4 text-sm text-ash">
        {family.length > 1
          ? `The night waits until a majority of the ${family.length} living mafia pick the same person. Your family: ${family
              .filter((p) => p.id !== view.me.id)
              .map((p) => p.name)
              .join(", ")}.`
          : "You work alone tonight. Pick your target."}
      </p>
      {isSplit && (
        <p role="status" className="mb-4 rounded-xl border border-blood/60 bg-blood/10 px-3 py-2 text-sm text-ember">
          You&apos;re split. Agree on one target: the night won&apos;t end until most of you do.
        </p>
      )}
      <PickTargets
        view={view}
        targetIds={night.validTargetIds}
        confirmedId={night.myTargetId}
        isPending={room.isPending}
        accent={`${ROLE_INFO.mafia.accent} border-ember`}
        promptFor={(name) => `Choose ${name} as tonight's target?`}
        onConfirm={act}
        renderMeta={(id) => {
          const pickers = pickersOf(id);
          return pickers.length > 0 ? <span className="text-ember">{pickers.join(", ")}</span> : null;
        }}
      />
      <p className="mt-4 text-xs text-ash">You can change your pick until the night ends.</p>
    </Panel>
  );
}

function DoctorNight({ view, room, night }: RoleProps) {
  const act = nightActionFor({ view, room });
  const rules = [
    view.settings.doctorCanSelfProtect ? "You may protect yourself." : "You can't protect yourself.",
    view.settings.doctorCanRepeatProtect ? "" : "You can't protect last night's patient again.",
  ].filter(Boolean);

  return (
    <Panel
      eyebrow="Doctor · Make your rounds"
      title={<span className={ROLE_INFO.doctor.tone}>Who will you protect?</span>}
    >
      <p className="mb-4 text-sm text-ash">{rules.join(" ")}</p>
      <PickTargets
        view={view}
        targetIds={night.validTargetIds}
        confirmedId={night.myTargetId}
        isPending={room.isPending}
        accent={`${ROLE_INFO.doctor.accent} border-moss`}
        promptFor={(name) => `Protect ${name} tonight?`}
        onConfirm={act}
      />
      {night.myTargetId && <p className="mt-4 text-xs text-ash">Protected. You can change your mind until dawn.</p>}
    </Panel>
  );
}

function DetectiveNight({ view, room, night }: RoleProps) {
  const act = nightActionFor({ view, room });
  const tonight = view.investigations.find((i) => i.round === view.round);

  return (
    <div className="space-y-5">
      {tonight ? (
        <InvestigationResult view={view} targetId={tonight.targetId} isMafia={tonight.isMafia} />
      ) : (
        <Panel
          eyebrow="Detective · Open a case"
          title={<span className={ROLE_INFO.detective.tone}>Who will you investigate?</span>}
        >
          <p className="mb-4 text-sm text-ash">One investigation per night. Choose carefully.</p>
          <PickTargets
            view={view}
            targetIds={night.validTargetIds}
            confirmedId={null}
            isPending={room.isPending}
            accent={`${ROLE_INFO.detective.accent} border-steel`}
            promptFor={(name) => `Investigate ${name}? You only get one investigation a night.`}
            onConfirm={act}
          />
        </Panel>
      )}
      <CaseFile view={view} />
    </div>
  );
}

function InvestigationResult({ view, targetId, isMafia }: { view: PlayerView; targetId: string; isMafia: boolean }) {
  const name = view.players.find((p) => p.id === targetId)?.name ?? "?";
  return (
    <article
      className={`animate-rise rounded-3xl border-2 p-6 text-center ${isMafia ? "border-blood bg-blood/15" : "border-steel/60 bg-steel/10"}`}
    >
      <p className="text-[0.65rem] font-semibold uppercase tracking-[0.35em] text-ash">Your findings</p>
      <p className="mt-2 font-display text-3xl text-bone">{name}</p>
      <p className={`mt-1 font-display text-4xl italic ${isMafia ? "text-ember" : "text-steel"}`}>
        {isMafia ? "Mafia" : "Not Mafia"}
      </p>
      <p className="mt-3 text-xs text-ash">Keep it to yourself — or use it wisely tomorrow.</p>
    </article>
  );
}

/** The detective's private history of results. */
export function CaseFile({ view }: { view: PlayerView }) {
  if (view.investigations.length === 0) return null;
  const nameOf = (id: string) => view.players.find((p) => p.id === id)?.name ?? "?";
  return (
    <Panel eyebrow="Case file · only you can see this">
      <ul className="space-y-2 text-sm">
        {view.investigations.map((i) => (
          <li key={`${i.round}-${i.targetId}`} className="flex justify-between">
            <span className="text-parchment">
              Night {i.round}: {nameOf(i.targetId)}
            </span>
            <span className={i.isMafia ? "font-semibold text-ember" : "text-steel"}>
              {i.isMafia ? "Mafia" : "Not Mafia"}
            </span>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

function Sleeping() {
  return (
    <div className="flex flex-col items-center gap-6 py-10 text-center">
      <div aria-hidden className="relative size-40">
        <div className="absolute inset-0 rounded-full bg-steel/20 blur-2xl animate-flicker" />
        <div className="absolute inset-6 overflow-hidden rounded-full bg-[radial-gradient(circle_at_35%_35%,var(--color-bone),var(--color-ash))] shadow-[0_0_60px_rgb(123_156_196/0.45)]">
          <div className="absolute -top-3 left-8 size-full rounded-full bg-ink" />
        </div>
      </div>
      <h2 className="font-display text-4xl italic text-bone">The town sleeps.</h2>
      <p className="max-w-xs text-parchment">Close your eyes. Keep your phone in hand so nobody can tell who is awake.</p>
    </div>
  );
}

function DeadWatcher() {
  return (
    <div className="py-10 text-center">
      <h2 className="font-display text-3xl italic text-ash">You are dead.</h2>
      <p className="mt-3 text-parchment">Watch in silence. No hints for the living.</p>
    </div>
  );
}
