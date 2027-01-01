import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { isWoodOSRequestAuthenticated } from "@/lib/woodos-auth";
import {
  SAMPLE_WOODFI_STORE,
  WoodFiRawStore,
  computeWoodFiDashboard,
} from "@/lib/woodos-finance";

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

async function loadRawStore(sb: ReturnType<typeof getAdminSupabase>): Promise<{
  store: WoodFiRawStore;
  isLive: boolean;
}> {
  if (!sb) return { store: SAMPLE_WOODFI_STORE, isLive: false };
  const { data, error } = await sb
    .from("os_finance_snapshots")
    .select("payload")
    .eq("id", "latest")
    .maybeSingle();

  if (!error && data?.payload && Array.isArray(data.payload.transactions)) {
    return { store: data.payload as WoodFiRawStore, isLive: true };
  }
  return { store: SAMPLE_WOODFI_STORE, isLive: false };
}

async function persistRawStore(
  sb: ReturnType<typeof getAdminSupabase>,
  store: WoodFiRawStore
) {
  const computed = computeWoodFiDashboard(store, 0);
  if (sb) {
    const { error } = await sb.from("os_finance_snapshots").upsert({
      id: "latest",
      net_worth: computed.netWorth,
      monthly_income: computed.monthlyIncome,
      monthly_expenses: computed.monthlyExpenses,
      monthly_surplus: computed.monthlySurplus,
      total_debt: computed.totalDebt,
      total_assets: computed.totalAssets,
      payload: store,
      updated_at: new Date().toISOString(),
    });
    if (error) throw new Error(error.message);
  }
  return computed;
}

export async function GET(request: NextRequest) {
  if (!isWoodOSRequestAuthenticated(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const monthsParam = Number(request.nextUrl.searchParams.get("months") || "0");
  const projectedMonths = Number.isFinite(monthsParam) ? Math.max(0, Math.min(60, monthsParam)) : 0;

  const sb = getAdminSupabase();
  const { store, isLive } = await loadRawStore(sb);
  const dashboard = computeWoodFiDashboard(store, projectedMonths);

  return NextResponse.json({
    ...dashboard,
    isLive,
  });
}

export async function POST(request: NextRequest) {
  if (!isWoodOSRequestAuthenticated(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const sb = getAdminSupabase();
  if (!sb) {
    return NextResponse.json(
      { error: "SUPABASE_SERVICE_ROLE_KEY not configured on server." },
      { status: 500 }
    );
  }

  try {
    const body = await request.json();
    const { action } = body || {};

    if (action === "import" && body.data) {
      const incoming: WoodFiRawStore = {
        transactions: Array.isArray(body.data.transactions) ? body.data.transactions : [],
        debts: Array.isArray(body.data.debts) ? body.data.debts : [],
        investments: Array.isArray(body.data.investments) ? body.data.investments : [],
        snapshots: Array.isArray(body.data.snapshots) ? body.data.snapshots : [],
      };
      const dashboard = await persistRawStore(sb, incoming);
      return NextResponse.json({ ...dashboard, isLive: true, imported: true });
    }

    const { store } = await loadRawStore(sb);
    const next: WoodFiRawStore = {
      transactions: [...(store.transactions || [])],
      debts: [...(store.debts || [])],
      investments: [...(store.investments || [])],
      snapshots: [...(store.snapshots || [])],
    };

    switch (action) {
      case "add_transaction":
        next.transactions.unshift({
          id: `tx-${Date.now()}`,
          description: String(body.item?.description || "Transaction"),
          type: String(body.item?.type || "Miscellaneous"),
          amount: Number(body.item?.amount || 0),
          date: String(body.item?.date || new Date().toISOString().slice(0, 10)),
          is_recurring: Boolean(body.item?.is_recurring),
          created_at: new Date().toISOString(),
        });
        break;
      case "delete_transaction":
        next.transactions = next.transactions.filter((t) => t.id !== body.id);
        break;
      case "add_debt":
        next.debts.push({
          id: `debt-${Date.now()}`,
          name: String(body.item?.name || "Debt"),
          type: String(body.item?.type || "Loans"),
          balance: Number(body.item?.balance || 0),
          starting_balance: Number(body.item?.starting_balance || body.item?.balance || 0),
          minimum_payment: Number(body.item?.minimum_payment || 0),
          interest_rate: Number(body.item?.interest_rate || 0),
          created_at: new Date().toISOString(),
        });
        break;
      case "update_debt":
        next.debts = next.debts.map((d) =>
          d.id === body.id ? { ...d, ...body.updates } : d
        );
        break;
      case "delete_debt":
        next.debts = next.debts.filter((d) => d.id !== body.id);
        break;
      case "add_investment":
        next.investments.push({
          id: `inv-${Date.now()}`,
          name: String(body.item?.name || "Holding"),
          type: String(body.item?.type || "Stocks"),
          current_value: Number(body.item?.current_value || 0),
          monthly_contribution: Number(body.item?.monthly_contribution || 0),
          monthly_percent_increase: Number(body.item?.monthly_percent_increase || 0),
          created_at: new Date().toISOString(),
        });
        break;
      case "update_investment":
        next.investments = next.investments.map((i) =>
          i.id === body.id ? { ...i, ...body.updates } : i
        );
        break;
      case "delete_investment":
        next.investments = next.investments.filter((i) => i.id !== body.id);
        break;
      default:
        return NextResponse.json({ error: "Unsupported finance action" }, { status: 400 });
    }

    const dashboard = await persistRawStore(sb, next);
    return NextResponse.json({ ...dashboard, isLive: true });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Finance update failed";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
