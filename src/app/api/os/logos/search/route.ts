import { NextRequest, NextResponse } from "next/server";
import { isWoodOSRequestAuthenticated } from "@/lib/woodos-auth";

export interface LogoSearchResult {
  id: string;
  label: string;
  url: string;
  source: string;
}

export async function GET(request: NextRequest) {
  if (!isWoodOSRequestAuthenticated(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const q = (request.nextUrl.searchParams.get("q") || "").trim();
  if (!q) {
    return NextResponse.json({ results: [] });
  }

  const encoded = encodeURIComponent(q);
  const results: LogoSearchResult[] = [];
  const seen = new Set<string>();

  const pushUnique = (item: LogoSearchResult) => {
    const key = item.url.trim();
    if (!key || seen.has(key)) return;
    seen.add(key);
    results.push(item);
  };

  await Promise.allSettled([
    // 1. Apple App Store icons (crisp 256/512px brand icons, works for almost every consumer brand & bank)
    (async () => {
      const res = await fetch(
        `https://itunes.apple.com/search?entity=software&limit=8&term=${encoded}`,
        { headers: { "User-Agent": "WoodOS/2.0" }, signal: AbortSignal.timeout(5000) }
      );
      if (!res.ok) return;
      const data = await res.json();
      for (const app of data.results || []) {
        const art = (app.artworkUrl512 || app.artworkUrl100 || "").replace("100x100bb", "256x256bb");
        if (art) {
          pushUnique({
            id: `app-${app.trackId}`,
            label: app.trackName || q,
            url: art,
            source: "App Store",
          });
        }
      }
    })(),

    // 2. Clearbit company autocomplete + high-res favicon
    (async () => {
      const res = await fetch(
        `https://autocomplete.clearbit.com/v1/companies/suggest?query=${encoded}`,
        { headers: { "User-Agent": "WoodOS/2.0" }, signal: AbortSignal.timeout(5000) }
      );
      if (!res.ok) return;
      const list = await res.json();
      if (!Array.isArray(list)) return;
      for (const item of list.slice(0, 8)) {
        if (item.logo) {
          pushUnique({
            id: `cb-${item.domain || item.name}`,
            label: item.name || item.domain || q,
            url: item.logo,
            source: "Brand",
          });
        }
        if (item.domain) {
          pushUnique({
            id: `fav-${item.domain}`,
            label: `${item.name || item.domain} Icon`,
            url: `https://www.google.com/s2/favicons?domain=${encodeURIComponent(item.domain)}&sz=256`,
            source: "Web",
          });
        }
      }
    })(),

    // 3. Direct domain fallback if user typed a domain like "huel.com"
    (async () => {
      const cleanDomain = q
        .toLowerCase()
        .replace(/^https?:\/\//, "")
        .replace(/^www\./, "")
        .split("/")[0]
        .trim();
      const guessedDomain = cleanDomain.includes(".")
        ? cleanDomain
        : `${cleanDomain.replace(/[^a-z0-9]/g, "")}.com`;
      if (guessedDomain.length >= 4) {
        pushUnique({
          id: `direct-${guessedDomain}`,
          label: `${q} (${guessedDomain})`,
          url: `https://www.google.com/s2/favicons?domain=${encodeURIComponent(guessedDomain)}&sz=256`,
          source: "Domain",
        });
      }
    })(),
  ]);

  return NextResponse.json({ results: results.slice(0, 18) });
}
