import { NextRequest, NextResponse } from "next/server";

function decodeEntities(str: string): string {
  return str
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#x27;/g, "'")
    .replace(/&#(\d+);/g, (_, num) => String.fromCharCode(Number(num)))
    .trim();
}

function humanizeUrlPath(u: URL): string {
  const segs = u.pathname
    .split("/")
    .map((s) => s.trim())
    .filter((s) => s && s.length > 1 && !/^(p|dp|products?|item|article|blog|s|gp)$/i.test(s));
  const best = segs[0] || u.hostname.replace(/^www\./, "");
  return decodeURIComponent(best)
    .replace(/[-_]+/g, " ")
    .replace(/\.[a-z0-9]+$/i, "")
    .replace(/\b\w/g, (m) => m.toUpperCase())
    .slice(0, 90);
}

function extractMeta(html: string, names: string[]): string {
  for (const name of names) {
    const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const r1 = new RegExp(
      `<meta[^>]+(?:property|name)=["']${escaped}["'][^>]+content=["']([^"']+)["']`,
      "i"
    );
    const m1 = html.match(r1);
    if (m1?.[1]) return decodeEntities(m1[1]);

    const r2 = new RegExp(
      `<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']${escaped}["']`,
      "i"
    );
    const m2 = html.match(r2);
    if (m2?.[1]) return decodeEntities(m2[1]);
  }
  return "";
}

function resolveMaybeRelative(raw: string, base: URL): string {
  if (!raw) return "";
  try {
    return new URL(raw, base).toString();
  } catch {
    return "";
  }
}

function isBlockedHost(hostname: string): boolean {
  const h = hostname.toLowerCase();
  if (
    h === "localhost" ||
    h === "127.0.0.1" ||
    h === "0.0.0.0" ||
    h === "::1" ||
    h.endsWith(".local") ||
    h.endsWith(".internal") ||
    /^10\./.test(h) ||
    /^192\.168\./.test(h) ||
    /^172\.(1[6-9]|2\d|3[0-1])\./.test(h) ||
    /^169\.254\./.test(h)
  ) {
    return true;
  }
  return false;
}

export async function GET(request: NextRequest) {
  const rawUrl = request.nextUrl.searchParams.get("url")?.trim() || "";
  if (!rawUrl) {
    return NextResponse.json({ error: "Missing url" }, { status: 400 });
  }

  let parsed: URL;
  try {
    parsed = new URL(rawUrl.startsWith("http") ? rawUrl : `https://${rawUrl}`);
  } catch {
    return NextResponse.json({ error: "Invalid URL" }, { status: 400 });
  }

  if (!["http:", "https:"].includes(parsed.protocol) || isBlockedHost(parsed.hostname)) {
    return NextResponse.json({ error: "Unsupported URL" }, { status: 400 });
  }

  const cleanDomain = parsed.hostname.replace(/^www\./, "");
  const fallbackFavicon = `https://www.google.com/s2/favicons?domain=${encodeURIComponent(
    cleanDomain
  )}&sz=128`;
  const fallbackTitle = humanizeUrlPath(parsed);

  let title = fallbackTitle;
  let description = "";
  let image = "";
  let siteName = cleanDomain;
  let favicon = fallbackFavicon;

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);
    const res = await fetch(parsed.toString(), {
      redirect: "follow",
      signal: controller.signal,
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
        Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "en-US,en;q=0.9",
      },
    });
    clearTimeout(timeout);

    if (res.ok) {
      // Read up to 160 KB of head/body HTML so large pages stay fast
      const reader = res.body?.getReader();
      let html = "";
      if (reader) {
        const decoder = new TextDecoder();
        while (html.length < 160_000) {
          const { value, done } = await reader.read();
          if (done) break;
          html += decoder.decode(value, { stream: true });
          if (html.includes("</head>") && html.length > 40_000) break;
        }
        try {
          await reader.cancel();
        } catch {
          // ignore
        }
      } else {
        html = (await res.text()).slice(0, 160_000);
      }

      const ogTitle = extractMeta(html, ["og:title", "twitter:title"]);
      const tagTitleMatch = html.match(/<title[^>]*>([^<]+)<\/title>/i);
      const rawTitle = ogTitle || (tagTitleMatch?.[1] ? decodeEntities(tagTitleMatch[1]) : "");
      if (rawTitle && !/^(access denied|just a moment|attention required|robot|403|404)/i.test(rawTitle)) {
        title = rawTitle.slice(0, 140);
      }

      const ogDesc = extractMeta(html, [
        "og:description",
        "twitter:description",
        "description",
      ]);
      if (ogDesc) description = ogDesc.slice(0, 240);

      const ogImg = extractMeta(html, ["og:image", "og:image:secure_url", "twitter:image", "twitter:image:src"]);
      if (ogImg) image = resolveMaybeRelative(ogImg, parsed);

      const ogSite = extractMeta(html, ["og:site_name", "application-name"]);
      if (ogSite) siteName = ogSite.slice(0, 60);

      const iconMatch = html.match(
        /<link[^>]+rel=["'](?:apple-touch-icon|shortcut icon|icon)["'][^>]+href=["']([^"']+)["']/i
      );
      if (iconMatch?.[1]) {
        const resolvedIcon = resolveMaybeRelative(decodeEntities(iconMatch[1]), parsed);
        if (resolvedIcon) favicon = resolvedIcon;
      }
    }
  } catch {
    // Gracefully return humanized fallback + Google high-res favicon
  }

  return NextResponse.json({
    url: parsed.toString(),
    title,
    description,
    image,
    favicon,
    siteName,
  });
}
