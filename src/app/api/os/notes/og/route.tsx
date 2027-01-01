import { ImageResponse } from "next/og";
import { NextRequest } from "next/server";
import {
  findShareByToken,
  getWoodOSAdminSupabase,
  loadNoteSharesMap,
} from "@/lib/woodos-note-shares";
import { extractNotePreviewText } from "@/lib/woodos-note-doc";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const token = request.nextUrl.searchParams.get("token")?.trim() || "";
  let title = "Shared Note";
  let excerpt = "Collaborative note on WoodOS";
  let category = "note";
  let pillColor = "#F495D3";

  if (token) {
    try {
      const sb = getWoodOSAdminSupabase();
      if (sb) {
        const shares = await loadNoteSharesMap(sb);
        const cfg = findShareByToken(shares, token);
        if (cfg && cfg.access !== "off") {
          const { data: note } = await sb
            .from("os_notes")
            .select("title, body, category")
            .eq("id", cfg.noteId)
            .maybeSingle();
          if (note) {
            title = String(note.title || "").trim() || "Untitled note";
            const cleanBody = extractNotePreviewText(String(note.body || ""));
            if (cleanBody) excerpt = cleanBody.slice(0, 140);
            category = String(note.category || "fun");
            pillColor =
              category === "work"
                ? "#8EC65A"
                : category === "life"
                ? "#F2AD6E"
                : "#F495D3";
          }
        }
      }
    } catch {
      // Fallback to defaults
    }
  }

  return new ImageResponse(
    (
      <div
        style={{
          width: "1200px",
          height: "630px",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          backgroundColor: "#0B0B0D",
          padding: "64px 72px",
          color: "#FFFFFF",
          fontFamily: "system-ui, -apple-system, sans-serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "18px" }}>
            <div
              style={{
                width: "56px",
                height: "56px",
                borderRadius: "16px",
                backgroundColor: "#141416",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <svg width="26" height="33" viewBox="0 0 100 128" fill="none">
                <rect x="0" y="0" width="16.5" height="85.9" fill="white" />
                <rect x="14.2" y="83.6" width="16.2" height="44.4" fill="white" />
                <rect x="28.2" y="41.6" width="16.2" height="44.2" fill="white" />
                <rect x="41.8" y="0" width="16.5" height="44.2" fill="white" />
                <rect x="55.8" y="41.6" width="16.5" height="44.2" fill="white" />
                <rect x="69.8" y="83.6" width="16.2" height="44.4" fill="white" />
                <rect x="83.8" y="0" width="16.2" height="85.9" fill="white" />
              </svg>
            </div>
            <span style={{ fontSize: "26px", fontWeight: 600, color: "#8E8E93" }}>
              WoodOS Notes
            </span>
          </div>

          <div
            style={{
              backgroundColor: pillColor,
              color: "#141416",
              borderRadius: "999px",
              padding: "8px 24px",
              fontSize: "22px",
              fontWeight: 700,
              textTransform: "capitalize",
            }}
          >
            {category}
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
          <div
            style={{
              fontSize: "68px",
              fontWeight: 700,
              letterSpacing: "-0.03em",
              lineHeight: 1.08,
              color: "#FFFFFF",
              maxWidth: "1020px",
              overflow: "hidden",
              textOverflow: "ellipsis",
            }}
          >
            {title}
          </div>
          <div
            style={{
              fontSize: "28px",
              lineHeight: 1.4,
              color: "#A1A1AA",
              maxWidth: "980px",
            }}
          >
            {excerpt}
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <span style={{ fontSize: "22px", color: "#5AD6C9", fontWeight: 600 }}>
            os.danrwood.com
          </span>
          <span style={{ fontSize: "20px", color: "#6E6E73" }}>
            Tap to view &amp; collaborate
          </span>
        </div>
      </div>
    ),
    {
      width: 1200,
      height: 630,
    }
  );
}
