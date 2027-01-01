"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Bold,
  CheckSquare,
  ExternalLink,
  Heading2,
  Italic,
  Link2,
  List,
  ListOrdered,
  Pencil,
  RotateCw,
  SmilePlus,
  Strikethrough,
  Trash2,
  Underline,
  Undo2,
  X,
} from "lucide-react";
import {
  DOODLE_COLORS,
  NoteLinkCard,
  NoteSticker,
  NoteStroke,
  NoteStrokePoint,
  STICKER_PRESETS,
  escapeHtml,
  parseNoteBody,
  serializeNoteBody,
} from "@/lib/woodos-note-doc";

interface WoodOSRichNoteCanvasProps {
  noteId: string;
  rawBody: string;
  readOnly?: boolean;
  onChangeRawBody: (nextRawBody: string) => void;
  placeholder?: string;
}

interface PendingLinkPaste {
  url: string;
  x: number;
  y: number;
}

function makeUniqueId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
}

function randomStickerTilt(): number {
  return Math.round((Math.random() - 0.5) * 16);
}

function buildSvgPath(points: NoteStrokePoint[], width: number): string {
  if (points.length === 0) return "";
  if (points.length === 1) {
    const x = points[0].x * width;
    const y = points[0].y;
    return `M ${x} ${y} L ${x + 0.5} ${y + 0.5}`;
  }
  let d = `M ${(points[0].x * width).toFixed(1)} ${points[0].y.toFixed(1)}`;
  for (let i = 1; i < points.length; i++) {
    const prev = points[i - 1];
    const curr = points[i];
    const midX = ((prev.x + curr.x) * 0.5 * width).toFixed(1);
    const midY = ((prev.y + curr.y) * 0.5).toFixed(1);
    d += ` Q ${(prev.x * width).toFixed(1)} ${prev.y.toFixed(1)} ${midX} ${midY}`;
  }
  const last = points[points.length - 1];
  d += ` L ${(last.x * width).toFixed(1)} ${last.y.toFixed(1)}`;
  return d;
}

export default function WoodOSRichNoteCanvas({
  noteId,
  rawBody,
  readOnly = false,
  onChangeRawBody,
  placeholder = "Start typing...",
}: WoodOSRichNoteCanvasProps) {
  const parsed = useMemo(() => parseNoteBody(rawBody), [rawBody]);

  const [strokes, setStrokes] = useState<NoteStroke[]>(parsed.strokes);
  const [stickers, setStickers] = useState<NoteSticker[]>(parsed.stickers);
  const [links, setLinks] = useState<NoteLinkCard[]>(parsed.links);

  const [drawMode, setDrawMode] = useState(false);
  const [penColor, setPenColor] = useState<string>(DOODLE_COLORS[0].hex);
  const [penWidth, setPenWidth] = useState<number>(4);
  const [activeStroke, setActiveStroke] = useState<NoteStroke | null>(null);

  const [stickerPickerOpen, setStickerPickerOpen] = useState(false);
  const [customEmojiInput, setCustomEmojiInput] = useState("");
  const [selectedStickerId, setSelectedStickerId] = useState<string | null>(null);
  const [peelingStickerId, setPeelingStickerId] = useState<string | null>(null);

  const [pendingPaste, setPendingPaste] = useState<PendingLinkPaste | null>(null);
  const [unfurling, setUnfurling] = useState(false);
  const [linkPromptOpen, setLinkPromptOpen] = useState(false);
  const [linkPromptUrl, setLinkPromptUrl] = useState("");

  const [canvasWidth, setCanvasWidth] = useState<number>(600);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const editorRef = useRef<HTMLDivElement | null>(null);
  const lastEmittedRef = useRef<string>(rawBody);
  const lastNoteIdRef = useRef<string>(noteId);

  // Sync incoming external changes (note switch or collaborator poll)
  useEffect(() => {
    const isNewNote = lastNoteIdRef.current !== noteId;
    if (isNewNote || rawBody !== lastEmittedRef.current) {
      lastNoteIdRef.current = noteId;
      lastEmittedRef.current = rawBody;
      const next = parseNoteBody(rawBody);
      setStrokes(next.strokes);
      setStickers(next.stickers);
      setLinks(next.links);
      if (editorRef.current && editorRef.current.innerHTML !== next.html) {
        editorRef.current.innerHTML = next.html;
      }
      if (isNewNote) {
        setSelectedStickerId(null);
        setPeelingStickerId(null);
        setPendingPaste(null);
        setDrawMode(false);
      }
    }
  }, [noteId, rawBody]);

  // Initial mount populate editor innerHTML
  useEffect(() => {
    if (editorRef.current && !editorRef.current.innerHTML && parsed.html) {
      editorRef.current.innerHTML = parsed.html;
    }
  }, [parsed.html]);

  // Track canvas width for responsive normalized doodle/sticker coordinates
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const update = () => setCanvasWidth(Math.max(260, el.clientWidth));
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const emitDoc = (
    nextHtml: string,
    nextStrokes: NoteStroke[],
    nextStickers: NoteSticker[],
    nextLinks: NoteLinkCard[]
  ) => {
    const serialized = serializeNoteBody({
      html: nextHtml,
      strokes: nextStrokes,
      stickers: nextStickers,
      links: nextLinks,
    });
    lastEmittedRef.current = serialized;
    onChangeRawBody(serialized);
  };

  const getCurrentHtml = () => editorRef.current?.innerHTML ?? parsed.html;

  const execFormat = (cmd: string, value?: string) => {
    if (readOnly) return;
    editorRef.current?.focus();
    document.execCommand(cmd, false, value);
    emitDoc(getCurrentHtml(), strokes, stickers, links);
  };

  const toggleHeading = () => {
    if (readOnly) return;
    editorRef.current?.focus();
    const sel = window.getSelection();
    const parentTag = sel?.anchorNode?.parentElement?.closest("h2") ? "div" : "h2";
    document.execCommand("formatBlock", false, parentTag);
    emitDoc(getCurrentHtml(), strokes, stickers, links);
  };

  const insertChecklistItem = () => {
    if (readOnly) return;
    editorRef.current?.focus();
    document.execCommand(
      "insertHTML",
      false,
      `<div class="woodos-check" data-checked="false"><span class="woodos-checkbox" contenteditable="false"></span><span>&nbsp;</span></div>`
    );
    emitDoc(getCurrentHtml(), strokes, stickers, links);
  };

  const handleEditorClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    if (target.classList.contains("woodos-checkbox")) {
      e.preventDefault();
      e.stopPropagation();
      const row = target.closest(".woodos-check") as HTMLElement | null;
      if (row) {
        const nextChecked = row.getAttribute("data-checked") !== "true";
        row.setAttribute("data-checked", nextChecked ? "true" : "false");
        target.textContent = nextChecked ? "✓" : "";
        if (!readOnly) {
          emitDoc(getCurrentHtml(), strokes, stickers, links);
        }
      }
      return;
    }
    const anchor = target.closest("a");
    if (anchor && anchor.href && (e.metaKey || e.ctrlKey || readOnly)) {
      window.open(anchor.href, "_blank", "noopener,noreferrer");
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLDivElement>) => {
    if (readOnly) return;
    const text = e.clipboardData.getData("text/plain").trim();
    if (/^https?:\/\/\S+$/i.test(text)) {
      e.preventDefault();
      // Place Notion-style "Paste as" popup near caret / container top
      const containerRect = containerRef.current?.getBoundingClientRect();
      const sel = window.getSelection();
      let x = 24;
      let y = 72;
      if (sel && sel.rangeCount > 0 && containerRect) {
        const rect = sel.getRangeAt(0).getBoundingClientRect();
        if (rect.width > 0 || rect.height > 0) {
          x = Math.max(12, Math.min(containerRect.width - 210, rect.left - containerRect.left));
          y = Math.max(44, rect.bottom - containerRect.top + 8);
        }
      }
      setPendingPaste({ url: text, x, y });
    }
  };

  const applyLinkChoice = async (url: string, choice: "url" | "mention" | "preview") => {
    setPendingPaste(null);
    setLinkPromptOpen(false);
    setLinkPromptUrl("");

    if (choice === "url") {
      editorRef.current?.focus();
      const safe = escapeHtml(url);
      document.execCommand(
        "insertHTML",
        false,
        `<a href="${safe}" target="_blank" rel="noopener noreferrer" class="woodos-link">${safe}</a>&nbsp;`
      );
      emitDoc(getCurrentHtml(), strokes, stickers, links);
      return;
    }

    setUnfurling(true);
    let cleanDomain = url;
    try {
      cleanDomain = new URL(url).hostname.replace(/^www\./, "");
    } catch {
      // ignore
    }

    let meta = {
      url,
      title: cleanDomain,
      description: "",
      image: "",
      favicon: `https://www.google.com/s2/favicons?domain=${encodeURIComponent(cleanDomain)}&sz=128`,
      siteName: cleanDomain,
    };

    try {
      const res = await fetch(`/api/os/unfurl?url=${encodeURIComponent(url)}`);
      if (res.ok) {
        const json = await res.json();
        meta = {
          url: json.url || url,
          title: json.title || cleanDomain,
          description: json.description || "",
          image: json.image || "",
          favicon: json.favicon || meta.favicon,
          siteName: json.siteName || cleanDomain,
        };
      }
    } catch {
      // use fallback meta
    } finally {
      setUnfurling(false);
    }

    const newCard: NoteLinkCard = {
      id: makeUniqueId("lnk"),
      url: meta.url,
      mode: choice,
      title: meta.title,
      description: meta.description,
      image: meta.image,
      favicon: meta.favicon,
      siteName: meta.siteName,
    };
    const nextLinks = [...links, newCard];
    setLinks(nextLinks);
    emitDoc(getCurrentHtml(), strokes, stickers, nextLinks);
  };

  const toggleLinkCardMode = (id: string) => {
    if (readOnly) return;
    const nextLinks: NoteLinkCard[] = links.map((l) =>
      l.id === id ? { ...l, mode: l.mode === "preview" ? "mention" : "preview" } : l
    );
    setLinks(nextLinks);
    emitDoc(getCurrentHtml(), strokes, stickers, nextLinks);
  };

  const removeLinkCard = (id: string) => {
    if (readOnly) return;
    const nextLinks = links.filter((l) => l.id !== id);
    setLinks(nextLinks);
    emitDoc(getCurrentHtml(), strokes, stickers, nextLinks);
  };

  // ==================== DOODLE DRAWING HANDLERS ====================
  const getRelativePoint = (clientX: number, clientY: number): NoteStrokePoint => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return { x: 0.5, y: 100 };
    return {
      x: Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width))),
      y: Math.max(0, clientY - rect.top),
    };
  };

  const handleDrawPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!drawMode || readOnly) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = getRelativePoint(e.clientX, e.clientY);
    setActiveStroke({
      id: makeUniqueId("st"),
      color: penColor,
      width: penWidth,
      points: [pt],
    });
  };

  const handleDrawPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!activeStroke || !drawMode) return;
    e.preventDefault();
    const pt = getRelativePoint(e.clientX, e.clientY);
    setActiveStroke((prev) =>
      prev ? { ...prev, points: [...prev.points, pt] } : null
    );
  };

  const handleDrawPointerUp = () => {
    if (!activeStroke) return;
    const nextStrokes = [...strokes, activeStroke];
    setStrokes(nextStrokes);
    setActiveStroke(null);
    emitDoc(getCurrentHtml(), nextStrokes, stickers, links);
  };

  // ==================== STICKER PLACEMENT & INTERACTION ====================
  const addSticker = (emoji: string) => {
    const clean = emoji.trim();
    if (!clean || readOnly) return;
    const offset = (stickers.length % 5) * 0.07;
    const created: NoteSticker = {
      id: makeUniqueId("stk"),
      emoji: clean,
      x: Math.min(0.84, 0.25 + offset),
      y: 95 + (stickers.length % 4) * 34,
      scale: 1,
      rotation: randomStickerTilt(),
    };
    const nextStickers = [...stickers, created];
    setStickers(nextStickers);
    setSelectedStickerId(created.id);
    setStickerPickerOpen(false);
    setCustomEmojiInput("");
    emitDoc(getCurrentHtml(), strokes, nextStickers, links);
  };

  const updateSticker = (id: string, patch: Partial<NoteSticker>, persist = true) => {
    setStickers((prev) => {
      const next = prev.map((s) => (s.id === id ? { ...s, ...patch } : s));
      if (persist) {
        emitDoc(getCurrentHtml(), strokes, next, links);
      }
      return next;
    });
  };

  const removeSticker = (id: string) => {
    if (readOnly) return;
    const next = stickers.filter((s) => s.id !== id);
    setStickers(next);
    if (selectedStickerId === id) setSelectedStickerId(null);
    emitDoc(getCurrentHtml(), strokes, next, links);
  };

  const stickersRef = useRef(stickers);
  useEffect(() => {
    stickersRef.current = stickers;
  }, [stickers]);

  const startDragSticker = (e: React.PointerEvent, sticker: NoteSticker) => {
    if (readOnly || drawMode) return;
    e.stopPropagation();
    e.preventDefault();
    setSelectedStickerId(sticker.id);
    setPeelingStickerId(sticker.id);

    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return;
    const startClientX = e.clientX;
    const startClientY = e.clientY;
    const origX = sticker.x * rect.width;
    const origY = sticker.y;

    const onMove = (ev: PointerEvent) => {
      const nx = Math.max(0.05, Math.min(0.95, (origX + (ev.clientX - startClientX)) / rect.width));
      const ny = Math.max(24, origY + (ev.clientY - startClientY));
      updateSticker(sticker.id, { x: nx, y: ny }, false);
    };

    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      setPeelingStickerId(null);
      emitDoc(getCurrentHtml(), strokes, stickersRef.current, links);
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  const startTransformSticker = (e: React.PointerEvent, sticker: NoteSticker) => {
    if (readOnly) return;
    e.stopPropagation();
    e.preventDefault();
    setSelectedStickerId(sticker.id);
    setPeelingStickerId(sticker.id);

    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return;
    const cx = rect.left + sticker.x * rect.width;
    const cy = rect.top + sticker.y;
    const startDist = Math.max(12, Math.hypot(e.clientX - cx, e.clientY - cy));
    const startAngle = Math.atan2(e.clientY - cy, e.clientX - cx) * (180 / Math.PI);
    const origScale = sticker.scale;
    const origRot = sticker.rotation;

    const onMove = (ev: PointerEvent) => {
      const dist = Math.max(12, Math.hypot(ev.clientX - cx, ev.clientY - cy));
      const angle = Math.atan2(ev.clientY - cy, ev.clientX - cx) * (180 / Math.PI);
      const nextScale = Math.max(0.55, Math.min(2.6, origScale * (dist / startDist)));
      const nextRot = origRot + (angle - startAngle);
      updateSticker(
        sticker.id,
        { scale: Number(nextScale.toFixed(2)), rotation: Math.round(nextRot) },
        false
      );
    };

    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      setPeelingStickerId(null);
      emitDoc(getCurrentHtml(), strokes, stickersRef.current, links);
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  const handleStickerWheel = (e: React.WheelEvent, sticker: NoteSticker) => {
    if (readOnly || !e.ctrlKey) return;
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.06 : 0.94;
    const nextScale = Math.max(0.55, Math.min(2.6, Number((sticker.scale * factor).toFixed(2))));
    updateSticker(sticker.id, { scale: nextScale }, true);
  };

  return (
    <div className="flex flex-col flex-1 min-h-0">
      {/* Apple Notes-Style Formatting, Link, Doodle & Sticker Toolbar */}
      {!readOnly && (
        <div className="mb-3 space-y-2">
          <div className="flex flex-wrap items-center gap-1 p-1 rounded-2xl bg-[#1B1B1F]">
            <button
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                toggleHeading();
              }}
              className="h-8 w-8 rounded-xl hover:bg-white/[0.08] text-white/80 hover:text-white flex items-center justify-center transition-colors"
              title="Heading"
            >
              <Heading2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                execFormat("bold");
              }}
              className="h-8 w-8 rounded-xl hover:bg-white/[0.08] text-white/80 hover:text-white flex items-center justify-center transition-colors"
              title="Bold"
            >
              <Bold className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                execFormat("italic");
              }}
              className="h-8 w-8 rounded-xl hover:bg-white/[0.08] text-white/80 hover:text-white flex items-center justify-center transition-colors"
              title="Italic"
            >
              <Italic className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                execFormat("underline");
              }}
              className="h-8 w-8 rounded-xl hover:bg-white/[0.08] text-white/80 hover:text-white flex items-center justify-center transition-colors"
              title="Underline"
            >
              <Underline className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                execFormat("strikeThrough");
              }}
              className="h-8 w-8 rounded-xl hover:bg-white/[0.08] text-white/80 hover:text-white flex items-center justify-center transition-colors"
              title="Strikethrough"
            >
              <Strikethrough className="w-3.5 h-3.5" />
            </button>

            <span className="w-px h-4 bg-white/10 mx-0.5" />

            <button
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                execFormat("insertUnorderedList");
              }}
              className="h-8 w-8 rounded-xl hover:bg-white/[0.08] text-white/80 hover:text-white flex items-center justify-center transition-colors"
              title="Bullet list"
            >
              <List className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                execFormat("insertOrderedList");
              }}
              className="h-8 w-8 rounded-xl hover:bg-white/[0.08] text-white/80 hover:text-white flex items-center justify-center transition-colors"
              title="Numbered list"
            >
              <ListOrdered className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                insertChecklistItem();
              }}
              className="h-8 w-8 rounded-xl hover:bg-white/[0.08] text-white/80 hover:text-white flex items-center justify-center transition-colors"
              title="Checklist"
            >
              <CheckSquare className="w-3.5 h-3.5" />
            </button>

            <span className="w-px h-4 bg-white/10 mx-0.5" />

            {/* Insert Link / Mention / Preview Card */}
            <button
              type="button"
              onClick={() => {
                setStickerPickerOpen(false);
                setLinkPromptOpen((v) => !v);
              }}
              className={`h-8 px-2.5 rounded-xl text-xs font-medium inline-flex items-center gap-1 transition-colors ${
                linkPromptOpen
                  ? "bg-[#2C2C30] text-white"
                  : "hover:bg-white/[0.08] text-white/80 hover:text-white"
              }`}
              title="Add link, mention, or bookmark preview"
            >
              <Link2 className="w-3.5 h-3.5" />
            </button>

            {/* Draw / Doodle Toggle */}
            <button
              type="button"
              onClick={() => {
                setStickerPickerOpen(false);
                setLinkPromptOpen(false);
                setSelectedStickerId(null);
                setDrawMode((v) => !v);
              }}
              className={`h-8 px-2.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                drawMode
                  ? "bg-[#B594F5] text-[#141416]"
                  : "hover:bg-white/[0.08] text-white/80 hover:text-white"
              }`}
              title="Doodle on note"
            >
              <Pencil className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{drawMode ? "Drawing" : "Draw"}</span>
            </button>

            {/* Emoji Sticker Picker */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setDrawMode(false);
                  setLinkPromptOpen(false);
                  setStickerPickerOpen((v) => !v);
                }}
                className={`h-8 px-2.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                  stickerPickerOpen
                    ? "bg-[#2C2C30] text-white"
                    : "hover:bg-white/[0.08] text-white/80 hover:text-white"
                }`}
                title="Add emoji sticker"
              >
                <SmilePlus className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Sticker</span>
              </button>

              {stickerPickerOpen && (
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="absolute left-0 sm:right-0 sm:left-auto top-10 z-40 w-72 rounded-2xl bg-[#1F1F23] p-3.5 shadow-2xl border border-white/[0.08] space-y-3"
                >
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      value={customEmojiInput}
                      onChange={(e) => setCustomEmojiInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && customEmojiInput.trim()) {
                          addSticker(customEmojiInput.trim());
                        }
                      }}
                      placeholder="Type any emoji..."
                      className="flex-1 h-8 rounded-xl bg-[#141416] px-2.5 text-xs text-white placeholder:text-[#6E6E73] outline-none"
                    />
                    <button
                      type="button"
                      disabled={!customEmojiInput.trim()}
                      onClick={() => addSticker(customEmojiInput.trim())}
                      className="h-8 px-3 rounded-xl bg-white text-black text-[11px] font-semibold disabled:opacity-40"
                    >
                      Place
                    </button>
                  </div>

                  <div className="max-h-56 overflow-y-auto space-y-2.5 pr-0.5">
                    {STICKER_PRESETS.map((grp) => (
                      <div key={grp.group} className="space-y-1.5">
                        <p className="text-[10.5px] font-semibold text-[#8E8E93]">
                          {grp.group}
                        </p>
                        <div className="grid grid-cols-6 gap-1">
                          {grp.emojis.map((em) => (
                            <button
                              key={em}
                              type="button"
                              onClick={() => addSticker(em)}
                              className="h-9 rounded-xl hover:bg-white/[0.09] text-xl flex items-center justify-center transition-transform hover:scale-110 active:scale-95"
                            >
                              {em}
                            </button>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Inline Link Bar (Paste URL & pick Mention / Preview / URL) */}
          {linkPromptOpen && (
            <div className="rounded-2xl bg-[#1B1B1F] p-2.5 flex flex-wrap items-center gap-2">
              <input
                type="url"
                value={linkPromptUrl}
                onChange={(e) => setLinkPromptUrl(e.target.value)}
                placeholder="Paste URL (https://...)"
                className="flex-1 min-w-[180px] h-8 rounded-xl bg-[#141416] px-3 text-xs text-white placeholder:text-[#6E6E73] outline-none"
              />
              <button
                type="button"
                disabled={!linkPromptUrl.trim()}
                onClick={() => void applyLinkChoice(linkPromptUrl.trim(), "mention")}
                className="h-8 px-3 rounded-xl bg-[#2C2C30] text-white text-xs font-semibold disabled:opacity-40"
              >
                Mention
              </button>
              <button
                type="button"
                disabled={!linkPromptUrl.trim()}
                onClick={() => void applyLinkChoice(linkPromptUrl.trim(), "preview")}
                className="h-8 px-3 rounded-xl bg-white text-black text-xs font-semibold disabled:opacity-40"
              >
                Preview
              </button>
              <button
                type="button"
                disabled={!linkPromptUrl.trim()}
                onClick={() => void applyLinkChoice(linkPromptUrl.trim(), "url")}
                className="h-8 px-2.5 rounded-xl text-[#8E8E93] hover:text-white text-xs font-medium disabled:opacity-40"
              >
                URL
              </button>
            </div>
          )}

          {/* Drawing Pen Controls: Color Swatches + Stroke Width Slider + Undo/Clear */}
          {drawMode && (
            <div className="rounded-2xl bg-[#1B1B1F] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                {DOODLE_COLORS.map((c) => {
                  const active = penColor === c.hex;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setPenColor(c.hex)}
                      className={`w-6 h-6 rounded-full transition-transform ${
                        active ? "scale-115 ring-2 ring-[#B594F5] ring-offset-2 ring-offset-[#1B1B1F]" : "hover:scale-105"
                      }`}
                      style={{
                        backgroundColor: c.hex,
                        border: c.id === "ink" ? "1px solid rgba(142,142,147,0.45)" : undefined,
                      }}
                      aria-label={c.label}
                    />
                  );
                })}
              </div>

              <div className="flex items-center gap-2.5">
                <span
                  className="rounded-full shrink-0"
                  style={{
                    width: Math.max(4, Math.min(14, penWidth)),
                    height: Math.max(4, Math.min(14, penWidth)),
                    backgroundColor: penColor === "#FFFFFF" ? "#8E8E93" : penColor,
                  }}
                />
                <input
                  type="range"
                  min={2}
                  max={18}
                  value={penWidth}
                  onChange={(e) => setPenWidth(Number(e.target.value))}
                  className="w-24 accent-[#B594F5] cursor-pointer"
                  aria-label="Pen width"
                />
                <button
                  type="button"
                  disabled={strokes.length === 0}
                  onClick={() => {
                    const next = strokes.slice(0, -1);
                    setStrokes(next);
                    emitDoc(getCurrentHtml(), next, stickers, links);
                  }}
                  className="w-7 h-7 rounded-full bg-[#141416] hover:bg-white/10 text-white disabled:opacity-35 flex items-center justify-center"
                  title="Undo stroke"
                >
                  <Undo2 className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  disabled={strokes.length === 0}
                  onClick={() => {
                    setStrokes([]);
                    emitDoc(getCurrentHtml(), [], stickers, links);
                  }}
                  className="w-7 h-7 rounded-full bg-[#141416] hover:bg-[#FF6B6B]/20 text-[#FF6B6B] disabled:opacity-35 flex items-center justify-center"
                  title="Clear doodles"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setDrawMode(false)}
                  className="h-7 px-3 rounded-full bg-white text-black text-[11px] font-semibold"
                >
                  Done
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Interactive Note Canvas (Rich Text + Notion Link Cards + Doodle Layer + Peeling Stickers) */}
      <div
        ref={containerRef}
        onClick={() => {
          setSelectedStickerId(null);
          setPendingPaste(null);
        }}
        className="relative flex-1 min-h-[320px] flex flex-col"
      >
        {/* Editable Rich Text Body */}
        <div
          ref={editorRef}
          contentEditable={!readOnly && !drawMode}
          suppressContentEditableWarning
          data-placeholder={placeholder}
          onInput={() => {
            if (!readOnly) {
              emitDoc(getCurrentHtml(), strokes, stickers, links);
            }
          }}
          onClick={handleEditorClick}
          onPaste={handlePaste}
          className={`woodos-rich-editor w-full flex-1 bg-transparent text-[15.5px] leading-relaxed text-white/90 outline-none min-h-[220px] pb-8 ${
            drawMode ? "select-none pointer-events-none" : ""
          }`}
        />

        {/* Notion-Style "Paste as" Popup */}
        {pendingPaste && !readOnly && (
          <div
            onClick={(e) => e.stopPropagation()}
            style={{ left: pendingPaste.x, top: pendingPaste.y }}
            className="absolute z-40 w-48 rounded-2xl bg-[#1F1F23] p-1.5 shadow-2xl border border-white/[0.1] space-y-0.5"
          >
            <p className="px-2.5 py-1 text-[10.5px] font-semibold text-[#8E8E93]">
              Paste as
            </p>
            <button
              type="button"
              onClick={() => void applyLinkChoice(pendingPaste.url, "mention")}
              className="w-full px-2.5 h-8 rounded-xl text-left text-xs font-medium text-white hover:bg-white/[0.09] flex items-center justify-between"
            >
              <span>Mention</span>
              <span className="text-[10px] text-[#8E8E93]">Compact</span>
            </button>
            <button
              type="button"
              onClick={() => void applyLinkChoice(pendingPaste.url, "preview")}
              className="w-full px-2.5 h-8 rounded-xl text-left text-xs font-medium text-white hover:bg-white/[0.09] flex items-center justify-between"
            >
              <span>Preview</span>
              <span className="text-[10px] text-[#8E8E93]">Card</span>
            </button>
            <button
              type="button"
              onClick={() => void applyLinkChoice(pendingPaste.url, "url")}
              className="w-full px-2.5 h-8 rounded-xl text-left text-xs font-medium text-white/80 hover:bg-white/[0.09] flex items-center justify-between"
            >
              <span>URL</span>
              <span className="text-[10px] text-[#8E8E93]">Link</span>
            </button>
          </div>
        )}

        {unfurling && (
          <p className="text-xs text-[#8E8E93] pb-3 animate-pulse">
            Fetching link preview...
          </p>
        )}

        {/* Notion-Style Mentions & Rich Bookmark Preview Cards */}
        {links.length > 0 && (
          <div className="space-y-2.5 pt-2 pb-4 relative z-20">
            {links.map((card) =>
              card.mode === "mention" ? (
                <div
                  key={card.id}
                  onClick={(e) => e.stopPropagation()}
                  className="group inline-flex items-center gap-2 max-w-full mr-2 rounded-full bg-[#1B1B1F] hover:bg-white/[0.08] px-3 py-1.5 transition-colors"
                >
                  {card.favicon && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={card.favicon}
                      alt=""
                      className="w-4 h-4 rounded-sm object-contain shrink-0"
                    />
                  )}
                  <a
                    href={card.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs font-semibold text-white underline decoration-white/30 underline-offset-2 truncate max-w-[300px]"
                  >
                    {card.title || card.siteName}
                  </a>
                  {!readOnly && (
                    <div className="inline-flex items-center gap-1 ml-1 opacity-0 group-hover:opacity-100 transition-opacity">
                      <button
                        type="button"
                        onClick={() => toggleLinkCardMode(card.id)}
                        className="text-[10px] font-medium text-[#8E8E93] hover:text-white px-1.5 py-0.5 rounded bg-white/[0.06]"
                        title="Switch to Bookmark Preview card"
                      >
                        Preview
                      </button>
                      <button
                        type="button"
                        onClick={() => removeLinkCard(card.id)}
                        className="text-[#8E8E93] hover:text-[#FF6B6B]"
                        aria-label="Remove link"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <div
                  key={card.id}
                  onClick={(e) => e.stopPropagation()}
                  className="group relative rounded-2xl bg-[#1B1B1F] hover:bg-white/[0.07] overflow-hidden border border-white/[0.06] flex flex-col sm:flex-row items-stretch transition-colors"
                >
                  {card.image && (
                    <a
                      href={card.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="sm:w-40 h-32 sm:h-auto shrink-0 bg-white/[0.04] overflow-hidden block"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={card.image}
                        alt={card.title}
                        className="w-full h-full object-cover"
                      />
                    </a>
                  )}
                  <a
                    href={card.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex-1 min-w-0 p-3.5 flex flex-col justify-between gap-1.5"
                  >
                    <div className="flex items-center gap-2">
                      {card.favicon && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={card.favicon}
                          alt=""
                          className="w-4 h-4 rounded-sm object-contain shrink-0"
                        />
                      )}
                      <span className="text-[11px] font-medium text-[#8E8E93] truncate">
                        {card.siteName}
                      </span>
                    </div>
                    <p className="text-sm font-semibold text-white line-clamp-1">
                      {card.title}
                    </p>
                    {card.description && (
                      <p className="text-xs text-[#8E8E93] line-clamp-2 leading-relaxed">
                        {card.description}
                      </p>
                    )}
                    <p className="text-[11px] text-[#6E6E73] truncate inline-flex items-center gap-1 pt-0.5">
                      <ExternalLink className="w-3 h-3 shrink-0" />
                      {card.url.replace(/^https?:\/\//, "")}
                    </p>
                  </a>

                  {!readOnly && (
                    <div className="absolute top-2.5 right-2.5 flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                      <button
                        type="button"
                        onClick={() => toggleLinkCardMode(card.id)}
                        className="h-6 px-2 rounded-full bg-[#141416]/90 text-[10px] font-semibold text-white hover:bg-black"
                        title="Switch to compact Mention"
                      >
                        Mention
                      </button>
                      <button
                        type="button"
                        onClick={() => removeLinkCard(card.id)}
                        className="w-6 h-6 rounded-full bg-[#141416]/90 text-[#8E8E93] hover:text-[#FF6B6B] flex items-center justify-center"
                        aria-label="Remove preview card"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  )}
                </div>
              )
            )}
          </div>
        )}

        {/* Freehand Doodle SVG Layer */}
        <svg
          onPointerDown={handleDrawPointerDown}
          onPointerMove={handleDrawPointerMove}
          onPointerUp={handleDrawPointerUp}
          onPointerCancel={handleDrawPointerUp}
          className={`absolute inset-0 w-full h-full z-20 ${
            drawMode
              ? "pointer-events-auto cursor-crosshair touch-none"
              : "pointer-events-none"
          }`}
        >
          {[...strokes, ...(activeStroke ? [activeStroke] : [])].map((st) => {
            const isInk = st.color.toUpperCase() === "#FFFFFF";
            return (
              <path
                key={st.id}
                d={buildSvgPath(st.points, canvasWidth)}
                fill="none"
                stroke={isInk ? "currentColor" : st.color}
                strokeWidth={st.width}
                strokeLinecap="round"
                strokeLinejoin="round"
                className={isInk ? "text-white" : undefined}
              />
            );
          })}
        </svg>

        {/* Tactile Peeling Emoji Stickers Layer */}
        {stickers.map((stk) => {
          const isSelected = selectedStickerId === stk.id && !readOnly;
          const isPeeling = peelingStickerId === stk.id;
          return (
            <div
              key={stk.id}
              onPointerDown={(e) => startDragSticker(e, stk)}
              onWheel={(e) => handleStickerWheel(e, stk)}
              onClick={(e) => {
                e.stopPropagation();
                if (!readOnly && !drawMode) setSelectedStickerId(stk.id);
              }}
              style={{
                left: `${stk.x * 100}%`,
                top: `${stk.y}px`,
                transform: `translate(-50%, -50%) perspective(500px) scale(${
                  stk.scale * (isPeeling ? 1.09 : 1)
                }) rotate(${stk.rotation}deg) rotateX(${isPeeling ? 14 : 0}deg) rotateY(${
                  isPeeling ? -10 : 0
                }deg)`,
                transition: isPeeling
                  ? "box-shadow 140ms ease, filter 140ms ease"
                  : "transform 220ms cubic-bezier(0.22, 1, 0.36, 1)",
              }}
              className={`absolute z-30 select-none ${
                readOnly || drawMode ? "pointer-events-none" : "cursor-grab active:cursor-grabbing touch-none"
              }`}
            >
              {/* Die-cut sticker contour + glossy specular sheen + peel-back shadow */}
              <div
                className={`relative px-2.5 py-2 rounded-[22px] ${
                  isSelected ? "ring-2 ring-[#B594F5]/75 bg-white/[0.04]" : ""
                }`}
              >
                <span
                  className="block text-[52px] leading-none woodos-sticker-glyph"
                  style={{
                    filter: isPeeling
                      ? "drop-shadow(0 0 2.5px #fff) drop-shadow(0 0 2.5px #fff) drop-shadow(0 16px 20px rgba(0,0,0,0.45))"
                      : "drop-shadow(0 0 2.5px #fff) drop-shadow(0 0 2.5px #fff) drop-shadow(0 6px 10px rgba(0,0,0,0.32))",
                  }}
                >
                  {stk.emoji}
                </span>

                {/* Subtle glossy vinyl specular light reflection */}
                <span
                  aria-hidden
                  className="pointer-events-none absolute inset-1 rounded-[18px] overflow-hidden"
                  style={{
                    background: isPeeling
                      ? "linear-gradient(128deg, rgba(255,255,255,0.42) 0%, rgba(255,255,255,0.08) 38%, rgba(255,255,255,0) 56%, rgba(255,255,255,0.22) 100%)"
                      : "linear-gradient(132deg, rgba(255,255,255,0.26) 0%, rgba(255,255,255,0.04) 36%, rgba(255,255,255,0) 60%)",
                    mixBlendMode: "screen",
                  }}
                />

                {/* Selected Sticker Controls: Delete (top-right) & Resize/Rotate Handle (bottom-right) */}
                {isSelected && (
                  <>
                    <button
                      type="button"
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={(e) => {
                        e.stopPropagation();
                        removeSticker(stk.id);
                      }}
                      className="absolute -top-2.5 -right-2.5 w-6 h-6 rounded-full bg-[#FF453A] text-white flex items-center justify-center shadow-lg"
                      aria-label="Remove sticker"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>

                    <button
                      type="button"
                      onPointerDown={(e) => startTransformSticker(e, stk)}
                      onClick={(e) => e.stopPropagation()}
                      className="absolute -bottom-2.5 -right-2.5 w-6 h-6 rounded-full bg-white text-black flex items-center justify-center shadow-lg cursor-nwse-resize"
                      title="Drag to resize & rotate"
                      aria-label="Resize and rotate sticker"
                    >
                      <RotateCw className="w-3 h-3" />
                    </button>
                  </>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
