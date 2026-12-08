import type { Metadata } from "next";
import { CalendarClock, CircleCheck, CircleSlash, FlaskConical, TriangleAlert, UserX } from "lucide-react";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import FadeIn from "@/components/FadeIn";
import Countdown from "@/components/vote/Countdown";
import BallotForm from "@/components/vote/BallotForm";
import LoginCard from "@/components/vote/LoginCard";
import StatusCard from "@/components/vote/StatusCard";
import { getSchedule, getVotingPhase, isMockAuthEnabled } from "@/lib/vote/config";
import { getSessionMemberId } from "@/lib/vote/auth";
import { isMember } from "@/lib/vote/membership";
import { getDb } from "@/lib/vote/db";
import { hasVoted } from "@/lib/vote/vote";
import { voterKey } from "@/lib/vote/session";
import { CandidateLists } from "@/data/candidates";
import { castVoteAction, signInAction, signOutAction } from "./actions";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Vote · BDB",
  description: "Elect the next BDB bureau.",
  robots: { index: false },
};

const MEMBER_PORTAL = "https://my.bdbcs.fr/login/";

function formatParis(date: Date): string {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Paris",
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

function SignedInBar({ memberId }: { memberId: string }) {
  return (
    <div className="mb-10 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-sm text-zinc-500 dark:text-zinc-400">
      <span>
        Signed in as <span className="font-medium text-zinc-800 dark:text-zinc-200">{memberId}</span>
      </span>
      <span aria-hidden>·</span>
      <form action={signOutAction}>
        <button type="submit" className="text-brand-blue hover:underline">
          Sign out
        </button>
      </form>
    </div>
  );
}

async function VoteContent({ now }: { now: Date }) {
  const schedule = getSchedule();
  const phase = getVotingPhase(now, schedule);

  if (phase === "before") {
    if (!schedule.opensAt) {
      return (
        <StatusCard icon={CalendarClock} tone="zinc" title="Voting hasn't opened yet">
          <p>The election dates will be announced soon.</p>
        </StatusCard>
      );
    }
    return (
      <div className="space-y-10">
        <Countdown target={schedule.opensAt.toISOString()} initialNow={now.getTime()} label="Voting opens in" />
        <p className="text-center text-sm text-zinc-500 dark:text-zinc-400">
          Voting opens on <span className="font-medium text-zinc-800 dark:text-zinc-200">{formatParis(schedule.opensAt)}</span>{" "}
          (Paris time).
        </p>
      </div>
    );
  }

  if (phase === "after") {
    return (
      <StatusCard icon={CircleSlash} tone="zinc" title="Voting has closed">
        <p>Thank you to everyone who took part. Results will be announced by the BDB.</p>
      </StatusCard>
    );
  }

  const memberId = await getSessionMemberId();
  if (!memberId) {
    return <LoginCard action={signInAction} enabled={isMockAuthEnabled(process.env)} />;
  }

  if (!(await isMember(memberId))) {
    return (
      <>
        <SignedInBar memberId={memberId} />
        <StatusCard icon={UserX} tone="orange" title="Membership required">
          <p>Only BDB members who have paid their membership can vote for the bureau.</p>
          <p>
            Think this is a mistake? Check your membership on the{" "}
            <a href={MEMBER_PORTAL} target="_blank" rel="noopener noreferrer" className="text-brand-blue hover:underline">
              Member Portal
            </a>{" "}
            or <a href="/contact" className="text-brand-blue hover:underline">contact the BDB</a>.
          </p>
        </StatusCard>
      </>
    );
  }

  let voted: boolean;
  try {
    voted = await hasVoted(await getDb(), voterKey(memberId, process.env.VOTE_VOTER_PEPPER));
  } catch (err) {
    console.error("[vote] database unavailable:", err instanceof Error ? err.message : "unknown error");
    return (
      <StatusCard icon={TriangleAlert} tone="orange" title="Voting is temporarily unavailable">
        <p>Please try again in a few minutes.</p>
      </StatusCard>
    );
  }

  if (voted) {
    return (
      <>
        <SignedInBar memberId={memberId} />
        <StatusCard icon={CircleCheck} tone="blue" title="Your vote has been recorded">
          <p>Thank you for voting! Each member can only vote once, and ballots are anonymous.</p>
        </StatusCard>
      </>
    );
  }

  return (
    <>
      <SignedInBar memberId={memberId} />
      <div className="mb-14">
        {schedule.closesAt && (
          <Countdown target={schedule.closesAt.toISOString()} initialNow={now.getTime()} label="Voting closes in" />
        )}
      </div>
      <BallotForm lists={CandidateLists} action={castVoteAction} />
    </>
  );
}

export default async function VotePage() {
  const now = new Date();

  return (
    <div className="min-h-screen bg-white dark:bg-zinc-950">
      <Navbar />

      {isMockAuthEnabled(process.env) && (
        <div
          role="status"
          className="flex items-center justify-center gap-2 bg-brand-gold/15 px-6 py-2 text-xs font-semibold uppercase tracking-widest text-zinc-800 dark:text-brand-gold"
        >
          <FlaskConical className="h-4 w-4" aria-hidden />
          Test mode — placeholder login, not a real election
        </div>
      )}

      <div className="header-gradient">
        <div className="mx-auto max-w-4xl px-6 py-16">
          <p className="mb-2 text-xs font-semibold uppercase tracking-widest text-brand-orange">
            Bureau elections
          </p>
          <h1 className="text-4xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50">Vote</h1>
          <p className="mt-4 max-w-2xl text-zinc-600 dark:text-zinc-400">
            Elect the team that will run the Bureau des Bachelors next year. Every member gets one anonymous vote.
          </p>
        </div>
      </div>

      <section className="mx-auto max-w-4xl px-6 py-16">
        <FadeIn duration={600}>
          <VoteContent now={now} />
        </FadeIn>
      </section>

      <Footer />
    </div>
  );
}
