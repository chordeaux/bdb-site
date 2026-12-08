"use client";

import { useActionState, useState } from "react";
import { cn } from "@/lib/utils";
import { BLANK_CHOICE_ID, type CandidateList } from "@/data/candidates";
import type { FormAction } from "@/lib/vote/types";

interface BallotFormProps {
  lists: CandidateList[];
  action: FormAction;
}

function OptionCard({
  id,
  selected,
  onSelect,
  title,
  children,
}: {
  id: string;
  selected: boolean;
  onSelect: (id: string) => void;
  title: string;
  children?: React.ReactNode;
}) {
  return (
    <label
      className={cn(
        "relative flex cursor-pointer flex-col gap-3 rounded-2xl border bg-white p-6 shadow-sm transition-all hover:shadow-md dark:bg-zinc-900",
        "has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-brand-blue/60",
        selected
          ? "border-brand-blue ring-2 ring-brand-blue"
          : "border-zinc-200 dark:border-zinc-800",
      )}
    >
      <div className="flex items-start justify-between gap-4">
        <span className="text-lg font-semibold text-zinc-900 dark:text-zinc-100">{title}</span>
        <input
          type="radio"
          name="ballot"
          className="peer sr-only"
          checked={selected}
          onChange={() => onSelect(id)}
          value={id}
          aria-label={title}
        />
        <span
          aria-hidden
          className={cn(
            "mt-1 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 transition-colors",
            selected ? "border-brand-blue" : "border-zinc-300 dark:border-zinc-600",
          )}
        >
          {selected && <span className="h-2.5 w-2.5 rounded-full bg-brand-blue" />}
        </span>
      </div>
      {children}
    </label>
  );
}

const primaryBtn =
  "inline-flex items-center justify-center rounded-full bg-brand-blue px-6 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-brand-blue/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue/60 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-40 dark:focus-visible:ring-offset-zinc-950";
const secondaryBtn =
  "inline-flex items-center justify-center rounded-full border border-zinc-200 px-6 py-2.5 text-sm font-medium text-zinc-700 transition-colors hover:bg-zinc-50 disabled:opacity-40 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800";

export default function BallotForm({ lists, action }: BallotFormProps) {
  const [selected, setSelected] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [state, formAction, pending] = useActionState(action, null);

  const selectedLabel =
    selected === BLANK_CHOICE_ID ? "Blank vote" : lists.find((l) => l.id === selected)?.name;

  return (
    <form action={formAction} className="space-y-8">
      <input type="hidden" name="choice" value={selected ?? ""} />

      {!confirming ? (
        <>
          <fieldset>
            <legend className="mb-6 text-sm text-zinc-600 dark:text-zinc-400">
              Choose one list. You can only vote once and your vote cannot be changed.
            </legend>
            <div className="grid gap-6 sm:grid-cols-2">
              {lists.map((list) => (
                <OptionCard
                  key={list.id}
                  id={list.id}
                  title={list.name}
                  selected={selected === list.id}
                  onSelect={setSelected}
                >
                  {list.slogan && (
                    <p className="text-sm italic text-zinc-500 dark:text-zinc-400">{list.slogan}</p>
                  )}
                  <ul className="space-y-1.5 border-t border-zinc-100 pt-3 dark:border-zinc-800">
                    {list.members.map((m) => (
                      <li key={`${m.role}-${m.name}`} className="flex justify-between gap-4 text-sm">
                        <span className="text-zinc-800 dark:text-zinc-200">{m.name}</span>
                        <span className="text-zinc-500 dark:text-zinc-400">{m.role}</span>
                      </li>
                    ))}
                  </ul>
                </OptionCard>
              ))}
              <div className="sm:col-span-2">
                <OptionCard
                  id={BLANK_CHOICE_ID}
                  title="Blank vote"
                  selected={selected === BLANK_CHOICE_ID}
                  onSelect={setSelected}
                >
                  <p className="text-sm text-zinc-500 dark:text-zinc-400">
                    Take part in the vote without supporting any list.
                  </p>
                </OptionCard>
              </div>
            </div>
          </fieldset>

          <div className="flex justify-center">
            <button
              type="button"
              className={primaryBtn}
              disabled={!selected}
              onClick={() => setConfirming(true)}
            >
              Review my vote
            </button>
          </div>
        </>
      ) : (
        <div className="mx-auto max-w-md rounded-2xl border border-zinc-200 bg-white p-8 text-center shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
          <p className="mb-2 text-xs font-semibold uppercase tracking-widest text-brand-orange">
            Confirm your vote
          </p>
          <p className="text-lg text-zinc-700 dark:text-zinc-300">
            You are voting for{" "}
            <strong className="font-semibold text-zinc-900 dark:text-zinc-50">{selectedLabel}</strong>.
          </p>
          <p className="mt-2 text-sm text-zinc-500 dark:text-zinc-400">
            This is final — you won&apos;t be able to change it.
          </p>
          <div className="mt-6 flex flex-col-reverse justify-center gap-3 sm:flex-row">
            <button
              type="button"
              className={secondaryBtn}
              disabled={pending}
              onClick={() => setConfirming(false)}
            >
              Go back
            </button>
            <button type="submit" className={primaryBtn} disabled={pending}>
              {pending ? "Recording…" : "Confirm vote"}
            </button>
          </div>
        </div>
      )}

      {state && !state.ok && (
        <p
          role="alert"
          className="mx-auto max-w-md rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-center text-sm text-destructive"
        >
          {state.message}
        </p>
      )}
    </form>
  );
}
