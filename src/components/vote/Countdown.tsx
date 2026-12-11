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
  /** "lg" = big gradient digits for the home page promo. */
  size?: "md" | "lg";
}

const UNITS = [
  ["days", "Days"],
  ["hours", "Hours"],
  ["minutes", "Minutes"],
  ["seconds", "Seconds"],
] as const;

export default function Countdown({ target, initialNow, label, size = "md" }: CountdownProps) {
  const lg = size === "lg";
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
      <p
        className={
          lg
            ? "mb-6 text-sm font-semibold uppercase tracking-widest text-zinc-600 dark:text-zinc-300"
            : "mb-4 text-xs font-semibold uppercase tracking-widest text-zinc-500 dark:text-zinc-400"
        }
      >
        {label}
      </p>
      <div className={lg ? "grid grid-cols-4 gap-2 sm:gap-6" : "grid grid-cols-4 gap-2 sm:gap-4"} role="timer" aria-live="off">
        {UNITS.map(([key, unitLabel]) => (
          <div
            key={key}
            className={
              lg
                ? "rounded-3xl border border-white/60 bg-white/60 px-1 py-5 shadow-sm backdrop-blur sm:px-4 sm:py-8 dark:border-zinc-700/60 dark:bg-zinc-900/60"
                : "rounded-2xl border border-zinc-200 bg-white px-2 py-4 shadow-sm sm:px-4 sm:py-6 dark:border-zinc-800 dark:bg-zinc-900"
            }
          >
            <span
              data-testid={`countdown-${key}`}
              className={
                lg
                  ? "block bg-linear-to-r from-brand-blue to-brand-orange bg-clip-text text-4xl font-bold tabular-nums tracking-tight text-transparent sm:text-7xl md:text-8xl"
                  : "block text-3xl font-bold tabular-nums tracking-tight text-zinc-900 sm:text-5xl dark:text-zinc-50"
              }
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
