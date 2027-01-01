import { NextRequest, NextResponse } from "next/server";
import { isWoodOSRequestAuthenticated } from "@/lib/woodos-auth";
import {
  NoteShareAccess,
  NoteShareConfig,
  buildPublicNoteShareUrl,
  generateShareToken,
  getWoodOSAdminSupabase,
  loadNoteSharesMap,
  pickCollaboratorColor,
  saveNoteSharesMap,
} from "@/lib/woodos-note-shares";

export async function GET(request: NextRequest) {
  if (!isWoodOSRequestAuthenticated(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const noteId = request.nextUrl.searchParams.get("noteId")?.trim();
  if (!noteId) {
    return NextResponse.json({ error: "Missing noteId" }, { status: 400 });
  }
  const sb = getWoodOSAdminSupabase();
  if (!sb) {
    return NextResponse.json({ error: "Supabase not configured" }, { status: 500 });
  }

  const map = await loadNoteSharesMap(sb);
  const share = map[noteId] ?? null;
  return NextResponse.json({
    share,
    shareUrl: share ? buildPublicNoteShareUrl(share.token) : null,
  });
}

export async function POST(request: NextRequest) {
  if (!isWoodOSRequestAuthenticated(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const sb = getWoodOSAdminSupabase();
  if (!sb) {
    return NextResponse.json({ error: "Supabase not configured" }, { status: 500 });
  }

  try {
    const body = await request.json();
    const { action, noteId } = body || {};
    if (!noteId || typeof noteId !== "string") {
      return NextResponse.json({ error: "Missing noteId" }, { status: 400 });
    }

    const map = await loadNoteSharesMap(sb);
    const now = new Date().toISOString();
    let cfg: NoteShareConfig = map[noteId] ?? {
      noteId,
      token: generateShareToken(),
      access: "off",
      contributors: [],
      updatedAt: now,
    };

    switch (action) {
      case "update_access": {
        const access = body.access as NoteShareAccess;
        if (!["off", "view", "edit"].includes(access)) {
          return NextResponse.json({ error: "Invalid access level" }, { status: 400 });
        }
        cfg = {
          ...cfg,
          token: cfg.token || generateShareToken(),
          access,
          updatedAt: now,
        };
        break;
      }

      case "add_person": {
        const rawName = String(body.name || "").trim();
        if (!rawName) {
          return NextResponse.json({ error: "Name is required" }, { status: 400 });
        }
        const role = body.role === "viewer" ? "viewer" : "editor";
        const existsIdx = cfg.contributors.findIndex(
          (c) => c.name.toLowerCase() === rawName.toLowerCase()
        );
        const nextContributors = [...cfg.contributors];
        if (existsIdx >= 0) {
          nextContributors[existsIdx] = {
            ...nextContributors[existsIdx],
            role,
            lastActiveAt: now,
          };
        } else {
          nextContributors.push({
            id: `p-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            name: rawName,
            color: pickCollaboratorColor(rawName),
            role,
            lastActiveAt: now,
          });
        }
        // Automatically enable link access if currently off
        const nextAccess: NoteShareAccess =
          cfg.access === "off" ? (role === "viewer" ? "view" : "edit") : cfg.access;
        cfg = {
          ...cfg,
          token: cfg.token || generateShareToken(),
          access: nextAccess,
          contributors: nextContributors,
          updatedAt: now,
        };
        break;
      }

      case "remove_person": {
        const contributorId = String(body.contributorId || "");
        cfg = {
          ...cfg,
          contributors: cfg.contributors.filter((c) => c.id !== contributorId),
          updatedAt: now,
        };
        break;
      }

      case "reset_link": {
        cfg = {
          ...cfg,
          token: generateShareToken(),
          updatedAt: now,
        };
        break;
      }

      default:
        return NextResponse.json({ error: "Unsupported share action" }, { status: 400 });
    }

    map[noteId] = cfg;
    await saveNoteSharesMap(sb, map);

    return NextResponse.json({
      share: cfg,
      shareUrl: buildPublicNoteShareUrl(cfg.token),
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Share update failed";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
