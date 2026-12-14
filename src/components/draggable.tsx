"use client";

import { useRef, useState } from "react";

// Raised on every grab so the most recently touched photo sits on top.
let topZ = 10;

interface DraggableProps {
  /** Rotation in degrees. */
  tilt: number;
  /** Accessible name; a drag hint is appended. */
  label: string;
  className?: string;
  /** Called on a click that didn't move the photo (or Enter/Space), with the wrapper element. */
  onTap?: (el: HTMLElement) => void;
  /** Stamp id that a <Mark to> can point at (read by StampLinks). */
  linkId?: string;
  children: React.ReactNode;
}

// Movement under this many px between press and release counts as a click.
const TAP_SLOP = 4;

/** Pointer-draggable, keyboard-movable wrapper. Position is state only and
 * resets on reload. Not motion's drag: the providers load domAnimation, which
 * has no drag feature. The settle transition lives in CSS (.draggable). */
export function Draggable({ tilt, label, className = "", onTap, linkId, children }: DraggableProps) {
  const [pos, setPos] = useState({ x: 0, y: 0 });
  const [lifted, setLifted] = useState(false);
  const [z, setZ] = useState<number>();
  const grab = useRef<{ px: number; py: number; x: number; y: number; moved: boolean } | null>(null);
  // Set on a release that didn't move; the click that follows does the tap.
  const tapped = useRef(false);

  const raise = () => setZ(++topZ);

  return (
    <div
      role="group"
      tabIndex={0}
      aria-label={`${label} (${onTap ? "click to enlarge, " : ""}drag or use arrow keys to move)`}
      className={`draggable ${className}`}
      data-stamp={linkId}
      data-lifted={lifted || undefined}
      style={
        {
          "--x": `${pos.x}px`,
          "--y": `${pos.y}px`,
          "--tilt": `${tilt}deg`,
          zIndex: z,
        } as React.CSSProperties
      }
      onPointerDown={(e) => {
        if (e.button !== 0 || !e.isPrimary) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        grab.current = { px: e.clientX, py: e.clientY, x: pos.x, y: pos.y, moved: false };
        setLifted(true);
        raise();
      }}
      onPointerMove={(e) => {
        const g = grab.current;
        if (!g) return;
        const dx = e.clientX - g.px;
        const dy = e.clientY - g.py;
        if (Math.hypot(dx, dy) > TAP_SLOP) g.moved = true;
        setPos({ x: g.x + dx, y: g.y + dy });
      }}
      onPointerUp={() => {
        const g = grab.current;
        grab.current = null;
        setLifted(false);
        tapped.current = !!g && !g.moved;
        if (tapped.current) setPos({ x: g!.x, y: g!.y }); // undo the sub-slop jitter
      }}
      // Tap fires on click, not pointerup: on touch the browser sends the
      // click to whatever is under the finger after release, which would be
      // the zoom dialog if it had already opened, closing it at once.
      onClick={(e) => {
        if (!tapped.current || !onTap) return;
        tapped.current = false;
        onTap(e.currentTarget);
      }}
      // A real photo is an <img>, which the browser drags natively (ghost image)
      // and then cancels our pointer stream. Placeholders have no img, so they
      // never hit this.
      onDragStart={(e) => e.preventDefault()}
      onPointerCancel={() => {
        grab.current = null;
        setLifted(false);
      }}
      onKeyDown={(e) => {
        // Leave browser shortcuts (Alt+Left = Back) alone.
        if (e.altKey || e.ctrlKey || e.metaKey) return;
        if (onTap && (e.key === "Enter" || e.key === " ")) {
          e.preventDefault();
          onTap(e.currentTarget);
          return;
        }
        if (e.key === "Escape") {
          setPos({ x: 0, y: 0 });
          return;
        }
        const step = e.shiftKey ? 40 : 10;
        const d: Record<string, [number, number]> = {
          ArrowLeft: [-step, 0],
          ArrowRight: [step, 0],
          ArrowUp: [0, -step],
          ArrowDown: [0, step],
        };
        const delta = d[e.key];
        if (!delta) return;
        e.preventDefault();
        setPos((p) => ({ x: p.x + delta[0], y: p.y + delta[1] }));
        raise();
      }}
    >
      {children}
    </div>
  );
}
