"use server";

import { revalidatePath } from "next/cache";
import { getEmailCodeSettings, getSchedule, getVotingPhase, isMockAuthEnabled } from "@/lib/vote/config";
import { checkCode, issueCode, normalizeCode, type CheckResult } from "@/lib/vote/email-code";
import { sendLoginCode } from "@/lib/vote/mailer";
import { endSession, getSessionMemberId, startSession } from "@/lib/vote/auth";
import { normalizeMemberId, voterKey } from "@/lib/vote/session";
import { isMember } from "@/lib/vote/membership";
import { getDb } from "@/lib/vote/db";
import { castVote, type CastVoteError } from "@/lib/vote/vote";
import { getChoiceIds } from "@/data/candidates";
import type { ActionState, EmailCodeState } from "@/lib/vote/types";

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

const CONTACT_HINT = "If it doesn't arrive, check your spam folder, or contact the BDB.";

/**
 * Email-code login, for members without a ViaRezo account. One action for both steps (`intent`):
 *   send   — email → a 6-digit code, only if that email is exactly on the member list
 *            (same answer either way, so the form doesn't reveal who is a member);
 *   verify — email + code → session with that listed email, so the voter key is the same as via ViaRezo;
 *   restart — back to the email step.
 */
export async function emailCodeAction(prev: EmailCodeState, formData: FormData): Promise<EmailCodeState> {
  const intent = formData.get("intent");
  if (intent === "restart") return { step: "email" };

  const settings = getEmailCodeSettings(process.env);
  if (!settings) return { step: "email", error: "Email login isn't available yet." };
  if (getVotingPhase(new Date(), getSchedule()) !== "open") {
    return { step: "email", error: "Voting is not open right now." };
  }

  const email = normalizeMemberId(formData.get("email"));
  if (!email) return { step: "email", error: "Please enter a valid email address." };
  const secret = process.env.VOTE_SESSION_SECRET;

  if (intent === "send") {
    const sent: EmailCodeState = {
      step: "code",
      email,
      notice: `If ${email} is on the BDB member list, we've sent it a 6-digit code. ${CONTACT_HINT}`,
    };
    try {
      const db = await getDb();
      // Exact email only: never the name fallback, or anyone could request someone else's ballot.
      if (!(await isMember(email, db))) return sent;
      const issued = await issueCode(db, email, secret, new Date());
      if (!issued.ok) {
        return issued.reason === "cooldown"
          ? { ...sent, notice: "A code was sent less than a minute ago. Please check your inbox, or wait a moment." }
          : { step: "email", error: "Too many codes were requested for this email today. Please contact the BDB." };
      }
      await sendLoginCode(settings, email, issued.code);
    } catch (err) {
      logError("could not send login code", err);
      return { step: "email", error: "We couldn't send the code. Please try again in a few minutes." };
    }
    return sent;
  }

  if (intent === "verify") {
    const code = normalizeCode(formData.get("code"));
    if (!code) return { step: "code", email, error: "Enter the 6-digit code from the email." };
    let result: CheckResult;
    try {
      result = await checkCode(await getDb(), email, code, secret, new Date());
      if (result === "ok") await startSession(email);
    } catch (err) {
      logError("could not check login code", err);
      return { step: "code", email, error: "Sign-in is temporarily unavailable. Please try again later." };
    }
    if (result === "invalid") return { step: "code", email, error: "That code isn't right. Please try again." };
    if (result === "expired") {
      return {
        step: "code",
        email,
        error: "This code has expired or was tried too many times. Request a new one below.",
      };
    }
    revalidatePath("/vote");
    return { step: "done" };
  }

  return prev ?? { step: "email" };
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
