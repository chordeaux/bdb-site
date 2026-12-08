import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

const tones = {
  blue: "bg-brand-blue/10 text-brand-blue",
  orange: "bg-brand-orange/10 text-brand-orange",
  gold: "bg-brand-gold/15 text-brand-gold",
  zinc: "bg-zinc-100 text-zinc-500 dark:bg-zinc-800 dark:text-zinc-400",
} as const;

interface StatusCardProps {
  icon: LucideIcon;
  tone?: keyof typeof tones;
  title: string;
  children?: React.ReactNode;
}

export default function StatusCard({ icon: Icon, tone = "blue", title, children }: StatusCardProps) {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center gap-4 rounded-2xl border border-zinc-200 bg-white p-8 text-center shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
      <div className={cn("flex h-14 w-14 items-center justify-center rounded-full", tones[tone])}>
        <Icon className="h-6 w-6" aria-hidden />
      </div>
      <h2 className="text-xl font-semibold text-zinc-900 dark:text-zinc-100">{title}</h2>
      {children && <div className="space-y-3 text-sm text-zinc-500 dark:text-zinc-400">{children}</div>}
    </div>
  );
}
