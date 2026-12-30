"use client";

import { useEffect, useRef } from "react";

/** A note video filling its sized parent. `ambient` (a Stamp thumbnail) loops
 * muted with no controls while on screen, so it doesn't fight the drag; it
 * stays still under reduced motion. Otherwise it waits for a click on its own
 * controls. Either way it pauses once out of view, which also covers a
 * carousel slide scrolled away (the observer clips to the track). */
export function NoteVideo({
  src,
  poster,
  label,
  ambient = false,
}: {
  src: string;
  poster?: string;
  label: string;
  ambient?: boolean;
}) {
  const ref = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const v = ref.current!;
    // React doesn't reliably carry `muted` through SSR + hydration, and
    // browsers only autoplay a muted video.
    v.muted = ambient;
    const still = ambient && matchMedia("(prefers-reduced-motion: reduce)").matches;
    const io = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting) v.pause();
        else if (ambient && !still) v.play().catch(() => {});
      },
      { threshold: 0.5 },
    );
    io.observe(v);
    return () => io.disconnect();
  }, [ambient]);

  return (
    <video
      ref={ref}
      src={src}
      poster={poster}
      // A stamp thumbnail sits inside Draggable, which already carries the label.
      aria-label={ambient ? undefined : label}
      aria-hidden={ambient || undefined}
      playsInline
      preload="metadata"
      muted={ambient}
      loop={ambient}
      controls={!ambient}
      className="h-full w-full object-cover"
    />
  );
}
