import Image from "next/image";
import { StampZoom } from "./stamp-zoom";
import { PhotoCarousel } from "./photo-carousel";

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
  /** Lets a <Mark to="..."> in the text point at this stamp. */
  id?: string;
  src?: string;
  alt: string;
  caption?: string;
  side?: "left" | "right";
  tilt?: number;
  /** Vertical nudge in px, read by the Life layout. */
  offset?: number;
}

export function Stamp({ id, src, alt, caption, side = "left", tilt, offset }: StampProps) {
  return (
    <div
      className="stamp-anchor"
      data-side={side}
      style={{ "--offset": `${offset ?? 0}px` } as React.CSSProperties}
    >
      <StampZoom id={id} src={src} alt={alt} caption={caption} tilt={tilt ?? (side === "left" ? -5 : 5)}>
        <div className="stamp">
          <div className="relative aspect-[4/5] w-full overflow-hidden">
            <Pic src={src} alt={alt} sizes="200px" />
          </div>
          {caption && <small>{caption}</small>}
        </div>
      </StampZoom>
    </div>
  );
}

/** A phrase in the text that a Stamp illustrates: `<Mark to="stairwell">…</Mark>`
 * pairs with `<Stamp id="stairwell" />`. StampLinks draws the line between them. */
export function Mark({ to, children }: { to: string; children: React.ReactNode }) {
  return (
    <mark className="stamp-ref" data-stamp-ref={to}>
      {children}
    </mark>
  );
}

export interface Slide {
  src?: string;
  alt: string;
  caption?: string;
}

/** One photo (`src`/`alt`/`caption`), or a carousel when `slides` is given;
 * each slide's caption replaces the subtext as it comes into view. */
export type PhotoProps = { ratio?: string } & (
  | (Slide & { slides?: never })
  | { slides: Slide[]; src?: never; alt?: never; caption?: never }
);

const PHOTO_SIZES = "(min-width: 1024px) 62ch, 100vw";

export function Photo({ ratio = "16/9", ...props }: PhotoProps) {
  if (props.slides) {
    const { slides } = props;
    return (
      <PhotoCarousel
        captions={slides.map((s) => s.caption)}
        ratio={ratio}
        label={`${slides.length} photos`}
      >
        {slides.map((s, i) => (
          <Pic key={i} src={s.src} alt={s.alt} sizes={PHOTO_SIZES} />
        ))}
      </PhotoCarousel>
    );
  }

  const { src, alt, caption } = props;
  return (
    <figure className="mb-[30px] mt-[34px]">
      <div
        className="relative overflow-hidden rounded-[22px]"
        style={{ aspectRatio: ratio }}
      >
        <Pic src={src} alt={alt} sizes={PHOTO_SIZES} />
      </div>
      {caption && (
        <figcaption className="mt-[10px] font-mono text-[11px] tracking-[0.06em] text-faint">
          {caption}
        </figcaption>
      )}
    </figure>
  );
}
