"use client";

import { useActionState } from "react";
import { LockKeyhole } from "lucide-react";
import type { FormAction } from "@/lib/vote/types";

interface LoginCardProps {
  action: FormAction;
  /** Placeholder email login is only usable when VOTE_MOCK_AUTH=true. */
  enabled: boolean;
}

export default function LoginCard({ action, enabled }: LoginCardProps) {
  const [state, formAction, pending] = useActionState(action, null);

  return (
    <div className="mx-auto max-w-md rounded-2xl border border-zinc-200 bg-white p-8 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
      <div className="mb-6 flex flex-col items-center gap-3 text-center">
        <div className="flex h-14 w-14 items-center justify-center rounded-full bg-brand-blue/10 text-brand-blue">
          <LockKeyhole className="h-6 w-6" aria-hidden />
        </div>
        <h2 className="text-xl font-semibold text-zinc-900 dark:text-zinc-100">Sign in to vote</h2>
        <p className="text-sm text-zinc-500 dark:text-zinc-400">
          Use your BDB member account. Only members who have paid their membership can vote.
        </p>
      </div>

      {enabled ? (
        <form action={formAction} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="vote-email" className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
              School email
            </label>
            <input
              id="vote-email"
              name="email"
              type="email"
              required
              autoComplete="email"
              placeholder="firstname.lastname@student-cs.fr"
              className="w-full rounded-xl border border-zinc-200 bg-white px-4 py-2.5 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-brand-blue focus:outline-none focus:ring-2 focus:ring-brand-blue/30 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
            />
          </div>
          <button
            type="submit"
            disabled={pending}
            className="inline-flex w-full items-center justify-center rounded-full bg-brand-blue px-6 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-brand-blue/90 disabled:opacity-50"
          >
            {pending ? "Signing in…" : "Sign in"}
          </button>
          {state && !state.ok && (
            <p role="alert" className="text-center text-sm text-destructive">
              {state.message}
            </p>
          )}
        </form>
      ) : (
        <p className="rounded-xl bg-zinc-50 px-4 py-3 text-center text-sm text-zinc-600 dark:bg-zinc-800/50 dark:text-zinc-400">
          Member login is being set up and will be available here soon.
        </p>
      )}
    </div>
  );
}
