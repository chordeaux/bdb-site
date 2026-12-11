import type { Metadata } from "next";
import { Lock, ShieldAlert, TriangleAlert, Trophy } from "lucide-react";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import StatusCard from "@/components/vote/StatusCard";
import SignedInBar from "@/components/vote/SignedInBar";
import { getOidcSettings, getSchedule, getVotingPhase } from "@/lib/vote/config";
import { getSessionMemberId } from "@/lib/vote/auth";
import { getDb } from "@/lib/vote/db";
import { loginErrorMessage } from "@/lib/vote/login-state";
import { getResults, getTurnout, isResultsAdmin, type Results, type Turnout } from "@/lib/vote/results";
import { BLANK_CHOICE_ID, getChoiceLabel } from "@/data/candidates";
import { cn } from "@/lib/utils";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Results · BDB",
  robots: { index: false },
};

function formatParis(date: Date): string {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Paris",
    weekday: "long",
    day: "numeric",
    month: "long",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

const pct = (n: number) => `${n.toFixed(1)}%`;

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-zinc-200 bg-white p-5 text-center dark:border-zinc-800 dark:bg-zinc-900">
      <div className="text-3xl font-bold tabular-nums text-zinc-900 dark:text-zinc-50">{value}</div>
      <div className="mt-1 text-xs font-semibold uppercase tracking-widest text-zinc-500">{label}</div>
    </div>
  );
}

function TurnoutStats({ t }: { t: Turnout }) {
  return (
    <div className="mb-10 grid grid-cols-3 gap-4">
      <Stat label="Members" value={String(t.members)} />
      <Stat label="Voted" value={String(t.voters)} />
      <Stat label="Turnout" value={pct(t.percent)} />
    </div>
  );
}

function ResultsTable({ results }: { results: Results }) {
  const lists = results.rows.filter((r) => r.choiceId !== BLANK_CHOICE_ID);
  const top = lists[0];
  const tie = lists.filter((r) => r.votes === top?.votes).length > 1;
  return (
    <div className="space-y-4">
      {!results.consistent && (
        <StatusCard icon={TriangleAlert} tone="orange" title="Counts don't match">
          <p>
            {results.ballots} ballots counted for {results.voters} voters. This should never happen — check the
            database before announcing anything.
          </p>
        </StatusCard>
      )}
      {top && top.votes > 0 && (
        <p className="flex items-center justify-center gap-2 text-center text-lg font-semibold text-zinc-900 dark:text-zinc-100">
          <Trophy className="h-5 w-5 text-brand-gold" aria-hidden />
          {tie ? "Tie for first place" : `${top.label} wins`}
        </p>
      )}
      <ul className="space-y-3">
        {results.rows.map((r) => (
          <li
            key={r.choiceId}
            className="rounded-2xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900"
          >
            <div className="mb-2 flex items-baseline justify-between gap-4">
              <span className="font-semibold text-zinc-900 dark:text-zinc-100">{r.label}</span>
              <span className="tabular-nums text-zinc-600 dark:text-zinc-400">
                <span className="font-semibold text-zinc-900 dark:text-zinc-100">{r.votes}</span> · {pct(r.percent)}
              </span>
            </div>
            <div className="h-2.5 overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800">
              <div
                className={cn("h-full rounded-full", r.choiceId === BLANK_CHOICE_ID ? "bg-zinc-400" : "bg-brand-blue")}
                style={{ width: `${r.percent}%` }}
              />
            </div>
          </li>
        ))}
      </ul>
      <p className="text-center text-sm text-zinc-500">{results.ballots} ballots cast (blank votes included).</p>
    </div>
  );
}

async function ResultsContent({ loginError }: { loginError: string | null }) {
  const memberId = await getSessionMemberId();

  if (!memberId) {
    const oidc = getOidcSettings(process.env) !== null;
    return (
      <StatusCard icon={Lock} tone="zinc" title="Sign in to see the results">
        {loginError && (
          <p role="alert" className="text-destructive">
            {loginError}
          </p>
        )}
        <p>This page is only for the election organisers.</p>
        {oidc ? (
          <a
            href="/vote/login?next=results"
            className="inline-flex items-center justify-center rounded-full bg-brand-blue px-6 py-2.5 text-sm font-semibold text-white hover:bg-brand-blue/90"
          >
            Sign in with ViaRezo
          </a>
        ) : (
          <p>School login isn&apos;t configured yet.</p>
        )}
      </StatusCard>
    );
  }

  if (!isResultsAdmin(memberId, process.env)) {
    return (
      <>
        <SignedInBar memberId={memberId} />
        <StatusCard icon={ShieldAlert} tone="orange" title="Not authorised">
          <p>Only the election organisers can see this page.</p>
        </StatusCard>
      </>
    );
  }

  const schedule = getSchedule();
  const phase = getVotingPhase(new Date(), schedule);
  // Load data inside try/catch, render outside it (JSX errors wouldn't be caught here anyway).
  let data: { sealed: true; turnout: Turnout } | { sealed: false; results: Results } | null = null;
  try {
    const db = await getDb();
    data =
      phase !== "after"
        ? { sealed: true, turnout: await getTurnout(db) }
        : { sealed: false, results: await getResults(db, getChoiceLabel) };
  } catch (err) {
    console.error("[vote] results unavailable:", err instanceof Error ? err.message : "unknown error");
  }
  if (!data) {
    return (
      <StatusCard icon={TriangleAlert} tone="orange" title="Results are temporarily unavailable">
        <p>The database couldn&apos;t be reached. Try again in a minute.</p>
      </StatusCard>
    );
  }
  if (data.sealed) {
    return (
      <>
        <SignedInBar memberId={memberId} />
        <TurnoutStats t={data.turnout} />
        <StatusCard icon={Lock} tone="zinc" title="Results are sealed until voting closes">
          <p>
            {schedule.closesAt
              ? `They will appear here on ${formatParis(schedule.closesAt)} (Paris time).`
              : "The voting dates aren't set yet."}
          </p>
          <p>Showing live results could reveal how individual people voted.</p>
        </StatusCard>
      </>
    );
  }
  return (
    <>
      <SignedInBar memberId={memberId} />
      <TurnoutStats t={data.results} />
      <ResultsTable results={data.results} />
    </>
  );
}

export default async function ResultsPage({ searchParams }: { searchParams: Promise<{ login?: string | string[] }> }) {
  const loginError = loginErrorMessage((await searchParams).login);
  return (
    <div className="min-h-screen bg-white dark:bg-zinc-950">
      <Navbar />
      <div className="header-gradient">
        <div className="mx-auto max-w-4xl px-6 py-16">
          <p className="mb-2 text-xs font-semibold uppercase tracking-widest text-brand-orange">Bureau elections</p>
          <h1 className="text-4xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50">Results</h1>
        </div>
      </div>
      <section className="mx-auto max-w-2xl px-6 py-16">
        <ResultsContent loginError={loginError} />
      </section>
      <Footer />
    </div>
  );
}
