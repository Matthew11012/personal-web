type HastNode = {
  type: string;
  tagName?: string;
  properties?: Record<string, unknown>;
  children?: HastNode[];
};

/** Gives each h2 the id `chapter-N` (N from 1, document order) so the chapter
 * index can link to it. Hand-rolled walk: not worth a unist-util-visit dep. */
export function rehypeChapterIds() {
  return (tree: HastNode) => {
    let n = 0;
    const walk = (node: HastNode) => {
      if (node.type === "element" && node.tagName === "h2") {
        node.properties = { ...node.properties, id: `chapter-${++n}` };
      }
      node.children?.forEach(walk);
    };
    walk(tree);
  };
}

/** Titles of the `## ` lines in raw MDX, in order, outside fenced code. Must
 * count the same h2s rehypeChapterIds sees. ponytail: ATX headings only —
 * setext (`---` underline) or JSX-authored h2s would desync the ids. */
export function extractChapters(content: string): string[] {
  const titles: string[] = [];
  let fence: string | null = null;
  for (const line of content.split(/\r?\n/)) {
    const f = /^ {0,3}(`{3,}|~{3,})/.exec(line);
    if (f) {
      if (!fence) fence = f[1][0];
      else if (f[1][0] === fence) fence = null;
      continue;
    }
    if (fence) continue;
    const m = /^ {0,3}##[ \t]+(.+?)(?:[ \t]+#+)?[ \t]*$/.exec(line);
    if (!m) continue;
    titles.push(
      m[1]
        .replace(/\[\[([^\]|]*)\|([^\]]*)\]\]/g, "$2")
        .replace(/\[\[([^\]]*)\]\]/g, "$1")
        .replace(/[*_`]/g, "")
        .trim(),
    );
  }
  return titles;
}
