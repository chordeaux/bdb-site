"use server";

import { revalidatePath } from "next/cache";
import { getSchedule, getVotingPhase, isMockAuthEnabled } from "@/lib/vote/config";
import { endSession, getSessionMemberId, startSession } from "@/lib/vote/auth";
import { normalizeMemberId, voterKey } from "@/lib/vote/session";
import { isMember } from "@/lib/vote/membership";
import { getDb } from "@/lib/vote/db";
import { castVote, type CastVoteError } from "@/lib/vote/vote";
import { getChoiceIds } from "@/data/candidates";
import type { ActionState } from "@/lib/vote/types";

const VOTE_ERRORS: Record<CastVoteError, string> = {
  closed: "Voting is not open right now.",
  unauthenticated: "Your session has expired. Please sign in again.",
  not_member: "Only BDB members can vote.",
  invalid_choice: "Please choose one of the options on the ballot.",
  already_voted: "You have already voted.",
  ballot_misconfigured: "This option can't be recorded right now. Please contact the BDB.",
};

function logError(context: string, err: unknown) {
  // Never log the choice or the member — keep the ballot anonymous.
  console.error(`[vote] ${context}:`, err instanceof Error ? err.message : "unknown error");
}

/**
 * PLACEHOLDER sign-in: trusts the email typed in, so it is only available when
 * VOTE_MOCK_AUTH=true. Replace with the real BDB auth flow, which should end
 * with `startSession(memberId)`.
 */
export async function signInAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  if (!isMockAuthEnabled(process.env)) {
    return { ok: false, message: "Member login isn't available yet." };
  }
  if (getVotingPhase(new Date(), getSchedule()) !== "open") {
    return { ok: false, message: "Voting is not open right now." };
  }
  const memberId = normalizeMemberId(formData.get("email"));
  if (!memberId) return { ok: false, message: "Please enter a valid email address." };

  try {
    await startSession(memberId);
  } catch (err) {
    logError("sign-in failed (is VOTE_SESSION_SECRET set?)", err);
    return { ok: false, message: "Sign-in is temporarily unavailable. Please try again later." };
  }
  revalidatePath("/vote");
  return { ok: true };
}

export async function signOutAction(): Promise<void> {
  await endSession();
  revalidatePath("/vote", "layout"); // also /vote/results
}

export async function castVoteAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  try {
    const db = await getDb();
    const result = await castVote({
      db,
      now: new Date(),
      schedule: getSchedule(),
      memberId: await getSessionMemberId(),
      toVoterKey: (id) => voterKey(id, process.env.VOTE_VOTER_PEPPER),
      isMember: (id) => isMember(id, db),
      validChoiceIds: getChoiceIds(),
      choiceId: formData.get("choice"),
    });
    if (!result.ok) {
      if (result.error === "ballot_misconfigured") {
        logError("ballot option missing from DB", new Error("run `npm run vote:db-setup`"));
      }
      return { ok: false, message: VOTE_ERRORS[result.error] };
    }
  } catch (err) {
    logError("failed to record vote", err);
    return { ok: false, message: "Something went wrong and your vote was not recorded. Please try again." };
  }
  revalidatePath("/vote");
  return { ok: true };
}
