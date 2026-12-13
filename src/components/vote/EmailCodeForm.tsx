"use client";

import { useActionState } from "react";
import type { EmailCodeAction } from "@/lib/vote/types";

const INPUT =
  "w-full rounded-xl border border-zinc-200 bg-white px-4 py-2.5 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-brand-blue focus:outline-none focus:ring-2 focus:ring-brand-blue/30 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100";
const PRIMARY =
  "inline-flex w-full items-center justify-center rounded-full bg-brand-blue px-6 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-brand-blue/90 disabled:opacity-50";
const LINK = "text-brand-blue hover:underline disabled:opacity-50";

/** Two-step login: school email → 6-digit code sent to it (see `emailCodeAction`). */
export default function EmailCodeForm({ action }: { action: EmailCodeAction }) {
  const [state, formAction, pending] = useActionState(action, null);

  if (state?.step === "done") {
    return <p className="text-center text-sm text-zinc-600 dark:text-zinc-400">Signed in, loading the ballot…</p>;
  }

  if (state?.step === "code") {
    return (
      <form action={formAction} className="space-y-4">
        <input type="hidden" name="email" value={state.email} />
        {state.notice && (
          <p role="status" className="text-center text-sm text-zinc-600 dark:text-zinc-400">
            {state.notice}
          </p>
        )}
        <div className="space-y-1.5">
          <label htmlFor="vote-code" className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
            6-digit code
          </label>
          <input
            id="vote-code"
            name="code"
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9 \-]{6,9}"
            maxLength={9}
            required
            autoFocus
            placeholder="123456"
            className={`${INPUT} text-center text-lg tracking-[0.4em]`}
          />
        </div>
        <button type="submit" name="intent" value="verify" disabled={pending} className={PRIMARY}>
          {pending ? "Checking…" : "Sign in"}
        </button>
        {state.error && (
          <p role="alert" className="text-center text-sm text-destructive">
            {state.error}
          </p>
        )}
        <div className="flex justify-center gap-4 text-xs">
          {/* formNoValidate: these don't need a code typed in. */}
          <button type="submit" name="intent" value="send" formNoValidate disabled={pending} className={LINK}>
            Send a new code
          </button>
          <button type="submit" name="intent" value="restart" formNoValidate disabled={pending} className={LINK}>
            Use a different email
          </button>
        </div>
      </form>
    );
  }

  return (
    <form action={formAction} className="space-y-4">
      <div className="space-y-1.5">
        <label htmlFor="vote-code-email" className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
          School email
        </label>
        <input
          id="vote-code-email"
          name="email"
          type="email"
          required
          autoComplete="email"
          placeholder="firstname.lastname@student-cs.fr"
          className={INPUT}
        />
      </div>
      <button type="submit" name="intent" value="send" disabled={pending} className={PRIMARY}>
        {pending ? "Sending…" : "Email me a code"}
      </button>
      {state?.step === "email" && state.error && (
        <p role="alert" className="text-center text-sm text-destructive">
          {state.error}
        </p>
      )}
    </form>
  );
}
