"use client";

import React, { useMemo, useState } from "react";
import { ArrowUpRight, BookOpen, Plus, Search, Trash2, X } from "lucide-react";

export interface WebBookItem {
  id: string;
  title: string;
  author: string;
  published_year: string;
  genres: string[];
  synopsis: string;
  cover_url: string;
  goodreads_url: string;
  shelf: "tbr" | "finished";
}

interface Props {
  books: WebBookItem[];
  onAddBook: (book: WebBookItem) => void;
  onToggleShelf: (id: string) => void;
  onDeleteBook: (id: string) => void;
}

function CoverArt({
  url,
  title,
  className,
}: {
  url: string;
  title: string;
  className: string;
}) {
  const [failed, setFailed] = useState(false);
  if (!url || failed) {
    return (
      <div
        className={`${className} bg-gradient-to-br from-[#26262C] to-[#141418] flex flex-col items-center justify-center p-2.5 text-center`}
      >
        <BookOpen className="w-5 h-5 text-[#5AD6C9]/70 mb-1.5" />
        <span className="text-[11px] font-semibold leading-tight text-white/80 line-clamp-3">
          {title}
        </span>
      </div>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={url}
      alt={title}
      onError={() => setFailed(true)}
      className={`${className} object-cover bg-[#18181B]`}
    />
  );
}

export default function WoodOSBooksView({
  books,
  onAddBook,
  onToggleShelf,
  onDeleteBook,
}: Props) {
  const [shelfFilter, setShelfFilter] = useState<"all" | "tbr" | "finished">("all");
  const [query, setQuery] = useState("");
  const [selectedBook, setSelectedBook] = useState<WebBookItem | null>(null);
  const [showAdd, setShowAdd] = useState(false);
  const [urlInput, setUrlInput] = useState("");
  const [targetShelf, setTargetShelf] = useState<"tbr" | "finished">("tbr");
  const [resolving, setResolving] = useState(false);
  const [resolveErr, setResolveErr] = useState("");

  const tbr = useMemo(() => books.filter((b) => b.shelf === "tbr"), [books]);
  const finished = useMemo(() => books.filter((b) => b.shelf === "finished"), [books]);

  const filtered = useMemo(() => {
    const base =
      shelfFilter === "all" ? books : shelfFilter === "tbr" ? tbr : finished;
    if (!query.trim()) return base;
    const q = query.toLowerCase();
    return base.filter(
      (b) => b.title.toLowerCase().includes(q) || b.author.toLowerCase().includes(q)
    );
  }, [books, tbr, finished, shelfFilter, query]);

  const handleResolveAdd = async () => {
    if (!urlInput.trim() || resolving) return;
    setResolving(true);
    setResolveErr("");
    try {
      const res = await fetch("/api/os/books/resolve", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ input: urlInput }),
      });
      const json = await res.json();
      if (!res.ok || !json.book) {
        setResolveErr(json.error || "Could not resolve that link.");
      } else {
        onAddBook({ ...json.book, shelf: targetShelf });
        setUrlInput("");
        setShowAdd(false);
      }
    } catch {
      setResolveErr("Network error while fetching book details.");
    } finally {
      setResolving(false);
    }
  };

  const liveSelected = selectedBook
    ? books.find((b) => b.id === selectedBook.id) || selectedBook
    : null;

  return (
    <div className="space-y-6">
      {/* Header + Counters */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-[#8E8E93]">Goodreads Library</p>
          <h1 className="text-3xl lg:text-4xl font-bold tracking-[-0.03em] mt-1">Books</h1>
        </div>

        <div className="flex items-center gap-6 bg-[#141416] rounded-2xl px-6 py-3">
          <div className="text-center">
            <p className="text-[11px] font-medium text-[#8E8E93]">Finished</p>
            <p className="text-2xl font-bold tabular-nums">{finished.length}</p>
          </div>
          <div className="w-px h-8 bg-white/10" />
          <div className="text-center">
            <p className="text-[11px] font-medium text-[#8E8E93]">TBR</p>
            <p className="text-2xl font-bold tabular-nums">{tbr.length}</p>
          </div>
        </div>
      </div>

      {/* Controls Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[240px]">
          <div className="inline-flex bg-[#141416] p-1 rounded-full gap-1">
            {(
              [
                { id: "all", label: `All (${books.length})` },
                { id: "tbr", label: `To be read (${tbr.length})` },
                { id: "finished", label: `Finished (${finished.length})` },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setShelfFilter(opt.id)}
                className={`px-3.5 h-8 rounded-full text-xs font-semibold transition-colors ${
                  shelfFilter === opt.id
                    ? "bg-[#2C2C30] text-white"
                    : "text-[#8E8E93] hover:text-white"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="relative flex-1 max-w-xs">
            <Search className="w-4 h-4 text-[#8E8E93] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter title or author..."
              className="w-full h-10 pl-9 pr-3 rounded-full bg-[#141416] text-xs text-white placeholder:text-[#6E6E73] outline-none"
            />
          </div>
        </div>

        <button
          type="button"
          onClick={() => setShowAdd((s) => !s)}
          className="h-10 px-4 rounded-full bg-white text-black text-xs font-semibold inline-flex items-center gap-1.5"
        >
          <Plus className="w-4 h-4" /> Drop book URL
        </button>
      </div>

      {/* Drop-in URL Importer */}
      {showAdd && (
        <div className="bg-[#141416] rounded-[20px] p-5 flex flex-wrap items-center gap-3">
          <input
            type="text"
            value={urlInput}
            onChange={(e) => setUrlInput(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && void handleResolveAdd()}
            placeholder="Paste Goodreads, Amazon, or any book URL (or title)..."
            className="flex-1 min-w-[240px] h-10 rounded-xl bg-black px-3.5 text-sm text-white placeholder:text-[#6E6E73] outline-none"
          />
          <div className="inline-flex bg-black p-1 rounded-xl gap-1">
            {(["tbr", "finished"] as const).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setTargetShelf(s)}
                className={`px-3 h-8 rounded-lg text-xs font-semibold ${
                  targetShelf === s ? "bg-[#2C2C30] text-white" : "text-[#8E8E93]"
                }`}
              >
                {s === "tbr" ? "To be read" : "Finished"}
              </button>
            ))}
          </div>
          <button
            type="button"
            disabled={resolving || !urlInput.trim()}
            onClick={() => void handleResolveAdd()}
            className="h-10 px-5 rounded-xl bg-white text-black text-xs font-semibold disabled:opacity-50"
          >
            {resolving ? "Fetching..." : "Import"}
          </button>
          {resolveErr && <p className="w-full text-xs text-[#FF6B6B]">{resolveErr}</p>}
        </div>
      )}

      {/* Responsive Desktop Cover Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6 gap-5">
        {filtered.map((book) => (
          <button
            key={book.id}
            type="button"
            onClick={() => setSelectedBook(book)}
            className="text-left group"
          >
            <div className="relative">
              <CoverArt
                url={book.cover_url}
                title={book.title}
                className="w-full aspect-[2/3] rounded-xl group-hover:scale-[1.02] transition-transform"
              />
              <span
                className={`absolute top-2 right-2 px-2 py-0.5 rounded-full text-[10px] font-semibold backdrop-blur-md ${
                  book.shelf === "finished"
                    ? "bg-black/70 text-[#8EC65A]"
                    : "bg-black/70 text-[#5AD6C9]"
                }`}
              >
                {book.shelf === "finished" ? "Read" : "TBR"}
              </span>
            </div>
            <p className="mt-2.5 text-sm font-semibold truncate">{book.title}</p>
            <p className="text-xs text-[#8E8E93] truncate">{book.author}</p>
          </button>
        ))}
      </div>

      {/* Book Detail Modal */}
      {liveSelected && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-md flex items-center justify-center p-4"
          onClick={() => setSelectedBook(null)}
        >
          <div
            className="bg-[#111113] rounded-[28px] max-w-lg w-full p-6 sm:p-8 relative max-h-[90dvh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <button
                type="button"
                onClick={() => {
                  onDeleteBook(liveSelected.id);
                  setSelectedBook(null);
                }}
                className="w-9 h-9 rounded-full bg-[#1C1C1F] text-[#FF6B6B] flex items-center justify-center"
                aria-label="Delete book"
              >
                <Trash2 className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setSelectedBook(null)}
                className="w-9 h-9 rounded-full bg-[#1C1C1F] text-white flex items-center justify-center"
                aria-label="Close detail"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex flex-col items-center text-center">
              <div className="relative">
                {liveSelected.cover_url && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={liveSelected.cover_url}
                    alt=""
                    aria-hidden
                    className="w-[164px] h-[244px] rounded-xl object-cover blur-3xl opacity-55 scale-105 absolute inset-0"
                  />
                )}
                <CoverArt
                  url={liveSelected.cover_url}
                  title={liveSelected.title}
                  className="relative w-[164px] h-[244px] rounded-xl shadow-2xl"
                />
              </div>

              <h2 className="mt-6 text-2xl font-bold tracking-[-0.025em]">
                {liveSelected.title}
              </h2>
              <p className="mt-1 text-sm text-[#8E8E93]">{liveSelected.author}</p>

              <div className="mt-3 flex flex-wrap justify-center gap-2">
                {liveSelected.published_year && (
                  <span className="px-2.5 py-1 rounded-md bg-[#1C1C1F] text-xs text-white/80">
                    {liveSelected.published_year}
                  </span>
                )}
                {liveSelected.genres.map((g) => (
                  <span
                    key={g}
                    className="px-2.5 py-1 rounded-md bg-[#1C1C1F] text-xs text-white/80"
                  >
                    {g}
                  </span>
                ))}
              </div>

              <button
                type="button"
                onClick={() => onToggleShelf(liveSelected.id)}
                className="mt-4 px-4 py-1.5 rounded-full bg-[#1C1C1F] hover:bg-[#2A2A2E] text-xs font-semibold text-white"
              >
                {liveSelected.shelf === "finished"
                  ? "Finished ✓ · Move to TBR"
                  : "To be read · Mark as finished"}
              </button>

              <p className="mt-5 text-left text-sm leading-relaxed text-white/80 w-full">
                {liveSelected.synopsis}
              </p>

              {liveSelected.goodreads_url && (
                <a
                  href={liveSelected.goodreads_url}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-6 w-full h-12 rounded-full bg-white text-black font-semibold text-sm flex items-center justify-center gap-1.5"
                >
                  View on Goodreads <ArrowUpRight className="w-4 h-4" />
                </a>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
