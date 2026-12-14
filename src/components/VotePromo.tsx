import { ArrowRight, BarChart3, CalendarClock } from "lucide-react";
import Countdown from "@/components/vote/Countdown";
import FadeIn from "@/components/FadeIn";
import { CandidateLists } from "@/data/candidates";
import { getSchedule, getVotingPhase } from "@/lib/vote/config";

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

/**
 * Home page banner for the bureau election: big countdown to opening, then to closing.
 * Server component (reads VOTE_OPENS_AT / VOTE_CLOSES_AT at request time); renders nothing
 * when the dates aren't set. When a countdown hits zero it refreshes the page, which
 * moves the banner on to the next phase.
 */
export default function VotePromo() {
  const schedule = getSchedule();
  if (!schedule.opensAt || !schedule.closesAt) return null;
  const now = new Date();
  const phase = getVotingPhase(now, schedule);
  const names = CandidateLists.map((l) => l.name);

  return (
    <section className="header-gradient border-t border-zinc-200 dark:border-zinc-800">
      <div className="mx-auto max-w-5xl px-4 py-20 text-center sm:px-6 sm:py-28">
        <FadeIn duration={700}>
          <p className="mb-3 text-xs font-semibold uppercase tracking-widest text-brand-orange">Bureau elections</p>
          <h2
            style={{ fontFamily: "var(--font-melodrama)" }}
            className="text-4xl font-bold tracking-tight text-zinc-900 sm:text-6xl md:text-7xl dark:text-zinc-50"
          >
            {phase === "open" ? "Voting is open!" : phase === "after" ? "Voting has closed" : "Elect your next BDB"}
          </h2>
          {names.length > 0 && (
            <p className="mt-4 text-lg text-zinc-600 dark:text-zinc-400">
              {names.map((name, i) => (
                <span key={name}>
                  {i > 0 && <span className="mx-2 text-zinc-400">vs</span>}
                  <span className="font-semibold text-zinc-900 dark:text-zinc-100">{name}</span>
                </span>
              ))}
            </p>
          )}
        </FadeIn>

        {phase === "after" ? (
          <FadeIn delay={150} duration={700}>
            <p className="mx-auto mt-8 max-w-xl text-zinc-600 dark:text-zinc-400">
              Thank you to everyone who voted. The results are in.
            </p>
            <a
              href="/vote/results"
              className="vote-bubble mt-8 inline-flex items-center gap-2 rounded-full px-7 py-3 text-base font-semibold text-zinc-900 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md dark:text-zinc-50"
            >
              See the results
              <BarChart3 className="h-4 w-4" aria-hidden />
            </a>
          </FadeIn>
        ) : (
          <>
            <FadeIn delay={150} duration={700}>
              <div className="mx-auto mt-12 max-w-4xl">
                <Countdown
                  size="lg"
                  target={(phase === "open" ? schedule.closesAt : schedule.opensAt).toISOString()}
                  initialNow={now.getTime()}
                  label={phase === "open" ? "Voting closes in" : "Voting opens in"}
                />
              </div>
            </FadeIn>
            <FadeIn delay={300} duration={700}>
              <p className="mt-8 text-sm text-zinc-600 dark:text-zinc-400">
                <CalendarClock className="mr-1.5 inline h-4 w-4 align-[-3px]" aria-hidden />
                {formatParis(schedule.opensAt)} → {formatParis(schedule.closesAt)} (Paris time)
              </p>
              <p className="mx-auto mt-2 max-w-xl text-sm text-zinc-500 dark:text-zinc-400">
                Every cotisant gets one anonymous vote. Sign in with your ViaRezo account.
              </p>
              <a
                href="/vote"
                className="vote-bubble mt-8 inline-flex items-center gap-2 rounded-full px-7 py-3 text-base font-semibold text-zinc-900 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md dark:text-zinc-50"
              >
                {phase === "open" ? "Vote now" : "Go to the vote"}
                <ArrowRight className="h-4 w-4" aria-hidden />
              </a>
            </FadeIn>
          </>
        )}
      </div>
    </section>
  );
}
