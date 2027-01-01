import { NextRequest, NextResponse } from "next/server";
import {
  findShareByToken,
  getWoodOSAdminSupabase,
  loadNoteSharesMap,
  pickCollaboratorColor,
  saveNoteSharesMap,
} from "@/lib/woodos-note-shares";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ token: string }> }
) {
  const { token } = await context.params;
  const sb = getWoodOSAdminSupabase();
  if (!sb) {
    return NextResponse.json({ error: "Service unavailable" }, { status: 503 });
  }

  const shares = await loadNoteSharesMap(sb);
  const cfg = findShareByToken(shares, token);
  if (!cfg || cfg.access === "off") {
    return NextResponse.json({ error: "Shared note not found or access disabled" }, { status: 404 });
  }

  const { data: note, error } = await sb
    .from("os_notes")
    .select("id, title, body, category, updated_at")
    .eq("id", cfg.noteId)
    .maybeSingle();

  if (error || !note) {
    return NextResponse.json({ error: "Note no longer exists" }, { status: 404 });
  }

  return NextResponse.json({
    note,
    access: cfg.access,
    contributors: cfg.contributors || [],
    updatedAt: note.updated_at,
  });
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ token: string }> }
) {
  const { token } = await context.params;
  const sb = getWoodOSAdminSupabase();
  if (!sb) {
    return NextResponse.json({ error: "Service unavailable" }, { status: 503 });
  }

  const shares = await loadNoteSharesMap(sb);
  const cfg = findShareByToken(shares, token);
  if (!cfg || cfg.access === "off") {
    return NextResponse.json({ error: "Shared note not found or access disabled" }, { status: 404 });
  }
  if (cfg.access !== "edit") {
    return NextResponse.json({ error: "This note is view-only" }, { status: 403 });
  }

  try {
    const payload = await request.json();
    const now = new Date().toISOString();

    const updates: Record<string, unknown> = { updated_at: now };
    if (typeof payload.title === "string") {
      updates.title = payload.title.slice(0, 300);
    }
    if (typeof payload.body === "string") {
      updates.body = payload.body.slice(0, 100_000);
    }

    const { data: updatedNote, error } = await sb
      .from("os_notes")
      .update(updates)
      .eq("id", cfg.noteId)
      .select("id, title, body, category, updated_at")
      .maybeSingle();

    if (error || !updatedNote) {
      return NextResponse.json(
        { error: error?.message || "Failed to update note" },
        { status: 500 }
      );
    }

    // Track contributor activity cleanly
    const rawName = String(payload.contributorName || "").trim();
    const rawId = String(payload.contributorId || "").trim();
    if (rawName) {
      const nextList = [...(cfg.contributors || [])];
      const idx = nextList.findIndex(
        (c) =>
          (rawId && c.id === rawId) ||
          c.name.toLowerCase() === rawName.toLowerCase()
      );
      if (idx >= 0) {
        nextList[idx] = {
          ...nextList[idx],
          name: rawName,
          role: "editor",
          lastActiveAt: now,
        };
      } else {
        nextList.push({
          id: rawId || `guest-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          name: rawName,
          color: pickCollaboratorColor(rawName),
          role: "editor",
          lastActiveAt: now,
        });
      }
      shares[cfg.noteId] = {
        ...cfg,
        contributors: nextList,
        updatedAt: now,
      };
      await saveNoteSharesMap(sb, shares);
    }

    return NextResponse.json({
      note: updatedNote,
      contributors: shares[cfg.noteId]?.contributors || cfg.contributors || [],
      updatedAt: now,
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Failed to save note";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
