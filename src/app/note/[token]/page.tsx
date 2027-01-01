import type { Metadata } from "next";
import SharedNoteClient from "@/components/woodos/SharedNoteClient";
import {
  findShareByToken,
  getWoodOSAdminSupabase,
  loadNoteSharesMap,
} from "@/lib/woodos-note-shares";
import { extractNotePreviewText } from "@/lib/woodos-note-doc";

export async function generateMetadata(props: {
  params: Promise<{ token: string }>;
}): Promise<Metadata> {
  const { token } = await props.params;
  let noteTitle = "Shared Note";
  let description = "Collaborative note on WoodOS";

  try {
    const sb = getWoodOSAdminSupabase();
    if (sb) {
      const shares = await loadNoteSharesMap(sb);
      const cfg = findShareByToken(shares, token);
      if (cfg && cfg.access !== "off") {
        const { data: note } = await sb
          .from("os_notes")
          .select("title, body")
          .eq("id", cfg.noteId)
          .maybeSingle();
        if (note) {
          noteTitle = String(note.title || "").trim() || "Untitled note";
          const excerpt = extractNotePreviewText(String(note.body || ""));
          if (excerpt) {
            description = excerpt.slice(0, 160);
          }
        }
      }
    }
  } catch {
    // Use clean WoodOS fallback (never portfolio metadata!)
  }

  const ogImageUrl = `https://os.danrwood.com/api/os/notes/og?token=${encodeURIComponent(token)}`;
  const shareUrl = `https://os.danrwood.com/note/${encodeURIComponent(token)}`;

  return {
    title: noteTitle,
    description,
    robots: { index: false, follow: false },
    icons: {
      icon: "/woodos-icon.png",
      apple: "/woodos-icon.png",
    },
    openGraph: {
      title: noteTitle,
      description,
      url: shareUrl,
      siteName: "WoodOS",
      type: "article",
      images: [
        {
          url: ogImageUrl,
          width: 1200,
          height: 630,
          alt: noteTitle,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: noteTitle,
      description,
      images: [ogImageUrl],
    },
  };
}

export default async function SharedNotePage(props: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await props.params;
  return <SharedNoteClient token={token} />;
}
