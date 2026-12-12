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
  children: React.ReactNode;
}

/** Pointer-draggable, keyboard-movable wrapper. Position is state only and
 * resets on reload. Not motion's drag: the providers load domAnimation, which
 * has no drag feature. The settle transition lives in CSS (.draggable). */
export function Draggable({ tilt, label, className = "", children }: DraggableProps) {
  const [pos, setPos] = useState({ x: 0, y: 0 });
  const [lifted, setLifted] = useState(false);
  const [z, setZ] = useState<number>();
  const grab = useRef<{ px: number; py: number; x: number; y: number } | null>(null);

  const raise = () => setZ(++topZ);

  return (
    <div
      role="group"
      tabIndex={0}
      aria-label={`${label} (drag or use arrow keys to move)`}
      className={`draggable ${className}`}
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
        grab.current = { px: e.clientX, py: e.clientY, x: pos.x, y: pos.y };
        setLifted(true);
        raise();
      }}
      onPointerMove={(e) => {
        const g = grab.current;
        if (g) setPos({ x: g.x + e.clientX - g.px, y: g.y + e.clientY - g.py });
      }}
      onPointerUp={() => {
        grab.current = null;
        setLifted(false);
      }}
      onPointerCancel={() => {
        grab.current = null;
        setLifted(false);
      }}
      onKeyDown={(e) => {
        // Leave browser shortcuts (Alt+Left = Back) alone.
        if (e.altKey || e.ctrlKey || e.metaKey) return;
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
