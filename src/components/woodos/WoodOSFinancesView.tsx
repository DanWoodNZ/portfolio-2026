"use client";

import React, { useMemo, useRef, useState } from "react";
import {
  ArrowDownRight,
  ArrowUpRight,
  Check,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Upload,
} from "lucide-react";
import { WOODFI_CATEGORY_COLORS } from "@/lib/woodos-finance";

export type FinanceSubTab = "dashboard" | "transactions" | "debt" | "investments";

export interface WebFinancePayload {
  isLive?: boolean;
  netWorth: number;
  monthlyIncome: number;
  monthlyExpenses: number;
  monthlySurplus: number;
  totalDebt: number;
  totalAssets: number;
  expenseCategories: { name: string; amount: number; hexColor: string }[];
  debts: {
    id: string;
    name: string;
    type: string;
    balance: number;
    startingBalance: number;
    minimumPayment: number;
    interestRate?: number;
    monthsRemaining: number;
  }[];
  investments: {
    id: string;
    name: string;
    category: string;
    currentValue: number;
    monthlyContribution: number;
  }[];
  recentTransactions: {
    id: string;
    description: string;
    type: string;
    amount: number;
    date: string;
    isRecurring: boolean;
  }[];
  lastUpdated?: string;
}

interface Props {
  subTab: FinanceSubTab;
  onChangeSubTab: (t: FinanceSubTab) => void;
  finance: WebFinancePayload;
  projectedMonths: number;
  onChangeProjectedMonths: (m: number) => void;
  onMutate: (payload: Record<string, unknown>) => Promise<void>;
  onRefresh: () => Promise<void>;
  loading: boolean;
}

function fmtMoney(n: number) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(n);
}

const TX_TYPES = [
  "income",
  "Housing",
  "Debt",
  "Groceries",
  "Food & Dining",
  "Shopping",
  "Utilities",
  "Transportation",
  "Entertainment",
  "Healthcare",
  "Pets",
  "Miscellaneous",
];

export default function WoodOSFinancesView({
  subTab,
  onChangeSubTab,
  finance,
  projectedMonths,
  onChangeProjectedMonths,
  onMutate,
  onRefresh,
  loading,
}: Props) {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [importMsg, setImportMsg] = useState("");
  const [txSearch, setTxSearch] = useState("");
  const [txFilter, setTxFilter] = useState<"all" | "income" | "expense" | "recurring">("all");

  // Add modals/inline forms
  const [showAddTx, setShowAddTx] = useState(false);
  const [txDesc, setTxDesc] = useState("");
  const [txType, setTxType] = useState("Groceries");
  const [txAmount, setTxAmount] = useState("");
  const [txDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [txRecurring, setTxRecurring] = useState(false);

  const [showAddDebt, setShowAddDebt] = useState(false);
  const [debtName, setDebtName] = useState("");
  const [debtType, setDebtType] = useState("Credit cards");
  const [debtBal, setDebtBal] = useState("");
  const [debtMin, setDebtMin] = useState("");
  const [debtApr, setDebtApr] = useState("");
  const [editingDebtId, setEditingDebtId] = useState<string | null>(null);
  const [editingDebtVal, setEditingDebtVal] = useState("");

  const [showAddInv, setShowAddInv] = useState(false);
  const [invName, setInvName] = useState("");
  const [invType, setInvType] = useState("Stocks");
  const [invVal, setInvVal] = useState("");
  const [invContrib, setInvContrib] = useState("");
  const [editingInvId, setEditingInvId] = useState<string | null>(null);
  const [editingInvVal, setEditingInvVal] = useState("");

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportMsg("Importing WoodFinancial data...");
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      await onMutate({ action: "import", data: parsed });
      setImportMsg(
        `Migrated ${parsed.transactions?.length || 0} transactions, ${parsed.debts?.length || 0} debts, and ${parsed.investments?.length || 0} investments to Supabase!`
      );
    } catch {
      setImportMsg("Could not read JSON export.");
    } finally {
      e.target.value = "";
    }
  };

  const filteredTx = useMemo(() => {
    return finance.recentTransactions.filter((t) => {
      if (txSearch && !t.description.toLowerCase().includes(txSearch.toLowerCase()) && !t.type.toLowerCase().includes(txSearch.toLowerCase())) {
        return false;
      }
      const isInc = t.type.toLowerCase() === "income";
      if (txFilter === "income" && !isInc) return false;
      if (txFilter === "expense" && isInc) return false;
      if (txFilter === "recurring" && !t.isRecurring) return false;
      return true;
    });
  }, [finance.recentTransactions, txSearch, txFilter]);

  const totalCatSpend = useMemo(
    () => Math.max(1, finance.expenseCategories.reduce((s, c) => s + c.amount, 0)),
    [finance.expenseCategories]
  );

  // Donut SVG arcs
  const categories = finance.expenseCategories;
  const donutSegments = useMemo(() => {
    const radius = 56;
    const circumference = 2 * Math.PI * radius;
    return categories.reduce<{
      offset: number;
      segments: Array<(typeof categories)[number] & { dash: number; gap: number; offset: number }>;
    }>(
      (acc, c) => {
        const frac = c.amount / totalCatSpend;
        const dash = Math.max(2, frac * circumference - 3);
        const seg = { ...c, dash, gap: circumference - dash, offset: acc.offset };
        return {
          offset: acc.offset + frac * circumference,
          segments: [...acc.segments, seg],
        };
      },
      { offset: 0, segments: [] }
    ).segments;
  }, [categories, totalCatSpend]);

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <span className="text-sm font-medium text-[#8E8E93]">WoodFinancial</span>
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                finance.isLive
                  ? "bg-[#8EC65A]/15 text-[#8EC65A]"
                  : "bg-[#F0A663]/15 text-[#F0A663]"
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  finance.isLive ? "bg-[#8EC65A]" : "bg-[#F0A663]"
                }`}
              />
              {finance.isLive ? "Live in Supabase" : "Sample Data"}
            </span>
          </div>
          <h1 className="text-3xl lg:text-4xl font-bold tracking-[-0.03em] mt-1 capitalize">
            {subTab === "dashboard" ? "Financial Overview" : subTab}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={fileRef}
            type="file"
            accept=".json,application/json"
            onChange={handleImportFile}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="h-9 px-3.5 rounded-full bg-[#141416] hover:bg-[#1E1E22] text-xs font-medium text-white inline-flex items-center gap-1.5 transition-colors"
          >
            <Upload className="w-3.5 h-3.5" /> Import JSON
          </button>
          <button
            type="button"
            onClick={() => void onRefresh()}
            disabled={loading}
            className="h-9 px-3.5 rounded-full bg-[#141416] hover:bg-[#1E1E22] text-xs font-medium text-white inline-flex items-center gap-1.5 transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} /> Sync
          </button>
        </div>
      </div>

      {/* Mobile/Compact Sub-Tab Switcher (also nice on desktop) */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex bg-[#141416] p-1 rounded-full gap-1">
          {(["dashboard", "transactions", "debt", "investments"] as FinanceSubTab[]).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => onChangeSubTab(t)}
              className={`px-4 h-8 rounded-full text-xs font-semibold capitalize transition-colors ${
                subTab === t ? "bg-[#2C2C30] text-white" : "text-[#8E8E93] hover:text-white"
              }`}
            >
              {t}
            </button>
          ))}
        </div>

        {subTab === "dashboard" && (
          <div className="inline-flex items-center gap-1.5 bg-[#141416] p-1 rounded-full">
            {[
              { m: 0, label: "Now" },
              { m: 3, label: "+3m" },
              { m: 6, label: "+6m" },
              { m: 12, label: "+1y" },
            ].map((p) => (
              <button
                key={p.m}
                type="button"
                onClick={() => onChangeProjectedMonths(p.m)}
                className={`px-3 h-7 rounded-full text-[11px] font-semibold transition-colors ${
                  projectedMonths === p.m
                    ? "bg-white text-black"
                    : "text-[#8E8E93] hover:text-white"
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {importMsg && (
        <div className="rounded-2xl bg-[#141416] px-4 py-3 text-xs font-medium text-[#8EC65A]">
          {importMsg}
        </div>
      )}

      {/* ==================== DASHBOARD ==================== */}
      {subTab === "dashboard" && (
        <div className="space-y-4">
          {/* Top 2 Hero Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="bg-[#141416] rounded-[22px] p-6">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium text-[#8E8E93]">
                  {projectedMonths > 0 ? `Projected net worth (+${projectedMonths}m)` : "Net worth"}
                </span>
                <span
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold ${
                    finance.netWorth >= 0
                      ? "bg-[#8EC65A]/15 text-[#8EC65A]"
                      : "bg-[#E56B6F]/15 text-[#E56B6F]"
                  }`}
                >
                  {finance.netWorth >= 0 ? (
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  ) : (
                    <ArrowDownRight className="w-3.5 h-3.5" />
                  )}
                  {finance.netWorth >= 0 ? "Positive" : "Negative"}
                </span>
              </div>
              <p className="mt-3 text-4xl lg:text-[44px] leading-none font-bold tracking-[-0.03em] tabular-nums">
                {fmtMoney(finance.netWorth)}
              </p>
            </div>

            <div className="bg-[#141416] rounded-[22px] p-6">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium text-[#8E8E93]">Monthly cashflow surplus</span>
                <span
                  className={`px-2.5 py-1 rounded-full text-xs font-semibold ${
                    finance.monthlySurplus >= 0
                      ? "bg-[#8EC65A]/15 text-[#8EC65A]"
                      : "bg-[#E56B6F]/15 text-[#E56B6F]"
                  }`}
                >
                  {finance.monthlySurplus >= 0 ? "Healthy" : "Deficit"}
                </span>
              </div>
              <p
                className={`mt-3 text-4xl lg:text-[44px] leading-none font-bold tracking-[-0.03em] tabular-nums ${
                  finance.monthlySurplus >= 0 ? "text-[#8EC65A]" : "text-[#E56B6F]"
                }`}
              >
                {finance.monthlySurplus >= 0 ? "+" : ""}
                {fmtMoney(finance.monthlySurplus)}
              </p>
            </div>
          </div>

          {/* 4-Across KPI Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              { label: "Total income", value: fmtMoney(finance.monthlyIncome), color: "text-white" },
              { label: "Total expenses", value: fmtMoney(finance.monthlyExpenses), color: "text-[#E56B6F]" },
              { label: "Total debt", value: fmtMoney(finance.totalDebt), color: "text-[#F0A663]" },
              { label: "Total assets", value: fmtMoney(finance.totalAssets), color: "text-[#8EC65A]" },
            ].map((kpi) => (
              <div key={kpi.label} className="bg-[#141416] rounded-[20px] p-5">
                <p className="text-xs font-medium text-[#8E8E93]">{kpi.label}</p>
                <p className={`mt-2 text-2xl font-bold tracking-[-0.02em] tabular-nums ${kpi.color}`}>
                  {kpi.value}
                </p>
              </div>
            ))}
          </div>

          {/* 2-Column Charts Row */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Debt Payoff Timeline */}
            <div className="bg-[#141416] rounded-[22px] p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold tracking-[-0.015em]">Debt payoff timeline</h2>
                <button
                  type="button"
                  onClick={() => onChangeSubTab("debt")}
                  className="text-xs text-[#8E8E93] hover:text-white"
                >
                  Manage →
                </button>
              </div>
              <div className="space-y-3.5">
                {finance.debts
                  .filter((d) => d.balance > 0)
                  .sort((a, b) => b.monthsRemaining - a.monthsRemaining)
                  .slice(0, 6)
                  .map((d) => {
                    const paidPct =
                      d.startingBalance > 0
                        ? Math.max(4, Math.min(100, (1 - d.balance / d.startingBalance) * 100))
                        : 10;
                    return (
                      <div key={d.id} className="space-y-1.5">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-medium text-white/90 truncate">{d.name}</span>
                          <span className="tabular-nums text-[#8E8E93] shrink-0 ml-2">
                            <strong className="text-white">{fmtMoney(d.balance)}</strong> ·{" "}
                            {d.monthsRemaining} mo
                          </span>
                        </div>
                        <div className="h-2 rounded-full bg-white/8 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-[#C86814] to-[#F0A663]"
                            style={{ width: `${paidPct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
              </div>
            </div>

            {/* Expense Categories Donut */}
            <div className="bg-[#141416] rounded-[22px] p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold tracking-[-0.015em]">Expense categories</h2>
                <button
                  type="button"
                  onClick={() => onChangeSubTab("transactions")}
                  className="text-xs text-[#8E8E93] hover:text-white"
                >
                  Transactions →
                </button>
              </div>
              <div className="flex flex-col sm:flex-row items-center gap-6">
                <div className="relative w-[144px] h-[144px] shrink-0">
                  <svg viewBox="0 0 144 144" className="w-full h-full -rotate-90">
                    {donutSegments.map((seg) => (
                      <circle
                        key={seg.name}
                        cx="72"
                        cy="72"
                        r="56"
                        fill="none"
                        stroke={seg.hexColor}
                        strokeWidth="16"
                        strokeLinecap="round"
                        strokeDasharray={`${seg.dash} ${seg.gap}`}
                        strokeDashoffset={-seg.offset}
                      />
                    ))}
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center">
                    <span className="text-[10px] font-semibold tracking-wider text-[#8E8E93]">
                      MONTHLY
                    </span>
                    <span className="text-lg font-bold tabular-nums">
                      {fmtMoney(finance.monthlyExpenses)}
                    </span>
                  </div>
                </div>

                <div className="flex-1 w-full space-y-2">
                  {finance.expenseCategories.slice(0, 7).map((cat) => (
                    <div key={cat.name} className="flex items-center justify-between text-xs">
                      <span className="inline-flex items-center gap-2 text-white/85 truncate">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: cat.hexColor }}
                        />
                        {cat.name}
                      </span>
                      <span className="tabular-nums font-semibold text-[#8E8E93]">
                        {fmtMoney(cat.amount)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ==================== TRANSACTIONS ==================== */}
      {subTab === "transactions" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[240px]">
              <div className="relative flex-1 max-w-xs">
                <Search className="w-4 h-4 text-[#8E8E93] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={txSearch}
                  onChange={(e) => setTxSearch(e.target.value)}
                  placeholder="Search transactions..."
                  className="w-full h-9 pl-9 pr-3 rounded-full bg-[#141416] text-xs text-white placeholder:text-[#6E6E73] outline-none"
                />
              </div>
              {(["all", "income", "expense", "recurring"] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setTxFilter(f)}
                  className={`h-9 px-3.5 rounded-full text-xs font-medium capitalize ${
                    txFilter === f ? "bg-[#2C2C30] text-white" : "bg-[#141416] text-[#8E8E93]"
                  }`}
                >
                  {f}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setShowAddTx((s) => !s)}
              className="h-9 px-4 rounded-full bg-white text-black text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" /> Add transaction
            </button>
          </div>

          {showAddTx && (
            <div className="bg-[#141416] rounded-[20px] p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
              <label className="block lg:col-span-2">
                <span className="text-xs text-[#8E8E93]">Description</span>
                <input
                  type="text"
                  value={txDesc}
                  onChange={(e) => setTxDesc(e.target.value)}
                  placeholder="e.g. Trader Joe's"
                  className="mt-1 w-full h-10 rounded-xl bg-black px-3 text-sm text-white outline-none"
                />
              </label>
              <label className="block">
                <span className="text-xs text-[#8E8E93]">Category</span>
                <select
                  value={txType}
                  onChange={(e) => setTxType(e.target.value)}
                  className="mt-1 w-full h-10 rounded-xl bg-black px-3 text-sm text-white outline-none"
                >
                  {TX_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="text-xs text-[#8E8E93]">Amount ($)</span>
                <input
                  type="number"
                  value={txAmount}
                  onChange={(e) => setTxAmount(e.target.value)}
                  placeholder="120"
                  className="mt-1 w-full h-10 rounded-xl bg-black px-3 text-sm text-white outline-none"
                />
              </label>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setTxRecurring((r) => !r)}
                  className={`h-10 px-3 rounded-xl text-xs font-medium ${
                    txRecurring ? "bg-[#2C2C30] text-white" : "bg-black text-[#8E8E93]"
                  }`}
                >
                  {txRecurring ? "Recurring ✓" : "One-time"}
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    if (!txDesc.trim() || !Number(txAmount)) return;
                    await onMutate({
                      action: "add_transaction",
                      item: {
                        description: txDesc.trim(),
                        type: txType,
                        amount: Number(txAmount),
                        date: txDate,
                        is_recurring: txRecurring,
                      },
                    });
                    setTxDesc("");
                    setTxAmount("");
                    setShowAddTx(false);
                  }}
                  className="h-10 px-4 rounded-xl bg-white text-black text-xs font-semibold"
                >
                  Save
                </button>
              </div>
            </div>
          )}

          <div className="bg-[#141416] rounded-[22px] overflow-hidden divide-y divide-white/5">
            {filteredTx.map((tx) => {
              const isIncome = tx.type.toLowerCase() === "income";
              const dot = isIncome ? "#8EC65A" : WOODFI_CATEGORY_COLORS[tx.type] || "#888474";
              return (
                <div
                  key={tx.id}
                  className="group px-5 py-3.5 flex items-center justify-between gap-4 hover:bg-white/[0.02] transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: dot }} />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold truncate">{tx.description}</p>
                      <p className="text-xs text-[#8E8E93]">
                        {tx.type} · {tx.isRecurring ? "Monthly recurring" : tx.date}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span
                      className={`text-sm font-semibold tabular-nums ${
                        isIncome ? "text-[#8EC65A]" : "text-white"
                      }`}
                    >
                      {isIncome ? "+" : "-"}
                      {fmtMoney(tx.amount)}
                    </span>
                    <button
                      type="button"
                      onClick={() => void onMutate({ action: "delete_transaction", id: tx.id })}
                      className="opacity-30 group-hover:opacity-100 text-[#8E8E93] hover:text-[#FF6B6B]"
                      aria-label="Delete transaction"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ==================== DEBT ==================== */}
      {subTab === "debt" && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <p className="text-sm text-[#8E8E93]">
              Total active debt:{" "}
              <strong className="text-[#F0A663] tabular-nums">{fmtMoney(finance.totalDebt)}</strong>
            </p>
            <button
              type="button"
              onClick={() => setShowAddDebt((s) => !s)}
              className="h-9 px-4 rounded-full bg-white text-black text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" /> Add debt
            </button>
          </div>

          {showAddDebt && (
            <div className="bg-[#141416] rounded-[20px] p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
              <label className="block">
                <span className="text-xs text-[#8E8E93]">Name</span>
                <input
                  value={debtName}
                  onChange={(e) => setDebtName(e.target.value)}
                  placeholder="Sapphire Reserve"
                  className="mt-1 w-full h-10 rounded-xl bg-black px-3 text-sm text-white outline-none"
                />
              </label>
              <label className="block">
                <span className="text-xs text-[#8E8E93]">Type</span>
                <select
                  value={debtType}
                  onChange={(e) => setDebtType(e.target.value)}
                  className="mt-1 w-full h-10 rounded-xl bg-black px-3 text-sm text-white outline-none"
                >
                  <option>Credit cards</option>
                  <option>Loans</option>
                  <option>Installments</option>
                </select>
              </label>
              <label className="block">
                <span className="text-xs text-[#8E8E93]">Balance ($)</span>
                <input
                  type="number"
                  value={debtBal}
                  onChange={(e) => setDebtBal(e.target.value)}
                  className="mt-1 w-full h-10 rounded-xl bg-black px-3 text-sm text-white outline-none"
                />
              </label>
              <label className="block">
                <span className="text-xs text-[#8E8E93]">Monthly Pay ($)</span>
                <input
                  type="number"
                  value={debtMin}
                  onChange={(e) => setDebtMin(e.target.value)}
                  className="mt-1 w-full h-10 rounded-xl bg-black px-3 text-sm text-white outline-none"
                />
              </label>
              <button
                type="button"
                onClick={async () => {
                  if (!debtName.trim()) return;
                  await onMutate({
                    action: "add_debt",
                    item: {
                      name: debtName.trim(),
                      type: debtType,
                      balance: Number(debtBal || 0),
                      minimum_payment: Number(debtMin || 0),
                      interest_rate: Number(debtApr || 0),
                    },
                  });
                  setDebtName("");
                  setDebtBal("");
                  setDebtMin("");
                  setDebtApr("");
                  setShowAddDebt(false);
                }}
                className="h-10 px-4 rounded-xl bg-white text-black text-xs font-semibold"
              >
                Save debt
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {finance.debts.map((d) => {
              const pct =
                d.startingBalance > 0
                  ? Math.max(4, Math.min(100, (1 - d.balance / d.startingBalance) * 100))
                  : 0;
              const isEditing = editingDebtId === d.id;
              return (
                <div key={d.id} className="bg-[#141416] rounded-[22px] p-5 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-base font-semibold">{d.name}</p>
                      <p className="text-xs text-[#8E8E93]">
                        {d.type} · {fmtMoney(d.minimumPayment)}/mo
                        {d.interestRate ? ` · ${d.interestRate}% APR` : ""}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      {isEditing ? (
                        <div className="flex items-center gap-1.5">
                          <input
                            type="number"
                            value={editingDebtVal}
                            onChange={(e) => setEditingDebtVal(e.target.value)}
                            className="w-24 h-8 rounded-lg bg-black px-2 text-xs font-semibold text-right tabular-nums outline-none"
                            autoFocus
                          />
                          <button
                            type="button"
                            onClick={async () => {
                              await onMutate({
                                action: "update_debt",
                                id: d.id,
                                updates: { balance: Number(editingDebtVal || 0) },
                              });
                              setEditingDebtId(null);
                            }}
                            className="w-7 h-7 rounded-full bg-white text-black flex items-center justify-center"
                          >
                            <Check className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingDebtId(d.id);
                            setEditingDebtVal(String(d.balance));
                          }}
                          className="text-right group inline-flex items-center gap-1.5"
                        >
                          <span className="text-lg font-bold tabular-nums">{fmtMoney(d.balance)}</span>
                          <Pencil className="w-3 h-3 text-[#8E8E93] opacity-50 group-hover:opacity-100" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => void onMutate({ action: "delete_debt", id: d.id })}
                        className="p-1 text-[#8E8E93] hover:text-[#FF6B6B]"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                  <div className="h-2 rounded-full bg-white/8 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#C86814] to-[#F0A663]"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <div className="flex justify-between text-[11px] text-[#8E8E93]">
                    <span>{Math.round(pct)}% paid down</span>
                    <span className="text-[#F0A663]">
                      {d.monthsRemaining > 0 ? `${d.monthsRemaining} months remaining` : "Paid off"}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ==================== INVESTMENTS ==================== */}
      {subTab === "investments" && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <p className="text-sm text-[#8E8E93]">
              Total assets:{" "}
              <strong className="text-[#8EC65A] tabular-nums">{fmtMoney(finance.totalAssets)}</strong>
            </p>
            <button
              type="button"
              onClick={() => setShowAddInv((s) => !s)}
              className="h-9 px-4 rounded-full bg-white text-black text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" /> Add holding
            </button>
          </div>

          {showAddInv && (
            <div className="bg-[#141416] rounded-[20px] p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
              <label className="block">
                <span className="text-xs text-[#8E8E93]">Account / Holding</span>
                <input
                  value={invName}
                  onChange={(e) => setInvName(e.target.value)}
                  placeholder="Vanguard 401k"
                  className="mt-1 w-full h-10 rounded-xl bg-black px-3 text-sm text-white outline-none"
                />
              </label>
              <label className="block">
                <span className="text-xs text-[#8E8E93]">Category</span>
                <select
                  value={invType}
                  onChange={(e) => setInvType(e.target.value)}
                  className="mt-1 w-full h-10 rounded-xl bg-black px-3 text-sm text-white outline-none"
                >
                  <option>Stocks</option>
                  <option>Liquid</option>
                  <option>Crypto</option>
                  <option>Other</option>
                </select>
              </label>
              <label className="block">
                <span className="text-xs text-[#8E8E93]">Current Value ($)</span>
                <input
                  type="number"
                  value={invVal}
                  onChange={(e) => setInvVal(e.target.value)}
                  className="mt-1 w-full h-10 rounded-xl bg-black px-3 text-sm text-white outline-none"
                />
              </label>
              <label className="block">
                <span className="text-xs text-[#8E8E93]">Monthly Contrib ($)</span>
                <input
                  type="number"
                  value={invContrib}
                  onChange={(e) => setInvContrib(e.target.value)}
                  className="mt-1 w-full h-10 rounded-xl bg-black px-3 text-sm text-white outline-none"
                />
              </label>
              <button
                type="button"
                onClick={async () => {
                  if (!invName.trim()) return;
                  await onMutate({
                    action: "add_investment",
                    item: {
                      name: invName.trim(),
                      type: invType,
                      current_value: Number(invVal || 0),
                      monthly_contribution: Number(invContrib || 0),
                    },
                  });
                  setInvName("");
                  setInvVal("");
                  setInvContrib("");
                  setShowAddInv(false);
                }}
                className="h-10 px-4 rounded-xl bg-white text-black text-xs font-semibold"
              >
                Save holding
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {finance.investments.map((inv) => {
              const isEditing = editingInvId === inv.id;
              return (
                <div key={inv.id} className="bg-[#141416] rounded-[22px] p-5 flex flex-col justify-between gap-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="text-[11px] font-semibold text-[#8E8E93] uppercase tracking-wider">
                        {inv.category}
                      </span>
                      <p className="text-base font-semibold mt-0.5">{inv.name}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void onMutate({ action: "delete_investment", id: inv.id })}
                      className="p-1 text-[#8E8E93] hover:text-[#FF6B6B]"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="flex items-end justify-between">
                    {isEditing ? (
                      <div className="flex items-center gap-1.5">
                        <input
                          type="number"
                          value={editingInvVal}
                          onChange={(e) => setEditingInvVal(e.target.value)}
                          className="w-28 h-9 rounded-lg bg-black px-2.5 text-sm font-semibold tabular-nums outline-none"
                          autoFocus
                        />
                        <button
                          type="button"
                          onClick={async () => {
                            await onMutate({
                              action: "update_investment",
                              id: inv.id,
                              updates: { current_value: Number(editingInvVal || 0) },
                            });
                            setEditingInvId(null);
                          }}
                          className="w-8 h-8 rounded-full bg-white text-black flex items-center justify-center"
                        >
                          <Check className="w-4 h-4" />
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingInvId(inv.id);
                          setEditingInvVal(String(inv.currentValue));
                        }}
                        className="group inline-flex items-center gap-1.5"
                      >
                        <span className="text-2xl font-bold tabular-nums text-[#8EC65A]">
                          {fmtMoney(inv.currentValue)}
                        </span>
                        <Pencil className="w-3.5 h-3.5 text-[#8E8E93] opacity-50 group-hover:opacity-100" />
                      </button>
                    )}

                    {inv.monthlyContribution > 0 && (
                      <span className="text-xs text-[#8E8E93] tabular-nums">
                        +{fmtMoney(inv.monthlyContribution)}/mo
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
