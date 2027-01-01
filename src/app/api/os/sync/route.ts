import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { isWoodOSRequestAuthenticated } from "@/lib/woodos-auth";
import { loadNoteSharesMap, saveNoteSharesMap } from "@/lib/woodos-note-shares";
import seedBooks from "@/data/woodos/seed-books.json";
import seedWeights from "@/data/woodos/seed-weights.json";

function getAdminSupabase() {
  const url = (process.env.WOODOS_SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || "").trim();
  const key = (
    process.env.WOODOS_SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    ""
  ).trim();
  if (!url || !key || url.includes("placeholder")) return null;
  return createClient(url, key, { auth: { persistSession: false } });
}

export async function GET(request: NextRequest) {
  if (!isWoodOSRequestAuthenticated(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const sb = getAdminSupabase();
  let supabaseSynced = false;
  let supabaseError: string | null = null;
  let notes: Record<string, unknown>[] | null = null;
  let habits: Record<string, unknown>[] | null = null;
  let tasks: Record<string, unknown>[] | null = null;
  let books: Record<string, unknown>[] | null = null;
  let weights: Record<string, unknown>[] | null = null;
  let sleepLogs: Record<string, unknown>[] | null = null;
  let stepLogs: Record<string, unknown>[] | null = null;
  let alarms: Record<string, unknown>[] | null = null;

  if (!sb) {
    supabaseError = "Missing SUPABASE_SERVICE_ROLE_KEY in server environment.";
  } else {
    try {
      const [nRes, hRes, tRes, bRes, wRes, slRes, stRes, alRes, noteShares] = await Promise.all([
        sb.from("os_notes").select("*").order("updated_at", { ascending: false }),
        sb.from("os_habits").select("*").order("sort_order", { ascending: true }),
        sb.from("os_tasks").select("*").order("created_at", { ascending: false }),
        sb.from("os_books").select("*").order("created_at", { ascending: false }),
        sb.from("os_weight_entries").select("*").order("recorded_date", { ascending: false }),
        sb.from("os_sleep_logs").select("*").order("recorded_date", { ascending: false }).limit(14),
        sb.from("os_step_logs").select("*").order("recorded_date", { ascending: false }).limit(14),
        sb.from("os_alarms").select("*").order("updated_at", { ascending: false }),
        loadNoteSharesMap(sb),
      ]);

      const firstErr = nRes.error || bRes.error || wRes.error;
      if (firstErr) {
        supabaseError = firstErr.message;
      } else {
        supabaseSynced = true;

        // Auto-seed real Goodreads books on first Supabase connection if empty,
        // and auto-backfill verified covers, real synopses, genres & years from seedBooks
        type SeedBookEntry = {
          id: string;
          title: string;
          author: string;
          published_year: string;
          publisher?: string;
          page_count?: string;
          genres: string[];
          synopsis: string;
          cover_url: string;
          goodreads_url: string;
          shelf: string;
        };
        const seedList = seedBooks as SeedBookEntry[];
        const toDbBookRow = (b: Record<string, unknown>) => ({
          id: b.id,
          title: b.title,
          author: b.author,
          published_year: b.published_year,
          genres: b.genres,
          synopsis: b.synopsis,
          cover_url: b.cover_url,
          goodreads_url: b.goodreads_url,
          shelf: b.shelf,
        });

        if (bRes.data && bRes.data.length === 0 && seedList.length > 0) {
          await sb.from("os_books").upsert(seedList.map((s) => toDbBookRow(s as unknown as Record<string, unknown>)));
          books = seedBooks;
        } else if (bRes.data && bRes.data.length > 0) {
          const seedById = new Map(seedList.map((s) => [s.id, s]));
          const seedByTitle = new Map(
            seedList.map((s) => [s.title.trim().toLowerCase(), s])
          );
          const toBackfill: Record<string, unknown>[] = [];
          const healed = bRes.data.map((row: Record<string, unknown>) => {
            const rowId = String(row.id || "");
            const rowTitle = String(row.title || "").trim().toLowerCase();
            const seed = seedById.get(rowId) || seedByTitle.get(rowTitle);
            if (!seed) return row;

            const currentCover = String(row.cover_url || "").trim();
            const currentSyn = String(row.synopsis || "").trim();
            const currentSynLower = currentSyn.toLowerCase();
            const currentGenres = Array.isArray(row.genres) ? (row.genres as string[]) : [];
            const currentYear = String(row.published_year || "").trim();

            let changed = false;
            const nextDbRow: Record<string, unknown> = { ...row };

            const isBrokenCover =
              !currentCover ||
              currentCover.includes("goodreads_wide") ||
              (currentCover.includes("covers.openlibrary.org/b/isbn/") &&
                seed.cover_url &&
                seed.cover_url !== currentCover);
            if (isBrokenCover && seed.cover_url) {
              nextDbRow.cover_url = seed.cover_url;
              changed = true;
            }

            if (
              seed.synopsis &&
              (!currentSyn ||
                currentSynLower.startsWith("from your goodreads") ||
                currentSynLower.startsWith("imported from your goodreads"))
            ) {
              nextDbRow.synopsis = seed.synopsis;
              changed = true;
            }

            const placeholderGenres =
              currentGenres.length === 0 ||
              currentGenres.every((g) => ["tbr", "finished", "read", "to-read"].includes(String(g).toLowerCase()));
            if (placeholderGenres && seed.genres.length > 0) {
              nextDbRow.genres = seed.genres;
              changed = true;
            }

            if (!currentYear && seed.published_year) {
              nextDbRow.published_year = seed.published_year;
              changed = true;
            }

            if (changed) {
              toBackfill.push(toDbBookRow(nextDbRow));
            }

            return {
              ...nextDbRow,
              publisher: seed.publisher || "",
              page_count: seed.page_count || "",
            };
          });
          if (toBackfill.length > 0) {
            await sb.from("os_books").upsert(toBackfill);
          }
          books = healed;
        }

        // Auto-seed real MyFitnessPal weight logs on first Supabase connection if empty
        if (wRes.data && wRes.data.length === 0 && Array.isArray(seedWeights) && seedWeights.length > 0) {
          const rows = (seedWeights as Array<{ id: string; date: string; weight_lbs: number; photo_url?: string | null }>).map((w) => ({
            id: w.id,
            recorded_date: w.date,
            weight_lbs: w.weight_lbs,
            photo_url: w.photo_url ?? null,
          }));
          await sb.from("os_weight_entries").upsert(rows);
          weights = seedWeights as unknown as Record<string, unknown>[];
        } else if (wRes.data && wRes.data.length > 0) {
          weights = wRes.data.map((row: Record<string, unknown>) => ({
            id: row.id,
            date: row.recorded_date,
            weight_lbs: Number(row.weight_lbs),
            photo_url: row.photo_url ?? null,
          }));
        }

        if (nRes.data && nRes.data.length > 0) {
          notes = nRes.data.map((row: Record<string, unknown>) => ({
            ...row,
            share: noteShares[String(row.id || "")] ?? null,
          }));
        }
        if (hRes.data && hRes.data.length > 0) habits = hRes.data;
        if (tRes.data && tRes.data.length > 0) tasks = tRes.data;
        if (slRes.data && slRes.data.length > 0) sleepLogs = slRes.data;
        if (stRes.data && stRes.data.length > 0) stepLogs = stRes.data;
        if (alRes.data && alRes.data.length > 0) alarms = alRes.data;
      }
    } catch (e: unknown) {
      supabaseError = e instanceof Error ? e.message : "Supabase connection error";
    }
  }

  return NextResponse.json({
    supabaseSynced,
    supabaseError,
    books: books ?? seedBooks,
    weights: weights ?? seedWeights,
    notes,
    habits,
    tasks,
    sleepLogs,
    stepLogs,
    alarms,
  });
}

export async function POST(request: NextRequest) {
  if (!isWoodOSRequestAuthenticated(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const sb = getAdminSupabase();
  if (!sb) {
    return NextResponse.json({ synced: false, error: "SUPABASE_SERVICE_ROLE_KEY not configured" });
  }

  try {
    const body = await request.json();
    const { entity, action, item, items, id } = body || {};

    const tableMap: Record<string, string> = {
      note: "os_notes",
      habit: "os_habits",
      task: "os_tasks",
      book: "os_books",
      weight: "os_weight_entries",
      sleep: "os_sleep_logs",
      steps: "os_step_logs",
      alarm: "os_alarms",
    };

    const table = tableMap[entity];
    if (!table) {
      return NextResponse.json({ error: "Unknown entity" }, { status: 400 });
    }

    if (action === "delete" && id) {
      const { error } = await sb.from(table).delete().eq("id", id);
      if (entity === "note" && !error) {
        const shares = await loadNoteSharesMap(sb);
        if (shares[String(id)]) {
          delete shares[String(id)];
          await saveNoteSharesMap(sb, shares).catch(() => {});
        }
      }
      return NextResponse.json({ synced: !error, error: error?.message });
    }

    if (action === "bulk_upsert" && Array.isArray(items)) {
      const mapped =
        entity === "weight"
          ? items.map((w: Record<string, unknown>) => ({
              id: w.id,
              recorded_date: w.date || w.recorded_date,
              weight_lbs: w.weight_lbs,
              photo_url: w.photo_url ?? null,
            }))
          : entity === "note"
            ? items.map((n: Record<string, unknown>) => ({
                id: n.id,
                title: n.title ?? "",
                body: n.body ?? "",
                category: n.category ?? "fun",
                updated_at: n.updated_at || new Date().toISOString(),
              }))
            : items;
      const { error } = await sb.from(table).upsert(mapped);
      return NextResponse.json({ synced: !error, count: mapped.length, error: error?.message });
    }

    if (action === "upsert" && item) {
      const payload =
        entity === "weight"
          ? {
              id: item.id,
              recorded_date: item.date || item.recorded_date,
              weight_lbs: item.weight_lbs,
              photo_url: item.photo_url ?? null,
            }
          : entity === "note"
            ? {
                id: item.id,
                title: item.title ?? "",
                body: item.body ?? "",
                category: item.category ?? "fun",
                updated_at: item.updated_at || new Date().toISOString(),
              }
            : item;
      const { error } = await sb.from(table).upsert(payload);
      return NextResponse.json({ synced: !error, error: error?.message });
    }

    return NextResponse.json({ error: "Unsupported action" }, { status: 400 });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Sync error";
    return NextResponse.json({ synced: false, error: msg }, { status: 500 });
  }
}
