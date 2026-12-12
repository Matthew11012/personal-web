import Image from "next/image";
import { Draggable } from "./draggable";

/** Image fill, or a labelled placeholder when there is no src yet so notes can
 * be written before the photos exist. Parent must size the box (aspect-ratio). */
function Pic({ src, alt, sizes }: { src?: string; alt: string; sizes: string }) {
  if (!src) {
    return (
      <div className="flex h-full w-full items-center justify-center bg-panel px-3 text-center font-mono text-[10px] leading-snug text-faint">
        {alt}
      </div>
    );
  }
  return <Image src={src} alt={alt} fill sizes={sizes} className="object-cover" />;
}

export interface StampProps {
  src?: string;
  alt: string;
  caption?: string;
  side?: "left" | "right";
  tilt?: number;
  /** Vertical nudge in px, read by the Life layout. */
  offset?: number;
}

export function Stamp({ src, alt, caption, side = "left", tilt, offset }: StampProps) {
  return (
    <div
      className="stamp-anchor"
      data-side={side}
      style={{ "--offset": `${offset ?? 0}px` } as React.CSSProperties}
    >
      <Draggable tilt={tilt ?? (side === "left" ? -5 : 5)} label={alt}>
        <div className="stamp">
          <div className="relative aspect-[4/5] w-full overflow-hidden">
            <Pic src={src} alt={alt} sizes="200px" />
          </div>
          {caption && <small>{caption}</small>}
        </div>
      </Draggable>
    </div>
  );
}

export interface PhotoProps {
  src?: string;
  alt: string;
  caption?: string;
  ratio?: string;
}

export function Photo({ src, alt, caption, ratio = "16/9" }: PhotoProps) {
  return (
    <figure className="mb-[30px] mt-[34px]">
      <div
        className="relative overflow-hidden rounded-[22px]"
        style={{ aspectRatio: ratio }}
      >
        <Pic src={src} alt={alt} sizes="(min-width: 1024px) 62ch, 100vw" />
      </div>
      {caption && (
        <figcaption className="mt-[10px] font-mono text-[11px] tracking-[0.06em] text-faint">
          {caption}
        </figcaption>
      )}
    </figure>
  );
}
