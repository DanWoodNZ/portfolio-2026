import crypto from "crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

export type NoteShareAccess = "off" | "view" | "edit";

export interface NoteContributor {
  id: string;
  name: string;
  color: string;
  role: "owner" | "editor" | "viewer";
  lastActiveAt: string;
}

export interface NoteShareConfig {
  noteId: string;
  token: string;
  access: NoteShareAccess;
  contributors: NoteContributor[];
  updatedAt: string;
}

export type NoteSharesMap = Record<string, NoteShareConfig>;

const SHARES_ROW_ID = "os_note_shares";

export const COLLABORATOR_PALETTE = [
  "#5AD6C9", // WoodOS Teal
  "#B594F5", // WoodOS Purple
  "#F0A663", // WoodOS Amber
  "#F294C2", // WoodOS Pink
  "#8EC65A", // WoodOS Sage
  "#7AA7F7", // WoodOS Blue
];

export function pickCollaboratorColor(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return COLLABORATOR_PALETTE[hash % COLLABORATOR_PALETTE.length];
}

export function generateShareToken(): string {
  return crypto
    .randomBytes(9)
    .toString("base64url")
    .replace(/[^a-zA-Z0-9]/g, "")
    .slice(0, 12);
}

export function buildPublicNoteShareUrl(token: string): string {
  return `https://os.danrwood.com/note/${token}`;
}

export function getWoodOSAdminSupabase(): SupabaseClient | null {
  const url = (
    process.env.WOODOS_SUPABASE_URL ||
    process.env.NEXT_PUBLIC_SUPABASE_URL ||
    ""
  ).trim();
  const key = (
    process.env.WOODOS_SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    ""
  ).trim();
  if (!url || !key || url.includes("placeholder")) return null;
  return createClient(url, key, { auth: { persistSession: false } });
}

export async function loadNoteSharesMap(
  sb: SupabaseClient
): Promise<NoteSharesMap> {
  const { data, error } = await sb
    .from("os_finance_snapshots")
    .select("payload")
    .eq("id", SHARES_ROW_ID)
    .maybeSingle();

  if (error || !data?.payload || typeof data.payload !== "object") {
    return {};
  }
  const raw = data.payload as { shares?: NoteSharesMap };
  return raw.shares && typeof raw.shares === "object" ? raw.shares : {};
}

export async function saveNoteSharesMap(
  sb: SupabaseClient,
  shares: NoteSharesMap
): Promise<void> {
  const { error } = await sb.from("os_finance_snapshots").upsert({
    id: SHARES_ROW_ID,
    net_worth: 0,
    monthly_income: 0,
    monthly_expenses: 0,
    monthly_surplus: 0,
    total_debt: 0,
    total_assets: 0,
    payload: { shares },
    updated_at: new Date().toISOString(),
  });
  if (error) {
    throw new Error(error.message);
  }
}

export function findShareByToken(
  shares: NoteSharesMap,
  token: string
): NoteShareConfig | null {
  const clean = token.trim();
  if (!clean) return null;
  for (const cfg of Object.values(shares)) {
    if (cfg && cfg.token === clean) {
      return cfg;
    }
  }
  return null;
}
