import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { isWoodOSRequestAuthenticated } from "@/lib/woodos-auth";
import seedBooks from "@/data/woodos/seed-books.json";
import seedWeights from "@/data/woodos/seed-weights.json";

function getAdminSupabase() {
  const url = (process.env.WOODOS_SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || "").trim();
  const key = (
    process.env.WOODOS_SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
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
  let notes: any[] | null = null;
  let habits: any[] | null = null;
  let tasks: any[] | null = null;
  let books: any[] | null = null;
  let weights: any[] | null = null;
  let finance: any | null = null;

  if (sb) {
    try {
      const [nRes, hRes, tRes, bRes, wRes, fRes] = await Promise.all([
        sb.from("os_notes").select("*").order("updated_at", { ascending: false }),
        sb.from("os_habits").select("*").order("sort_order", { ascending: true }),
        sb.from("os_tasks").select("*").order("created_at", { ascending: false }),
        sb.from("os_books").select("*").order("created_at", { ascending: false }),
        sb.from("os_weight_entries").select("*").order("recorded_date", { ascending: false }),
        sb.from("os_finance_snapshots").select("*").eq("id", "latest").maybeSingle(),
      ]);

      if (!nRes.error && !bRes.error && !wRes.error) {
        supabaseSynced = true;
        if (nRes.data && nRes.data.length > 0) notes = nRes.data;
        if (hRes.data && hRes.data.length > 0) habits = hRes.data;
        if (tRes.data && tRes.data.length > 0) tasks = tRes.data;
        if (bRes.data && bRes.data.length > 0) books = bRes.data;
        if (wRes.data && wRes.data.length > 0) {
          weights = wRes.data.map((row: any) => ({
            id: row.id,
            date: row.recorded_date,
            weight_lbs: Number(row.weight_lbs),
            photo_url: row.photo_url ?? null,
          }));
        }
        if (fRes.data) finance = fRes.data.payload || null;
      }
    } catch {
      // Tables not yet created in Supabase -> serve bundled real CSV/Goodreads seed cleanly
    }
  }

  return NextResponse.json({
    supabaseSynced,
    books: books ?? seedBooks,
    weights: weights ?? seedWeights,
    notes,
    habits,
    tasks,
    finance,
  });
}

export async function POST(request: NextRequest) {
  if (!isWoodOSRequestAuthenticated(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const sb = getAdminSupabase();
  if (!sb) {
    return NextResponse.json({ synced: false, reason: "Supabase not configured" });
  }

  try {
    const body = await request.json();
    const { entity, action, item, id } = body || {};

    const tableMap: Record<string, string> = {
      note: "os_notes",
      habit: "os_habits",
      task: "os_tasks",
      book: "os_books",
      weight: "os_weight_entries",
      finance: "os_finance_snapshots",
    };

    const table = tableMap[entity];
    if (!table) {
      return NextResponse.json({ error: "Unknown entity" }, { status: 400 });
    }

    if (action === "delete" && id) {
      const { error } = await sb.from(table).delete().eq("id", id);
      return NextResponse.json({ synced: !error, error: error?.message });
    }

    if (action === "upsert" && item) {
      const payload =
        entity === "weight"
          ? {
              id: item.id,
              recorded_date: item.date,
              weight_lbs: item.weight_lbs,
              photo_url: item.photo_url ?? null,
            }
          : item;
      const { error } = await sb.from(table).upsert(payload);
      return NextResponse.json({ synced: !error, error: error?.message });
    }

    return NextResponse.json({ error: "Unsupported action" }, { status: 400 });
  } catch (err: any) {
    return NextResponse.json({ synced: false, error: err?.message || "Sync error" }, { status: 500 });
  }
}
