"use client";

import React, { useMemo, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  CreditCard,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Upload,
} from "lucide-react";
import {
  WOODFI_CATEGORY_COLORS,
  isInstallmentCompleted,
} from "@/lib/woodos-finance";
import {
  EditDebtModal,
  EditInvestmentModal,
  EditTransactionModal,
} from "./WoodOSFinanceModals";

export type FinanceSubTab = "dashboard" | "transactions" | "debt" | "investments";

export interface WebFinanceCategory {
  name: string;
  amount: number;
  hexColor: string;
}

export interface WebFinanceDebt {
  id: string;
  name: string;
  type: string;
  balance: number;
  baseBalance?: number;
  startingBalance: number;
  totalAmount?: number;
  minimumPayment: number;
  interestRate?: number;
  monthlyInterest?: number;
  creditLimit?: number;
  totalInstallments?: number;
  installmentsPaid?: number;
  baseInstallmentsPaid?: number;
  cardImageUrl?: string | null;
  hideFromNetWorth?: boolean;
  monthsRemaining: number;
  baseMonthsRemaining?: number;
  isPaid?: boolean;
  lastSyncedAt?: string | null;
}

export interface WebFinanceInvestment {
  id: string;
  name: string;
  category: string;
  type?: string;
  symbol?: string;
  currentValue: number;
  baseCurrentValue?: number;
  monthlyContribution: number;
  monthlyPercentIncrease?: number;
  logoUrl?: string | null;
  hideFromNetWorth?: boolean;
  lastSyncedAt?: string | null;
}

export interface WebFinanceTx {
  id: string;
  description: string;
  type: string;
  amount: number;
  date: string;
  isRecurring: boolean;
  paymentMethod?: string;
  coveredByExpense?: boolean;
  logoUrl?: string | null;
  linkedDebtId?: string | null;
  deleted?: boolean;
}

export interface WebFinancePayload {
  netWorth: number;
  monthlyIncome: number;
  monthlyExpenses: number;
  monthlySurplus: number;
  projectedSurplusAccumulated?: number;
  projectedMonths?: number;
  targetMonth?: number;
  targetYear?: number;
  totalDebt: number;
  totalAssets: number;
  expenseCategories: WebFinanceCategory[];
  debts: WebFinanceDebt[];
  investments: WebFinanceInvestment[];
  recentTransactions: WebFinanceTx[];
  isLive?: boolean;
  lastUpdated?: string | null;
}

interface WoodOSFinancesViewProps {
  subTab: FinanceSubTab;
  onChangeSubTab: (t: FinanceSubTab) => void;
  finance: WebFinancePayload;
  projectedMonths: number;
  onChangeProjectedMonths: (m: number) => void;
  onMutate: (payload: Record<string, unknown>) => Promise<void>;
  onRefresh: () => Promise<void>;
  loading: boolean;
}

const TX_FILTER_CATEGORIES = [
  "all",
  "Housing",
  "Utilities",
  "Food & Dining",
  "Groceries",
  "Transportation",
  "Healthcare",
  "Shopping",
  "Entertainment",
  "Pets",
  "Debt",
  "Miscellaneous",
] as const;

const DEBT_GROUPS = ["Credit cards", "Loans", "Installments", "Miscellaneous"] as const;
const INV_GROUPS = [
  "Stocks",
  "ETFs",
  "Crypto",
  "Real estate",
  "Bonds",
  "Liquid",
  "Other",
] as const;

function fmtUSD(n: number, decimals = 0) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(n);
}

function ordinalDay(dateStr: string): string {
  const d = new Date(`${dateStr}T12:00:00`);
  if (Number.isNaN(d.getTime())) return dateStr;
  const day = d.getDate();
  const s = ["th", "st", "nd", "rd"];
  const v = day % 100;
  return `${day}${s[(v - 20) % 10] || s[v] || s[0]}`;
}

function TxLogo({
  name,
  logoUrl,
  isCard,
}: {
  name: string;
  logoUrl?: string | null;
  isCard?: boolean;
}) {
  if (logoUrl) {
    if (isCard || logoUrl.includes("/credit-cards/")) {
      return (
        <div className="w-14 h-9 rounded-md overflow-hidden shrink-0 bg-black/60 flex items-center justify-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={logoUrl} alt={name} className="w-full h-full object-cover" />
        </div>
      );
    }
    return (
      <div className="w-10 h-10 rounded-full overflow-hidden shrink-0 bg-black/60">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={logoUrl} alt={name} className="w-full h-full object-cover" />
      </div>
    );
  }
  return (
    <div className="w-10 h-10 rounded-full bg-white/[0.08] flex items-center justify-center shrink-0">
      <span className="text-white font-bold text-sm uppercase">
        {name?.[0] ?? "?"}
      </span>
    </div>
  );
}

export default function WoodOSFinancesView({
  subTab,
  onChangeSubTab,
  finance,
  projectedMonths,
  onChangeProjectedMonths,
  onMutate,
  onRefresh,
  loading,
}: WoodOSFinancesViewProps) {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [importMsg, setImportMsg] = useState("");
  const [txSearch, setTxSearch] = useState("");
  const [txCatFilter, setTxCatFilter] = useState<string | null>(null);
  const [showDeleted, setShowDeleted] = useState(false);

  // Modal targets (matches original WoodFinancial full modal editing!)
  const [editingTx, setEditingTx] = useState<Partial<WebFinanceTx> | null>(null);
  const [editingDebt, setEditingDebt] = useState<Partial<WebFinanceDebt> | null>(null);
  const [editingInv, setEditingInv] = useState<Partial<WebFinanceInvestment> | null>(null);

  // Selected projection month label
  const projectionDateLabel = useMemo(() => {
    const d = new Date();
    d.setDate(1);
    d.setMonth(d.getMonth() + projectedMonths);
    return d.toLocaleDateString("en-US", { month: "long", year: "numeric" });
  }, [projectedMonths]);

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportMsg("Importing WoodFinancial data...");
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      await onMutate({ action: "import", data: parsed, projectedMonths });
      setImportMsg(
        `Migrated ${parsed.transactions?.length || 0} transactions, ${
          parsed.debts?.length || 0
        } debts & ${parsed.investments?.length || 0} investments!`
      );
    } catch {
      setImportMsg("Could not read JSON export.");
    } finally {
      e.target.value = "";
    }
  };

  // Transactions split (Income / Expenses / Deleted)
  const activeTx = useMemo(
    () => finance.recentTransactions.filter((t) => !t.deleted),
    [finance.recentTransactions]
  );
  const deletedTx = useMemo(
    () => finance.recentTransactions.filter((t) => t.deleted),
    [finance.recentTransactions]
  );
  const incomeList = useMemo(
    () => activeTx.filter((t) => t.type.toLowerCase() === "income"),
    [activeTx]
  );
  const expenseList = useMemo(
    () => activeTx.filter((t) => t.type.toLowerCase() !== "income"),
    [activeTx]
  );
  const filteredExpenses = useMemo(() => {
    return expenseList.filter((t) => {
      const matchSearch =
        !txSearch ||
        t.description.toLowerCase().includes(txSearch.toLowerCase()) ||
        (t.paymentMethod || "").toLowerCase().includes(txSearch.toLowerCase());
      const matchCat = txCatFilter ? t.type === txCatFilter : true;
      return matchSearch && matchCat;
    });
  }, [expenseList, txSearch, txCatFilter]);

  const incomeTotal = useMemo(
    () => incomeList.reduce((s, t) => s + t.amount, 0),
    [incomeList]
  );
  const filteredExpenseTotal = useMemo(
    () => filteredExpenses.reduce((s, t) => s + (t.coveredByExpense ? 0 : t.amount), 0),
    [filteredExpenses]
  );

  // Debts active vs completed History (exact original logic)
  const historyDebts = useMemo(
    () =>
      finance.debts.filter((d) => {
        if (d.type === "Loans" && d.balance <= 0) return true;
        if (d.type === "Installments") {
          return isInstallmentCompleted({
            type: d.type,
            total_installments: d.totalInstallments,
            installments_paid: d.installmentsPaid,
            balance: d.balance,
          });
        }
        return false;
      }),
    [finance.debts]
  );
  const activeDebts = useMemo(
    () => finance.debts.filter((d) => !historyDebts.some((h) => h.id === d.id)),
    [finance.debts, historyDebts]
  );

  // Payoff timeline data sorted longest -> shortest (matching original DebtPayoffChart)
  const payoffTimeline = useMemo(() => {
    return finance.debts
      .filter(
        (d) =>
          (d.baseBalance ?? d.balance) > 0 &&
          (d.minimumPayment > 0 || (d.type === "Installments" && (d.totalInstallments || 0) > 0))
      )
      .slice()
      .sort((a, b) => b.monthsRemaining - a.monthsRemaining);
  }, [finance.debts]);
  const maxPayoffMonths = useMemo(
    () => Math.max(1, ...payoffTimeline.map((d) => d.monthsRemaining)),
    [payoffTimeline]
  );

  // Donut segments
  const categories = finance.expenseCategories;
  const totalCatSpend = useMemo(
    () => Math.max(1, categories.reduce((s, c) => s + c.amount, 0)),
    [categories]
  );
  const donutSegments = useMemo(() => {
    const radius = 58;
    const circumference = 2 * Math.PI * radius;
    return categories.reduce<{
      offset: number;
      segments: Array<WebFinanceCategory & { dash: number; gap: number; offset: number }>;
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

  // Investment grouping (matching original InvestmentsClient)
  const resolvedInvType = (i: WebFinanceInvestment) => {
    const raw = i.type || i.category || "Stocks";
    if ((INV_GROUPS as readonly string[]).includes(raw)) return raw;
    if (raw === "Cash") return "Liquid";
    if (raw === "Investments" || raw === "Retirement") return "Other";
    return raw;
  };
  const invSections = useMemo(() => {
    const extra = Array.from(new Set(finance.investments.map(resolvedInvType)));
    return Array.from(new Set([...INV_GROUPS, ...extra]));
  }, [finance.investments]);

  const surplusAccumulated =
    finance.projectedSurplusAccumulated ?? finance.monthlySurplus;
  const isHealthy = surplusAccumulated > 0;

  const renderTxCard = (tx: WebFinanceTx, isDeleted = false) => {
    const isIncome = tx.type.toLowerCase() === "income";
    const typeColor = WOODFI_CATEGORY_COLORS[tx.type] || "#A78BFA";
    return (
      <div
        key={tx.id}
        onClick={() => !isDeleted && setEditingTx(tx)}
        className={`flex flex-col gap-3 bg-[#141416] rounded-[20px] p-4 transition-colors ${
          isDeleted ? "opacity-60" : "cursor-pointer hover:bg-[#1B1B1F]"
        }`}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <TxLogo
              name={tx.description}
              logoUrl={tx.logoUrl}
              isCard={Boolean(tx.linkedDebtId)}
            />
            <div className="min-w-0">
              <p className="text-sm font-semibold text-white truncate">
                {tx.description}
              </p>
              <div className="flex items-center gap-1.5 mt-0.5">
                <span
                  className={`text-sm font-semibold tabular-nums ${
                    isIncome ? "text-[#34D399]" : "text-white/85"
                  } ${tx.coveredByExpense ? "line-through opacity-45" : ""}`}
                >
                  {isIncome ? "+" : "-"}
                  {fmtUSD(tx.amount, 2)}
                </span>
                <span className="text-[#6E6E73] text-xs">•</span>
                <span className="text-[#8E8E93] text-[11px] font-medium uppercase">
                  {ordinalDay(tx.date)}
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-col items-end gap-1.5 shrink-0">
            <span
              className="text-[9.5px] font-bold tracking-wider uppercase px-2 py-0.5 rounded-md"
              style={{
                backgroundColor: `${typeColor}1F`,
                color: typeColor,
              }}
            >
              {tx.type}
            </span>
            {isDeleted && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  void onMutate({
                    action: "restore_transaction",
                    id: tx.id,
                    projectedMonths,
                  });
                }}
                className="px-2.5 py-1 rounded-full bg-white/10 hover:bg-white/20 text-[10px] font-semibold text-white"
              >
                Put back
              </button>
            )}
          </div>
        </div>

        <div className="flex items-center gap-4 pt-1 text-[10.5px] font-medium text-[#8E8E93]">
          <span className="inline-flex items-center gap-1.5">
            <RefreshCw className="w-3 h-3" />
            {tx.isRecurring ? "MONTHLY" : "ONE-TIME"}
          </span>

          {!isIncome && (
            <span className="inline-flex items-center gap-1.5 truncate">
              {tx.coveredByExpense ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src="/logos/verizon-full-width.png"
                  alt="Covered by Verizon"
                  className="h-3 w-auto object-contain"
                />
              ) : (
                <>
                  <CreditCard className="w-3 h-3 shrink-0" />
                  <span className="uppercase tracking-wide truncate">
                    {tx.paymentMethod || "N/A"}
                  </span>
                </>
              )}
            </span>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* Header Row with Month Navigator */}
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
              {finance.isLive ? "Live in Supabase" : "Preview — Import Export"}
            </span>
          </div>
          <h1 className="text-3xl lg:text-4xl font-bold tracking-[-0.03em] text-white mt-1 capitalize">
            {subTab}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Month-by-month projection stepper (matching original DashboardHeader) */}
          <div className="inline-flex items-center bg-[#141416] rounded-full p-1 gap-1">
            <button
              type="button"
              disabled={projectedMonths <= 0}
              onClick={() => onChangeProjectedMonths(Math.max(0, projectedMonths - 1))}
              className="w-7 h-7 rounded-full hover:bg-white/10 flex items-center justify-center text-[#8E8E93] hover:text-white disabled:opacity-30"
              title="Previous month"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => onChangeProjectedMonths(0)}
              className="px-2.5 text-xs font-semibold text-white tabular-nums min-w-[106px] text-center"
              title="Reset to current month"
            >
              {projectionDateLabel}
            </button>
            <button
              type="button"
              disabled={projectedMonths >= 60}
              onClick={() => onChangeProjectedMonths(Math.min(60, projectedMonths + 1))}
              className="w-7 h-7 rounded-full hover:bg-white/10 flex items-center justify-center text-[#8E8E93] hover:text-white"
              title="Next projected month"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {/* Quick projection jumps */}
          <div className="hidden sm:inline-flex items-center bg-[#141416] rounded-full p-1 gap-0.5">
            {[
              { label: "Now", m: 0 },
              { label: "+3m", m: 3 },
              { label: "+6m", m: 6 },
              { label: "+1y", m: 12 },
            ].map((opt) => (
              <button
                key={opt.label}
                type="button"
                onClick={() => onChangeProjectedMonths(opt.m)}
                className={`px-2.5 h-7 rounded-full text-xs font-semibold transition-colors ${
                  projectedMonths === opt.m
                    ? "bg-[#2C2C30] text-white"
                    : "text-[#8E8E93] hover:text-white"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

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
            className="h-9 px-3.5 rounded-full bg-[#141416] hover:bg-[#1E1E22] text-xs font-semibold text-white inline-flex items-center gap-1.5"
          >
            <Upload className="w-3.5 h-3.5" />
            {finance.isLive ? "Re-import" : "Import JSON"}
          </button>

          <button
            type="button"
            onClick={() => void onRefresh()}
            className="w-9 h-9 rounded-full bg-[#141416] hover:bg-[#1E1E22] flex items-center justify-center text-[#8E8E93] hover:text-white"
            title="Refresh"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>
      </div>

      {/* Mobile Sub-nav Pills */}
      <div className="flex lg:hidden gap-1.5 bg-[#141416] p-1 rounded-full">
        {(["dashboard", "transactions", "debt", "investments"] as const).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => onChangeSubTab(t)}
            className={`flex-1 h-9 rounded-full text-xs font-semibold capitalize transition-colors ${
              subTab === t ? "bg-[#2C2C30] text-white" : "text-[#8E8E93]"
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      {importMsg && (
        <div className="rounded-2xl bg-[#141416] px-4 py-3 text-xs font-medium text-[#8EC65A]">
          {importMsg}
        </div>
      )}

      {/* ==================== 1. DASHBOARD ==================== */}
      {subTab === "dashboard" && (
        <div className="space-y-4">
          {/* Row 1: Net Worth + Projected Surplus (exact original layout) */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="bg-[#141416] rounded-[24px] p-6">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium text-[#8E8E93]">Net worth</span>
                <span
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold ${
                    finance.netWorth >= 0
                      ? "bg-[#34D399]/15 text-[#34D399]"
                      : "bg-[#FF6B6B]/15 text-[#FF6B6B]"
                  }`}
                >
                  {finance.netWorth >= 0 ? (
                    <ArrowUp className="w-3 h-3" />
                  ) : (
                    <ArrowDown className="w-3 h-3" />
                  )}
                  {finance.netWorth >= 0 ? "Positive" : "Negative"}
                </span>
              </div>
              <p className="mt-3 text-4xl lg:text-[42px] font-bold tracking-[-0.03em] tabular-nums">
                {fmtUSD(finance.netWorth)}
              </p>
              <p className="mt-1.5 text-xs text-[#8E8E93]">
                {projectedMonths > 0
                  ? `Projected for ${projectionDateLabel}`
                  : "Assets minus non-hidden debt"}
              </p>
            </div>

            <div className="bg-[#141416] rounded-[24px] p-6 flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-sm font-medium text-[#8E8E93]">
                  <Sparkles className="w-3.5 h-3.5 text-[#D4C9C6]" />
                  Projected surplus
                </span>
                <span
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold ${
                    isHealthy
                      ? "bg-[#34D399]/15 text-[#34D399]"
                      : "bg-[#FF6B6B]/15 text-[#FF6B6B]"
                  }`}
                >
                  {isHealthy ? (
                    <ArrowUp className="w-3 h-3" />
                  ) : (
                    <ArrowDown className="w-3 h-3" />
                  )}
                  {isHealthy ? "Healthy" : "Deficit"}
                </span>
              </div>
              <div className="mt-3 flex items-end justify-between gap-4">
                <div>
                  <p className="text-4xl lg:text-[42px] font-bold tracking-[-0.03em] tabular-nums">
                    {fmtUSD(surplusAccumulated)}
                  </p>
                  <p className="mt-1 text-xs text-[#8E8E93]">
                    Accumulated over {Math.max(1, projectedMonths)}{" "}
                    {Math.max(1, projectedMonths) === 1 ? "month" : "months"}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-[#8E8E93]">
                    Selected Month
                  </p>
                  <p
                    className={`text-sm font-semibold tabular-nums mt-0.5 ${
                      finance.monthlySurplus >= 0 ? "text-[#34D399]" : "text-[#FF6B6B]"
                    }`}
                  >
                    {finance.monthlySurplus >= 0 ? "+" : ""}
                    {fmtUSD(finance.monthlySurplus)}/mo
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Row 2: 4 KPI Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <button
              type="button"
              onClick={() => onChangeSubTab("transactions")}
              className="bg-[#141416] hover:bg-[#1B1B1F] rounded-[20px] p-5 text-left transition-colors"
            >
              <p className="text-xs font-medium text-[#8E8E93]">Total income</p>
              <p className="mt-2 text-2xl font-bold tabular-nums">
                {fmtUSD(finance.monthlyIncome)}
              </p>
            </button>
            <button
              type="button"
              onClick={() => onChangeSubTab("transactions")}
              className="bg-[#141416] hover:bg-[#1B1B1F] rounded-[20px] p-5 text-left transition-colors"
            >
              <p className="text-xs font-medium text-[#8E8E93]">Total expenses</p>
              <p className="mt-2 text-2xl font-bold tabular-nums text-[#FF6B6B]">
                {fmtUSD(finance.monthlyExpenses)}
              </p>
            </button>
            <button
              type="button"
              onClick={() => onChangeSubTab("debt")}
              className="bg-[#141416] hover:bg-[#1B1B1F] rounded-[20px] p-5 text-left transition-colors"
            >
              <p className="text-xs font-medium text-[#8E8E93]">Total debt</p>
              <p className="mt-2 text-2xl font-bold tabular-nums text-[#F0A663]">
                {fmtUSD(finance.totalDebt)}
              </p>
              <p className="text-[11px] text-[#6E6E73] mt-1">Focus area</p>
            </button>
            <button
              type="button"
              onClick={() => onChangeSubTab("investments")}
              className="bg-[#141416] hover:bg-[#1B1B1F] rounded-[20px] p-5 text-left transition-colors"
            >
              <p className="text-xs font-medium text-[#8E8E93]">Total assets</p>
              <p className="mt-2 text-2xl font-bold tabular-nums text-[#34D399]">
                {fmtUSD(finance.totalAssets)}
              </p>
              <p className="text-[11px] text-[#6E6E73] mt-1">Investments</p>
            </button>
          </div>

          {/* Row 3: Debt Payoff Timeline + Expense Categories Donut */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="bg-[#141416] rounded-[24px] p-6">
              <div className="flex items-center justify-between mb-5">
                <h2 className="text-base font-semibold text-white">
                  Debt payoff timeline
                </h2>
                <button
                  type="button"
                  onClick={() => onChangeSubTab("debt")}
                  className="text-xs font-medium text-[#8E8E93] hover:text-white"
                >
                  Manage →
                </button>
              </div>
              {payoffTimeline.length === 0 ? (
                <p className="text-sm text-[#8E8E93] py-12 text-center">
                  No active debts to calculate payoff.
                </p>
              ) : (
                <div className="space-y-5">
                  {payoffTimeline.map((d) => {
                    const widthPct = d.isPaid
                      ? 100
                      : Math.max(6, (d.monthsRemaining / maxPayoffMonths) * 100);
                    return (
                      <div
                        key={d.id}
                        onClick={() => setEditingDebt(d)}
                        className="cursor-pointer group"
                      >
                        <div className="flex items-center justify-between mb-2">
                          <div className="flex items-center gap-2.5 min-w-0">
                            {d.cardImageUrl && (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={d.cardImageUrl}
                                alt={d.name}
                                className="w-7 h-5 object-contain rounded shrink-0"
                              />
                            )}
                            <span
                              className={`text-sm font-medium truncate group-hover:text-white ${
                                d.isPaid ? "text-[#6E6E73]" : "text-white/90"
                              }`}
                            >
                              {d.name}
                            </span>
                          </div>
                          <span className="text-xs text-[#8E8E93] shrink-0 tabular-nums">
                            {d.isPaid ? (
                              <span className="px-2 py-0.5 rounded bg-[#34D399]/15 text-[#34D399] text-[10px] font-bold uppercase tracking-wider">
                                Paid
                              </span>
                            ) : (
                              `${d.monthsRemaining} months to payoff`
                            )}
                          </span>
                        </div>
                        <div className="h-3.5 rounded-full bg-white/[0.06] overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all duration-500 ${
                              d.isPaid ? "bg-[#34D399]/35" : "bg-white"
                            }`}
                            style={{ width: `${widthPct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="bg-[#141416] rounded-[24px] p-6">
              <h2 className="text-base font-semibold text-white mb-5">
                Expense categories
              </h2>
              <div className="flex flex-col sm:flex-row items-center gap-6">
                <div className="relative w-[160px] h-[160px] shrink-0">
                  <svg viewBox="0 0 144 144" className="w-full h-full -rotate-90">
                    <circle
                      cx="72"
                      cy="72"
                      r="58"
                      fill="none"
                      stroke="rgba(255,255,255,0.06)"
                      strokeWidth="14"
                    />
                    {donutSegments.map((seg) => (
                      <circle
                        key={seg.name}
                        cx="72"
                        cy="72"
                        r="58"
                        fill="none"
                        stroke={seg.hexColor}
                        strokeWidth="14"
                        strokeLinecap="round"
                        strokeDasharray={`${seg.dash} ${seg.gap}`}
                        strokeDashoffset={-seg.offset}
                      />
                    ))}
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-[#8E8E93]">
                      Spend
                    </span>
                    <span className="text-lg font-bold tabular-nums">
                      {fmtUSD(finance.monthlyExpenses)}
                    </span>
                  </div>
                </div>

                <div className="flex-1 w-full space-y-2.5">
                  {categories.map((c) => {
                    const pct = Math.round((c.amount / totalCatSpend) * 100);
                    return (
                      <button
                        key={c.name}
                        type="button"
                        onClick={() => {
                          setTxCatFilter(c.name);
                          onChangeSubTab("transactions");
                        }}
                        className="w-full flex items-center justify-between text-xs hover:bg-white/[0.04] px-2 py-1 rounded-lg transition-colors"
                      >
                        <span className="inline-flex items-center gap-2 text-white/85">
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: c.hexColor }}
                          />
                          {c.name}
                        </span>
                        <span className="tabular-nums font-semibold text-white">
                          {fmtUSD(c.amount)}{" "}
                          <span className="text-[#8E8E93] font-normal">({pct}%)</span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ==================== 2. TRANSACTIONS (INCOME + EXPENSES + DELETED) ==================== */}
      {subTab === "transactions" && (
        <div className="space-y-8">
          {/* Income Section */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <h2 className="text-lg font-semibold text-white">Income</h2>
                <button
                  type="button"
                  onClick={() => setEditingTx({ type: "income", isRecurring: true })}
                  className="h-7 px-3 rounded-full bg-white text-black text-xs font-semibold inline-flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" /> Add
                </button>
              </div>
              <span className="text-base font-semibold tabular-nums text-[#34D399]">
                {fmtUSD(incomeTotal, 2)}
              </span>
            </div>

            {incomeList.length === 0 ? (
              <div className="bg-[#141416] rounded-[20px] p-8 text-center text-sm text-[#8E8E93]">
                No income items yet.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                {incomeList.map((tx) => renderTxCard(tx))}
              </div>
            )}
          </section>

          {/* Expenses Section */}
          <section className="space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <h2 className="text-lg font-semibold text-white">Expenses</h2>
                <button
                  type="button"
                  onClick={() =>
                    setEditingTx({
                      type: txCatFilter || "Miscellaneous",
                      isRecurring: true,
                    })
                  }
                  className="h-7 px-3 rounded-full bg-white text-black text-xs font-semibold inline-flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" /> Add
                </button>
              </div>
              <span className="text-base font-semibold tabular-nums text-white">
                {fmtUSD(filteredExpenseTotal, 2)}
              </span>
            </div>

            {/* Search + Category Pills */}
            <div className="space-y-3">
              <div className="relative">
                <Search className="w-4 h-4 text-[#8E8E93] absolute left-4 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={txSearch}
                  onChange={(e) => setTxSearch(e.target.value)}
                  placeholder="Search transactions or cards..."
                  className="w-full h-10 pl-10 pr-4 rounded-full bg-[#141416] text-sm text-white placeholder:text-[#6E6E73] outline-none"
                />
              </div>

              <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                {TX_FILTER_CATEGORIES.map((cat) => {
                  const active =
                    (cat === "all" && txCatFilter === null) || txCatFilter === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setTxCatFilter(cat === "all" ? null : cat)}
                      className={`px-3.5 h-8 shrink-0 rounded-full text-[11px] font-semibold uppercase tracking-wide transition-colors ${
                        active
                          ? "bg-[#2C2C30] text-white"
                          : "bg-[#141416] text-[#8E8E93] hover:text-white"
                      }`}
                    >
                      {cat}
                    </button>
                  );
                })}
              </div>
            </div>

            {filteredExpenses.length === 0 ? (
              <div className="bg-[#141416] rounded-[20px] p-8 text-center text-sm text-[#8E8E93]">
                No expenses match that filter.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                {filteredExpenses.map((tx) => renderTxCard(tx))}
              </div>
            )}
          </section>

          {/* Deleted Items Collapsible Section (with Put back!) */}
          {deletedTx.length > 0 && (
            <section className="pt-4 border-t border-white/[0.06]">
              <button
                type="button"
                onClick={() => setShowDeleted((v) => !v)}
                className="inline-flex items-center gap-2 text-sm font-medium text-[#8E8E93] hover:text-white"
              >
                {showDeleted ? (
                  <ChevronUp className="w-4 h-4" />
                ) : (
                  <ChevronDown className="w-4 h-4" />
                )}
                Deleted Items ({deletedTx.length})
              </button>
              {showDeleted && (
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3 mt-4">
                  {deletedTx.map((tx) => renderTxCard(tx, true))}
                </div>
              )}
            </section>
          )}
        </div>
      )}

      {/* ==================== 3. DEBT (GROUPED CARDS + SEGMENTED INSTALLMENTS + HISTORY) ==================== */}
      {subTab === "debt" && (
        <div className="space-y-9">
          {DEBT_GROUPS.map((group) => {
            const groupDebts = activeDebts.filter(
              (d) => (d.type || "Miscellaneous") === group
            );
            return (
              <section key={group} className="space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-semibold text-white/90">{group}</h2>
                  <button
                    type="button"
                    onClick={() => setEditingDebt({ type: group })}
                    className="h-7 px-3.5 rounded-full bg-[#141416] hover:bg-[#1E1E22] text-xs font-semibold text-white"
                  >
                    Add
                  </button>
                </div>

                {groupDebts.length === 0 ? (
                  <div className="bg-[#141416] rounded-[20px] p-7 text-center space-y-2.5">
                    <p className="text-sm text-[#8E8E93]">
                      No {group.toLowerCase()} active.
                    </p>
                    <button
                      type="button"
                      onClick={() => setEditingDebt({ type: group })}
                      className="h-8 px-4 rounded-full bg-white/[0.08] hover:bg-white/[0.14] text-xs font-semibold text-white"
                    >
                      Add {group.toLowerCase()}
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
                    {groupDebts.map((debt) => {
                      const isLoan = debt.type === "Loans";
                      const isInstallment = debt.type === "Installments";
                      const totalAmt = debt.totalAmount || debt.startingBalance || debt.balance;
                      const limit = debt.creditLimit || 0;
                      const totalInst = debt.totalInstallments || 0;
                      const paidInst = debt.installmentsPaid || 0;
                      let pct = 0;
                      if (isInstallment && totalInst > 0) {
                        pct = Math.max(0, Math.min((totalInst - paidInst) / totalInst, 1));
                      } else if (isLoan && totalAmt > 0) {
                        pct = Math.max(0, Math.min(debt.balance / totalAmt, 1));
                      } else if (limit > 0) {
                        pct = Math.max(0, Math.min(debt.balance / limit, 1));
                      } else if (totalAmt > 0) {
                        pct = Math.max(0, Math.min(debt.balance / totalAmt, 1));
                      }

                      const payoffDate = new Date();
                      payoffDate.setMonth(payoffDate.getMonth() + debt.monthsRemaining);
                      const payoffDateStr = payoffDate.toLocaleDateString("en-US", {
                        month: "short",
                        year: "numeric",
                      });

                      const barGradient =
                        isLoan || isInstallment
                          ? "linear-gradient(to right, #CCFBF1, #2DD4BF)"
                          : "linear-gradient(to right, #F4DBD3, #FF5800)";

                      return (
                        <div
                          key={debt.id}
                          onClick={() => setEditingDebt(debt)}
                          className="relative bg-[#141416] hover:bg-[#1B1B1F] rounded-[22px] p-5 cursor-pointer transition-colors"
                        >
                          {debt.cardImageUrl && (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={debt.cardImageUrl}
                              alt={debt.name}
                              className="absolute top-4 right-4 max-w-[78px] max-h-[50px] rounded-md object-contain"
                            />
                          )}

                          <p className="text-base font-bold text-white pr-24 truncate">
                            {debt.name}
                          </p>

                          {!isInstallment ? (
                            <div className="mt-4">
                              <p className="text-xs text-[#8E8E93] mb-1">Current balance</p>
                              <div className="flex items-start gap-0.5 tabular-nums">
                                <span className="text-lg font-semibold text-white mt-0.5">
                                  $
                                </span>
                                <span className="text-4xl font-bold text-white leading-none">
                                  {Math.round(debt.balance).toLocaleString("en-US")}
                                </span>
                              </div>
                            </div>
                          ) : (
                            <div className="mt-4 flex items-end justify-between gap-2">
                              <div>
                                <p className="text-xs text-[#8E8E93] mb-1">
                                  {debt.balance < totalAmt
                                    ? "Remaining balance"
                                    : "Total amount"}
                                </p>
                                <div className="flex items-baseline gap-1 tabular-nums">
                                  <span className="text-lg font-semibold text-white">$</span>
                                  <span className="text-4xl font-bold text-white leading-none">
                                    {Math.round(debt.balance).toLocaleString("en-US")}
                                  </span>
                                  {debt.balance < totalAmt && (
                                    <span className="text-xs text-[#8E8E93]">
                                      of {fmtUSD(totalAmt)}
                                    </span>
                                  )}
                                </div>
                              </div>
                              <div className="text-right">
                                <p className="text-[10px] uppercase tracking-wider text-[#8E8E93]">
                                  Monthly
                                </p>
                                <p className="text-sm font-bold text-white tabular-nums">
                                  {fmtUSD(debt.minimumPayment, 2)}/mo
                                </p>
                              </div>
                            </div>
                          )}

                          {/* Progress bar */}
                          <div className="mt-5">
                            {!isInstallment ? (
                              <div className="h-2 w-full rounded-full bg-white/[0.08] overflow-hidden">
                                <div
                                  className="h-full rounded-full transition-all duration-500"
                                  style={{
                                    width: `${pct * 100}%`,
                                    background: barGradient,
                                  }}
                                />
                              </div>
                            ) : (
                              <div className="flex gap-1 h-2 w-full">
                                {Array.from({ length: Math.max(1, totalInst) }).map((_, i) => (
                                  <div
                                    key={i}
                                    className="flex-1 rounded-full bg-white/[0.08] overflow-hidden"
                                  >
                                    {i < paidInst && (
                                      <div
                                        className="h-full w-full rounded-full"
                                        style={{ background: barGradient }}
                                      />
                                    )}
                                  </div>
                                ))}
                              </div>
                            )}

                            {/* Footer */}
                            <div className="mt-2.5 text-xs">
                              {isInstallment ? (
                                <div className="flex items-center justify-between">
                                  <span className="text-[#8E8E93] tabular-nums">
                                    {fmtUSD(debt.minimumPayment, 2)}/mo • {paidInst} /{" "}
                                    {totalInst} paid
                                  </span>
                                  <span className="text-[#2DD4BF] font-semibold tabular-nums">
                                    {Math.max(0, totalInst - paidInst)} left
                                  </span>
                                </div>
                              ) : isLoan ? (
                                <div className="flex items-start justify-between">
                                  <span className="text-[#8E8E93] tabular-nums">
                                    {fmtUSD(debt.minimumPayment)} monthly
                                  </span>
                                  <div className="text-right">
                                    <p className="text-[#8E8E93] tabular-nums">
                                      {fmtUSD(totalAmt)} total loan
                                    </p>
                                    <p className="text-[#2DD4BF] font-medium">
                                      Est. payoff: {payoffDateStr}
                                    </p>
                                  </div>
                                </div>
                              ) : (
                                <div className="space-y-1">
                                  <div className="flex items-center justify-between">
                                    <span className="text-[#8E8E93] tabular-nums">
                                      {fmtUSD(debt.minimumPayment)} min payment
                                    </span>
                                    <span className="text-white/80 tabular-nums">
                                      Est. interest:{" "}
                                      <span className="text-[#FF6B6B] font-semibold">
                                        {fmtUSD(debt.monthlyInterest || 0, 2)}/mo
                                      </span>{" "}
                                      <span className="text-[#8E8E93]">
                                        ({debt.interestRate || 24.99}%)
                                      </span>
                                    </span>
                                  </div>
                                  {limit > 0 && (
                                    <div className="flex items-center justify-between text-[11px] text-[#6E6E73] tabular-nums">
                                      <span>{fmtUSD(limit)} limit</span>
                                      <span>
                                        {Math.round((debt.balance / limit) * 100)}% utilization
                                      </span>
                                    </div>
                                  )}
                                </div>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            );
          })}

          {/* Paid-Off History */}
          {historyDebts.length > 0 && (
            <section className="space-y-3 pt-4 border-t border-white/[0.06]">
              <h2 className="text-base font-semibold text-[#8E8E93]">History</h2>
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                {historyDebts.map((debt) => (
                  <div
                    key={debt.id}
                    onClick={() => setEditingDebt(debt)}
                    className="bg-[#141416] hover:bg-[#1B1B1F] rounded-[18px] p-4 flex items-center justify-between cursor-pointer"
                  >
                    <div>
                      <p className="text-sm font-bold text-white">{debt.name}</p>
                      <p className="text-xs text-[#8E8E93] mt-0.5">
                        {debt.type === "Installments"
                          ? `Paid off ${debt.totalInstallments} installments (${fmtUSD(
                              debt.totalAmount || debt.startingBalance
                            )})`
                          : `Paid off ${fmtUSD(debt.totalAmount || debt.startingBalance)}`}
                      </p>
                    </div>
                    <span className="px-2.5 py-1 rounded-md bg-[#2DD4BF]/15 text-[#2DD4BF] text-[10px] font-bold uppercase tracking-wider">
                      Completed
                    </span>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      {/* ==================== 4. INVESTMENTS (GROUPED BY ASSET CLASS + LOGOS) ==================== */}
      {subTab === "investments" && (
        <div className="space-y-9">
          {invSections.map((section) => {
            const list = finance.investments.filter(
              (i) => resolvedInvType(i) === section
            );
            if (list.length === 0) return null;
            return (
              <section key={section} className="space-y-4">
                <div className="flex items-center justify-between pb-2 border-b border-white/[0.08]">
                  <h2 className="text-lg font-bold text-white">{section}</h2>
                  <button
                    type="button"
                    onClick={() => setEditingInv({ type: section })}
                    className="h-7 px-3.5 rounded-full bg-[#141416] hover:bg-[#1E1E22] text-xs font-semibold text-white"
                  >
                    Add
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
                  {list.map((inv) => {
                    const pct = inv.monthlyPercentIncrease || 0;
                    const contr = inv.monthlyContribution || 0;
                    const totalMonthlyGrowth = inv.currentValue * (pct / 100) + contr;
                    const pos = totalMonthlyGrowth >= 0;

                    return (
                      <div
                        key={inv.id}
                        onClick={() => setEditingInv(inv)}
                        className="relative bg-[#141416] hover:bg-[#1B1B1F] rounded-[22px] p-5 cursor-pointer transition-colors overflow-hidden"
                      >
                        {inv.logoUrl && (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={inv.logoUrl}
                            alt={inv.name}
                            className="absolute top-4 right-4 max-w-[52px] max-h-[52px] rounded-xl object-contain"
                          />
                        )}

                        <div className="pr-16">
                          <p className="text-base font-bold text-white truncate">
                            {inv.name}
                          </p>
                          {inv.symbol && (
                            <p className="text-xs font-mono text-[#8E8E93] mt-0.5">
                              {inv.symbol}
                            </p>
                          )}
                        </div>

                        <div className="mt-4">
                          <p className="text-xs text-[#8E8E93] mb-1">Current value</p>
                          <div className="flex items-start gap-0.5 tabular-nums">
                            <span className="text-lg font-semibold text-white mt-0.5">
                              $
                            </span>
                            <span className="text-4xl font-bold text-white leading-none">
                              {Math.round(inv.currentValue).toLocaleString("en-US")}
                            </span>
                          </div>
                        </div>

                        <div className="mt-5 flex items-end justify-between gap-2">
                          <div className="flex items-center gap-1.5">
                            <span className="text-xs text-[#8E8E93]">Asset class</span>
                            <span className="px-2 py-0.5 rounded-full bg-white/[0.08] text-[10px] font-semibold text-white/85">
                              {resolvedInvType(inv)}
                            </span>
                          </div>

                          <div className="text-right tabular-nums">
                            <p
                              className={`text-sm font-semibold ${
                                pos ? "text-[#34D399]" : "text-[#FF6B6B]"
                              }`}
                            >
                              {pos ? "+" : ""}
                              {fmtUSD(totalMonthlyGrowth)}/mo
                            </p>
                            <div className="text-[10px] text-[#6E6E73]">
                              {pct !== 0 && (
                                <span>
                                  {pct >= 0 ? "+" : ""}
                                  {pct}% growth{" "}
                                </span>
                              )}
                              {contr !== 0 && <span>+{fmtUSD(contr)} contr.</span>}
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            );
          })}

          <div className="pt-2">
            <button
              type="button"
              onClick={() => setEditingInv({ type: "Stocks" })}
              className="h-10 px-5 rounded-full bg-white text-black text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" /> Add Investment / Asset
            </button>
          </div>
        </div>
      )}

      {/* ==================== MODALS ==================== */}
      {editingTx && (
        <EditTransactionModal
          tx={editingTx}
          onClose={() => setEditingTx(null)}
          onSave={(payload) => onMutate({ ...payload, projectedMonths })}
          onDelete={(id) =>
            onMutate({ action: "delete_transaction", id, projectedMonths })
          }
        />
      )}

      {editingDebt && (
        <EditDebtModal
          debt={editingDebt}
          onClose={() => setEditingDebt(null)}
          onSave={(payload) => onMutate({ ...payload, projectedMonths })}
          onDelete={(id) => onMutate({ action: "delete_debt", id, projectedMonths })}
        />
      )}

      {editingInv && (
        <EditInvestmentModal
          inv={editingInv}
          onClose={() => setEditingInv(null)}
          onSave={(payload) => onMutate({ ...payload, projectedMonths })}
          onDelete={(id) =>
            onMutate({ action: "delete_investment", id, projectedMonths })
          }
        />
      )}
    </div>
  );
}
