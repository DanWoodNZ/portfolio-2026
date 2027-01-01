"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  Check,
  ChevronDown,
  Globe,
  Link2,
  Lock,
  RefreshCw,
  UserPlus,
  X,
} from "lucide-react";

export type NoteShareAccess = "off" | "view" | "edit";

export interface WebNoteContributor {
  id: string;
  name: string;
  color: string;
  role: "owner" | "editor" | "viewer";
  lastActiveAt: string;
}

export interface WebNoteShare {
  noteId: string;
  token: string;
  access: NoteShareAccess;
  contributors: WebNoteContributor[];
  updatedAt: string;
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function formatRelativeTime(iso?: string): string {
  if (!iso) return "";
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return "Just now";
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  const days = Math.floor(diffSec / 86400);
  if (days < 14) return `${days}d ago`;
  return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

/**
 * Compact overlapping Figma/iOS collaborator avatar stack for cards, headers, and shared notes.
 */
export function CollaboratorAvatarStack({
  share,
  size = "sm",
  showOwner = true,
  onClick,
}: {
  share?: WebNoteShare | null;
  size?: "xs" | "sm";
  showOwner?: boolean;
  onClick?: (e: React.MouseEvent) => void;
}) {
  if (!share || share.access === "off") return null;

  const people: Array<{ id: string; name: string; color: string }> = [
    ...(showOwner ? [{ id: "owner", name: "Dan Wood", color: "#2C2C30" }] : []),
    ...(share.contributors || []).map((c) => ({
      id: c.id,
      name: c.name,
      color: c.color,
    })),
  ];

  const visible = people.slice(0, 3);
  const extra = Math.max(0, people.length - visible.length);
  const dim = size === "xs" ? "w-5 h-5 text-[9px]" : "w-6 h-6 text-[10px]";

  const content = (
    <div className="inline-flex items-center gap-1.5">
      <div className="flex items-center -space-x-1.5">
        {visible.map((p) => (
          <span
            key={p.id}
            title={p.name}
            className={`${dim} rounded-full flex items-center justify-center font-bold text-[#141416] ring-2 ring-[#141416] shrink-0`}
            style={{
              backgroundColor: p.id === "owner" ? "#E5E5EA" : p.color,
            }}
          >
            {getInitials(p.name)}
          </span>
        ))}
        {extra > 0 && (
          <span
            className={`${dim} rounded-full bg-[#2C2C30] text-white flex items-center justify-center font-semibold ring-2 ring-[#141416] shrink-0`}
          >
            +{extra}
          </span>
        )}
      </div>
      {share.contributors.length === 0 && (
        <span
          className="inline-flex items-center gap-1 text-[10.5px] font-medium text-[#5AD6C9]"
          title={share.access === "edit" ? "Anyone with link can edit" : "Anyone with link can view"}
        >
          <Globe className="w-3 h-3" />
          {size === "sm" && (share.access === "edit" ? "Live link" : "View link")}
        </span>
      )}
    </div>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className="inline-flex items-center rounded-full hover:opacity-85 transition-opacity"
        title="Manage sharing & access"
      >
        {content}
      </button>
    );
  }
  return content;
}

interface WoodOSNoteShareModalProps {
  noteId: string;
  noteTitle: string;
  share: WebNoteShare | null;
  onUpdated: (share: WebNoteShare) => void;
  onClose: () => void;
}

const ACCESS_OPTIONS: Array<{
  value: NoteShareAccess;
  label: string;
  description: string;
}> = [
  {
    value: "off",
    label: "Restricted",
    description: "Only you can open this note",
  },
  {
    value: "view",
    label: "Can view",
    description: "Anyone with the link can read",
  },
  {
    value: "edit",
    label: "Can edit",
    description: "Anyone with the link can contribute",
  },
];

export default function WoodOSNoteShareModal({
  noteId,
  noteTitle,
  share,
  onUpdated,
  onClose,
}: WoodOSNoteShareModalProps) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [inviteName, setInviteName] = useState("");
  const [inviteRole, setInviteRole] = useState<"editor" | "viewer">("editor");
  const [accessMenuOpen, setAccessMenuOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const currentAccess: NoteShareAccess = share?.access ?? "off";
  const shareUrl =
    share?.token && currentAccess !== "off"
      ? `https://os.danrwood.com/note/${share.token}`
      : "";
  const activeOption =
    ACCESS_OPTIONS.find((o) => o.value === currentAccess) ?? ACCESS_OPTIONS[0];

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setAccessMenuOpen(false);
      }
    };
    if (accessMenuOpen) {
      document.addEventListener("mousedown", onDocClick);
      return () => document.removeEventListener("mousedown", onDocClick);
    }
  }, [accessMenuOpen]);

  const callShareApi = async (payload: Record<string, unknown>) => {
    setSaving(true);
    setError("");
    try {
      const res = await fetch("/api/os/notes/share", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ noteId, ...payload }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Could not update sharing.");
        return null;
      }
      if (json.share) {
        onUpdated(json.share as WebNoteShare);
        return json.share as WebNoteShare;
      }
    } catch {
      setError("Network error while updating share settings.");
    } finally {
      setSaving(false);
    }
    return null;
  };

  const handleCopyLink = async () => {
    let targetShare = share;
    if (!targetShare || targetShare.access === "off") {
      targetShare = await callShareApi({ action: "update_access", access: "edit" });
    }
    if (!targetShare?.token) return;
    const url = `https://os.danrwood.com/note/${targetShare.token}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      setError("Copy failed — select the link below to copy manually.");
    }
  };

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = inviteName.trim();
    if (!trimmed) return;
    const updated = await callShareApi({
      action: "add_person",
      name: trimmed,
      role: inviteRole,
    });
    if (updated) setInviteName("");
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-[70] bg-black/75 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-5"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-[440px] bg-[#141416] rounded-t-[28px] sm:rounded-[26px] p-6 shadow-2xl border border-white/[0.08] space-y-5"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-[17px] font-semibold tracking-[-0.015em] text-white">
              Share note
            </h3>
            <p className="text-xs text-[#8E8E93] truncate mt-0.5">
              {noteTitle || "Untitled note"}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-[#1B1B1F] hover:bg-white/10 text-[#8E8E93] hover:text-white flex items-center justify-center transition-colors shrink-0"
            aria-label="Close share dialog"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Figma-style Add Person Bar */}
        <form onSubmit={handleInvite} className="flex items-center gap-2">
          <div className="flex-1 flex items-center gap-2 h-10 rounded-xl bg-[#1B1B1F] px-3">
            <UserPlus className="w-3.5 h-3.5 text-[#8E8E93] shrink-0" />
            <input
              type="text"
              value={inviteName}
              onChange={(e) => setInviteName(e.target.value)}
              placeholder="Add person by name..."
              className="flex-1 bg-transparent text-xs text-white placeholder:text-[#6E6E73] outline-none min-w-0"
            />
            <select
              value={inviteRole}
              onChange={(e) => setInviteRole(e.target.value as "editor" | "viewer")}
              className="bg-transparent text-[11px] font-medium text-[#8E8E93] outline-none cursor-pointer"
              aria-label="Access role"
            >
              <option value="editor">Can edit</option>
              <option value="viewer">Can view</option>
            </select>
          </div>
          <button
            type="submit"
            disabled={saving || !inviteName.trim()}
            className="h-10 px-3.5 rounded-xl bg-white text-black text-xs font-semibold disabled:opacity-40 transition-opacity shrink-0"
          >
            Add
          </button>
        </form>

        {/* General Access Card (Figma × iOS) */}
        <div className="rounded-2xl bg-[#1B1B1F] p-3.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${
                currentAccess === "off"
                  ? "bg-white/[0.06] text-[#8E8E93]"
                  : "bg-[#5AD6C9]/15 text-[#5AD6C9]"
              }`}
            >
              {currentAccess === "off" ? (
                <Lock className="w-4 h-4" />
              ) : (
                <Globe className="w-4 h-4" />
              )}
            </div>
            <div className="min-w-0">
              <p className="text-[13px] font-semibold text-white">
                Anyone with the link
              </p>
              <p className="text-[11.5px] text-[#8E8E93] truncate">
                {activeOption.description}
              </p>
            </div>
          </div>

          {/* Access Dropdown */}
          <div className="relative shrink-0" ref={menuRef}>
            <button
              type="button"
              disabled={saving}
              onClick={() => setAccessMenuOpen((v) => !v)}
              className="h-8 px-3 rounded-full bg-[#141416] hover:bg-white/[0.08] text-xs font-semibold text-white inline-flex items-center gap-1.5 transition-colors"
            >
              {activeOption.label}
              <ChevronDown className="w-3.5 h-3.5 text-[#8E8E93]" />
            </button>

            {accessMenuOpen && (
              <div className="absolute right-0 top-10 z-30 w-44 rounded-2xl bg-[#1F1F23] p-1.5 shadow-2xl border border-white/[0.08]">
                {ACCESS_OPTIONS.map((opt) => {
                  const selected = currentAccess === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={async () => {
                        setAccessMenuOpen(false);
                        await callShareApi({ action: "update_access", access: opt.value });
                      }}
                      className="w-full px-3 py-2 rounded-xl text-left text-xs font-medium text-white hover:bg-white/[0.08] flex items-center justify-between gap-2 transition-colors"
                    >
                      <span>{opt.label}</span>
                      {selected && <Check className="w-3.5 h-3.5 text-[#5AD6C9]" />}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* People with access */}
        <div className="space-y-2.5">
          <p className="text-[11.5px] font-semibold text-[#8E8E93] px-0.5">
            Who has access
          </p>

          <div className="space-y-1.5 max-h-[190px] overflow-y-auto pr-0.5">
            {/* Owner row */}
            <div className="flex items-center justify-between gap-3 px-2 py-1.5 rounded-xl">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-8 h-8 rounded-full bg-[#E5E5EA] text-[#141416] text-[11px] font-bold flex items-center justify-center shrink-0">
                  DW
                </span>
                <div className="min-w-0">
                  <p className="text-[13px] font-semibold text-white truncate">
                    Dan Wood (you)
                  </p>
                  <p className="text-[11px] text-[#8E8E93]">Full access</p>
                </div>
              </div>
              <span className="text-[11px] font-medium text-[#8E8E93] shrink-0">
                Owner
              </span>
            </div>

            {/* Collaborators */}
            {(share?.contributors || []).map((person) => (
              <div
                key={person.id}
                className="flex items-center justify-between gap-3 px-2 py-1.5 rounded-xl hover:bg-white/[0.03] group"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className="w-8 h-8 rounded-full text-[#141416] text-[11px] font-bold flex items-center justify-center shrink-0"
                    style={{ backgroundColor: person.color }}
                  >
                    {getInitials(person.name)}
                  </span>
                  <div className="min-w-0">
                    <p className="text-[13px] font-medium text-white truncate">
                      {person.name}
                    </p>
                    <p className="text-[11px] text-[#8E8E93]">
                      Active {formatRelativeTime(person.lastActiveAt)}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <span className="text-[11px] font-medium text-[#8E8E93] capitalize">
                    {person.role === "viewer" ? "Can view" : "Can edit"}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      callShareApi({ action: "remove_person", contributorId: person.id })
                    }
                    className="w-6 h-6 rounded-full text-[#8E8E93] hover:text-[#FF6B6B] hover:bg-[#FF6B6B]/10 flex items-center justify-center opacity-50 group-hover:opacity-100 transition-all"
                    aria-label={`Remove ${person.name}`}
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        {error && <p className="text-xs text-[#FF6B6B]">{error}</p>}

        {/* Live Share URL + Copy / Reset Actions */}
        <div className="pt-1 space-y-2.5 border-t border-white/[0.06]">
          {shareUrl && (
            <div className="flex items-center justify-between gap-2 px-3 h-9 rounded-xl bg-[#1B1B1F]">
              <span className="text-[11.5px] text-[#8E8E93] truncate select-all">
                {shareUrl}
              </span>
              <button
                type="button"
                disabled={saving}
                onClick={() => callShareApi({ action: "reset_link" })}
                className="text-[11px] font-medium text-[#8E8E93] hover:text-white inline-flex items-center gap-1 shrink-0"
                title="Generate a new link and revoke the old one"
              >
                <RefreshCw className="w-3 h-3" />
                Reset
              </button>
            </div>
          )}

          <button
            type="button"
            disabled={saving}
            onClick={() => void handleCopyLink()}
            className="w-full h-11 rounded-full bg-white text-black text-xs font-semibold inline-flex items-center justify-center gap-2 transition-opacity disabled:opacity-50"
          >
            {copied ? (
              <>
                <Check className="w-4 h-4 text-[#468222]" />
                Link copied
              </>
            ) : (
              <>
                <Link2 className="w-4 h-4" />
                {currentAccess === "off" ? "Enable link & copy URL" : "Copy link"}
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
