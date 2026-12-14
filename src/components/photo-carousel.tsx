"use client";

import { Children, useRef, useState } from "react";

/* Chevron cursors showing which way a click pages: a light stroke over a
   dark halo so it reads on any photo. 32px, hotspot at the centre; the
   keyword after the url is the fallback if SVG cursors are refused. */
const chevron = (d: string) =>
  `url("data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns='http://www.w3.org/2000/svg' width='32' height='32' fill='none' stroke-linecap='round' stroke-linejoin='round'><path d='${d}' stroke='rgba(20,16,10,.55)' stroke-width='5'/><path d='${d}' stroke='#fffaf0' stroke-width='2.25'/></svg>`,
  )}") 16 16`;
const CHEVRON_CURSOR = {
  prev: `${chevron("M19 8 11 16l8 8")}, w-resize`,
  next: `${chevron("M13 8l8 8-8 8")}, e-resize`,
};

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

  /* Which half of the photo the pointer is over: a click there pages that
     way. Handled on the track itself, not overlay buttons, so touch swipes
     still reach the scroll container (a swipe never fires a click). */
  const [half, setHalf] = useState<"prev" | "next" | null>(null);
  const halfAt = (e: React.MouseEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return e.clientX - r.left < r.width / 2 ? "prev" : "next";
  };
  // A video's own controls take its clicks, so it doesn't page or show a chevron.
  const onVideo = (e: React.MouseEvent) => !!(e.target as Element).closest("video");
  const canGo = (h: "prev" | "next" | null) =>
    h === "prev" ? index > 0 : h === "next" ? index < count - 1 : false;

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
        onMouseMove={(e) => setHalf(onVideo(e) ? null : halfAt(e))}
        onMouseLeave={() => setHalf(null)}
        onClick={(e) => {
          if (onVideo(e)) return;
          const h = halfAt(e);
          if (canGo(h)) go(index + (h === "prev" ? -1 : 1));
        }}
        className="flex snap-x snap-mandatory overflow-x-auto overscroll-x-contain rounded-[22px] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        style={{
          aspectRatio: ratio,
          cursor: half && canGo(half) ? CHEVRON_CURSOR[half] : undefined,
        }}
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
