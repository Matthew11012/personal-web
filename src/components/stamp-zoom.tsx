"use client";

import Image from "next/image";
import { useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Draggable } from "./draggable";

interface StampZoomProps {
  src?: string;
  /** src is a video: the zoom plays it with sound. */
  video?: boolean;
  poster?: string;
  alt: string;
  caption?: string;
  tilt: number;
  id?: string;
  /** The thumbnail stamp, rendered by the server. */
  children: React.ReactNode;
}

type Zoom = { w: number; h: number; from: HTMLElement };

const EASE = "cubic-bezier(0.2, 0.9, 0.25, 1)";
const DIM = "rgb(10 8 5 / 0.55)";
// .stamp padding at --r: 8px (2 × 2.4 × 8) and the caption row under the photo.
const FRAME = 40;
const CAPTION = 28;

const duration = () =>
  matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 420;

/** A draggable stamp that, on a click without a drag, flies to the centre of
 * the screen at the photo's own aspect ratio over a dimmed page. A click
 * anywhere (or Escape) flies it back. Native <dialog> gives the top layer,
 * focus handling and Escape; the flight is a FLIP via the Web Animations API. */
export function StampZoom({ src, video, poster, alt, caption, tilt, id, children }: StampZoomProps) {
  const [zoom, setZoom] = useState<Zoom | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const clip = useRef<HTMLVideoElement>(null);
  const closing = useRef(false);

  const open = (from: HTMLElement) => {
    // The thumbnail is already loaded, so its natural size gives the real ratio
    // (4:5, the thumbnail crop, if a video's metadata hasn't arrived yet).
    const img = from.querySelector("img");
    const vid = from.querySelector("video");
    const ratio = vid?.videoWidth
      ? vid.videoWidth / vid.videoHeight
      : img?.naturalWidth
        ? img.naturalWidth / img.naturalHeight
        : 4 / 5;
    const maxW = innerWidth * 0.9 - FRAME;
    const maxH = innerHeight * 0.86 - FRAME - (caption ? CAPTION : 0);
    const h = Math.min(maxH, maxW / ratio);
    setZoom({ w: Math.round(h * ratio), h: Math.round(h), from });
  };

  // Keyframes from the thumbnail's spot, tilt and size to the centred card.
  // Keyframes from the thumbnail's spot, tilt and box to the centred card.
  // Width and height scale separately so the outline matches the thumbnail
  // even when the photo's ratio differs from the thumbnail's 4:5 crop.
  const flight = (z: Zoom): Keyframe[] => {
    const a = z.from.getBoundingClientRect();
    const c = card.current!.getBoundingClientRect();
    const dx = a.left + a.width / 2 - (c.left + c.width / 2);
    const dy = a.top + a.height / 2 - (c.top + c.height / 2);
    const sx = z.from.offsetWidth / card.current!.offsetWidth;
    const sy = z.from.offsetHeight / card.current!.offsetHeight;
    return [
      { transform: `translate(${dx}px, ${dy}px) rotate(${tilt}deg) scale(${sx}, ${sy})` },
      { transform: "none" },
    ];
  };

  // Scaling can't turn the big frame (larger perforations, real ratio) into
  // the small one, so the two crossfade over the part of the flight spent
  // near the thumbnail: the first 30% on the way out, the last 35% back.
  const fade = (el: Element, show: boolean, d: number, delay = 0) =>
    el.animate([{ opacity: show ? 0 : 1 }, { opacity: show ? 1 : 0 }], {
      duration: d,
      delay,
      fill: "both",
    });

  useLayoutEffect(() => {
    if (!zoom) return;
    dialog.current!.showModal();
    // Still inside the click's user activation (layout effect of a click
    // update), so sound is allowed; pick up where the thumbnail loop was.
    // If the browser still refuses, play muted rather than not at all.
    const v = clip.current;
    if (v) {
      v.currentTime = zoom.from.querySelector("video")?.currentTime ?? 0;
      v.play().catch(() => {
        v.muted = true;
        v.play().catch(() => {});
      });
    }
    const d = duration();
    card.current!.animate(flight(zoom), { duration: d, easing: EASE });
    fade(card.current!, true, d * 0.3);
    // The thumbnail's opacity-0 class takes over once this finishes.
    const thumb = fade(zoom.from, false, d * 0.3);
    thumb.finished.then(() => thumb.cancel(), () => {});
    dialog.current!.animate([{ backgroundColor: "transparent" }, { backgroundColor: DIM }], {
      duration: d,
    });
    // flight reads refs only; re-running on tilt changes isn't wanted
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [zoom]);

  const close = async () => {
    if (!zoom || closing.current) return;
    closing.current = true;
    const d = duration() * 0.8;
    const back = card.current!.animate(flight(zoom).reverse(), {
      duration: d,
      easing: EASE,
      fill: "forwards",
    });
    fade(card.current!, false, d * 0.35, d * 0.65);
    const thumb = fade(zoom.from, true, d * 0.35, d * 0.65);
    dialog.current!.animate([{ backgroundColor: DIM }, { backgroundColor: "transparent" }], {
      duration: d,
      fill: "forwards",
    });
    await back.finished;
    dialog.current?.close();
    closing.current = false;
    setZoom(null);
    // Held at 1 until the opacity-0 class is gone, then handed back to CSS.
    requestAnimationFrame(() => thumb.cancel());
  };

  return (
    <>
      {/* opacity, not visibility: a hidden element can't take focus back when the dialog closes */}
      <Draggable tilt={tilt} label={alt} linkId={id} onTap={open} className={zoom ? "opacity-0" : ""}>
        {children}
      </Draggable>
      {/* Portalled to <body>, outside Draggable in the React tree too, so
          clicks on the dialog never reach the drag handlers. */}
      {zoom &&
        createPortal(
          <dialog
            ref={dialog}
            className="stamp-zoom"
            aria-label={alt}
            onClick={close}
            onCancel={(e) => {
              e.preventDefault();
              close();
            }}
          >
            <div ref={card} className="stamp-zoom-card">
              <div className="stamp">
                <div className="relative overflow-hidden" style={{ width: zoom.w, height: zoom.h }}>
                  {src && video ? (
                    <video
                      ref={clip}
                      src={src}
                      poster={poster}
                      aria-label={alt}
                      loop
                      playsInline
                      className="h-full w-full object-cover"
                    />
                  ) : src ? (
                    <>
                      {/* Same URL as the thumbnail (cached), shown until the sharp one loads. */}
                      <Image src={src} alt="" fill sizes="200px" className="object-cover" />
                      <Image src={src} alt={alt} fill sizes={`${zoom.w}px`} className="object-cover" />
                    </>
                  ) : (
                    <div className="flex h-full w-full items-center justify-center bg-panel px-3 text-center font-mono text-[12px] text-faint">
                      {alt}
                    </div>
                  )}
                </div>
                {caption && <small>{caption}</small>}
              </div>
            </div>
          </dialog>,
          document.body,
        )}
    </>
  );
}
