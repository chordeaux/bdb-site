"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

export function splitRemaining(ms: number) {
  const total = Math.max(0, Math.floor(ms / 1000));
  return {
    days: Math.floor(total / 86400),
    hours: Math.floor((total % 86400) / 3600),
    minutes: Math.floor((total % 3600) / 60),
    seconds: total % 60,
  };
}

interface CountdownProps {
  /** ISO date to count down to. */
  target: string;
  /** Server clock at render time — keeps SSR and first client render identical. */
  initialNow: number;
  label: string;
}

const UNITS = [
  ["days", "Days"],
  ["hours", "Hours"],
  ["minutes", "Minutes"],
  ["seconds", "Seconds"],
] as const;

export default function Countdown({ target, initialNow, label }: CountdownProps) {
  const router = useRouter();
  const targetMs = new Date(target).getTime();
  const [now, setNow] = useState(initialNow);
  const remaining = targetMs - now;
  const done = remaining <= 0;

  useEffect(() => {
    if (done) return;
    // Tick on the *server's* clock: device clocks are often off by seconds or minutes.
    const offset = initialNow - Date.now();
    const id = setInterval(() => setNow(Date.now() + offset), 1000);
    return () => clearInterval(id);
  }, [done, initialNow]);

  useEffect(() => {
    // The server decides what to show; once the deadline passes, ask it again
    // (and keep asking briefly, in case it hasn't flipped yet).
    if (!done) return;
    router.refresh();
    const id = setInterval(() => router.refresh(), 3000);
    return () => clearInterval(id);
  }, [done, router]);

  const parts = splitRemaining(remaining);

  return (
    <div className="text-center">
      <p className="mb-4 text-xs font-semibold uppercase tracking-widest text-zinc-500 dark:text-zinc-400">
        {label}
      </p>
      <div className="grid grid-cols-4 gap-2 sm:gap-4" role="timer" aria-live="off">
        {UNITS.map(([key, unitLabel]) => (
          <div
            key={key}
            className="rounded-2xl border border-zinc-200 bg-white px-2 py-4 shadow-sm sm:px-4 sm:py-6 dark:border-zinc-800 dark:bg-zinc-900"
          >
            <span
              data-testid={`countdown-${key}`}
              className="block text-3xl font-bold tabular-nums tracking-tight text-zinc-900 sm:text-5xl dark:text-zinc-50"
            >
              {String(parts[key]).padStart(2, "0")}
            </span>
            <span className="mt-1 block text-[10px] font-medium uppercase tracking-wider text-zinc-500 sm:text-xs dark:text-zinc-400">
              {unitLabel}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
