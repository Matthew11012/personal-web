---
name: project-conventions
description: This project's coding conventions, patterns, and standards. Use whenever writing or reviewing code in this repo so output stays consistent with the existing codebase.
---

# personal_web conventions

Next.js 16.2.11 (App Router), TypeScript, Tailwind v4, zod, `postgres` (Supabase transaction-mode pooler), `motion/react`. Deployed on Vercel with SSR+ISR (no static export).

## The "server-only lib + async server component band" pattern

For any external API integration (Strava, GitHub, ...), the shape is always:
- `src/lib/<service>.ts` — server-only. `// Server-side only` header comment, a `requireEnv(name)` helper, one hard `AbortSignal.timeout(...)`-bounded `fetch`, `cache: "no-store"`, zod-validated response. **Never catches its own errors** — every failure path throws; the caller owns degrade-on-failure.
- `src/components/<area>/<service>-activity-band.tsx` — async server component. `try { await fetch-fn() } catch { console.error(...); return null }`. Renders nothing (not an error UI) on any failure or empty result. Composed from `MetaStrip` (header) + `ResultFigures` (`countUp` for a scroll-triggered headline figure) + a chart component.
- Invoked as plain JSX from a **synchronous** parent page (`<GithubActivityBand />` / `<HomeTrainingBand />`) — Next resolves the nested async Server Component without the parent needing `async`/`await`. Don't make the page async just to host one async band.
- Page needs `export const revalidate = 86400;` if it hosts a band doing a live fetch.

See `src/lib/strava.ts` + `src/components/training/home-training-band.tsx` as the original, `src/lib/github.ts` + `src/components/engineering/github-activity-band.tsx` as the second instance.

## Chart/heatmap components

- CSS Grid, never SVG — `grid-auto-flow` + a `sm:` breakpoint template swap does the desktop (weeks-as-columns) ↔ mobile (weeks-as-rows) transpose for free. **`github-heatmap.tsx` no longer does this** (see P6 below): the transpose is a height bomb for any range longer than ~12 weeks, because mobile cells are width-derived and `aspect-square`. `training/consistency-heatmap.tsx` still transposes and is likely to have the same defect at a long range — unaudited.
- Cap cell size (`MAX_CELL_PX`, currently 40) on the desktop axis — an uncapped `1fr` track makes *short* ranges balloon into huge cells.
- All chart colors go through a `--acc` CSS custom property (`color-mix(in srgb, var(--acc) X%, transparent)`), set inline by the wrapping band component (`style={{ ["--acc" as string]: accent }}`) — never a hardcoded hex in the chart itself. This is what makes charts recolor for free under the `.dark` class (next-themes).
- Hover/active state drives the shared `src/components/training/chart-inspector.tsx` (`ChartInspector`) readout below the grid, not a floating tooltip — it's already generic (`eyebrow`/`figures`/`rows`/`active` props), reuse it directly rather than building a new readout.
- **Known gap, present in every heatmap so far**: cells only wire `onMouseEnter` + keyboard arrow-nav for the inspector — no touch/click handler, so the per-day readout is desktop-only. Worth fixing once, shared, rather than per-component, if it's ever prioritized.
- Keyboard contract: single tab-stop `role="group"` (not per-cell tabbing), arrow keys = ±1 week (left/right) / ±1 day (up/down), Home/End, Escape to clear.

## Scroll-linked motion

`Providers` wraps everything in `LazyMotion ... strict`, so only `m.*` is legal.
`MotionConfig reducedMotion="user"` covers `animate`/`whileInView` but **not**
`useScroll`/`useTransform`/`useSpring` — scroll-linked values keep updating, so
gate them yourself with `useReducedMotion()` and pin the end state.
`src/components/intro-band.tsx` is the worked example (SVG `pathLength` drawn by
scroll). All of its geometry lives in `src/lib/intro-route.ts` as typed data
(`INTRO_ROUTES.home` / `.about`, selected by the band's `variant` prop) —
strands, chapter/thread `x`/`y`, spur control points and `boxH` are ONE UNIT
authored in a 0-100 space. Move one and the strand passing it has to move too.

Two things about that file that cost real time:

- **`at` is not comparable across strands.** A chapter's `at` is a fraction of
  *its own strand's* arc length, so the Jakarta strand's values can't be sorted
  against the spine's. The narrow rail therefore renders in **declared array
  order** (already chronological), never `.sort((a,b) => a.at - b.at)`.
- **Track the route box, not the `<section>`.** `useScroll` on the section makes
  the lede eat ~19% of the range before the line starts drawing, so the year
  scrubber reads 2023 while the reader is looking at the 2021 chapter. Target
  the grid wrapper with `offset: ["start start", "end 0.7"]`.

**`vector-effect: non-scaling-stroke` silently breaks `pathLength` drawing.**
Motion animates `pathLength` via `stroke-dasharray` in path-length units
(`pathLength="1"`), but Chrome reads the dash array in *screen* pixels when
non-scaling-stroke is set — so the line renders as a fixed dotted pattern along
its whole length instead of one advancing stroke, at every scroll position. The
two cannot be combined. If a stretched `viewBox` + `preserveAspectRatio="none"`
is what made non-scaling-stroke necessary, scale the coordinates into pixels in
JS instead and use a 1:1 `viewBox` (`buildPath` in `src/lib/intro-route.ts`).

**Two transforms on one element: the second one wins silently.** Motion writes
`transform` inline, so a `translate`/`scale` Tailwind class on the same element
is dropped, and so is a `y` from `whileInView` when `style.y` is also set. The
band nests them instead: an outer `m.div` carries the parallax `style={{ y }}`,
an inner one carries the rise-in `whileInView`, and the static `pad`/`lift`
classes sit on a plain wrapper above both.

**Verify route geometry by measuring, not by looking.** Screenshots hide
near-misses and eyeballing costs several rounds. In the page, walk each path
with `getPointAtLength` and test against content rects — but measure text with
`Range.getClientRects()`, not `getBoundingClientRect()` on the element: the
eyebrow `<span>` is `display:block`, so its element rect spans the whole column
and both over- and under-reports collisions. Check block-vs-block overlap after
*every* coordinate move, not just at the end.

Prefer driving scroll-reactive decoration off the same MotionValue as the thing
it decorates (`useTransform(drawn, [at, at + 0.06], [0, 1])`) rather than off
`whileInView` — but never gate *content* behind a scroll value, only ornament.

## Assets

`sharp` is already in `node_modules` (a Next dependency) — use it directly for
cropping/keying/resizing rather than asking for pre-processed files. Scripts must
`require()` it by absolute path if they run from outside the project dir.
`src/lib/me.ts` holds the gardener's olive accent + CV link; `/about`, the footer
and the intro band all import it.

## Verification commands

- No `typecheck` script in `package.json` — use `npx tsc --noEmit`.
- `npm run lint` (ESLint 9 flat config via `eslint-config-next`).

## The intro band's narrow rail (below `lg`)

The rail is a `border-l` on the `<ul>` plus `pl-7`, so a row's own left edge is
29px from the line. Never eyeball a marker's offset: everything anchors to
`RAIL_X` (`spine` / `branch`) + `-translate-x-1/2` in `intro-band.tsx`. Tailwind
v4 emits `translate:` for those utilities, so `getComputedStyle(el).transform`
reads `none` even when the shift is applied — measure with
`getBoundingClientRect()`, not the computed transform.

The rail is scroll-scrubbed off its OWN `useScroll` target (the desktop route
box is `hidden lg:grid`, so its progress is meaningless below `lg`), with
`offset: ["start 0.5", "end 0.5"]` — both ends on the viewport middle, so
progress IS the fraction of the rail above the middle line and a mark's
measured y-fraction compares to it with no correction. Row positions are
measured from the DOM in a `ResizeObserver` pass (rows are as tall as their
photographs); until that lands, every `at` defaults to 2 so nothing lights.
One-shot effects (the marker pulse) key off a crossing counter, never off the
scroll value — a scrubbed pulse finishes inside one frame when the reader
flicks. Give the crossing test a hysteresis band; the rail's spring overshoots
and will otherwise ring the same mark repeatedly.

Rail order is authored data (`railOrder` in `intro-route.ts`), not derived: a
chapter's `at` is a fraction of its *own* strand's arc length, and the spine's
and Jakarta's scales aren't comparable, so no sort on `at` is correct.

## Formatting

Prettier is NOT a project dependency and there is no config — do not run
`npx prettier --write`. It rewrites line endings and reflows untouched code,
burying the real diff.

## Mono labels

`.label-mono` (globals.css) is 11px uppercase, 10px below 640px. It sets NO
letter-spacing: tracking is applied per call site with `tracking-[…]` (0.08em
to 0.26em across ~70 usages) and is what separates an eyebrow from a nav link.
The class is unlayered, so adding `letter-spacing` to it would silently
override every one of those call sites — the Tailwind v4 layer trap. Don't.

A `flex flex-wrap justify-between` strip is the wrong shape on a phone: once it
wraps, each item takes a full row and the slack collects mid-row. Use a grid
below `sm` and switch to the flex row at `sm:`.

## Information architecture (post P0 restructure, 2026-08-25)

- `/notes` is the canonical notes index, grouped by plot. `/plots` **permanently
  redirects** to it; `/plots/[plot]` survives as per-plot views. The nav label stays
  "The plots" pointing at `/notes` — deliberate, don't "fix" the mismatch.
- `IntroBand` has exactly one call site: `/about`. It renders the **`home`** variant,
  because `INTRO_ROUTES.about` still uses grey placeholder blocks (`intro-route.ts:180`)
  where photographs don't exist yet. When real photos land, switch `/about` back to
  `variant="about"` — that's the only reason the second variant still exists.
- Two index-row components, `NoteIndexRow` and `ProjectIndexRow`, share a row geometry
  (lead / title / dotted leader / trailing text) and the `idx*` hover variants. They are
  deliberate copies, not an abstraction — the third copy, `PlotIndexRow`, was deleted when
  its consumers went away.
- `featured: boolean` on both collections drives homepage note ordering and the workshop
  teaser. Ordering lives in `getRecentNotes` **only** — `getAllNotes`'s sort feeds
  `getNotesByPlot` and the positional `01..NN` numbering on `/plots/[plot]`, so touching it
  silently renumbers every plot page.

## Traps that cost real time

- **content-collections transforms return explicit object literals with no spread.** A new
  schema field needs adding in *three* places: the zod schema, the transform's return
  object, and the interface in `src/lib/types.ts`. Miss the transform and the field is
  silently absent at runtime; miss the interface and it's a type error.
- **`idxRowVariants` is hover-only (`rest`/`hover`).** Components using it set
  `initial="rest"`, which overrides variant inheritance — so the `StaggerGroup` wrapping
  `ProjectIndexRow` on `/work` is a **silent no-op**. For a row that must both enter and
  hover, merge `hidden`/`show`/`hover` into one variant object; `entryCardVariants` and
  `noteRowVariants` are the working examples.
- **Removing a `/work/<slug>` route does not fail the build.** `buildSlugIndex` registers
  project slugs whether or not a route exists, so `[[some-project]]` keeps compiling and
  `hrefFor` keeps rewriting it to a URL that now 404s. `content.ts` hardcodes the same path
  independently for backlinks. The failure is silent dead links.
- **Tailwind v4 + Turbopack dev does not always regenerate newly-introduced utility
  strings.** Brand-new `sm:` / `supports-[...]` variants can come back `display: none` with
  the class present in the DOM. `rm -rf .next` and restart `next dev`; a hard reload is not
  enough. Confirm with a computed-style check, never from the markup.
- **Don't run two implementer subagents that both `npm run build` in one worktree** — they
  collide on `.next` and each reads the other's half-finished tree as a failure. Give
  parallel agents `npx tsc --noEmit` + scoped `eslint`, and run the build yourself after.

## Verifying UI changes

- **Full-page screenshots freeze scroll-driven and lazy content at scroll 0.** The intro
  band photographs, `whileInView` reveals and `CountUpFigure` all render empty or `0` in a
  `fullPage` capture. Scroll, then take viewport captures, or you will report bugs that
  don't exist.
- Contrast and hit targets must be measured with `getComputedStyle` /
  `getBoundingClientRect` in a real browser. Tailwind v4 cascade layers mean the classes
  can read correctly while the computed value is wrong.
- Check 1440x900 and 390x844 in **both** themes. `next-themes` persists the choice, so
  reset it explicitly rather than assuming which theme you're in.

## Accessibility invariants (P1, 2026-08-26)

- **`--faint` / `--dim` are text-only tokens** and both are pinned by WCAG 4.5:1,
  not by taste. Light: `--faint #6a6459` (4.54 bg / 5.12 panel), `--dim #5b564d`.
  Dark: `--faint #948b78` (5.38 bg / **4.95 panel** — `--panel` is the binding
  surface in dark mode, `--bg` is not). Lightening either one re-breaks SC 1.4.3
  across ~64 call sites. Borders use `--hair` / `--rule`; never repurpose these two.
- **`.navlink::after` reads `bottom: var(--navlink-bottom, -5px)`.** The rule is
  unlayered, so an `[&::after]:bottom-*` utility on the element is silently
  ignored — the Tailwind v4 trap, confirmed by measurement. Any `.navlink` that
  gains vertical padding must set `[--navlink-bottom:<pad − 5px>]`. The header's
  nav links carry `py-2`, hence `3px`.
- **Header hit targets are `py-2 -my-2`** (`-mx-2 px-2` too on the theme toggle,
  whose label is `display:none` below `sm`, leaving a bare 10px pip). The header
  container is `gap-x-3 gap-y-5`: below ~400px the logo wraps to its own row, and
  16px of slop across two rows overlaps inside a 12px gap. Measured 26×26 minimum,
  zero overlaps at 390.
- **Heading contract**: section labels are `h2`, index/card titles `h3`.
  `EntryRow` is `/plots/[plot]`'s only consumer and that route has no section
  label, so its titles are `h2` directly. `MetaStrip` is deliberately NOT a
  heading — a section label must not be routed through it (`/work`'s "Also built"
  carries its own `h2` with the same classes for this reason).
  `createMdxComponents` maps **both** `h2` and `h3` to one renderer: content uses
  `###` today, but an unmapped `##` emits a bare unstyled `h2`.
- Preflight resets `margin:0` on `*` and `font-size/weight: inherit` on `h1–h6`,
  so a `span→h2` swap is pixel-neutral *provided* the element sits in a flex or
  grid parent (blockified either way). Verified, don't re-derive.

## SEO/publishing plumbing (P2, 2026-08-26)

- **No `SITE_URL`/`metadataBase` existed before this pass.** `src/lib/site.ts` now owns it
  (`NEXT_PUBLIC_SITE_URL` env var, placeholder domain fallback) and `layout.tsx`'s
  `metadataBase` derives from it — anything needing an absolute URL (sitemap, robots, feed,
  OG images) imports from there, don't re-derive.
- **`next/og`'s `ImageResponse` can't use `next/font` or CSS variables** — it needs raw font
  ArrayBuffers. `src/lib/og-fonts.ts` fetches Libre Caslon Display + JetBrains Mono from the
  Google Fonts CSS2 API, scoped to the actual text being rendered (keeps the fetch small).
  It must never throw — wrap in try/catch and return `[]` on failure, so a Fonts API outage
  degrades to satori's default font instead of 500ing the OG route. Both `opengraph-image.tsx`
  files share this one helper; don't duplicate the fetch logic.
- `generateMetadata` on `notes/[slug]/page.tsx` and `work/[slug]/page.tsx` intentionally only
  set `title`/`description` — no `openGraph`/`alternates` fields on either. Match that when
  extending, don't "complete" one without the other.
- Route-handler segment convention: `next/og` image files (`opengraph-image.tsx`) at a
  dynamic route fall back gracefully by importing and calling the parent/site-level image's
  render function directly (not by redirecting) when the slug doesn't resolve.

## P3 craft/composition (2026-08-26) — design-review doc goes stale fast

- **Always verify a design-review finding against current code before implementing it.**
  Two of six §10-15 items (§11 card alignment, §13 `ch`-measure) were already fixed by
  commits that landed *after* the review's base commit but *before* this branch — the doc
  never got updated. Caught by direct `Read`/`git show`, not by trusting a scout summary
  that paraphrased current code. Cost: near-zero (one extra read pass) vs. a wasted
  implementer round re-fixing something already fixed.
- **`.navlink`'s hover-only underline (`::after`, `bottom:-5px`) and Tailwind's static
  `underline underline-offset-4` don't compose** — combining them on one link produces a
  visible double-line on hover (two different vertical offsets, both visible). If a link
  needs a persistent underline, drop `navlink` entirely rather than stacking it.
- **A `Link`/`a` with no explicit color class falls through to the base `a { color:
  var(--link) }` rule in `globals.css`** (the sitewide default link color) — not to `text-faint`,
  not to a parent's `--acc`. Any link meant to carry a plot's accent needs its own
  `style={{ color: accent }}`, matching the convention already used by the "More from"
  link on note pages.
- **Block-level `<span>`/`<div>` text can visually overflow its own box with no layout
  signal in `getBoundingClientRect()`** — a block element's rect reports its box width
  (which fills the parent), not the rendered text's actual extent, so "does this overflow"
  math from computed styles alone can be wrong. A screenshot after `scrollIntoView` settled
  a case where font-size math predicted overflow that didn't actually occur.

## P4 animation timing (2026-08-26)

- **The count-up on training figures (`count-up-figure.tsx`, `COUNT_EASE`) is intentionally
  kept** — design-review §16 recommended cutting it, but the user explicitly wants the
  current front-loaded easing (reaches near-final value fast, then settles). Don't remove
  it in a future pass without re-confirming with the user first.
- **A `motion` `transition={{ duration, ease }}` value is a plain JS object passed straight
  to the animation library** — not a Tailwind CSS class, so the "prerendered HTML lies,
  verify computed style in a browser" trap that applies elsewhere in this repo does NOT
  apply here. Typecheck/lint plus reading the literal back is sufficient signal for a pure
  duration/easing constant change.

## P5 motion polish (2026-08-26)

- **`whileTap` beats CSS `:active` on any element motion already controls.** Same
  "second transform wins silently" trap as hover (P4/scroll-linked-motion section)
  applies to press states too: `entry-card.tsx`/`entry-row.tsx`/`note-index-row.tsx`/
  `project-index-row.tsx`'s outer `MotionLink` carries `whileHover`, so a CSS
  `:active{transform:scale()}` on the same element would silently lose to motion's
  inline style. Added a `tap` variant (sibling to `hover`) in `motion.ts` instead and
  wired `whileTap="tap"`. Plain, non-motion-controlled elements (`.navlink`,
  `theme-toggle.tsx`'s outer `<button>` — only its child pip is motion-driven) got real
  CSS `:active` rules; the file's existing blanket `prefers-reduced-motion` block
  already covers new CSS transitions, no per-rule media query needed.
- **Hover-in duration ≠ entrance duration on the same variants object.** `entryCardVariants`
  and `noteRowVariants` each carry both a `show` (entrance, 0.7s/0.5s) and a `hover` key —
  tightening "hover timing" means touching only `hover`, `show` is a different animation
  that happens to live in the same object. Don't pattern-match on the variable name alone.
- Hover-in tightened 0.4–0.6s → 0.25s (`entryCardVariants`, `entryRuleVariants`,
  `entryPipVariants`, `idxRowVariants`, `idxArrowVariants.hover.x` only — not `.opacity`,
  `noteRowVariants`, `engRowVariants`, `engRuleVariants`). Color-only hovers (all the
  `*TitleVariants`/`*NumVariants`, 0.35s) and `togglePipVariants` were left alone —
  color transitions and the theme toggle weren't part of this pass.
- **`AnimatePresence` in `layout.tsx` alone races the App Router.** `layout.tsx` doesn't
  remount on navigation, so `usePathname()` read there updates one render *after* the new
  route's `children` have already landed — for one commit the old `key` shows new content
  with no animation, THEN the key changes and exit/enter fires on content that's already
  swapped. Symptom: a visible flash-in → fade-to-blank → fade-in-again on every nav.
  Fix: put the pathname-keyed `m.div` in `app/template.tsx` instead, which Next.js *does*
  remount fresh per navigation — `usePathname()` and `children` then arrive atomically.
  Keep `AnimatePresence` itself in the persistent layout (a plain wrapper, no key logic)
  so it can see the template instance change. Verified by sampling `main`'s children's
  computed `opacity`/`filter` via `requestAnimationFrame` across a real click — screenshots
  are too coarse to catch a ~250ms race, don't trust one for this class of bug.
- **Even fixed, the `exit` animation on that `m.div` never plays** — the App Router swaps
  the outgoing page before `AnimatePresence` gets a two-phase removal to intercept, so an
  old page just holds at rest until the new one is ready. Don't add an `exit` prop back
  without re-verifying it actually fires; it silently does nothing today. Only `initial`→
  `animate` (the enter fade+lift) is real.

## Verifying in a browser (additions)

- **Chrome on Windows won't size a window below ~501px.** `resize_page` to 390
  silently gives you 501, which is still under `sm` so mobile styles look right
  while wrap behaviour does not. Use `emulate` with `viewport: "390x844x3,mobile,touch"`.
- **`html`/`body` carry `transition: background 0.5s`.** Measuring contrast right
  after toggling `.dark` samples a mid-transition colour — you get a background
  that matches no token (e.g. `#312c26`) and invented failures. Wait ≥1200ms, and
  assert `getComputedStyle(document.body).backgroundColor` is the real token first.
- A dev server whose `.next` was deleted underneath it 500s on every route and
  does not recover. Don't `rm -rf .next` while one is running — start a second on
  another port instead.

## P6 mobile density (2026-08-26) — measure before you diagnose

**The mobile height budget, measured at 390x844x3 (light, post-P6).** Keep this
current; it is the cheapest way to know whether a "feels crowded" report is real
and where it comes from:

| Page | Total | Dominant block |
|---|---|---|
| `/` | 3507px (4.2 vh) | note StaggerGroup 1092px; IdentityBand 634; HomeTrainingBand 634 |
| `/about` | 4034px (4.8 vh) | **IntroBand 2890px — 70% of the page** |
| `/notes` | 1914px (2.3 vh) | note rows 1411px |
| `/work` | 1460px (1.7 vh) | GithubActivityBand 477px (was 2723) |

The lesson that cost the most this run: **three separate "obvious" diagnoses of
mobile crowding were all wrong, and one browser measurement pass settled it.**

- *Wrong*: "`clamp(0px, Nvw, max)` gaps collapse on mobile." They don't — every
  spacing clamp on the four pages has a real floor (28–70px). Only `.stagger-1/2/3`
  goes to 0, and that is deliberate: they are homepage *grid column* offsets, and
  the stagger is meaningless once the grid is one column. Don't "fix" them.
- *Wrong*: "display type floors are too big." Only one was — `display-about`, whose
  h1 is a 16-word sentence where its siblings carry 2–6 words. `display-xl` measured
  2 lines and `display-lg` 1 line at their floors; they are fine.
- *Right, and only visible by measuring*: prose across all four pages totals under
  one viewport. The crowding was two **content bands** eating 3+ viewports each.

So: for any density complaint, run the height budget first. Per-class font-size
arithmetic predicts wrap counts badly, and gap math tells you nothing about which
block is actually tall.

**Heatmap mobile layout (`github-heatmap.tsx`).** Weeks-as-columns at every width,
`auto-cols-[14px]` below `sm` and `auto-cols-[minmax(0,1fr)]` + the
`--heatmap-max-w` cap at `sm:`, wrapped in `overflow-x-auto sm:overflow-x-visible`
with `overscrollBehaviorX: contain`. Two things are load-bearing and easy to break:

- The day-label gutter is `sticky left-0 z-10 bg-bg`. **`bg-bg` is not decoration** —
  without an opaque background the cells scroll visibly under the labels.
- Initial `scrollLeft = scrollWidth` (right-anchored) is what makes the band land on
  the most recent weeks instead of a year ago. Re-run it when `days` changes.

The keyboard contract is unchanged and deliberately **semantic, not visual**:
Left/Right is ±1 week even though weeks are now columns at all widths.

**Running a second dev server is harder than the old note implies.** `next dev`
refuses a second instance from the same project dir (lockfile keyed by `distDir`,
and there is no `--dist-dir` CLI flag), and Turbopack rejects `node_modules` reached
through a junction. What works: copy the working tree + `node_modules` to a temp dir
and run `next dev -p <port>` there. Still never `rm -rf .next` under a live server.

**A brand-new arbitrary Tailwind v4 utility did NOT hit the Turbopack regeneration
trap here** (`auto-cols-[14px]` computed to a real 14px on a fresh server). The trap
is real but is not universal — check, don't assume either way.

## P7 visual overhaul (2026-09-05) — the imagery layer

**The display face is Libre Caslon Display**, via `--font-display-serif` in
`layout.tsx`. Weight 400 / style normal only; there is no italic cut and none is
needed (every italic on the site is Spectral). **Changing the display face is a
5-file change, not 1**: `src/lib/og-fonts.ts` fetches the family *by its literal
name* from the Google Fonts CSS2 API, and both `opengraph-image.tsx` files
hardcode the same string as a `fontFamily`. A missed rename degrades every social
card to satori's default **silently** — no build error, no runtime error. Verify a
font rename by rendering an actual OG PNG, not by reading the diff.

**Where the site's images live.** `public/mandareen/` (18 screenshots, dark UI,
intrinsic 2551x1375) is the only real product imagery; `src/components/project-gallery.tsx`
owns them as **static imports** in a `PROJECT_GALLERIES` map keyed by project slug,
so `next/image` derives width/height/blurDataURL and the band has zero CLS. Add a
project's plates there, not in MDX. `ASSETS.md` at the repo root is the standing
list of what is still missing (path, dimensions, aspect, page, required subject) —
update it when a slot is filled or added.

**Dark screenshots on warm paper: frame, never bleed.** Plates sit on `--panel`
with a `--rule` hairline and the caption below in `.margin-copy` (Spectral, not
`.label-mono` — that class is 11px *uppercase* and destroys a full-sentence
caption). Never run a dark screenshot full-bleed and never tint it toward the
project accent: the first breaks the page's theme lock, the second misrepresents a
real product. Plates are `min(720px,88vw)`; at 420px a 2551px-wide screenshot is
illegible.

**`AssetSlot` (`src/components/asset-slot.tsx`) is the honest placeholder** — a
plain server component that reserves an exact `aspect-ratio` and names the intended
subject and dimensions. It carries no motion on purpose; the caller supplies the
reveal/parallax so composition is tuned before the real asset lands, and swapping
in `next/image` is one line.

**`aspect-ratio` derives height from *width*, so cap the width to control the
height.** An uncapped `4/5` slot in the hero's right column measured 467x583 and
pushed the primary CTA 24px below a 781px viewport. `max-w-[clamp(240px,26vw,400px)]`
on the wrapper is load-bearing, not styling.

## The homepage horizontal pan (`plot-spine.tsx`)

Geometry is **solved from constants, never measured at runtime**: `PANEL_VW` ×
`PANEL_COUNT` is the track width, and because a CSS percentage `translateX`
resolves against the element's *own* width, the travel is
`(trackVw - 100) / trackVw * 100` percent. Retuning `PANEL_VW` keeps everything
correct with no hand-edited numbers.

Two things are load-bearing:

- **The section must be full-bleed** (`-mx-[clamp(24px,6vw,120px)]`, cancelling the
  page wrapper's padding). The travel math assumes the track starts at `x=0`; inside
  the padded wrapper it starts one padding-width in, and the last panel finished
  ~106px past the right edge with its content clipped.
- **Keyboard focus needs an explicit scroll handler.** All four panels are in the
  DOM but three are translated outside an `overflow-hidden` sticky box, so no
  ancestor can satisfy the browser's native scroll-into-view horizontally — tabbing
  into panel 3 focuses something invisible. `revealPanel` converts a panel index to
  the page offset that centres it, since the pan's x is a pure function of scroll y.

The pan renders only when motion is not reduced (the whole tall wrapper is absent,
not just hidden) and is `hidden md:block` on top of that, so mobile pays nothing.
`CompactList` is the fallback for both cases. This section is **shorter** than the
320vh vertical scrub it replaced.

## Ambient layer and plot marks

`src/components/ambient-layer.tsx` is mounted once as the first child of `<body>`:
`fixed inset-0 pointer-events-none z-[60]`, an `feTurbulence` grain at 0.04 plus a
radial warm wash at 0.025, no animation. **`z-[60]` is deliberate — it must sit
*above* the sticky header**, which is opaque; below it, the grain stops at a hard
line across the top of every page.

`src/components/plot-mark.tsx` draws one abstract SVG mark per plot, sharing a
corner-tick frame with a unique interior glyph. Reduced motion needs a **manual**
branch returning plain `<path>` elements: `pathLength` is neither a transform nor
opacity, so `MotionConfig reducedMotion="user"` does not cover it — and simply
skipping the animation would leave `initial={{ pathLength: 0 }}` rendering the mark
permanently blank.

## `/work` and `FeaturedProject` shape (post-P7)

`FeaturedProject` has **no size variants**. Exactly one project (the flagship) gets
it, once per page, on both `/` and `/work`; the old `size="secondary"` block was
deleted along with the hairline "Also built" list. `/work`'s rhythm now comes from
alternating widths — narrow flagship, full-bleed `ProjectGallery` band, then a
`grid-cols-12` index with 7/5/5/7 spans where only the wide cells carry media.
Giving every cell an `AssetSlot` would read as four grey boxes.

`/work` and `/work/[slug]` both have OG image routes now, cloning the
`notes/[slug]` pattern. Remember Next 16's `params: Promise<...>` must be awaited.

## P8 rail and composition patterns (2026-09-05)

### The rail fits in padding that already exists — except in the pan

`--rail-w: clamp(44px,4.5vw,72px)` against a page gutter of
`px-[clamp(24px,6vw,120px)]` (61px at a 1024 viewport). Nothing is inset for
the rail, which matters: insetting would put every pan panel on
`calc(100vw - var(--rail-w))` and reopen the travel arithmetic.

The pan is the exception, because it deliberately escapes that gutter — its
panel content sat at 33px under a 47px rail. Panels carry
`lg:pl-[calc(var(--rail-w)+clamp(20px,3.2vw,48px))]`; `box-sizing: border-box`
means the panel stays 42vw and the arithmetic is untouched.

The rail paints **no ground**. It did briefly, to stay legible over colour
bands; the bands are gone and the page has exactly one ground, so there is
nothing for it to disagree with.

### Pan end-state overhang is the scrollbar

At a 1442px client width the last panel finishes 15px past the right edge —
exactly the scrollbar. `vw` units include the scrollbar; the element does not.
Hidden inside the last panel's trailing padding. Do not "fix" it by changing
`TRAVEL_PCT`.

### `LineReveal` is per word, deliberately

`src/components/line-reveal.tsx`. Line splitting needs DOM measurement, a
resize listener and a hidden copy of the text to measure against, for an
effect indistinguishable at display sizes. Two non-obvious constraints:

- The word mask is **`inline-block`, never `inline-flex`**. An inline-flex mask
  makes every word a flex container and `innerText` — what a copy of a
  selection actually yields — inserts a line break between them, so the
  headline pastes one word per line. `textContent` looks fine either way, so
  check `innerText`.
- The mask carries `pb-[0.14em] mb-[-0.14em]` so `overflow-hidden` does not
  slice descenders.

It animates `y` + opacity, which `MotionConfig reducedMotion="user"` covers
(unlike `clip-path`), and fires on `whileInView` — unlike `Reveal`, which is
mount-triggered.

`viewport={{ once: true }}` does **not** strand a heading that was already
scrolled past at mount. A review raised this; measured directly by reloading
`/` at `scrollY 2200` (hero h1 above the viewport): the words sit translated
122px inside their masks, and go to `transform: none` the moment the heading
scrolls back into view. IntersectionObserver delivers an initial `false` and
keeps watching; `once` only stops watching after the first *hit*.

### `/work` index (post-P8)

`IndexPreview` owns hover state because the hovered row and the reacting frame
are siblings; `ProjectIndexRow` is typographic only now and takes `onActivate`
(pointer *and* focus). The frame is **sticky in its own column**, not fixed —
fixed would join the header and rail in the z-index conversation for nothing.
The two bookend `AssetSlot`s are gone; the frame is where the four covers in
`ASSETS.md` land, with no code change needed.

### Known follow-up, not fixed

`Reveal` (`src/components/reveal.tsx:27`) is **mount-triggered**
(`initial="hidden" animate="show"`), not scroll-triggered, so on a 14-viewport
homepage most reveals fire unseen. Fixing it changes timing across ~40 call
sites.

### Height budget

Homepage at 390x844 is back to roughly the 3425px baseline now the bands and
their vertical padding are gone. No horizontal document scroll at any width
tested; the rail is `display:none` below `lg`.

## P8b colour bands removed, one radius scale added (2026-09-05)

### The bands were tried and reverted — do not re-propose them

Alternating section grounds (`.invert-band`, `Band`, `useActiveBand`) shipped
and came straight back out. Two reasons, and the second is the reusable one:

1. The alternation read as rough rather than as punctuation, and the light
   band on a dark page was uncomfortable to look at.
2. **A full-height element cannot take its colour from a sample at the top of
   the viewport.** The side rail is a viewport tall; its band was decided by an
   IntersectionObserver watching a strip the height of the header. At every
   boundary the rail sat as a light stripe down the left of a dark section.
   That is wrong in kind, not in degree — no amount of `rootMargin` tuning
   fixes it, because the rail spans two bands at once.

If section separation comes up again, the site's existing vocabulary is
hairline rules and spacing, and that is what it went back to.

### The corner scale: `--corner` / `--corner-sm`

`globals.css`, two steps, and two is the whole system. **10px** for anything
that encloses content (asset slots, gallery plates, the `/work` preview
frame); **6px** for small marks (heatmap cells, legend swatches, the plot
accent bar, the inspector swatch). Call sites use
`rounded-[var(--corner)]`.

Named `--corner`, **not** `--radius`: Tailwind v4 owns the `--radius-*`
namespace for its own `rounded-*` utilities, so declaring `--radius-sm` on
`:root` silently retargets `rounded-sm` sitewide.

Three standing exclusions:

- **Circles and pips** keep `rounded-full` and are outside the scale.
- **Hairline rules** — `border-t/b/l/r` alone — get nothing. They are lines,
  not boxes.
- **SVG chart bars stay square.** `weekly-volume.tsx` and
  `home-weekly-volume.tsx` draw into a `viewBox="0 0 100 40"` with
  `preserveAspectRatio="none"`, so x and y scale by wildly different factors
  (~17.5 vs ~2.5 at desktop). Any `rx`/`ry` renders as visibly elliptical
  corners, and would swallow the 0.6-unit floor a zero week draws.

An **inner** frame takes the smaller step even when it is a container: the
screenshot inside a gallery plate is 6px inside the plate's 10px, because an
inner radius equal to its frame's reads as thicker at the corners.

### Checking the scale held

Rather than grepping for `rounded-`, walk the rendered DOM for boxes that are
bordered on all four sides or filled and report any left at `0px`:

```js
[...document.querySelectorAll('main *')].filter(el => {
  const cs = getComputedStyle(el);
  const bordered = ['Top','Right','Bottom','Left'].every(s => parseFloat(cs['border'+s+'Width']) > 0);
  return (bordered || cs.backgroundColor !== 'rgba(0, 0, 0, 0)')
    && cs.borderTopLeftRadius === '0px';
});
```

The only legitimate hits are the GitHub heatmap's `bg-bg` sticky label masks —
page-coloured scroll backdrops, not containers.

## P9 the rail is the nav from lg up (2026-09-05)

`SideRail` (`src/components/side-rail.tsx`) is the **primary navigation** at
`lg` and above, not decoration. `SiteHeader` is `lg:hidden` and exists only
below `lg`, where there is no rail. Exactly one of the two is in the
accessibility tree at any width - verify with a snapshot, not by reading
classes.

They used to both render: the rail fixed at `y0 h100vh z-30`, the header
sticky at `y0 h49 z-20`, so the rail's label sat on the wordmark. Two pieces
of chrome claiming one corner is not a z-index problem; stacking only picks
which one loses.

**The rail's width is coupled to the page gutter.** `--rail-w` is
`clamp(52px, 5vw, 76px)` against the page wrapper's
`px-[clamp(24px,6vw,120px)]`. The two clamps are paired on purpose so the rail
is strictly narrower than the gutter at every width it is shown at. The margin
is tightest at exactly 1024: **61px gutter less 51px rail is 10px.** Anything
that bleeds left out of the leftmost content column has to fit in that 10px or
it slides under the rail and its left corners render as a square cut. A
viewport-scaled clamp will not fit; use a fixed value of 8px or less. This is
why `ProjectIndexRow`'s hover plate uses `-mx-2 px-2` and not a clamp.

Nothing is inset for the rail. `PlotSpine`'s panels pad themselves past it
with `lg:pl-[calc(var(--rail-w)+...)]`; the pan still resolves `PANEL_VW`
against `100vw` and its travel arithmetic is untouched. Do not "fix" this by
insetting the page.

Rail labels are `[writing-mode:vertical-rl]` with **no rotation**, so the
column reads in the same direction as the DOM order and the page.

## P9b where a container is allowed (2026-09-05)

The homepage has exactly one card: `IdentityBand`, `--panel` ground, `border
border-hair`, `rounded-[var(--corner)]`. It earns it by changing subject - the
rest of the page is work, that block is the person. `HomeTrainingBand`
directly below it deliberately keeps a plain hairline; two identical plates
stacked is a card kit, not a hierarchy.

`--panel` is the site's one raised surface (`#f4efe6` on `#e8e2d5` light,
`#221d17` on `#191510` dark) and `--dim`/`--faint` are already pinned against
it, so text on a new panel needs no fresh contrast work.

Sweep for missed containers by walking the rendered DOM for boxes over 40x24
that are filled or fully bordered and still at `borderTopLeftRadius: 0px` -
grepping for `rounded-` misses anything styled indirectly.

## Life notes: scrapbook layout + note photos

`notes/[slug]/page.tsx` branches on `plotSlug === "life"` into a `.scrapbook`
grid (globals.css, `@layer components`); every other plot keeps article +
`MarginNote`. MDX `<Stamp>` / `<Photo>` live in `src/components/note-photos.tsx`,
registered in the shared MDX map, so they also render (inline, static) on
`/work`. No `src` → labelled placeholder. `<Photo slides={[{src, alt, caption}]} />`
turns the wide photo into a scroll-snap carousel (`photo-carousel.tsx`):
slides are server-rendered children, the client part only tracks the index
from `scrollLeft`, so swipe, buttons and keys all update the caption.

Traps hit building it:
- **Grid auto-placement attaches a column-3 item to the row of the element
  BEFORE it** (the cursor only moves forward). So gutter anchors span
  `1 / -1` at zero height and offset the print with
  `calc(50% + var(--measure) / 2 + var(--gap))` instead of sitting in columns 1/3. Any `ch`
  in that offset must resolve on an element at the prose font-size — wrap
  smaller text (margin-copy is 14px) in a plain div.
- **Don't put z-index on the anchor.** It makes each anchor a stacking
  context and traps `Draggable`'s raise-on-grab inside it.
- `Draggable` keeps `position` in CSS, not inline, so the gutter rule can
  override it to `absolute`. Drag is pointer events, not motion `drag` —
  providers load `domAnimation`, which has no drag feature.

Chapters: in a life note, `##` renders as a numbered chapter (`h2.chapter`,
Roman numeral via CSS counter on `.scrapbook`); `###` keeps the mono label.
`rehypeChapterIds` (src/lib/chapters.ts) gives every h2 `id="chapter-N"`, and
the transform's `extractChapters` reads the same titles from the raw MDX for
the index nav (shown at 2+ chapters, outside the article so the grid doesn't
grab it). The two count independently: ATX `##` only. Changing the plugin
means bumping the `#chapters-vN` tag in the compileMDX cache key.

Note media: every Stamp/Photo/slide renders through `Pic` (note-photos.tsx), so a
new media kind belongs there. Video is detected by `src` extension (`isVideo`),
which must stay in that server file: a helper exported from a "use client"
module can't be called from a server component. A stamp zoom's video plays
unmuted only because `play()` runs in the click's layout effect (inside user
activation). Moving it to a plain effect or a timeout loses the sound.
