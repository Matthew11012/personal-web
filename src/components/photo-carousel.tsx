"use client";

import { Children, useRef, useState } from "react";

/** Scroll-snap track for a multi-photo `<Photo slides>`. The slides arrive
 * server-rendered as children; this only tracks which one is in view, so the
 * caption and counter follow it. Swipe/trackpad/arrow keys are the browser's
 * own scrolling; the buttons just scroll the track. */
export function PhotoCarousel({
  captions,
  ratio,
  label,
  children,
}: {
  captions: (string | undefined)[];
  ratio: string;
  label: string;
  children: React.ReactNode;
}) {
  const track = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);
  const count = Children.count(children);
  const caption = captions[index];

  const go = (n: number) => {
    const t = track.current;
    if (!t) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    t.scrollTo({ left: n * t.clientWidth, behavior: reduce ? "auto" : "smooth" });
  };

  const button =
    "px-1.5 text-faint hover:text-ink disabled:opacity-30 disabled:hover:text-faint";

  return (
    <figure className="mb-[30px] mt-[34px]">
      <div
        ref={track}
        role="region"
        aria-roledescription="carousel"
        aria-label={label}
        tabIndex={0}
        onScroll={(e) => {
          const t = e.currentTarget;
          setIndex(Math.round(t.scrollLeft / t.clientWidth));
        }}
        className="flex snap-x snap-mandatory overflow-x-auto overscroll-x-contain rounded-[22px] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        style={{ aspectRatio: ratio }}
      >
        {Children.map(children, (slide, i) => (
          <div
            role="group"
            aria-roledescription="slide"
            aria-label={`${i + 1} of ${count}`}
            className="relative h-full w-full shrink-0 snap-start"
          >
            {slide}
          </div>
        ))}
      </div>

      <div className="mt-[10px] flex items-center justify-between gap-4 font-mono text-[11px] leading-[1.5] tracking-[0.06em] text-faint">
        {/* Reserves a line when a slide has no caption, so the text below
            doesn't jump as you page through. */}
        <figcaption aria-live="polite" className="min-h-[1.5em]">
          {caption}
        </figcaption>
        <div className="flex shrink-0 items-baseline">
          <button
            type="button"
            className={button}
            onClick={() => go(index - 1)}
            disabled={index === 0}
            aria-label="Previous photo"
          >
            ‹
          </button>
          <span aria-hidden="true">
            {index + 1} / {count}
          </span>
          <button
            type="button"
            className={button}
            onClick={() => go(index + 1)}
            disabled={index === count - 1}
            aria-label="Next photo"
          >
            ›
          </button>
        </div>
      </div>
    </figure>
  );
}
