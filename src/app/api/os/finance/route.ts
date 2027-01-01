import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { isWoodOSRequestAuthenticated } from "@/lib/woodos-auth";
import {
  SAMPLE_WOODFI_STORE,
  WoodFiRawDebt,
  WoodFiRawInvestment,
  WoodFiRawStore,
  WoodFiRawTransaction,
  computeWoodFiDashboard,
  syncLinkedDebtTransactions,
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
  store: WoodFiRawStore,
  projectedMonths = 0
) {
  const baseComputed = computeWoodFiDashboard(store, 0);
  if (sb) {
    const { error } = await sb.from("os_finance_snapshots").upsert({
      id: "latest",
      net_worth: baseComputed.netWorth,
      monthly_income: baseComputed.monthlyIncome,
      monthly_expenses: baseComputed.monthlyExpenses,
      monthly_surplus: baseComputed.monthlySurplus,
      total_debt: baseComputed.totalDebt,
      total_assets: baseComputed.totalAssets,
      payload: store,
      updated_at: new Date().toISOString(),
    });
    if (error) throw new Error(error.message);
  }
  return projectedMonths > 0 ? computeWoodFiDashboard(store, projectedMonths) : baseComputed;
}

export async function GET(request: NextRequest) {
  if (!isWoodOSRequestAuthenticated(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const monthsParam = Number(request.nextUrl.searchParams.get("months") || "0");
  const projectedMonths = Number.isFinite(monthsParam) ? Math.max(0, Math.min(120, monthsParam)) : 0;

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
    const projectedMonths = Number.isFinite(Number(body?.projectedMonths))
      ? Math.max(0, Math.min(120, Number(body.projectedMonths)))
      : 0;

    if (action === "import" && body.data) {
      const incoming: WoodFiRawStore = {
        transactions: Array.isArray(body.data.transactions) ? body.data.transactions : [],
        debts: Array.isArray(body.data.debts) ? body.data.debts : [],
        investments: Array.isArray(body.data.investments) ? body.data.investments : [],
        snapshots: Array.isArray(body.data.snapshots) ? body.data.snapshots : [],
      };
      const dashboard = await persistRawStore(sb, incoming, projectedMonths);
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
      case "add_transaction": {
        const item = body.item || {};
        const newTx: WoodFiRawTransaction = {
          id: `tx-${Date.now()}`,
          description: String(item.description || "Transaction"),
          type: String(item.type || "Miscellaneous"),
          amount: Number(item.amount || 0),
          date: String(item.date || new Date().toISOString().slice(0, 10)),
          is_recurring: Boolean(item.is_recurring),
          payment_method: String(item.payment_method || "N/A"),
          covered_by_expense: Boolean(item.covered_by_expense),
          logo_url: item.logo_url ?? null,
          deleted: false,
          created_at: new Date().toISOString(),
        };
        next.transactions.unshift(newTx);
        break;
      }

      case "update_transaction": {
        const id = String(body.id || "");
        const u = body.updates || {};
        next.transactions = next.transactions.map((t) =>
          t.id === id
            ? {
                ...t,
                ...(u.description !== undefined ? { description: String(u.description) } : {}),
                ...(u.type !== undefined ? { type: String(u.type) } : {}),
                ...(u.amount !== undefined ? { amount: Number(u.amount) } : {}),
                ...(u.date !== undefined ? { date: String(u.date) } : {}),
                ...(u.is_recurring !== undefined ? { is_recurring: Boolean(u.is_recurring) } : {}),
                ...(u.payment_method !== undefined
                  ? { payment_method: String(u.payment_method) }
                  : {}),
                ...(u.covered_by_expense !== undefined
                  ? { covered_by_expense: Boolean(u.covered_by_expense) }
                  : {}),
                ...(u.logo_url !== undefined ? { logo_url: u.logo_url } : {}),
                ...(u.deleted !== undefined ? { deleted: Boolean(u.deleted) } : {}),
              }
            : t
        );
        break;
      }

      case "delete_transaction": {
        const id = String(body.id || "");
        if (body.permanent) {
          next.transactions = next.transactions.filter((t) => t.id !== id);
        } else {
          // Soft-delete matching original WoodFinancial so Deleted Items + "Put back" works
          next.transactions = next.transactions.map((t) =>
            t.id === id ? { ...t, deleted: true } : t
          );
        }
        break;
      }

      case "restore_transaction": {
        const id = String(body.id || "");
        next.transactions = next.transactions.map((t) =>
          t.id === id ? { ...t, deleted: false } : t
        );
        break;
      }

      case "add_debt": {
        const item = body.item || {};
        const debtType = String(item.type || "Credit cards");
        const totalAmount = Number(item.total_amount || item.starting_balance || item.balance || 0);
        const totalInstallments = Number(item.total_installments || 0);
        const installmentsPaid = Number(item.installments_paid || 0);
        let balance = Number(item.balance || 0);
        let minPay = Number(item.minimum_payment || 0);
        if (debtType === "Installments" && totalInstallments > 0) {
          minPay = Number((totalAmount / totalInstallments).toFixed(2));
          balance = Math.max(0, totalAmount - installmentsPaid * minPay);
        }
        const newDebt: WoodFiRawDebt = {
          id: `debt-${Date.now()}`,
          name: String(item.name || "Debt"),
          type: debtType,
          balance,
          starting_balance: Number(item.starting_balance || totalAmount || balance),
          minimum_payment: minPay,
          interest_rate: Number(item.interest_rate || 0),
          credit_limit: Number(item.credit_limit || 0),
          total_amount: totalAmount || undefined,
          total_installments: debtType === "Installments" ? totalInstallments : undefined,
          installments_paid: debtType === "Installments" ? installmentsPaid : undefined,
          card_image_url: item.card_image_url ?? null,
          hide_from_net_worth: Boolean(item.hide_from_net_worth),
          created_at: new Date().toISOString(),
        };
        next.debts.push(newDebt);
        syncLinkedDebtTransactions(next, newDebt);
        break;
      }

      case "update_debt": {
        const id = String(body.id || "");
        const u = body.updates || {};
        next.debts = next.debts.map((d) => {
          if (d.id !== id) return d;
          const merged: WoodFiRawDebt = {
            ...d,
            ...(u.name !== undefined ? { name: String(u.name) } : {}),
            ...(u.type !== undefined ? { type: String(u.type) } : {}),
            ...(u.balance !== undefined ? { balance: Number(u.balance) } : {}),
            ...(u.starting_balance !== undefined
              ? { starting_balance: Number(u.starting_balance) }
              : {}),
            ...(u.minimum_payment !== undefined
              ? { minimum_payment: Number(u.minimum_payment) }
              : {}),
            ...(u.interest_rate !== undefined ? { interest_rate: Number(u.interest_rate) } : {}),
            ...(u.credit_limit !== undefined ? { credit_limit: Number(u.credit_limit) } : {}),
            ...(u.total_amount !== undefined
              ? { total_amount: u.total_amount === null ? undefined : Number(u.total_amount) }
              : {}),
            ...(u.total_installments !== undefined
              ? {
                  total_installments:
                    u.total_installments === null ? undefined : Number(u.total_installments),
                }
              : {}),
            ...(u.installments_paid !== undefined
              ? {
                  installments_paid:
                    u.installments_paid === null ? undefined : Number(u.installments_paid),
                }
              : {}),
            ...(u.card_image_url !== undefined ? { card_image_url: u.card_image_url } : {}),
            ...(u.hide_from_net_worth !== undefined
              ? { hide_from_net_worth: Boolean(u.hide_from_net_worth) }
              : {}),
          };
          if (merged.type === "Installments" && merged.total_installments && merged.total_installments > 0) {
            const tot = Number(merged.total_amount || merged.starting_balance || merged.balance || 0);
            const mp = Number((tot / merged.total_installments).toFixed(2));
            merged.minimum_payment = mp;
            merged.balance = Math.max(0, tot - Number(merged.installments_paid || 0) * mp);
          }
          return merged;
        });
        const updatedDebt = next.debts.find((d) => d.id === id);
        if (updatedDebt) syncLinkedDebtTransactions(next, updatedDebt);
        break;
      }

      case "delete_debt": {
        const id = String(body.id || "");
        next.debts = next.debts.filter((d) => d.id !== id);
        next.transactions = next.transactions.filter(
          (t) => t.linked_debt_id !== id && t.linked_debt_id !== `${id}_interest`
        );
        break;
      }

      case "add_investment": {
        const item = body.item || {};
        const newInv: WoodFiRawInvestment = {
          id: `inv-${Date.now()}`,
          name: String(item.name || "Holding"),
          type: String(item.type || "Stocks"),
          symbol: item.symbol ? String(item.symbol) : undefined,
          current_value: Number(item.current_value || 0),
          monthly_contribution:
            item.monthly_contribution !== undefined && item.monthly_contribution !== null
              ? Number(item.monthly_contribution)
              : 0,
          monthly_percent_increase:
            item.monthly_percent_increase !== undefined && item.monthly_percent_increase !== null
              ? Number(item.monthly_percent_increase)
              : 0,
          logo_url: item.logo_url ?? null,
          hide_from_net_worth: Boolean(item.hide_from_net_worth),
          created_at: new Date().toISOString(),
        };
        next.investments.push(newInv);
        break;
      }

      case "update_investment": {
        const id = String(body.id || "");
        const u = body.updates || {};
        next.investments = next.investments.map((i) =>
          i.id === id
            ? {
                ...i,
                ...(u.name !== undefined ? { name: String(u.name) } : {}),
                ...(u.type !== undefined ? { type: String(u.type) } : {}),
                ...(u.symbol !== undefined ? { symbol: String(u.symbol) } : {}),
                ...(u.current_value !== undefined
                  ? { current_value: Number(u.current_value) }
                  : {}),
                ...(u.monthly_contribution !== undefined
                  ? {
                      monthly_contribution:
                        u.monthly_contribution === null ? 0 : Number(u.monthly_contribution),
                    }
                  : {}),
                ...(u.monthly_percent_increase !== undefined
                  ? {
                      monthly_percent_increase:
                        u.monthly_percent_increase === null
                          ? 0
                          : Number(u.monthly_percent_increase),
                    }
                  : {}),
                ...(u.logo_url !== undefined ? { logo_url: u.logo_url } : {}),
                ...(u.hide_from_net_worth !== undefined
                  ? { hide_from_net_worth: Boolean(u.hide_from_net_worth) }
                  : {}),
              }
            : i
        );
        break;
      }

      case "delete_investment": {
        const id = String(body.id || "");
        next.investments = next.investments.filter((i) => i.id !== id);
        break;
      }

      default:
        return NextResponse.json({ error: "Unsupported finance action" }, { status: 400 });
    }

    const dashboard = await persistRawStore(sb, next, projectedMonths);
    return NextResponse.json({ ...dashboard, isLive: true });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Finance update failed";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
