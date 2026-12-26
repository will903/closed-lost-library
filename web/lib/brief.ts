import { parseDocument } from "htmlparser2";

export const maxBytes = 250_000;
type Run = { text: string; href?: string; strong?: boolean };
type Block = { kind: "heading" | "paragraph" | "item"; runs: Run[] };
export type Brief = { name: string; blocks: Block[] };
export type Attachment = Brief & { uploaded: string };
export type Attachments = Record<string, Attachment | undefined>;

const containers = new Set([
  "html",
  "body",
  "article",
  "main",
  "section",
  "div",
  "header",
  "footer",
  "aside",
  "ul",
  "ol",
  "table",
  "tbody",
  "thead",
  "tfoot",
  "tr",
  "dl",
  "figure",
]);
const paragraphs = new Set([
  "p",
  "blockquote",
  "pre",
  "li",
  "dt",
  "dd",
  "figcaption",
  "caption",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
]);
const inline = new Set([
  "a",
  "strong",
  "b",
  "i",
  "em",
  "u",
  "span",
  "small",
  "mark",
  "code",
  "time",
  "td",
  "th",
  "sup",
  "sub",
]);

function safeLink(raw: string) {
  if (!raw || raw.length > 2048 || /[\s\p{Cc}\\]/u.test(raw)) return;
  if (/^mailto:[^@?&#]+@[^@?&#]+$/i.test(raw) && !raw.includes("%")) return raw;
  if (/^tel:\+?[\d().-]+$/i.test(raw)) return raw;
  if (!/^https?:\/\//i.test(raw)) return;
  try {
    const url = new URL(raw);
    if (!url.username && !url.password) return url.href;
  } catch {
    return;
  }
}

// Keep only structured text. No source markup or arbitrary attributes reach React.
export function parseBrief(name: string, raw: string): Brief {
  if (
    typeof name !== "string" ||
    name.length > 255 ||
    /[\/\\\p{Cc}]/u.test(name) ||
    !/[.]((html?)|txt)$/i.test(name) ||
    typeof raw !== "string" ||
    raw.includes("\0") ||
    new TextEncoder().encode(raw).length > maxBytes
  )
    throw Error("Invalid file");
  const blocks: Block[] = [];
  let block: Block = { kind: "paragraph", runs: [] };
  function flush(kind: Block["kind"] = "paragraph") {
    if (block.runs.some((r) => r.text.trim())) blocks.push(block);
    block = { kind, runs: [] };
  }
  if (/\.txt$/i.test(name)) {
    block.runs.push({ text: raw.trim() });
  } else {
    let count = 0,
      linkChars = 0;
    function walk(
      nodes: ReturnType<typeof parseDocument>["children"],
      depth = 0,
      href?: string,
      strong = false,
    ) {
      if (depth > 40) throw Error("Too deeply nested");
      for (const node of nodes) {
        if (++count > 5000) throw Error("Too complex");
        if (node.type === "text") {
          const text = node.data.replace(/\s+/g, " ");
          if (text.trim() || block.runs.length) {
            // Nested formatting can repeat the same href over many text runs.
            linkChars += href?.length ?? 0;
            if (linkChars > maxBytes) throw Error("Too many links");
            block.runs.push({ text, href, strong });
          }
          continue;
        }
        if (node.type !== "tag") continue;
        const tag = node.name;
        if (tag === "br") {
          block.runs.push({ text: "\n" });
          continue;
        }
        if (containers.has(tag) || paragraphs.has(tag)) {
          flush(
            /^h[1-6]$/.test(tag)
              ? "heading"
              : tag === "li"
                ? "item"
                : "paragraph",
          );
          walk(node.children, depth + 1, href, strong);
          flush();
        } else if (inline.has(tag)) {
          if ((tag === "td" || tag === "th") && block.runs.length)
            block.runs.push({ text: " · " });
          walk(
            node.children,
            depth + 1,
            tag === "a" ? safeLink(node.attribs.href) : href,
            strong || tag === "strong" || tag === "b" || tag === "th",
          );
        }
      }
    }
    walk(parseDocument(raw).children);
  }
  flush();
  if (!blocks.length) throw Error("No readable content");
  return { name, blocks };
}
