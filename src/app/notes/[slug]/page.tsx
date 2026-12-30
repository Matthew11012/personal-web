import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { MDXContent } from "@content-collections/mdx/react";
import { Reveal } from "@/components/reveal";
import { Backlinks, MarginNote } from "@/components/margin-note";
import { STAGE_LABEL, STAGE_SYMBOL } from "@/components/stage-pip";
import { createMdxComponents } from "@/components/mdx-components";
import { StampLinks } from "@/components/stamp-links";
import { getAdjacentNotes, getAllNotes, getNote } from "@/lib/content";
import { getPlot } from "@/lib/plots";

export function generateStaticParams() {
  return getAllNotes().map((note) => ({ slug: note.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const note = getNote(slug);
  if (!note) return {};

  return {
    title: `${note.title} - Matthew Rizky Hartadi`,
    description: note.excerpt,
  };
}

export default async function NotePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const note = getNote(slug);

  if (!note) notFound();

  const plot = getPlot(note.plotSlug);
  const accent = plot?.accent ?? "#b0573f";
  const isLife = note.plotSlug === "life";
  const mdxComponents = createMdxComponents(accent, { chapters: isLife });
  const { older, newer } = getAdjacentNotes(note);

  return (
    <div
      className="px-[clamp(24px,6vw,120px)] pb-[clamp(70px,9vw,120px)] pt-[clamp(36px,5vw,64px)]"
      style={{ ["--acc" as string]: accent }}
    >
      <div className="label-mono flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2 border-b border-hair pb-3.5 tracking-[0.14em] text-faint">
        <Link
          href="/"
          className="text-faint underline underline-offset-4"
        >
          ← The garden
        </Link>
        <span style={{ color: accent }}>
          {plot?.name ?? note.plotSlug} · {STAGE_LABEL[note.stage]}{" "}
          {STAGE_SYMBOL[note.stage]}
        </span>
      </div>

      <div className="pb-2 pt-[clamp(40px,6vw,72px)]">
        <Reveal as="wipein">
          {/* The 22ch measure must sit on the h1 itself: `ch` resolves against
              the element's own font-size, so on a 16px wrapper it collapses to
              ~190px and breaks the display type to one word per line. */}
          <h1 className="display-note max-w-[22ch] text-pretty text-ink">
            {note.title}
          </h1>
        </Reveal>
      </div>

      <div className="label-mono flex flex-wrap gap-[clamp(16px,2vw,26px)] border-b border-rule py-5 tracking-[0.08em] text-faint">
        <span>
          Planted <time dateTime={note.plantedIso}>{note.plantedLabel}</time>
        </span>
        {note.tendedCount > 0 && <span>Tended {note.tendedCount}×</span>}
        <span>{note.readTime}</span>
      </div>

      {isLife && note.chapters.length >= 2 && (
        /* Outside the article: at >=1200px `.scrapbook > *` is forced into the
           centre grid column. */
        <nav className="chapter-index" aria-label="Chapters">
          {note.chapters.map((title, i) => (
            <a key={i} href={`#chapter-${i + 1}`}>
              {title}
            </a>
          ))}
        </nav>
      )}

      {isLife ? (
        /* Life notes read as a scrapbook: one centred column, Stamps hung in
           the gutters beside their paragraph (globals.css, .scrapbook). The
           margin line rides in the right gutter like a pencilled note, so the
           aside goes and its backlinks move under the article. */
        <article className="scrapbook prose-body mt-[clamp(36px,5vw,56px)] text-ink">
          {/* First, so the stamps (positioned, later) paint over the line's end. */}
          <StampLinks />
          <div className="stamp-anchor scrapbook-note" data-side="right">
            {/* Plain wrapper: the gutter offset is in `ch`, which must resolve
                at the prose size, not margin-copy's 14px. */}
            <div>
              <p className="margin-copy -rotate-[1.5deg] text-dim">{note.margin}</p>
            </div>
          </div>
          <MDXContent code={note.mdx} components={mdxComponents} />
          {note.backlinks.length > 0 && (
            <div className="mt-10 border-t border-rule pt-5">
              <Backlinks backlinks={note.backlinks} />
            </div>
          )}
        </article>
      ) : (
        <div className="mt-[clamp(36px,5vw,52px)] grid grid-cols-1 gap-[clamp(32px,5vw,72px)] md:grid-cols-[minmax(0,1fr)_minmax(0,clamp(200px,22vw,300px))]">
          <article className="prose-body max-w-[70ch] text-ink">
            <MDXContent code={note.mdx} components={mdxComponents} />
          </article>

          <MarginNote margin={note.margin} backlinks={note.backlinks} />
        </div>
      )}

      <div className="label-mono mt-[clamp(40px,6vw,56px)] flex flex-wrap items-center justify-between gap-x-6 gap-y-2.5 border-t border-hair pt-5 tracking-[0.12em] text-faint">
        {older && (
          <Link
            href={`/notes/${older.slug}`}
            className="underline underline-offset-4"
            style={{ color: accent }}
          >
            ← Older: {older.title}
          </Link>
        )}
        <Link
          href={`/plots/${note.plotSlug}`}
          className="underline underline-offset-4"
          style={{ color: accent }}
        >
          More from {plot?.name ?? note.plotSlug}
        </Link>
        {newer && (
          <Link
            href={`/notes/${newer.slug}`}
            className="underline underline-offset-4"
            style={{ color: accent }}
          >
            Newer: {newer.title} →
          </Link>
        )}
      </div>
    </div>
  );
}
