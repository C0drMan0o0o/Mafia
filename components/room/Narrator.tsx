import type { ReactNode } from "react";
import type { NightReport, PlayerView } from "@/lib/game/types";
import { ROLE_INFO } from "@/lib/client/roles";
import { Panel } from "@/components/ui/Panel";

/**
 * The narrator's sheet: every player's role. Folded away until tapped, so
 * nobody glancing at the narrator's phone can read it.
 */
export function NarratorRoles({ view }: { view: PlayerView }) {
  if (!view.me.isNarrator) return null;
  return (
    <details className="group rounded-2xl border border-brass/30 bg-coal/60 p-4">
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between rounded-lg text-sm text-parchment focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brass [&::-webkit-details-marker]:hidden">
        <span>
          <span aria-hidden className="mr-2 text-brass">
            ✦
          </span>
          Every player&apos;s role
        </span>
        <span aria-hidden className="text-ash transition-transform group-open:rotate-90">
          ›
        </span>
      </summary>
      <ul aria-label="Roles at the table" className="mt-3 divide-y divide-bone/5">
        {view.players.map((p) => {
          const role = view.knownRoles[p.id];
          const info = role ? ROLE_INFO[role] : null;
          return (
            <li key={p.id} className="flex items-center justify-between py-2.5">
              <span className={p.alive ? "text-bone" : "text-ash line-through decoration-blood/70"}>
                {p.name}
                {!p.alive && <span className="sr-only"> (dead)</span>}
              </span>
              {info && <span className={`font-display text-lg italic ${info.tone}`}>{info.label}</span>}
            </li>
          );
        })}
      </ul>
    </details>
  );
}

/** What the narrator is doing this phase, in place of a player's card, night action or ballot. */
export function NarratorNote({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Panel eyebrow="You're narrating" title={title}>
      <p className="text-parchment">{children}</p>
    </Panel>
  );
}

type ReportProps = { view: PlayerView; report: NightReport };

/** One night for the narrator: every mafia pick, protection and investigation, and how it ended. */
export function NightReportCard({ view, report }: ReportProps) {
  const nameOf = (id: string) => view.players.find((p) => p.id === id)?.name ?? "?";
  const isLive = report.outcome === null;
  const none = isLive ? "No pick yet" : "No pick";
  return (
    <section aria-label={`Night ${report.round} log`} className="rounded-2xl border border-bone/10 bg-coal/60 p-4">
      <h3 className="mb-3 flex items-baseline justify-between text-[0.7rem] font-semibold uppercase tracking-[0.25em] text-ash">
        <span>Night {report.round}</span>
        {isLive && <span className="text-brass">Live</span>}
      </h3>
      <dl className="space-y-2 text-sm">
        <ReportRow
          label={ROLE_INFO.mafia.label}
          tone={ROLE_INFO.mafia.tone}
          empty={none}
          lines={Object.entries(report.mafiaVotes).map(([mafiaId, targetId]) => `${nameOf(mafiaId)} → ${nameOf(targetId)}`)}
        />
        <ReportRow
          label={ROLE_INFO.doctor.label}
          tone={ROLE_INFO.doctor.tone}
          empty={none}
          lines={Object.entries(report.protections).map(([doctorId, targetId]) => `${nameOf(doctorId)} protects ${nameOf(targetId)}`)}
        />
        <ReportRow
          label={ROLE_INFO.detective.label}
          tone={ROLE_INFO.detective.tone}
          empty={none}
          lines={report.investigations.map(
            (i) => `${nameOf(i.detectiveId)} checks ${nameOf(i.targetId)}: ${i.isMafia ? "Mafia" : "not Mafia"}`,
          )}
        />
        {report.outcome && (
          <ReportRow label="Result" tone="text-bone" empty="" lines={[outcomeText(report.outcome, nameOf)]} />
        )}
      </dl>
    </section>
  );
}

function outcomeText(outcome: NonNullable<NightReport["outcome"]>, nameOf: (id: string) => string): string {
  if (outcome.killedId) return `${nameOf(outcome.killedId)} was killed`;
  if (outcome.savedId) return `${nameOf(outcome.savedId)} was saved`;
  return "Nobody died";
}

type RowProps = { label: string; tone: string; lines: string[]; empty: string };

function ReportRow({ label, tone, lines, empty }: RowProps) {
  return (
    <div className="flex gap-3">
      <dt className={`w-20 shrink-0 font-semibold ${tone}`}>{label}</dt>
      <dd className="space-y-0.5 text-parchment">
        {lines.length > 0 ? lines.map((line) => <p key={line}>{line}</p>) : <p className="text-ash">{empty}</p>}
      </dd>
    </div>
  );
}

/** Every finished night, newest first, folded away like the role sheet. */
export function NarratorNightLog({ view }: { view: PlayerView }) {
  const finished = view.nightReports.filter((r) => r.outcome !== null);
  if (!view.me.isNarrator || finished.length === 0) return null;
  return (
    <details className="group rounded-2xl border border-brass/30 bg-coal/60 p-4">
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between rounded-lg text-sm text-parchment focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brass [&::-webkit-details-marker]:hidden">
        <span>
          <span aria-hidden className="mr-2 text-brass">
            ☾
          </span>
          Night log
        </span>
        <span aria-hidden className="text-ash transition-transform group-open:rotate-90">
          ›
        </span>
      </summary>
      <div className="mt-3 space-y-3">
        {[...finished].reverse().map((report) => (
          <NightReportCard key={report.round} view={view} report={report} />
        ))}
      </div>
    </details>
  );
}
