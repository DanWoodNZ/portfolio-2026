/**
 * Unified WoodOS Rich Note Document Format (100% backward compatible with plain text `os_notes.body`).
 *
 * Plain notes remain plain text. When rich HTML, Notion-style link previews/mentions,
 * freehand doodles, or emoji stickers are present, metadata is encoded cleanly in a
 * trailing HTML comment envelope inside `body`:
 *   `<plain text fallback>\n<!--WOODOS_META_V1:{...json...}-->`
 *
 * Both Web (`WoodOSClientRoot`, `SharedNoteClient`) and iOS (`NoteEditorView.swift`)
 * read and write this exact format with zero database schema changes.
 */

export interface NoteStrokePoint {
  /** Normalized horizontal coordinate 0..1 across canvas width */
  x: number;
  /** Logical vertical pixel offset from top of note canvas */
  y: number;
}

export interface NoteStroke {
  id: string;
  color: string;
  width: number;
  points: NoteStrokePoint[];
}

export interface NoteSticker {
  id: string;
  emoji: string;
  /** Normalized horizontal center 0..1 across canvas width */
  x: number;
  /** Logical vertical center px from top of note canvas */
  y: number;
  scale: number;
  rotation: number;
}

export interface NoteLinkCard {
  id: string;
  url: string;
  mode: "mention" | "preview";
  title: string;
  description: string;
  image: string;
  favicon: string;
  siteName: string;
}

export interface WoodOSNoteMetaV1 {
  /** Sanitized rich HTML representation (headings, bold, italic, lists, checklists, inline links, mentions) */
  html?: string;
  /** Freehand doodle strokes synced between iOS and Web */
  strokes?: NoteStroke[];
  /** Draggable/scalable/rotatable emoji stickers */
  stickers?: NoteSticker[];
  /** Notion-style link mentions & bookmark preview cards */
  links?: NoteLinkCard[];
}

export interface ParsedNoteBody {
  plainText: string;
  html: string;
  strokes: NoteStroke[];
  stickers: NoteSticker[];
  links: NoteLinkCard[];
  hasRichMeta: boolean;
}

const META_PREFIX = "\n<!--WOODOS_META_V1:";
const META_SUFFIX = "-->";

export function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** Converts legacy plain text (including `- bullet` lines and `https://...` URLs) into clean editable HTML */
export function plainTextToHtml(plain: string): string {
  if (!plain) return "";
  const lines = plain.split(/\r?\n/);
  const out: string[] = [];
  let inUl = false;

  const linkify = (raw: string) =>
    escapeHtml(raw).replace(
      /(https?:\/\/[^\s<]+)/g,
      '<a href="$1" target="_blank" rel="noopener noreferrer" class="woodos-link">$1</a>'
    );

  for (const line of lines) {
    const bulletMatch = line.match(/^\s*[-•*]\s+(.*)$/);
    const checkMatch = line.match(/^\s*\[([ xX])\]\s+(.*)$/);
    if (checkMatch) {
      if (inUl) {
        out.push("</ul>");
        inUl = false;
      }
      const checked = checkMatch[1].toLowerCase() === "x";
      out.push(
        `<div class="woodos-check" data-checked="${checked ? "true" : "false"}"><span class="woodos-checkbox" contenteditable="false">${checked ? "✓" : ""}</span><span>${linkify(checkMatch[2])}</span></div>`
      );
      continue;
    }
    if (bulletMatch) {
      if (!inUl) {
        out.push("<ul>");
        inUl = true;
      }
      out.push(`<li>${linkify(bulletMatch[1])}</li>`);
      continue;
    }
    if (inUl) {
      out.push("</ul>");
      inUl = false;
    }
    if (line.trim() === "") {
      out.push("<div><br></div>");
    } else {
      out.push(`<div>${linkify(line)}</div>`);
    }
  }
  if (inUl) out.push("</ul>");
  return out.join("");
}

/** Strips HTML tags cleanly to produce a readable plain-text fallback / snippet */
export function htmlToPlainText(html: string): string {
  if (!html) return "";
  return html
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(div|p|li|h1|h2|h3|blockquote)>/gi, "\n")
    .replace(/<li[^>]*>/gi, "- ")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function parseNoteBody(rawBody: string | null | undefined): ParsedNoteBody {
  const safe = rawBody ?? "";
  const idx = safe.lastIndexOf(META_PREFIX);
  if (idx !== -1 && safe.endsWith(META_SUFFIX)) {
    const plainText = safe.slice(0, idx);
    const jsonStr = safe.slice(idx + META_PREFIX.length, safe.length - META_SUFFIX.length);
    try {
      const meta = JSON.parse(jsonStr) as WoodOSNoteMetaV1;
      return {
        plainText,
        html: meta.html !== undefined ? meta.html : plainTextToHtml(plainText),
        strokes: Array.isArray(meta.strokes) ? meta.strokes : [],
        stickers: Array.isArray(meta.stickers) ? meta.stickers : [],
        links: Array.isArray(meta.links) ? meta.links : [],
        hasRichMeta: true,
      };
    } catch {
      // Fall through to plain text if JSON is malformed
    }
  }
  return {
    plainText: safe,
    html: plainTextToHtml(safe),
    strokes: [],
    stickers: [],
    links: [],
    hasRichMeta: false,
  };
}

export function serializeNoteBody(doc: {
  plainText?: string;
  html: string;
  strokes: NoteStroke[];
  stickers: NoteSticker[];
  links: NoteLinkCard[];
}): string {
  const plain =
    doc.plainText !== undefined ? doc.plainText : htmlToPlainText(doc.html);
  const meta: WoodOSNoteMetaV1 = {
    html: doc.html,
    ...(doc.strokes.length > 0 ? { strokes: doc.strokes } : {}),
    ...(doc.stickers.length > 0 ? { stickers: doc.stickers } : {}),
    ...(doc.links.length > 0 ? { links: doc.links } : {}),
  };
  return `${plain}${META_PREFIX}${JSON.stringify(meta)}${META_SUFFIX}`;
}

/** Extracts a clean plain-text excerpt for note cards and OpenGraph previews (never shows raw meta JSON) */
export function extractNotePreviewText(rawBody: string | null | undefined): string {
  const parsed = parseNoteBody(rawBody);
  const text = parsed.plainText.trim();
  if (text) return text;
  if (parsed.links.length > 0) return parsed.links[0].title || parsed.links[0].url;
  if (parsed.stickers.length > 0) return parsed.stickers.map((s) => s.emoji).join(" ");
  if (parsed.strokes.length > 0) return "Includes a sketch";
  return "";
}

export const DOODLE_COLORS = [
  { id: "ink", label: "Ink", hex: "#FFFFFF" },
  { id: "red", label: "Red", hex: "#FF453A" },
  { id: "orange", label: "Orange", hex: "#FF9F0A" },
  { id: "yellow", label: "Yellow", hex: "#FFD60A" },
  { id: "green", label: "Green", hex: "#30D158" },
  { id: "blue", label: "Blue", hex: "#0A84FF" },
  { id: "purple", label: "Purple", hex: "#BF5AF2" },
] as const;

export const STICKER_PRESETS: Array<{ group: string; emojis: string[] }> = [
  {
    group: "Favorites",
    emojis: ["✨", "🔥", "❤️", "⭐", "🎉", "💡", "👀", "🙌", "🫶", "🚀", "🌈", "⚡"],
  },
  {
    group: "Vibes",
    emojis: ["😎", "🥳", "🤯", "🥹", "😂", "🤩", "🫶", "🫡", "🧠", "🎯", "🏆", "💎"],
  },
  {
    group: "Life & Objects",
    emojis: ["☕️", "🍕", "🎬", "🎧", "📚", "✈️", "🏀", "🧢", "👟", "🎸", "🌿", "🌙"],
  },
  {
    group: "Marks",
    emojis: ["✅", "📌", "❗️", "💯", "🆕", "🔔", "💬", "🗓️", "🎁", "🧸", "🐶", "🦋"],
  },
];
