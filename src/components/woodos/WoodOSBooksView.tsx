"use client";

import React, { useMemo, useState } from "react";
import { ArrowLeft, ArrowUpRight, BookOpen, Plus, Trash2 } from "lucide-react";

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
  onBack: () => void;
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
        className={`${className} bg-gradient-to-br from-[#26262C] to-[#141418] flex flex-col items-center justify-center p-2 text-center`}
      >
        <BookOpen className="w-5 h-5 text-[#5AD6C9]/70 mb-1.5" />
        <span className="text-[10px] font-semibold leading-tight text-white/80 line-clamp-3">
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
  onBack,
  onAddBook,
  onToggleShelf,
  onDeleteBook,
}: Props) {
  const [viewShelf, setViewShelf] = useState<"tbr" | "finished" | null>(null);
  const [selectedBook, setSelectedBook] = useState<WebBookItem | null>(null);
  const [showAdd, setShowAdd] = useState(false);
  const [urlInput, setUrlInput] = useState("");
  const [targetShelf, setTargetShelf] = useState<"tbr" | "finished">("tbr");
  const [resolving, setResolving] = useState(false);
  const [resolveErr, setResolveErr] = useState("");

  const tbr = useMemo(() => books.filter((b) => b.shelf === "tbr"), [books]);
  const finished = useMemo(() => books.filter((b) => b.shelf === "finished"), [books]);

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
      setResolveErr("Network error while fetching book info.");
    } finally {
      setResolving(false);
    }
  };

  // Detail View
  if (selectedBook) {
    const live = books.find((b) => b.id === selectedBook.id) || selectedBook;
    return (
      <div className="space-y-6 pb-8">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => setSelectedBook(null)}
            className="w-10 h-10 rounded-full bg-[#141416] hover:bg-[#1E1E22] flex items-center justify-center"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              onDeleteBook(live.id);
              setSelectedBook(null);
            }}
            className="w-10 h-10 rounded-full bg-[#141416] hover:bg-[#1E1E22] flex items-center justify-center text-[#FF6B6B]"
            aria-label="Delete book"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>

        <div className="flex flex-col items-center text-center pt-2">
          <div className="relative">
            {live.cover_url && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={live.cover_url}
                alt=""
                aria-hidden
                className="w-[170px] h-[252px] rounded-xl object-cover blur-3xl opacity-55 scale-105 absolute inset-0"
              />
            )}
            <CoverArt
              url={live.cover_url}
              title={live.title}
              className="relative w-[170px] h-[252px] rounded-xl shadow-2xl"
            />
          </div>

          <h2 className="mt-6 text-[28px] font-bold tracking-[-0.025em] leading-tight">
            {live.title}
          </h2>
          <p className="mt-1 text-sm font-medium text-[#8E8E93]">{live.author}</p>

          <div className="mt-4 flex flex-wrap justify-center gap-2">
            {live.published_year && (
              <span className="px-2.5 py-1 rounded-md bg-[#1C1C1F] text-xs font-medium text-white/80">
                {live.published_year}
              </span>
            )}
            {live.genres.map((g) => (
              <span
                key={g}
                className="px-2.5 py-1 rounded-md bg-[#1C1C1F] text-xs font-medium text-white/80"
              >
                {g}
              </span>
            ))}
          </div>

          <button
            type="button"
            onClick={() => onToggleShelf(live.id)}
            className="mt-4 px-4 py-1.5 rounded-full bg-[#141416] hover:bg-[#1E1E22] text-xs font-semibold text-white"
          >
            {live.shelf === "finished"
              ? "Finished ✓ · Move to TBR"
              : "To be read · Mark as finished"}
          </button>

          <p className="mt-6 text-left text-[15px] leading-relaxed text-white/85 w-full">
            {live.synopsis}
          </p>

          {live.goodreads_url && (
            <a
              href={live.goodreads_url}
              target="_blank"
              rel="noreferrer"
              className="mt-8 w-full h-[54px] rounded-full bg-white text-black font-semibold text-[15px] flex items-center justify-center gap-1.5 hover:bg-white/90 transition-colors"
            >
              View on Goodreads <ArrowUpRight className="w-4 h-4" />
            </a>
          )}
        </div>
      </div>
    );
  }

  // Full Shelf List View
  if (viewShelf) {
    const items = viewShelf === "tbr" ? tbr : finished;
    return (
      <div className="space-y-5">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => setViewShelf(null)}
            className="w-10 h-10 rounded-full bg-[#141416] hover:bg-[#1E1E22] flex items-center justify-center"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <span className="text-sm font-semibold">
            {viewShelf === "tbr" ? "To be read" : "Finished"} ({items.length})
          </span>
          <button
            type="button"
            onClick={() => {
              setTargetShelf(viewShelf);
              setShowAdd((s) => !s);
            }}
            className="w-10 h-10 rounded-full bg-[#141416] hover:bg-[#1E1E22] flex items-center justify-center"
          >
            <Plus className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-3">
          {items.map((book) => (
            <button
              key={book.id}
              type="button"
              onClick={() => setSelectedBook(book)}
              className="w-full text-left bg-[#141416] hover:bg-[#1B1B1F] rounded-[20px] p-4 flex items-center gap-4 transition-colors"
            >
              <div className="flex-1 min-w-0">
                <p className="text-base font-semibold tracking-[-0.015em] truncate">
                  {book.title}
                </p>
                <p className="text-xs text-[#8E8E93] mt-0.5 truncate">{book.author}</p>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {book.published_year && (
                    <span className="px-2 py-0.5 rounded bg-white/8 text-[10.5px] text-white/75">
                      {book.published_year}
                    </span>
                  )}
                  {book.genres.slice(0, 2).map((g) => (
                    <span
                      key={g}
                      className="px-2 py-0.5 rounded bg-white/8 text-[10.5px] text-white/75"
                    >
                      {g}
                    </span>
                  ))}
                </div>
              </div>
              <CoverArt
                url={book.cover_url}
                title={book.title}
                className="w-[56px] h-[84px] rounded-lg shrink-0"
              />
            </button>
          ))}
        </div>
      </div>
    );
  }

  // Books Home View
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={onBack}
          className="w-10 h-10 rounded-full bg-[#141416] hover:bg-[#1E1E22] flex items-center justify-center"
          aria-label="Back to Schedule"
        >
          <ArrowLeft className="w-4 h-4" />
        </button>
        <span className="text-sm font-semibold">Books</span>
        <button
          type="button"
          onClick={() => setShowAdd((s) => !s)}
          className="w-10 h-10 rounded-full bg-[#141416] hover:bg-[#1E1E22] flex items-center justify-center"
          aria-label="Add book by URL"
        >
          <Plus className="w-4 h-4" />
        </button>
      </div>

      {showAdd && (
        <div className="bg-[#141416] rounded-[20px] p-4 space-y-3">
          <p className="text-xs font-medium text-[#8E8E93]">
            Drop any Goodreads, Amazon, or book URL (or type a title)
          </p>
          <input
            type="text"
            value={urlInput}
            onChange={(e) => setUrlInput(e.target.value)}
            placeholder="https://www.goodreads.com/book/show/..."
            className="w-full rounded-xl bg-black px-3.5 py-2.5 text-sm text-white placeholder:text-[#6E6E73] outline-none"
          />
          <div className="flex items-center justify-between gap-2">
            <div className="flex gap-1.5">
              {(["tbr", "finished"] as const).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setTargetShelf(s)}
                  className={`px-3 py-1.5 rounded-full text-xs font-semibold ${
                    targetShelf === s ? "bg-[#2C2C30] text-white" : "bg-black text-[#8E8E93]"
                  }`}
                >
                  {s === "tbr" ? "To be read" : "Finished"}
                </button>
              ))}
            </div>
            <button
              type="button"
              disabled={resolving || !urlInput.trim()}
              onClick={handleResolveAdd}
              className="px-4 py-1.5 rounded-full bg-white text-black text-xs font-semibold disabled:opacity-50"
            >
              {resolving ? "Fetching..." : "Add book"}
            </button>
          </div>
          {resolveErr && <p className="text-xs text-[#FF6B6B]">{resolveErr}</p>}
        </div>
      )}

      {/* Dual Counter: Finished | TBR */}
      <div className="grid grid-cols-2 divide-x divide-white/10 py-2">
        <div className="text-center">
          <p className="text-xs font-medium text-[#8E8E93]">Finished</p>
          <p className="mt-1 text-[40px] leading-none font-bold tracking-[-0.03em] tabular-nums">
            {finished.length}
          </p>
        </div>
        <div className="text-center">
          <p className="text-xs font-medium text-[#8E8E93]">TBR</p>
          <p className="mt-1 text-[40px] leading-none font-bold tracking-[-0.03em] tabular-nums">
            {tbr.length}
          </p>
        </div>
      </div>

      {/* Horizontal Shelves */}
      {(
        [
          { key: "tbr" as const, title: "To be read", items: tbr },
          { key: "finished" as const, title: "Finished", items: finished },
        ]
      ).map((section) => (
        <div key={section.key} className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-[19px] font-semibold tracking-[-0.02em]">{section.title}</h2>
            <button
              type="button"
              onClick={() => setViewShelf(section.key)}
              className="text-xs font-medium text-[#8E8E93] hover:text-white"
            >
              View all
            </button>
          </div>
          <div className="flex gap-3.5 overflow-x-auto pb-2 no-scrollbar">
            {section.items.slice(0, 12).map((book) => (
              <button
                key={book.id}
                type="button"
                onClick={() => setSelectedBook(book)}
                className="w-[116px] shrink-0 text-left group"
              >
                <CoverArt
                  url={book.cover_url}
                  title={book.title}
                  className="w-[116px] h-[174px] rounded-[10px] group-hover:scale-[1.02] transition-transform"
                />
                <p className="mt-2 text-xs font-semibold truncate">{book.title}</p>
                <p className="text-[11px] text-[#8E8E93] truncate">{book.author}</p>
              </button>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
