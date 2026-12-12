"use client";

import { useEffect, useRef } from "react";

const NS = "http://www.w3.org/2000/svg";
// Same breakpoint as the .scrapbook gutters: below it stamps sit between
// paragraphs, and globals.css numbers the pairs instead of drawing lines.
const WIDE = "(min-width: 1200px)";

type Pair = { mark: HTMLElement; stamp: HTMLElement; g: SVGGElement; paths: SVGPathElement[] };

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
const pt = (x: number, y: number) => `${x.toFixed(1)} ${y.toFixed(1)}`;

/** Curve from the stamp's inner edge to the side of the phrase, with the
 * arrowhead drawn in the same stroke so a draw-in reaches it last. */
function linePath(stamp: DOMRect, frags: DOMRect[], box: DOMRect) {
  const left = stamp.left + stamp.width / 2 < frags[0].left;
  // A wrapped phrase: aim at the line fragment nearest the stamp.
  const f = left
    ? frags.reduce((a, c) => (c.left < a.left ? c : a))
    : frags.reduce((a, c) => (c.right > a.right ? c : a));
  const dir = left ? 1 : -1;
  const sx = (left ? stamp.right - 10 : stamp.left + 10) - box.left;
  const sy = stamp.top + stamp.height * 0.32 - box.top;
  const ex = (left ? f.left - 5 : f.right + 5) - box.left;
  const ey = f.top + f.height * 0.55 - box.top;
  const k = clamp(Math.hypot(ex - sx, ey - sy) * 0.35, 40, 110);
  // c2 sits up in the gap above the phrase's line, so the curve travels
  // between lines of text and dips into the phrase's side at the end.
  const c2x = ex - dir * 30;
  const c2y = ey - 24;
  const len = Math.hypot(ex - c2x, ey - c2y);
  const [tx, ty] = [(ex - c2x) / len, (ey - c2y) / len];
  const head = (a: number) => {
    const [c, s] = [Math.cos(a), Math.sin(a)];
    return pt(ex - 7 * (c * tx - s * ty), ey - 7 * (s * tx + c * ty));
  };
  return (
    `M${pt(sx, sy)}C${pt(sx + dir * k * 0.8, sy - k * 0.25)} ${pt(c2x, c2y)} ${pt(ex, ey)}` +
    `L${head(0.5)}L${pt(ex, ey)}L${head(-0.5)}`
  );
}

/** While a Stamp or the phrase its <Mark to> wraps is hovered or focused, draws
 * an ink line between them. It follows the stamp while it is dragged.
 * Decoration only, so the SVG is aria-hidden. */
export function StampLinks() {
  const svgRef = useRef<SVGSVGElement>(null);

  useEffect(() => {
    const svg = svgRef.current!;
    const article = svg.parentElement!;
    const wide = matchMedia(WIDE);
    const reduce = matchMedia("(prefers-reduced-motion: reduce)");

    const pairs: Pair[] = [];
    for (const mark of article.querySelectorAll<HTMLElement>("mark[data-stamp-ref]")) {
      const id = mark.dataset.stampRef!;
      const stamp = article.querySelector<HTMLElement>(`[data-stamp="${CSS.escape(id)}"]`);
      if (!stamp) {
        if (process.env.NODE_ENV !== "production")
          console.warn(`<Mark to="${id}"> has no <Stamp id="${id}"> in this note.`);
        continue;
      }
      // Narrow screens show these as matching badges (globals.css).
      mark.dataset.n = stamp.dataset.n = String(pairs.length + 1);
      const g = document.createElementNS(NS, "g");
      const paths = ["halo", "ink"].map((c) => {
        const p = document.createElementNS(NS, "path");
        p.setAttribute("class", c);
        p.setAttribute("pathLength", "1"); // dash maths independent of real length
        return p;
      });
      g.append(...paths);
      svg.append(g);
      pairs.push({ mark, stamp, g, paths });
    }

    let hot: Pair | null = null;
    const draw = (p: Pair, animate: boolean) => {
      const d = linePath(
        p.stamp.getBoundingClientRect(),
        [...p.mark.getClientRects()],
        article.getBoundingClientRect(),
      );
      for (const path of p.paths) {
        path.setAttribute("d", d);
        if (animate && !reduce.matches)
          path.animate([{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], {
            duration: 600,
            easing: "cubic-bezier(0.5, 0, 0.2, 1)",
          });
      }
    };

    // Redraw every frame while the stamp moves or settles (Draggable's CSS
    // transition keeps it moving after the last style change).
    let until = 0;
    const tick = () => {
      if (hot) draw(hot, false);
      if (performance.now() < until) requestAnimationFrame(tick);
    };
    const kick = () => {
      const idle = performance.now() >= until;
      until = performance.now() + 650;
      if (idle) requestAnimationFrame(tick);
    };

    const offs: (() => void)[] = [];
    for (const p of pairs) {
      const on = () => {
        hot = p;
        p.mark.dataset.hot = p.g.dataset.hot = "";
        if (wide.matches) draw(p, true);
      };
      const off = () => {
        if (hot === p) hot = null;
        delete p.mark.dataset.hot;
        delete p.g.dataset.hot;
      };
      // Keyboard focus only. Focus that comes back on its own (the zoom dialog
      // closing, returning to the browser tab) would otherwise show the line
      // with no pointer over it, and nothing would clear it until a hover.
      const onFocus = (e: Event) => {
        if ((e.currentTarget as HTMLElement).matches(":focus-visible")) on();
      };
      for (const el of [p.mark, p.stamp]) {
        el.addEventListener("pointerenter", on);
        el.addEventListener("pointerleave", off);
        el.addEventListener("focus", onFocus);
        el.addEventListener("blur", off);
        offs.push(() => {
          el.removeEventListener("pointerenter", on);
          el.removeEventListener("pointerleave", off);
          el.removeEventListener("focus", onFocus);
          el.removeEventListener("blur", off);
        });
      }
    }
    const moves = new MutationObserver(kick);
    pairs.forEach((p) => moves.observe(p.stamp, { attributeFilter: ["style"] }));
    const resize = new ResizeObserver(() => hot && draw(hot, false));
    resize.observe(article);

    return () => {
      offs.forEach((f) => f());
      moves.disconnect();
      resize.disconnect();
      svg.replaceChildren();
    };
  }, []);

  return <svg ref={svgRef} className="stamp-links" aria-hidden="true" />;
}
