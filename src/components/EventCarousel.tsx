"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { EventImage } from "@/data/events";

const ARROW_CLASS =
  "absolute top-1/2 -translate-y-1/2 rounded-full bg-white/90 p-2 text-zinc-900 shadow transition hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-blue disabled:pointer-events-none disabled:opacity-0 dark:bg-zinc-900/90 dark:text-zinc-50 dark:hover:bg-zinc-900";

export default function EventCarousel({ images, title }: { images: EventImage[]; title: string }) {
  const [active, setActive] = useState(0);
  const trackRef = useRef<HTMLDivElement>(null);
  const settleTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => () => clearTimeout(settleTimer.current), []);

  if (images.length === 0) return null;

  const last = images.length - 1;
  const multiple = images.length > 1;

  function goTo(index: number) {
    const next = Math.min(Math.max(index, 0), last);
    setActive(next);
    const track = trackRef.current;
    // Smoothness comes from the `motion-safe:scroll-smooth` class, so reduced-motion users get an instant jump.
    track?.scrollTo?.({ left: next * track.clientWidth });
  }

  // Swiping scrolls the track natively; once it settles, sync the dots to wherever it landed.
  function handleScroll() {
    clearTimeout(settleTimer.current);
    settleTimer.current = setTimeout(() => {
      const track = trackRef.current;
      if (!track || track.clientWidth === 0) return;
      setActive(Math.min(Math.max(Math.round(track.scrollLeft / track.clientWidth), 0), last));
    }, 100);
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    if (!multiple) return;
    if (e.key === "ArrowRight") {
      e.preventDefault();
      goTo(active + 1);
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      goTo(active - 1);
    }
  }

  return (
    <section
      role="region"
      aria-roledescription="carousel"
      aria-label={`${title} photos`}
      tabIndex={multiple ? 0 : undefined}
      onKeyDown={handleKeyDown}
      className="rounded-xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand-blue"
    >
      <div className="relative">
        <div
          ref={trackRef}
          onScroll={handleScroll}
          className="flex snap-x snap-mandatory overflow-x-auto overscroll-x-contain rounded-xl bg-zinc-100 [scrollbar-width:none] motion-safe:scroll-smooth dark:bg-zinc-900 [&::-webkit-scrollbar]:hidden"
        >
          {images.map((image, i) => (
            <div
              key={image.src}
              role="group"
              aria-roledescription="slide"
              aria-label={`${i + 1} of ${images.length}`}
              className="relative aspect-[3/2] w-full shrink-0 snap-center"
            >
              <Image
                src={image.src}
                alt={image.alt}
                fill
                sizes="(min-width: 768px) 720px, 100vw"
                className="object-contain"
              />
            </div>
          ))}
        </div>

        {multiple && (
          <>
            <button
              type="button"
              aria-label="Previous photo"
              disabled={active === 0}
              onClick={() => goTo(active - 1)}
              className={`${ARROW_CLASS} left-3`}
            >
              <ChevronLeft className="size-5" aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-label="Next photo"
              disabled={active === last}
              onClick={() => goTo(active + 1)}
              className={`${ARROW_CLASS} right-3`}
            >
              <ChevronRight className="size-5" aria-hidden="true" />
            </button>
          </>
        )}
      </div>

      {multiple && (
        <div className="mt-4 flex flex-wrap justify-center gap-1">
          {images.map((image, i) => (
            <button
              key={image.src}
              type="button"
              aria-label={`Go to photo ${i + 1} of ${images.length}`}
              aria-current={i === active ? "true" : undefined}
              onClick={() => goTo(i)}
              className="group p-1.5 focus-visible:outline-2 focus-visible:outline-brand-blue"
            >
              <span
                className={`block size-2 rounded-full transition-colors ${
                  i === active
                    ? "bg-brand-blue"
                    : "bg-zinc-300 group-hover:bg-zinc-400 dark:bg-zinc-700 dark:group-hover:bg-zinc-600"
                }`}
              />
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
