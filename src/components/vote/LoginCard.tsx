"use client";

import { useActionState } from "react";
import { LockKeyhole } from "lucide-react";
import type { EmailCodeAction, FormAction } from "@/lib/vote/types";
import EmailCodeForm from "./EmailCodeForm";

interface LoginCardProps {
  action: FormAction;
  /** Placeholder email login is only usable when VOTE_MOCK_AUTH=true. */
  enabled: boolean;
  /** School (ViaRezo OIDC) login is configured: show the "Sign in with ViaRezo" button. */
  oidcEnabled?: boolean;
  /** Email-code login is configured: show the "email me a code" form (for members without ViaRezo). */
  emailCodeAction?: EmailCodeAction | null;
  /** Message from a school login that didn't complete (`/vote?login=…`). */
  error?: string | null;
}

export default function LoginCard({
  action,
  enabled,
  oidcEnabled = false,
  emailCodeAction = null,
  error = null,
}: LoginCardProps) {
  const [state, formAction, pending] = useActionState(action, null);

  return (
    <div className="mx-auto max-w-md rounded-2xl border border-zinc-200 bg-white p-8 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
      <div className="mb-6 flex flex-col items-center gap-3 text-center">
        <div className="flex h-14 w-14 items-center justify-center rounded-full bg-brand-blue/10 text-brand-blue">
          <LockKeyhole className="h-6 w-6" aria-hidden />
        </div>
        <h2 className="text-xl font-semibold text-zinc-900 dark:text-zinc-100">Sign in to vote</h2>
        <p className="text-sm text-zinc-500 dark:text-zinc-400">
          Use your school account. Only BDB members who have paid their membership (cotisants) can vote.
        </p>
      </div>

      {error && (
        <p role="alert" className="mb-4 text-center text-sm text-destructive">
          {error}
        </p>
      )}

      {oidcEnabled && (
        <div className="space-y-3">
          {/* Plain <a>: /vote/login is a route handler that redirects off-site, not a page to prefetch. */}
          <a
            href="/vote/login"
            className="inline-flex w-full items-center justify-center rounded-full bg-brand-blue px-6 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-brand-blue/90"
          >
            Sign in with ViaRezo
          </a>
          <p className="text-center text-xs text-zinc-500 dark:text-zinc-400">
            You&apos;ll be sent to the school login page, then brought back here.
          </p>
        </div>
      )}

      {oidcEnabled && emailCodeAction && (
        <p className="my-6 text-center text-xs font-semibold uppercase tracking-widest text-zinc-400">
          No ViaRezo account?
        </p>
      )}

      {emailCodeAction && <EmailCodeForm action={emailCodeAction} />}

      {(oidcEnabled || emailCodeAction) && enabled && (
        <p className="my-6 text-center text-xs font-semibold uppercase tracking-widest text-zinc-400">or (test mode)</p>
      )}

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
      ) : oidcEnabled || emailCodeAction ? null : (
        <p className="rounded-xl bg-zinc-50 px-4 py-3 text-center text-sm text-zinc-600 dark:bg-zinc-800/50 dark:text-zinc-400">
          Member login is being set up and will be available here soon.
        </p>
      )}
    </div>
  );
}
