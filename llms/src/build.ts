import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

import { walkNavigation, type WalkItem } from "./generator.ts";
import { expandOpenApi } from "./openapi.ts";

const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url));
const DOCS_ROOT = join(SCRIPT_DIR, "..", "..");
const SITE_URL = "https://upstash.com/docs";

const LLMS_TXT = join(DOCS_ROOT, "llms.txt");
const LLMS_FULL_TXT = join(DOCS_ROOT, "llms-full.txt");

// Directories under docs/ that aren't published as pages — skipped by the
// orphan-MDX scan.
const SKIP_DIRS = new Set([
  "node_modules",
  ".git",
  ".github",
  ".claude",
  ".skill-studio",
  "_snippets",
  "llms",
  "logo",
]);

/**
 * Pages emitted in llms-full.txt as a single bullet line (same format as
 * llms.txt) instead of a full page block. They're individually short but
 * collectively expensive, and they're tutorials or per-symbol references
 * — high token cost, low reference value when pre-bundled. The bullet
 * still surfaces title, description, and URL so an AI can fetch the page
 * if it needs the full body.
 *
 * Patterns:
 *   - SDK command reference pages (one per Redis command, per language)
 *   - Quickstarts (framework walkthroughs)
 *   - Examples and recipes (long code-heavy tutorials)
 *   - Redis tutorials (long code-heavy walkthroughs)
 */
const FULL_TXT_SKIP = [
  /^[^/]+\/sdks\/[a-z][a-z0-9-]*\/commands\//,
  /(^|\/)(quickstarts|examples|recipes)\//,
  /^redis\/tutorials\//,
];

/**
 * Preamble injected at the top of both llms.txt and llms-full.txt. Points
 * coding agents at the get-started playbook first, then surfaces the rest of
 * the agent tooling. Inlined here (rather than
 * referencing a `_snippets/` file) so the text always lands in the generated
 * output.
 */
const PREAMBLE = `## Start here

- [Set up Upstash in your agent](https://upstash.com/get-started.md): the agent playbook for installing the remote Upstash MCP server and the Upstash skills. From a terminal, run \`npx -y upstash@latest setup --<agent> --yes\` with the flag for your agent: \`--claude\`, \`--codex\`, \`--cursor\`, \`--gemini\`, \`--vscode\`, \`--copilot\` or \`--opencode\`.

<Tip>
  Upstash also provides an MCP server (/docs/agent-resources/mcp) to manage and debug your Upstash resources directly from an agent, and an agent-friendly CLI (/docs/agent-resources/cli) for your terminal or CI/CD pipelines.
</Tip>`;

/**
 * The Docs7 search every Docs7 site serves, in the same words as the llms.txt
 * Docs7 generates. This custom file replaces that one, so it lists the search
 * itself.
 */
const SEARCH_SECTION = `## Search

Search these docs: GET ${SITE_URL}/search?q=<query> returns JSON { results: [{ href, title, heading, snippet, tab }] }. Append .md to any page href for its markdown.`;

interface Entry {
  title: string;
  /** Site-relative path without leading slash, e.g. `agent-resources/cli`. */
  path: string;
  /** First-paragraph description used in llms.txt bullets. */
  shortDescription?: string;
  /**
   * The page body as it appears in llms-full.txt. For MDX pages this is the
   * frontmatter-stripped file body. For OpenAPI operations it's a synthesized
   * block: `<spec-source> <method> <api-path>\n<description>`.
   */
  fullBody: string;
  /**
   * Determines the blank-line spacing used in llms-full.txt: MDX pages get
   * three blank lines between Source and body, OpenAPI ops get one.
   */
  kind: "mdx" | "openapi";
}

const entries: Entry[] = [];
const openApiSpecs: { url: string }[] = [];

addMdxEntry("README");

let currentGroupDepth = 0;

for (const item of walkNavigation({ docsRoot: DOCS_ROOT })) {
  handle(item);
}

addOrphanMdxFiles();
entries.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));

writeLlmsTxt();
writeLlmsFullTxt();

console.log(`Wrote ${LLMS_TXT}`);
console.log(`Wrote ${LLMS_FULL_TXT}`);

function handle(item: WalkItem): void {
  if (item.type === "group") {
    currentGroupDepth = item.depth;
    return;
  }

  if (item.type === "openapi") {
    for (const op of expandOpenApi(DOCS_ROOT, item.source, item.directory)) {
      entries.push({
        title: op.title,
        path: op.path,
        shortDescription: firstParagraph(op.description),
        fullBody: openApiBody(item.source, op.method, op.apiPath, op.description),
        kind: "openapi",
      });
    }
    if (item.directory && currentGroupDepth === 2) {
      openApiSpecs.push({ url: `${SITE_URL}/${item.source}` });
    }
    return;
  }

  // type === "page"
  entries.push({
    title: item.metadata.title,
    path: item.path,
    shortDescription: firstParagraph(item.metadata.description),
    fullBody: item.content,
    kind: "mdx",
  });
}

function addMdxEntry(path: string): void {
  const filePath = join(DOCS_ROOT, `${path}.mdx`);
  if (!existsSync(filePath)) return;
  const raw = readFileSync(filePath, "utf-8");
  const { metadata, body } = parseFrontmatter(raw);
  entries.push({
    title: metadata.title || titleFromBasename(path),
    path,
    shortDescription: firstParagraph(metadata.description),
    fullBody: body,
    kind: "mdx",
  });
}

function addOrphanMdxFiles(): void {
  const seen = new Set(entries.map((e) => e.path));
  walkMdx(DOCS_ROOT);

  function walkMdx(dir: string): void {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (entry.name.startsWith(".")) continue;
      const abs = join(dir, entry.name);
      if (entry.isDirectory()) {
        if (SKIP_DIRS.has(entry.name)) continue;
        walkMdx(abs);
        continue;
      }
      if (!entry.name.endsWith(".mdx")) continue;
      const rel = relative(DOCS_ROOT, abs).replace(/\.mdx$/, "");
      if (seen.has(rel)) continue;
      seen.add(rel);
      addMdxEntry(rel);
    }
  }
}

function writeLlmsTxt(): void {
  const lines: string[] = ["# Upstash Documentation", ""];
  lines.push(PREAMBLE, "");
  lines.push(SEARCH_SECTION, "");
  lines.push("## Docs", "");
  for (const e of entries) {
    const url = `${SITE_URL}/${e.path}.md`;
    lines.push(
      e.shortDescription
        ? `- [${e.title}](${url}): ${e.shortDescription}`
        : `- [${e.title}](${url})`,
    );
  }
  if (openApiSpecs.length > 0) {
    lines.push("", "## OpenAPI Specs", "");
    for (const s of openApiSpecs) {
      lines.push(`- [openapi](${s.url})`);
    }
  }
  writeFileSync(LLMS_TXT, lines.join("\n") + "\n");
}

function isExcludedFromFullTxt(path: string): boolean {
  return FULL_TXT_SKIP.some((re) => re.test(path));
}

function writeLlmsFullTxt(): void {
  // Two block kinds, mixed in alphabetical-by-path order:
  //
  //   Full page block (for normal pages):
  //     # <title>
  //     Source: <url>
  //
  //     <body>
  //
  //   Reference bullet (for paths in FULL_TXT_SKIP):
  //     - [<title>](<url>.md): <description>
  //
  // Bullets land at their natural sort position so consecutive ones form a
  // clean list. `collapseBlankRuns` squashes any 2+ blank-line runs the body
  // contributes; pages always carry leading/trailing blanks so they stay
  // visually separated from neighbours.
  const chunks: string[] = [];
  chunks.push(`${PREAMBLE}\n\n`);
  chunks.push(`${SEARCH_SECTION}\n\n`);
  for (const e of entries) {
    if (isExcludedFromFullTxt(e.path)) {
      const url = `${SITE_URL}/${e.path}.md`;
      const desc = e.shortDescription ? `: ${e.shortDescription}` : "";
      chunks.push(`- [${e.title}](${url})${desc}\n`);
      continue;
    }
    const url = `${SITE_URL}/${e.path}`;
    const body =
      e.kind === "mdx"
        ? normalizeMdxBody(e.fullBody)
        : e.fullBody.replace(/^\n+/, "").replace(/\n+$/, "");
    chunks.push(`\n# ${e.title}\nSource: ${url}\n\n${body}\n\n`);
  }
  writeFileSync(LLMS_FULL_TXT, collapseBlankRuns(chunks.join("")).replace(/^\n+/, ""));
}

/**
 * Load a file from `_snippets/`. Returns "" if the file doesn't exist so a
 * stale Snippet reference doesn't crash the build. The body is trimmed of
 * leading/trailing blank lines so it concatenates cleanly.
 */
function loadSnippet(file: string): string {
  let path = file;
  if (!path.endsWith(".mdx") && !path.endsWith(".md")) path += ".mdx";
  const fullPath = join(DOCS_ROOT, "_snippets", path);
  if (!existsSync(fullPath)) return "";
  return readFileSync(fullPath, "utf-8").replace(/^\n+/, "").replace(/\n+$/, "");
}

/** Collapse any run of 2+ blank lines down to a single blank line. */
function collapseBlankRuns(s: string): string {
  return s.replace(/\n{3,}/g, "\n\n");
}

/**
 * Normalize an MDX body for inclusion in llms-full.txt. Trims size and
 * presentational noise without losing prose:
 *   - drop leading/trailing blank lines
 *   - strip trailing whitespace on every line
 *   - rewrite `- ` bullets to `* ` and `---` HR to `***`
 *     (consistent with markdown serializer output)
 *   - rewrite internal links `/foo` → `/docs/foo` and unescape `\&` in URLs
 *   - drop `<Frame>` / `<Frame caption="…">` / `</Frame>` wrapper lines —
 *     purely visual scaffolding around images
 *   - drop image `src` URLs: `![alt](src)` → `![alt]()` and
 *     `<img alt="…" src="…long…" />` → `<img alt="…" />`
 *   - strip pre-existing `theme={"system"}` from code-fence info strings,
 *     since it's Mintlify-specific theming with no value to an LLM
 */
function normalizeMdxBody(body: string): string {
  const lines = applyVisibility(expandSnippets(expandImportedSnippets(body)))
    .replace(/^\n+/, "")
    .replace(/\n+$/, "")
    .split(/\r?\n/);
  let inFence = false;
  const out: string[] = [];
  for (const raw of lines) {
    const fenceMatch = /^(\s*```)(.*)$/.exec(raw);
    if (fenceMatch) {
      const trimmed = raw.replace(/[ \t]+$/, "");
      if (!inFence) {
        inFence = true;
        out.push(trimmed.replace(/\s*theme=\{"system"\}\s*$/, ""));
        continue;
      }
      inFence = false;
      out.push(trimmed);
      continue;
    }
    if (inFence) {
      out.push(raw.replace(/[ \t]+$/, ""));
      continue;
    }
    // Drop bare <Frame> wrappers (with or without caption attrs) so images
    // inside them stand alone. Match leading-whitespace forms too.
    if (/^\s*<Frame(\s[^>]*)?>\s*$/.test(raw)) continue;
    if (/^\s*<\/Frame>\s*$/.test(raw)) continue;

    let l = raw.replace(/[ \t]+$/, "");
    l = l.replace(/^(\s*)-(\s+)/, "$1*$2");
    if (/^---\s*$/.test(l)) l = "***";
    l = rewriteInternalLinks(l);
    l = stripImageSources(l);
    // Strip inline `<Frame …>…</Frame>` wrappers (one-line form).
    l = l.replace(/<Frame(\s[^>]*)?>/g, "").replace(/<\/Frame>/g, "");
    // If stripping leaves the line empty, drop it instead of emitting blank.
    if (l.trim() === "" && raw.trim() !== "") continue;
    out.push(l);
  }
  return out.join("\n");
}

/**
 * Replace every `<Snippet file="..." />` reference in an MDX body with the
 * referenced snippet's content. Handles both single-line and multi-line
 * forms (Mintlify MDX often wraps the attribute onto its own line). Missing
 * files are left as the original tag so the breakage is visible. Runs
 * iteratively so a snippet that itself contains a `<Snippet>` ref expands
 * — with a small depth cap to defuse accidental cycles.
 */
function expandSnippets(body: string): string {
  let out = body;
  for (let i = 0; i < 5; i++) {
    let replaced = false;
    out = out.replace(
      /<Snippet\b[\s\S]*?file=["']([^"']+)["'][\s\S]*?\/>/g,
      (match, file: string) => {
        const content = loadSnippet(file);
        if (!content) return match;
        replaced = true;
        return content;
      },
    );
    if (!replaced) break;
  }
  return out;
}

/**
 * Inline MDX snippets imported as components, the way the Docs7 markdown
 * export does: `import AgentSetup from "/_snippets/agent-setup.mdx";` plus
 * `<AgentSetup product="Redis" />` becomes the snippet's body, with each
 * `{prop}` expression replaced by the attribute's string value. The import
 * lines inside the snippet are dropped. Only self-closing tags are handled.
 */
function expandImportedSnippets(body: string): string {
  let out = body;
  const imports = [
    ...body.matchAll(/^import\s+([A-Z][\w$]*)\s+from\s+["']\/_snippets\/([^"']+)["'];?[ \t]*\r?\n?/gm),
  ];
  for (const [line, name, file] of imports) {
    const source = loadSnippet(file).replace(/^import\s.*$\r?\n?/gm, "").trim();
    if (!source) continue;
    out = out.replace(line, "");
    out = out.replace(new RegExp(`<${name}\\b([^>]*?)\\/>`, "g"), (_match, attrs: string) => {
      let content = source;
      for (const [, key, double, single] of attrs.matchAll(/([A-Za-z_$][\w$]*)=(?:"([^"]*)"|'([^']*)')/g)) {
        content = content.replace(new RegExp(`\\{\\s*${key}\\s*\\}`, "g"), () => double ?? single ?? "");
      }
      return content;
    });
  }
  return out;
}

/**
 * Apply `<Visibility>` the way the Docs7 markdown export does:
 * `<Visibility for="humans">` blocks are dropped, and the content of
 * `<Visibility for="agents">` blocks is kept, dedented, without the wrapper.
 */
function applyVisibility(body: string): string {
  return body.replace(
    /([ \t]*)<Visibility\s+for=(["'])([^"']*)\2\s*>[ \t]*\r?\n?([\s\S]*?)[ \t]*<\/Visibility>[ \t]*(\r?\n)?/g,
    (_match, indent: string, _quote: string, audience: string, content: string, newline: string | undefined) => {
      if (audience === "humans") return "";
      const lines = content.replace(/\s+$/, "").split("\n");
      const width = Math.min(
        ...lines.filter((l) => l.trim()).map((l) => /^[ \t]*/.exec(l)![0].length),
      );
      const dedented = Number.isFinite(width)
        ? lines.map((l) => (l.trim() ? indent + l.slice(width) : "")).join("\n")
        : content;
      return dedented + (newline ?? "\n");
    },
  );
}

/**
 * Strip image source URLs to shrink the bundle — AI consumers don't follow
 * image links, and badge / asset URLs run into the hundreds of bytes.
 *
 *   `![alt](https://…)` → `![alt]()`
 *   `<img src="https://…" alt="…" />` → `<img alt="…" />`
 */
function stripImageSources(line: string): string {
  let l = line.replace(/(!\[[^\]]*\])\([^)]*\)/g, "$1()");
  l = l.replace(/(<img\b[^>]*?)\s+src="[^"]*"/g, "$1");
  l = l.replace(/(<img\b[^>]*?)\s+src='[^']*'/g, "$1");
  return l;
}

/**
 * Mintlify mounts the docs site under `/docs/`, so internal links like
 * `[X](/agent-resources/cli)` are rewritten to `[X](/docs/agent-resources/cli)`
 * in the published markdown. Also unescape `\&` in link URLs (MDX often
 * writes `\&` to avoid HTML-entity ambiguity, but the upstream txt is
 * plain).
 */
function rewriteInternalLinks(line: string): string {
  return line.replace(/\]\(([^)]*)\)/g, (_match, url: string) => {
    let u = url.replace(/\\&/g, "&");
    if (u.startsWith("/") && !u.startsWith("/docs/") && u !== "/docs") {
      u = `/docs${u}`;
    }
    return `](${u})`;
  });
}

function openApiBody(
  source: string,
  method: string,
  apiPath: string,
  description: string | undefined,
): string {
  const header = `/${source} ${method} ${apiPath}`;
  return description ? `${header}\n${description}` : header;
}

/**
 * Mintlify's upstream llms.txt uses only the first paragraph of a description
 * (text up to the first blank line), with single newlines folded to single
 * spaces. Intra-paragraph multi-space runs are preserved verbatim.
 */
function firstParagraph(s: string | undefined): string | undefined {
  if (!s) return undefined;
  const firstPara = s.split(/\r?\n\s*\r?\n/)[0];
  const out = firstPara.replace(/\r?\n/g, " ").trim();
  return out || undefined;
}

/**
 * Title fallback for MDX files without a `title` frontmatter — matches
 * Mintlify's heuristic: take the basename, swap `-` for spaces, and
 * capitalize the first character only.
 */
function titleFromBasename(path: string): string {
  const base = path.split("/").pop() ?? path;
  const spaced = base.replace(/-/g, " ");
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}

function parseFrontmatter(raw: string): {
  metadata: Record<string, string>;
  body: string;
} {
  const match = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!match) return { metadata: {}, body: raw };
  const metadata: Record<string, string> = {};
  for (const line of match[1].split(/\r?\n/)) {
    const m = line.match(/^([A-Za-z_][\w-]*):\s*(.*)$/);
    if (!m) continue;
    let value = m[2].trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    metadata[m[1]] = value;
  }
  return { metadata, body: match[2] };
}
