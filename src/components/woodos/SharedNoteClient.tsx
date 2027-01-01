"use client";

import React, { useEffect, useRef, useState } from "react";
import { Check, Eye, Globe, Moon, Pencil, Sun, Users } from "lucide-react";
import {
  WebNoteContributor,
  formatRelativeTime,
  getInitials,
} from "./WoodOSNoteShareModal";

interface SharedNoteData {
  id: string;
  title: string;
  body: string;
  category: "fun" | "work" | "life";
  updated_at: string;
}

const CAT_COLORS: Record<string, string> = {
  work: "#8EC65A",
  life: "#F2AD6E",
  fun: "#F495D3",
};

export default function SharedNoteClient({ token }: { token: string }) {
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [note, setNote] = useState<SharedNoteData | null>(null);
  const [access, setAccess] = useState<"view" | "edit">("view");
  const [contributors, setContributors] = useState<WebNoteContributor[]>([]);

  const [guestName, setGuestName] = useState<string>(() => {
    if (typeof window === "undefined") return "";
    try {
      return window.localStorage.getItem("woodos.guestName") || "";
    } catch {
      return "";
    }
  });
  const [guestId] = useState<string>(() => {
    if (typeof window === "undefined") return `guest-${Date.now()}`;
    try {
      const existing = window.localStorage.getItem("woodos.guestId");
      if (existing) return existing;
      const fresh = `guest-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      window.localStorage.setItem("woodos.guestId", fresh);
      return fresh;
    } catch {
      return `guest-${Date.now()}`;
    }
  });

  const [editingName, setEditingName] = useState(false);
  const [draftName, setDraftName] = useState("");
  const [peopleOpen, setPeopleOpen] = useState(false);
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved">("idle");
  const [theme, setTheme] = useState<"dark" | "light">(() => {
    if (typeof window === "undefined") return "dark";
    return window.matchMedia?.("(prefers-color-scheme: light)").matches
      ? "light"
      : "dark";
  });

  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dirtyUntilRef = useRef<number>(0);

  useEffect(() => {
    let cancelled = false;
    const poll = async () => {
      try {
        const res = await fetch(`/api/os/notes/shared/${encodeURIComponent(token)}`, {
          cache: "no-store",
        });
        if (cancelled) return;
        if (!res.ok) {
          setNotFound(true);
          return;
        }
        const json = await res.json();
        if (cancelled) return;
        setNotFound(false);
        if (Date.now() > dirtyUntilRef.current) {
          setNote(json.note);
        }
        setAccess(json.access === "edit" ? "edit" : "view");
        setContributors(Array.isArray(json.contributors) ? json.contributors : []);
      } catch {
        // keep existing state on transient network hiccup
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    const initialTimer = setTimeout(() => {
      void poll();
    }, 0);
    const interval = setInterval(() => {
      void poll();
    }, 4000);
    return () => {
      cancelled = true;
      clearTimeout(initialTimer);
      clearInterval(interval);
    };
  }, [token]);

  const scheduleSave = (nextTitle: string, nextBody: string, overrideName?: string) => {
    if (access !== "edit") return;
    dirtyUntilRef.current = Date.now() + 2500;
    setSaveState("saving");
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);

    saveTimerRef.current = setTimeout(async () => {
      try {
        const res = await fetch(`/api/os/notes/shared/${encodeURIComponent(token)}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: nextTitle,
            body: nextBody,
            contributorName: (overrideName ?? guestName).trim() || "Guest",
            contributorId: guestId,
          }),
        });
        if (res.ok) {
          const json = await res.json();
          if (Array.isArray(json.contributors)) {
            setContributors(json.contributors);
          }
          setSaveState("saved");
          setTimeout(() => setSaveState("idle"), 1800);
        }
      } catch {
        setSaveState("idle");
      }
    }, 550);
  };

  const handleSaveGuestName = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = draftName.trim();
    if (!clean) return;
    setGuestName(clean);
    setEditingName(false);
    try {
      window.localStorage.setItem("woodos.guestName", clean);
    } catch {
      // ignore
    }
    if (note && access === "edit") {
      scheduleSave(note.title, note.body, clean);
    }
  };

  const allPeople = [
    { id: "owner", name: "Dan Wood", color: "#E5E5EA", role: "owner", lastActiveAt: note?.updated_at || "" },
    ...contributors,
  ];

  return (
    <div
      data-woodos-theme={theme}
      className="woodos-shell min-h-screen bg-black text-white flex flex-col"
    >
      {/* Top Bar */}
      <header className="sticky top-0 z-30 backdrop-blur-xl bg-black/75 border-b border-white/[0.06]">
        <div className="max-w-3xl mx-auto px-5 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="woodos-logo-badge w-8 h-8 rounded-xl bg-[#141416] flex items-center justify-center shrink-0">
              <span className="text-xs font-bold tracking-tight text-white">W</span>
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-white leading-tight">WoodOS Notes</p>
              <p className="text-[11px] text-[#8E8E93] flex items-center gap-1">
                <Globe className="w-3 h-3 text-[#5AD6C9]" />
                {access === "edit" ? "Collaborative note" : "Shared read-only"}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 relative">
            {/* Save status */}
            {saveState !== "idle" && (
              <span className="hidden sm:inline-flex items-center gap-1 text-[11px] font-medium text-[#8E8E93] mr-1">
                {saveState === "saving" ? "Saving..." : (
                  <>
                    <Check className="w-3 h-3 text-[#8EC65A]" /> Saved
                  </>
                )}
              </span>
            )}

            {/* Access indicator + Collaborator Stack */}
            {note && (
              <button
                type="button"
                onClick={() => setPeopleOpen((v) => !v)}
                className="h-8 pl-2 pr-2.5 rounded-full bg-[#141416] hover:bg-[#1B1B1F] inline-flex items-center gap-2 transition-colors"
                title="See who has access"
              >
                <div className="flex items-center -space-x-1.5">
                  {allPeople.slice(0, 3).map((p) => (
                    <span
                      key={p.id}
                      className="w-5 h-5 rounded-full text-[9px] font-bold text-[#141416] flex items-center justify-center ring-2 ring-[#141416]"
                      style={{ backgroundColor: p.color }}
                    >
                      {getInitials(p.name)}
                    </span>
                  ))}
                  {allPeople.length > 3 && (
                    <span className="w-5 h-5 rounded-full bg-[#2C2C30] text-white text-[9px] font-semibold flex items-center justify-center ring-2 ring-[#141416]">
                      +{allPeople.length - 3}
                    </span>
                  )}
                </div>
                <Users className="w-3.5 h-3.5 text-[#8E8E93]" />
              </button>
            )}

            {/* Mode pill */}
            {note && (
              <span className="hidden sm:inline-flex items-center gap-1 h-8 px-3 rounded-full bg-[#141416] text-[11px] font-semibold text-[#8E8E93]">
                {access === "edit" ? (
                  <>
                    <Pencil className="w-3 h-3 text-[#5AD6C9]" /> Can edit
                  </>
                ) : (
                  <>
                    <Eye className="w-3 h-3" /> View only
                  </>
                )}
              </span>
            )}

            {/* Theme toggle */}
            <button
              type="button"
              onClick={() => setTheme((t) => (t === "dark" ? "light" : "dark"))}
              className="w-8 h-8 rounded-full bg-[#141416] hover:bg-[#1B1B1F] text-[#8E8E93] hover:text-white flex items-center justify-center transition-colors"
              aria-label="Toggle theme"
            >
              {theme === "dark" ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
            </button>

            {/* Who has access popover */}
            {peopleOpen && (
              <div className="absolute right-0 top-11 z-40 w-64 rounded-2xl bg-[#1F1F23] p-3.5 shadow-2xl border border-white/[0.08] space-y-2.5">
                <p className="text-[11px] font-semibold text-[#8E8E93]">
                  People with access ({allPeople.length})
                </p>
                <div className="space-y-2 max-h-56 overflow-y-auto">
                  {allPeople.map((p) => (
                    <div key={p.id} className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="w-6 h-6 rounded-full text-[9.5px] font-bold text-[#141416] flex items-center justify-center shrink-0"
                          style={{ backgroundColor: p.color }}
                        >
                          {getInitials(p.name)}
                        </span>
                        <div className="min-w-0">
                          <p className="text-xs font-medium text-white truncate">{p.name}</p>
                          {p.lastActiveAt && p.id !== "owner" && (
                            <p className="text-[10px] text-[#8E8E93]">
                              {formatRelativeTime(p.lastActiveAt)}
                            </p>
                          )}
                        </div>
                      </div>
                      <span className="text-[10.5px] text-[#8E8E93] capitalize shrink-0">
                        {p.role === "owner" ? "Owner" : p.role === "viewer" ? "Viewer" : "Editor"}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-3xl w-full mx-auto px-5 py-8 sm:py-12">
        {loading ? (
          <div className="py-24 text-center text-sm text-[#8E8E93]">
            Loading shared note...
          </div>
        ) : notFound || !note ? (
          <div className="max-w-md mx-auto mt-16 bg-[#141416] rounded-[24px] p-8 text-center space-y-2">
            <p className="text-lg font-semibold text-white">Link not available</p>
            <p className="text-sm text-[#8E8E93]">
              This note link may have been turned off or reset by its owner.
            </p>
          </div>
        ) : (
          <div className="space-y-6">
            {/* Gentle Guest Name Banner (for attribution when contributing) */}
            {access === "edit" && (!guestName || editingName) && (
              <form
                onSubmit={handleSaveGuestName}
                className="bg-[#141416] rounded-2xl px-4 py-3 flex flex-wrap items-center gap-2.5"
              >
                <span className="text-xs text-[#8E8E93]">Contributing as</span>
                <input
                  type="text"
                  value={draftName}
                  onChange={(e) => setDraftName(e.target.value)}
                  placeholder="Enter your name..."
                  className="flex-1 min-w-[160px] h-8 rounded-xl bg-[#1B1B1F] px-3 text-xs text-white placeholder:text-[#6E6E73] outline-none"
                />
                <button
                  type="submit"
                  disabled={!draftName.trim()}
                  className="h-8 px-3.5 rounded-full bg-white text-black text-xs font-semibold disabled:opacity-40"
                >
                  Save name
                </button>
              </form>
            )}

            {/* Meta Row */}
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <span
                  className="w-[62px] h-6 rounded-full text-[11px] font-semibold text-black inline-flex items-center justify-center capitalize"
                  style={{ backgroundColor: CAT_COLORS[note.category] || "#F495D3" }}
                >
                  {note.category}
                </span>
                <span className="text-xs text-[#8E8E93] tabular-nums">
                  Updated {formatRelativeTime(note.updated_at)}
                </span>
              </div>

              {access === "edit" && guestName && !editingName && (
                <button
                  type="button"
                  onClick={() => {
                    setDraftName(guestName);
                    setEditingName(true);
                  }}
                  className="text-xs font-medium text-[#8E8E93] hover:text-white transition-colors"
                >
                  Editing as <span className="text-white font-semibold">{guestName}</span>
                </button>
              )}
            </div>

            {/* Note Surface */}
            <div className="bg-[#141416] rounded-[26px] p-6 sm:p-8 min-h-[60vh] flex flex-col">
              {access === "edit" ? (
                <>
                  <input
                    type="text"
                    value={note.title}
                    onChange={(e) => {
                      const nextTitle = e.target.value;
                      setNote((prev) =>
                        prev ? { ...prev, title: nextTitle, updated_at: new Date().toISOString() } : prev
                      );
                      scheduleSave(nextTitle, note.body);
                    }}
                    placeholder="Untitled note"
                    className="w-full bg-transparent text-3xl sm:text-4xl font-bold tracking-[-0.025em] text-white placeholder:text-[#6E6E73] outline-none mb-5"
                  />
                  <textarea
                    value={note.body}
                    onChange={(e) => {
                      const nextBody = e.target.value;
                      setNote((prev) =>
                        prev ? { ...prev, body: nextBody, updated_at: new Date().toISOString() } : prev
                      );
                      scheduleSave(note.title, nextBody);
                    }}
                    placeholder="Start contributing to this note..."
                    className="w-full flex-1 min-h-[420px] bg-transparent text-[15.5px] leading-relaxed text-white/90 placeholder:text-[#6E6E73] outline-none resize-none"
                  />
                </>
              ) : (
                <>
                  <h1 className="text-3xl sm:text-4xl font-bold tracking-[-0.025em] text-white mb-5">
                    {note.title || "Untitled note"}
                  </h1>
                  <div className="text-[15.5px] leading-relaxed text-white/90 whitespace-pre-wrap">
                    {note.body || "This note is empty."}
                  </div>
                </>
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
