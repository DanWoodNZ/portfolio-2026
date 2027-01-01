import { NextRequest, NextResponse } from "next/server";
import { isWoodOSRequestAuthenticated } from "@/lib/woodos-auth";

function matchMeta(html: string, attr: string, key: string): string {
  const p1 = new RegExp(`<meta[^>]+${attr}=["']${key}["'][^>]+content=["']([^"']+)["']`, "i");
  const p2 = new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]+${attr}=["']${key}["']`, "i");
  return (html.match(p1)?.[1] || html.match(p2)?.[1] || "").trim();
}

function cleanTitle(raw: string): string {
  return raw
    .replace(/\s*\|\s*Goodreads.*$/i, "")
    .replace(/\s*-\s*Goodreads.*$/i, "")
    .replace(/\s*:\s*Amazon\.com.*$/i, "")
    .replace(/\s*-\s*Wikipedia.*$/i, "")
    .replace(/\s*\([^)]*#\d+[^)]*\)/g, "")
    .trim();
}

async function resolveCoverFallback(title: string, author: string): Promise<string> {
  const query = [title, author].filter(Boolean).join(" ").trim();
  if (!query) return "";

  // 1. Apple Books / iTunes Search API (high-res 600x600 official publisher covers)
  try {
    const itRes = await fetch(
      `https://itunes.apple.com/search?media=ebook&country=US&term=${encodeURIComponent(query)}&limit=5`,
      { cache: "no-store" }
    );
    if (itRes.ok) {
      const json = await itRes.json();
      const first = (json?.results as Array<{ artworkUrl100?: string }> | undefined)?.find(
        (r) => r.artworkUrl100
      );
      if (first?.artworkUrl100) {
        return first.artworkUrl100.replace(/\d+x\d+bb/, "600x600bb");
      }
    }
  } catch {
    // Fall through
  }

  // 2. Google Books API
  try {
    const gbRes = await fetch(
      `https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(query)}&maxResults=3`,
      { cache: "no-store" }
    );
    if (gbRes.ok) {
      const json = await gbRes.json();
      const items = json?.items as Array<{ volumeInfo?: { imageLinks?: Record<string, string> } }> | undefined;
      for (const item of items || []) {
        const links = item.volumeInfo?.imageLinks;
        const raw = links?.large || links?.medium || links?.thumbnail || links?.smallThumbnail;
        if (raw) {
          return raw.replace(/^http:\/\//i, "https://").replace(/&edge=curl/gi, "");
        }
      }
    }
  } catch {
    // Fall through
  }

  // 3. Wikipedia REST Summary API
  try {
    for (const candidate of [`${title} (novel)`, title]) {
      const slug = encodeURIComponent(candidate.replace(/\s+/g, "_"));
      const wpRes = await fetch(
        `https://en.wikipedia.org/api/rest_v1/page/summary/${slug}`,
        { cache: "no-store" }
      );
      if (wpRes.ok) {
        const json = await wpRes.json();
        const img = json?.originalimage?.source || json?.thumbnail?.source;
        if (typeof img === "string" && img.startsWith("http")) return img;
      }
    }
  } catch {
    // Ignore
  }

  return "";
}

export async function POST(request: NextRequest) {
  if (!isWoodOSRequestAuthenticated(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json().catch(() => ({}));
  const rawInput = String(body?.input || "").trim();
  if (!rawInput) {
    return NextResponse.json({ error: "Enter a book URL or title" }, { status: 400 });
  }

  let title = "";
  let author = "";
  let cover_url = "";
  let synopsis = "";
  let published_year = "";
  let genres: string[] = [];
  let goodreads_url = "";

  if (/^https?:\/\//i.test(rawInput)) {
    if (rawInput.toLowerCase().includes("goodreads.com")) {
      goodreads_url = rawInput;
    }
    try {
      const resp = await fetch(rawInput, {
        headers: { "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)" },
        cache: "no-store",
      });
      if (resp.ok) {
        const html = await resp.text();
        const ogTitle =
          matchMeta(html, "property", "og:title") ||
          html.match(/<title[^>]*>([^<]+)<\/title>/i)?.[1] ||
          "";
        title = cleanTitle(ogTitle);
        if (title.includes(" by ")) {
          const idx = title.lastIndexOf(" by ");
          author = title.slice(idx + 4).trim();
          title = title.slice(0, idx).trim();
        }
        const ogImg = matchMeta(html, "property", "og:image");
        if (ogImg && !ogImg.includes("goodreads_wide")) {
          cover_url = ogImg;
        }
        synopsis = (
          matchMeta(html, "property", "og:description") ||
          matchMeta(html, "name", "description")
        )
          .replace(/<[^>]+>/g, " ")
          .replace(/\s+/g, " ")
          .trim();
        published_year = html.match(/"datePublished"\s*:\s*"(\d{4})/i)?.[1] || "";
      }
    } catch {
      // Fallback to slug or public APIs
    }
    if (!title && rawInput.includes("/book/show/")) {
      const last = rawInput.split("/").pop() || "";
      title = last
        .replace(/^\d+[.-]/, "")
        .replace(/[-_]+/g, " ")
        .replace(/\?.*$/, "")
        .trim();
    }
  } else {
    title = rawInput;
  }

  // Enrich metadata from Open Library
  const q = [title, author].filter(Boolean).join(" ");
  if (q) {
    try {
      const ol = await fetch(
        `https://openlibrary.org/search.json?q=${encodeURIComponent(q)}&limit=1&fields=title,author_name,first_publish_year,cover_i,subject`,
        { cache: "no-store" }
      );
      if (ol.ok) {
        const json = await ol.json();
        const doc = json?.docs?.[0];
        if (doc) {
          if (!title && doc.title) title = doc.title;
          if (!author && doc.author_name?.[0]) author = doc.author_name[0];
          if (!published_year && doc.first_publish_year) {
            published_year = String(doc.first_publish_year);
          }
          if (Array.isArray(doc.subject)) {
            genres = doc.subject
              .filter((s: string) => s.length <= 22 && !s.includes(":") && !s.includes("--"))
              .slice(0, 2);
          }
          if (!cover_url && doc.cover_i) {
            cover_url = `https://covers.openlibrary.org/b/id/${doc.cover_i}-L.jpg`;
          }
        }
      }
    } catch {
      // Ignore enrichment error
    }
  }

  // Always prefer verified Apple Books / Google Books / Wikipedia cover if still missing
  if (!cover_url && title) {
    cover_url = await resolveCoverFallback(title, author);
  }

  if (!title) {
    return NextResponse.json({ error: "Could not resolve that book link." }, { status: 422 });
  }

  return NextResponse.json({
    book: {
      id: `book-${Date.now()}`,
      title,
      author: author || "Unknown Author",
      published_year,
      genres: genres.length ? genres : ["Fiction"],
      synopsis:
        synopsis || "Added to WoodOS library. View on Goodreads for community reviews.",
      cover_url,
      goodreads_url:
        goodreads_url ||
        `https://www.goodreads.com/search?q=${encodeURIComponent(`${title} ${author}`.trim())}`,
    },
  });
}
