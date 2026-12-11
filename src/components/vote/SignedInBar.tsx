import { signOutAction } from "@/app/vote/actions";

/** "Signed in as … · Sign out" line shown above the vote and results screens. */
export default function SignedInBar({ memberId }: { memberId: string }) {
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
