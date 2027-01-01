"use client";

import React, { useMemo, useRef, useState } from "react";
import {
  Calendar,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  MoreHorizontal,
  Plus,
  RefreshCw,
  Search,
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
import { shouldInvertLogoInLightMode } from "./WoodOSLogoPickerModal";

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
  neverPaysOff?: boolean;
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
  "All",
  "Housing",
  "Debt",
  "Groceries",
  "Food & Dining",
  "Shopping",
  "Transportation",
  "Utilities",
  "Entertainment",
  "Healthcare",
  "Pets",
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

const SUBTAB_LABELS: Record<FinanceSubTab, string> = {
  dashboard: "Overview",
  transactions: "Activity",
  debt: "Debt",
  investments: "Assets",
};

function fmtUSD(n: number, decimals = 0) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(n);
}

function fmtCompact(n: number) {
  if (Math.abs(n) >= 1000) {
    return `$${(n / 1000).toFixed(n % 1000 === 0 ? 0 : 1)}k`;
  }
  return fmtUSD(n);
}

function ordinalDay(dateStr: string): string {
  const d = new Date(`${dateStr}T12:00:00`);
  if (Number.isNaN(d.getTime())) return "";
  const day = d.getDate();
  const s = ["th", "st", "nd", "rd"];
  const v = day % 100;
  return `${day}${s[(v - 20) % 10] || s[v] || s[0]}`;
}

function EntityAvatar({
  name,
  logoUrl,
  isCard,
}: {
  name: string;
  logoUrl?: string | null;
  isCard?: boolean;
}) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  if (logoUrl && logoUrl !== failedUrl) {
    const invertLight = shouldInvertLogoInLightMode(logoUrl);
    if (isCard || logoUrl.includes("/credit-cards/")) {
      return (
        <div className="w-11 h-7 rounded-md overflow-hidden shrink-0 bg-white/[0.06] flex items-center justify-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={logoUrl}
            alt={name}
            onError={() => setFailedUrl(logoUrl)}
            data-light-invert={invertLight ? "true" : undefined}
            className="w-full h-full object-cover"
          />
        </div>
      );
    }
    return (
      <div className="w-9 h-9 rounded-full overflow-hidden shrink-0 bg-white/[0.06] flex items-center justify-center">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={logoUrl}
          alt={name}
          onError={() => setFailedUrl(logoUrl)}
          data-light-invert={invertLight ? "true" : undefined}
          className={`w-full h-full ${invertLight ? "object-contain p-1.5" : "object-cover"}`}
        />
      </div>
    );
  }
  return (
    <div className="w-9 h-9 rounded-full bg-white/[0.06] flex items-center justify-center shrink-0">
      <span className="text-xs font-semibold text-white/70 uppercase">
        {name?.[0] ?? "•"}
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
  const [menuOpen, setMenuOpen] = useState(false);
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [calViewDate, setCalViewDate] = useState<Date>(() => {
    const d = new Date();
    d.setDate(1);
    return d;
  });
  const [selectedDayOfMonth, setSelectedDayOfMonth] = useState<number>(() => new Date().getDate());
  const [txSearch, setTxSearch] = useState("");
  const [txCatFilter, setTxCatFilter] = useState<string | null>(null);
  const [showDeleted, setShowDeleted] = useState(false);

  // Full edit/add modals
  const [editingTx, setEditingTx] = useState<Partial<WebFinanceTx> | null>(null);
  const [editingDebt, setEditingDebt] = useState<Partial<WebFinanceDebt> | null>(null);
  const [editingInv, setEditingInv] = useState<Partial<WebFinanceInvestment> | null>(null);

  const projectionDate = useMemo(() => {
    const d = new Date();
    d.setDate(1);
    d.setMonth(d.getMonth() + projectedMonths);
    const maxDay = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
    d.setDate(Math.min(selectedDayOfMonth, maxDay));
    return d;
  }, [projectedMonths, selectedDayOfMonth]);

  const projectionDateLabel = useMemo(() => {
    return projectionDate.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  }, [projectionDate]);

  const selectCalendarDate = (year: number, month: number, day: number) => {
    const now = new Date();
    const diffMonths = Math.max(
      0,
      Math.min(120, (year - now.getFullYear()) * 12 + (month - now.getMonth()))
    );
    setSelectedDayOfMonth(day);
    onChangeProjectedMonths(diffMonths);
    setCalendarOpen(false);
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportMsg("Importing WoodFinancial data...");
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      await onMutate({ action: "import", data: parsed, projectedMonths });
      setImportMsg(
        `Imported ${parsed.transactions?.length || 0} transactions, ${
          parsed.debts?.length || 0
        } debts & ${parsed.investments?.length || 0} assets.`
      );
    } catch {
      setImportMsg("Could not read JSON export.");
    } finally {
      e.target.value = "";
      setMenuOpen(false);
    }
  };

  // Transactions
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
    () =>
      filteredExpenses.reduce(
        (s, t) => s + (t.coveredByExpense ? 0 : t.amount),
        0
      ),
    [filteredExpenses]
  );

  // Debts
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

  const payoffTimeline = useMemo(() => {
    return finance.debts
      .filter(
        (d) =>
          (d.baseBalance ?? d.balance) > 0 &&
          (d.minimumPayment > 0 ||
            (d.type === "Installments" && (d.totalInstallments || 0) > 0))
      )
      .slice()
      .sort((a, b) => b.monthsRemaining - a.monthsRemaining);
  }, [finance.debts]);
  const maxPayoffMonths = useMemo(
    () => Math.max(1, ...payoffTimeline.map((d) => d.monthsRemaining)),
    [payoffTimeline]
  );

  // Spending Breakdown
  const categories = finance.expenseCategories;
  const totalCatSpend = useMemo(
    () => Math.max(1, categories.reduce((s, c) => s + c.amount, 0)),
    [categories]
  );

  // Investments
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

  const openPrimaryAdd = () => {
    if (subTab === "debt") {
      setEditingDebt({ type: "Credit cards" });
    } else if (subTab === "investments") {
      setEditingInv({ type: "Stocks" });
    } else {
      setEditingTx({ type: txCatFilter || "Miscellaneous", isRecurring: true });
    }
  };

  const renderTxRow = (tx: WebFinanceTx, isDeleted = false) => {
    const isIncome = tx.type.toLowerCase() === "income";
    const metaParts: string[] = [];
    if (!isIncome) metaParts.push(tx.type);
    if (tx.coveredByExpense) {
      metaParts.push("Covered by Verizon");
    } else if (!isIncome && tx.paymentMethod && tx.paymentMethod !== "N/A") {
      metaParts.push(tx.paymentMethod);
    }
    metaParts.push(tx.isRecurring ? "Monthly" : "One-time");

    return (
      <div
        key={tx.id}
        onClick={() => !isDeleted && setEditingTx(tx)}
        className={`flex items-center justify-between gap-4 px-5 py-3.5 transition-colors ${
          isDeleted
            ? "opacity-55"
            : "cursor-pointer hover:bg-white/[0.03]"
        }`}
      >
        <div className="flex items-center gap-3.5 min-w-0">
          <EntityAvatar
            name={tx.description}
            logoUrl={tx.logoUrl}
            isCard={Boolean(tx.linkedDebtId)}
          />
          <div className="min-w-0">
            <p className="text-[14.5px] font-medium text-white truncate">
              {tx.description}
            </p>
            <p className="text-xs text-[#8E8E93] truncate mt-0.5">
              {metaParts.join(" · ")}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <div className="text-right tabular-nums">
            <p
              className={`text-[14.5px] font-semibold whitespace-nowrap ${
                isIncome ? "text-[#8EC65A]" : "text-white"
              } ${tx.coveredByExpense ? "line-through text-[#636366]" : ""}`}
            >
              {isIncome ? "+" : ""}
              {fmtUSD(tx.amount, 2)}
            </p>
            <p className="text-[11px] text-[#636366] mt-0.5">
              {ordinalDay(tx.date)}
            </p>
          </div>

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
              className="px-3 h-7 rounded-full bg-white/10 hover:bg-white/20 text-[11px] font-semibold text-white"
            >
              Restore
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <div
      className="space-y-8"
      onClick={() => {
        if (menuOpen) setMenuOpen(false);
        if (calendarOpen) setCalendarOpen(false);
      }}
    >
      {/* ==================== SERENE HEADER ==================== */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-[#8E8E93]">Finances</p>
          <h1 className="text-3xl lg:text-[42px] leading-tight font-bold tracking-[-0.03em] text-white mt-0.5">
            {SUBTAB_LABELS[subTab]}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Full Dropdown Calendar Picker */}
          <div className="relative">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setMenuOpen(false);
                setCalViewDate(new Date(projectionDate.getFullYear(), projectionDate.getMonth(), 1));
                setCalendarOpen((v) => !v);
              }}
              className="inline-flex items-center gap-2 bg-[#141416] hover:bg-[#1B1B1F] rounded-full h-9 px-3.5 text-xs font-semibold text-white tabular-nums whitespace-nowrap transition-colors"
            >
              <Calendar className="w-3.5 h-3.5 text-[#8E8E93]" />
              {projectionDateLabel}
              <ChevronDown className="w-3.5 h-3.5 text-[#8E8E93]" />
            </button>

            {calendarOpen && (() => {
              const year = calViewDate.getFullYear();
              const month = calViewDate.getMonth();
              const firstWeekday = new Date(year, month, 1).getDay();
              const daysInMonth = new Date(year, month + 1, 0).getDate();
              const now = new Date();
              const minMonthStart = new Date(now.getFullYear(), now.getMonth(), 1);
              const canPrev = calViewDate > minMonthStart;
              const cells: (number | null)[] = [
                ...Array(firstWeekday).fill(null),
                ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
              ];
              return (
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="absolute right-0 top-11 z-40 w-[288px] rounded-[22px] bg-[#141416] p-4 shadow-2xl border border-white/[0.08] space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      disabled={!canPrev}
                      onClick={() => setCalViewDate(new Date(year, month - 1, 1))}
                      className="w-7 h-7 rounded-full bg-white/[0.06] hover:bg-white/15 flex items-center justify-center text-white disabled:opacity-25"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                    </button>
                    <div className="flex items-center gap-1.5">
                      <select
                        value={month}
                        onChange={(e) => setCalViewDate(new Date(year, Number(e.target.value), 1))}
                        className="bg-transparent text-xs font-semibold text-white outline-none cursor-pointer"
                      >
                        {Array.from({ length: 12 }, (_, m) => (
                          <option key={m} value={m} className="bg-[#1C1C20] text-white">
                            {new Date(2026, m, 1).toLocaleDateString("en-US", { month: "long" })}
                          </option>
                        ))}
                      </select>
                      <select
                        value={year}
                        onChange={(e) => setCalViewDate(new Date(Number(e.target.value), month, 1))}
                        className="bg-transparent text-xs font-semibold text-white tabular-nums outline-none cursor-pointer"
                      >
                        {Array.from({ length: 11 }, (_, idx) => now.getFullYear() + idx).map((y) => (
                          <option key={y} value={y} className="bg-[#1C1C20] text-white">
                            {y}
                          </option>
                        ))}
                      </select>
                    </div>
                    <button
                      type="button"
                      onClick={() => setCalViewDate(new Date(year, month + 1, 1))}
                      className="w-7 h-7 rounded-full bg-white/[0.06] hover:bg-white/15 flex items-center justify-center text-white"
                    >
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-semibold text-[#8E8E93]">
                    {["S", "M", "T", "W", "T", "F", "S"].map((d, i) => (
                      <span key={i} className="py-1">{d}</span>
                    ))}
                  </div>

                  <div className="grid grid-cols-7 gap-1 text-center">
                    {cells.map((day, idx) => {
                      if (!day) return <span key={idx} />;
                      const isSel =
                        projectionDate.getFullYear() === year &&
                        projectionDate.getMonth() === month &&
                        projectionDate.getDate() === day;
                      return (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => selectCalendarDate(year, month, day)}
                          className={`h-8 rounded-full text-xs font-medium tabular-nums transition-colors ${
                            isSel
                              ? "bg-[#2C2C30] text-white font-semibold"
                              : "text-white/85 hover:bg-white/[0.08]"
                          }`}
                        >
                          {day}
                        </button>
                      );
                    })}
                  </div>

                  <div className="pt-2 border-t border-white/[0.06] flex items-center justify-between">
                    <button
                      type="button"
                      onClick={() => {
                        const today = new Date();
                        setSelectedDayOfMonth(today.getDate());
                        onChangeProjectedMonths(0);
                        setCalendarOpen(false);
                      }}
                      className="text-xs font-semibold text-[#B594F5] hover:underline"
                    >
                      Reset to today
                    </button>
                    <button
                      type="button"
                      onClick={() => setCalendarOpen(false)}
                      className="text-xs font-medium text-[#8E8E93] hover:text-white"
                    >
                      Close
                    </button>
                  </div>
                </div>
              );
            })()}
          </div>

          {/* Forecasting Presets: Now | +6M | +1Y | +3Y */}
          <div className="hidden md:inline-flex items-center bg-[#141416] rounded-full h-9 p-1 gap-0.5">
            {[
              { label: "Now", m: 0 },
              { label: "+6M", m: 6 },
              { label: "+1Y", m: 12 },
              { label: "+3Y", m: 36 },
            ].map((opt) => (
              <button
                key={opt.label}
                type="button"
                onClick={() => onChangeProjectedMonths(opt.m)}
                className={`px-2.5 h-7 rounded-full text-xs font-medium whitespace-nowrap transition-colors ${
                  projectedMonths === opt.m
                    ? "bg-[#2C2C30] text-white"
                    : "text-[#8E8E93] hover:text-white"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* Primary White Pill Add CTA */}
          <button
            type="button"
            onClick={openPrimaryAdd}
            className="h-9 px-4 rounded-full bg-white hover:bg-white/90 text-black text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" /> Add
          </button>

          {/* Overflow Menu (Import / Refresh) */}
          <div className="relative">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setMenuOpen((v) => !v);
              }}
              className="w-9 h-9 rounded-full bg-[#141416] hover:bg-[#1E1E22] flex items-center justify-center text-[#8E8E93] hover:text-white"
              aria-label="More options"
            >
              <MoreHorizontal className="w-4 h-4" />
            </button>

            <input
              ref={fileRef}
              type="file"
              accept=".json,application/json"
              onChange={handleImportFile}
              className="hidden"
            />

            {menuOpen && (
              <div
                onClick={(e) => e.stopPropagation()}
                className="absolute right-0 top-11 z-30 w-48 rounded-2xl bg-[#1C1C20] p-1.5 shadow-2xl border border-white/[0.08]"
              >
                <button
                  type="button"
                  onClick={() => {
                    void onRefresh();
                    setMenuOpen(false);
                  }}
                  className="w-full px-3 h-9 rounded-xl text-left text-xs font-medium text-white hover:bg-white/[0.08] flex items-center gap-2.5"
                >
                  <RefreshCw className={`w-3.5 h-3.5 text-[#8E8E93] ${loading ? "animate-spin" : ""}`} />
                  Refresh data
                </button>
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="w-full px-3 h-9 rounded-xl text-left text-xs font-medium text-white hover:bg-white/[0.08] flex items-center gap-2.5"
                >
                  <Upload className="w-3.5 h-3.5 text-[#8E8E93]" />
                  Import JSON export
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Mobile Compact 4-Tab Bar (Short 1-Word Labels — Zero Wrapping) */}
      <div className="flex lg:hidden bg-[#141416] p-1 rounded-full gap-1">
        {(["dashboard", "transactions", "debt", "investments"] as const).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => onChangeSubTab(t)}
            className={`flex-1 h-9 rounded-full text-xs font-semibold whitespace-nowrap transition-colors ${
              subTab === t ? "bg-[#2C2C30] text-white" : "text-[#8E8E93]"
            }`}
          >
            {SUBTAB_LABELS[t]}
          </button>
        ))}
      </div>

      {importMsg && (
        <div className="rounded-2xl bg-[#141416] px-4 py-3 text-xs font-medium text-[#8EC65A]">
          {importMsg}
        </div>
      )}

      {/* ==================== 1. OVERVIEW ==================== */}
      {subTab === "dashboard" && (
        <div className="space-y-8">
          {/* Spacious Net Worth Hero: Top-Left Net Worth, Bottom-Left Surplus, Right 2x2 Bigger KPI Tiles */}
          <div className="bg-[#141416] rounded-[26px] p-7 lg:p-8 grid grid-cols-1 lg:grid-cols-12 gap-7 items-stretch">
            <div className="lg:col-span-5 flex flex-col justify-between min-h-[196px]">
              <div>
                <div className="flex items-center gap-2.5">
                  <span className="text-sm font-medium text-[#8E8E93]">Net worth</span>
                  {projectedMonths > 0 && (
                    <span className="px-2.5 py-0.5 rounded-full bg-[#B594F5]/15 text-[#B594F5] text-[11px] font-semibold">
                      +{projectedMonths}m projection
                    </span>
                  )}
                </div>
                <p className="mt-2.5 text-4xl sm:text-[52px] leading-none font-bold tracking-[-0.035em] tabular-nums text-white">
                  {fmtUSD(finance.netWorth)}
                </p>
              </div>

              <div className="pt-6">
                <p className="text-xs font-medium text-[#8E8E93] mb-1">Monthly surplus</p>
                <p className="text-sm text-[#8E8E93] tabular-nums">
                  <span
                    className={
                      finance.monthlySurplus >= 0
                        ? "text-[#8EC65A] text-lg font-semibold"
                        : "text-[#E56B6F] text-lg font-semibold"
                    }
                  >
                    {finance.monthlySurplus >= 0 ? "+" : ""}
                    {fmtUSD(finance.monthlySurplus)}/mo
                  </span>
                  {projectedMonths > 0 && (
                    <span className="ml-2 text-xs text-[#8E8E93]">
                      · {fmtUSD(surplusAccumulated)} saved over {projectedMonths}m
                    </span>
                  )}
                </p>
              </div>
            </div>

            {/* Larger 2x2 KPI Grid */}
            <div className="lg:col-span-7 grid grid-cols-2 gap-3.5">
              {(
                [
                  { label: "Income", val: finance.monthlyIncome, dot: "#8EC65A", tab: "transactions" as const },
                  { label: "Expenses", val: finance.monthlyExpenses, dot: "#E56B6F", tab: "transactions" as const },
                  { label: "Debt", val: finance.totalDebt, dot: "#F0A663", tab: "debt" as const },
                  { label: "Assets", val: finance.totalAssets, dot: "#5AD6C9", tab: "investments" as const },
                ] as const
              ).map((s) => (
                <button
                  key={s.label}
                  type="button"
                  onClick={() => onChangeSubTab(s.tab)}
                  className="bg-[#1B1B1F] hover:bg-[#232328] rounded-[20px] p-5 text-left transition-colors flex flex-col justify-between min-h-[96px]"
                >
                  <div className="flex items-center gap-2">
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: s.dot }}
                    />
                    <span className="text-xs font-medium text-[#8E8E93]">
                      {s.label}
                    </span>
                  </div>
                  <p className="text-2xl font-bold tracking-[-0.02em] tabular-nums text-white mt-3">
                    {fmtUSD(s.val)}
                  </p>
                </button>
              ))}
            </div>
          </div>

          {/* 2-Column Minimal Analytics: Spending Breakdown + Debt Payoff */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
            {/* Spending Breakdown (Sleek Segmented Capsule Bar + Quiet Legend) */}
            <section className="bg-[#141416] rounded-[24px] p-6 space-y-6">
              <div className="flex items-baseline justify-between">
                <h2 className="text-base font-semibold text-white">Spending</h2>
                <span className="text-sm font-medium text-[#8E8E93] tabular-nums">
                  {fmtUSD(finance.monthlyExpenses)}/mo
                </span>
              </div>

              {/* Clean Segmented Horizontal Bar */}
              <div className="flex h-2.5 w-full rounded-full overflow-hidden gap-1 bg-white/[0.06] p-0.5">
                {categories.map((c) => {
                  const pct = Math.max(2, (c.amount / totalCatSpend) * 100);
                  return (
                    <div
                      key={c.name}
                      style={{
                        width: `${pct}%`,
                        backgroundColor:
                          WOODFI_CATEGORY_COLORS[c.name] || c.hexColor,
                      }}
                      className="h-full rounded-full transition-all duration-500"
                      title={`${c.name}: ${fmtUSD(c.amount)}`}
                    />
                  );
                })}
              </div>

              {/* Clean 2-Column Category Rows */}
              <div className="divide-y divide-white/[0.04]">
                {categories.map((c) => {
                  const pct = Math.round((c.amount / totalCatSpend) * 100);
                  const dot = WOODFI_CATEGORY_COLORS[c.name] || c.hexColor;
                  return (
                    <button
                      key={c.name}
                      type="button"
                      onClick={() => {
                        setTxCatFilter(c.name);
                        onChangeSubTab("transactions");
                      }}
                      className="w-full py-2.5 flex items-center justify-between text-left hover:bg-white/[0.02] rounded-lg px-1 transition-colors"
                    >
                      <span className="inline-flex items-center gap-2.5 text-sm text-white/90">
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{ backgroundColor: dot }}
                        />
                        {c.name}
                      </span>
                      <span className="text-sm tabular-nums">
                        <span className="font-medium text-white">
                          {fmtUSD(c.amount)}
                        </span>
                        <span className="text-[#636366] text-xs ml-2">
                          {pct}%
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Debt Payoff Timeline (Airy & Minimal) */}
            <section className="bg-[#141416] rounded-[24px] p-6 space-y-5">
              <div className="flex items-baseline justify-between">
                <h2 className="text-base font-semibold text-white">
                  Payoff timeline
                </h2>
                <button
                  type="button"
                  onClick={() => onChangeSubTab("debt")}
                  className="text-xs font-medium text-[#8E8E93] hover:text-white"
                >
                  View all
                </button>
              </div>

              {payoffTimeline.length === 0 ? (
                <p className="text-sm text-[#8E8E93] py-10 text-center">
                  No active debts.
                </p>
              ) : (
                <div className="space-y-4">
                  {payoffTimeline.map((d) => {
                    const widthPct = d.isPaid
                      ? 100
                      : Math.max(4, (d.monthsRemaining / maxPayoffMonths) * 100);
                    return (
                      <button
                        key={d.id}
                        type="button"
                        onClick={() => setEditingDebt(d)}
                        className="w-full text-left group space-y-2"
                      >
                        <div className="flex items-center justify-between gap-3">
                          <div className="flex items-center gap-2.5 min-w-0">
                            {d.cardImageUrl && (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={d.cardImageUrl}
                                alt={d.name}
                                data-light-invert={shouldInvertLogoInLightMode(d.cardImageUrl) ? "true" : undefined}
                                className="w-7 h-4.5 object-contain rounded shrink-0"
                              />
                            )}
                            <span
                              className={`text-sm font-medium truncate ${
                                d.isPaid
                                  ? "text-[#636366]"
                                  : "text-white/90 group-hover:text-white"
                              }`}
                            >
                              {d.name}
                            </span>
                          </div>
                          <span
                            className={`text-xs tabular-nums shrink-0 ${
                              d.isPaid
                                ? "text-[#8EC65A] font-semibold"
                                : d.neverPaysOff
                                ? "text-[#E56B6F] font-medium"
                                : "text-[#8E8E93]"
                            }`}
                          >
                            {d.isPaid
                              ? "Paid"
                              : d.neverPaysOff
                              ? "Min < int."
                              : `${d.monthsRemaining} mo`}
                          </span>
                        </div>
                        <div className="h-1.5 rounded-full bg-white/[0.06] overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all duration-500 ${
                              d.isPaid ? "bg-[#8EC65A]" : "bg-white/85"
                            }`}
                            style={{ width: `${widthPct}%` }}
                          />
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        </div>
      )}

      {/* ==================== 2. ACTIVITY (CLEAN GROUPED LISTS) ==================== */}
      {subTab === "transactions" && (
        <div className="space-y-8">
          {/* Income */}
          <section className="space-y-3">
            <div className="flex items-baseline justify-between px-1">
              <h2 className="text-base font-semibold text-white">Income</h2>
              <span className="text-sm font-semibold tabular-nums text-[#8EC65A]">
                +{fmtUSD(incomeTotal, 2)}
              </span>
            </div>

            <div className="bg-[#141416] rounded-[22px] divide-y divide-white/[0.05] overflow-hidden">
              {incomeList.length === 0 ? (
                <p className="p-6 text-center text-sm text-[#8E8E93]">
                  No income items yet.
                </p>
              ) : (
                incomeList.map((tx) => renderTxRow(tx))
              )}
            </div>
          </section>

          {/* Expenses */}
          <section className="space-y-4">
            <div className="flex items-baseline justify-between px-1">
              <h2 className="text-base font-semibold text-white">Expenses</h2>
              <span className="text-sm font-semibold tabular-nums text-white">
                {fmtUSD(filteredExpenseTotal, 2)}
              </span>
            </div>

            {/* Search + Quiet Filter Pills */}
            <div className="space-y-3">
              <div className="relative">
                <Search className="w-4 h-4 text-[#636366] absolute left-4 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={txSearch}
                  onChange={(e) => setTxSearch(e.target.value)}
                  placeholder="Search activity..."
                  className="w-full h-10 pl-10 pr-4 rounded-full bg-[#141416] text-sm text-white placeholder:text-[#636366] outline-none"
                />
              </div>

              <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
                {TX_FILTER_CATEGORIES.map((cat) => {
                  const active =
                    (cat === "All" && txCatFilter === null) ||
                    txCatFilter === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setTxCatFilter(cat === "All" ? null : cat)}
                      className={`px-3.5 h-8 shrink-0 rounded-full text-xs font-medium whitespace-nowrap transition-colors ${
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

            <div className="bg-[#141416] rounded-[22px] divide-y divide-white/[0.05] overflow-hidden">
              {filteredExpenses.length === 0 ? (
                <p className="p-8 text-center text-sm text-[#8E8E93]">
                  No expenses match that filter.
                </p>
              ) : (
                filteredExpenses.map((tx) => renderTxRow(tx))
              )}
            </div>
          </section>

          {/* Deleted Items */}
          {deletedTx.length > 0 && (
            <section className="pt-2">
              <button
                type="button"
                onClick={() => setShowDeleted((v) => !v)}
                className="inline-flex items-center gap-2 text-xs font-medium text-[#636366] hover:text-white px-1"
              >
                {showDeleted ? (
                  <ChevronUp className="w-3.5 h-3.5" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" />
                )}
                Deleted ({deletedTx.length})
              </button>
              {showDeleted && (
                <div className="mt-3 bg-[#141416] rounded-[22px] divide-y divide-white/[0.05] overflow-hidden">
                  {deletedTx.map((tx) => renderTxRow(tx, true))}
                </div>
              )}
            </section>
          )}
        </div>
      )}

      {/* ==================== 3. DEBT (CLEAN, AIRY WOODOS CARDS) ==================== */}
      {subTab === "debt" && (
        <div className="space-y-9">
          {DEBT_GROUPS.map((group) => {
            const groupDebts = activeDebts.filter(
              (d) => (d.type || "Miscellaneous") === group
            );
            if (groupDebts.length === 0 && group === "Miscellaneous") return null;
            const groupSum = groupDebts.reduce((s, d) => s + d.balance, 0);

            return (
              <section key={group} className="space-y-3.5">
                <div className="flex items-center justify-between px-1">
                  <div className="flex items-baseline gap-2.5">
                    <h2 className="text-base font-semibold text-white">{group}</h2>
                    {groupSum > 0 && (
                      <span className="text-xs font-medium text-[#8E8E93] tabular-nums">
                        {fmtUSD(groupSum)}
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setEditingDebt({ type: group })}
                    className="h-7 px-3 rounded-full bg-[#141416] hover:bg-[#1E1E22] text-xs font-medium text-[#8E8E93] hover:text-white"
                  >
                    + Add
                  </button>
                </div>

                {groupDebts.length === 0 ? (
                  <div className="bg-[#141416] rounded-[22px] py-8 text-center text-sm text-[#636366]">
                    No active {group.toLowerCase()}.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                    {groupDebts.map((debt) => {
                      const isLoan = debt.type === "Loans";
                      const isInst = debt.type === "Installments";
                      const totalAmt =
                        debt.totalAmount || debt.startingBalance || debt.balance;
                      const limit = debt.creditLimit || 0;
                      const totalInst = debt.totalInstallments || 0;
                      const paidInst = debt.installmentsPaid || 0;

                      let ratio = 0;
                      if (isLoan && totalAmt > 0) {
                        ratio = Math.max(0, Math.min(1, debt.balance / totalAmt));
                      } else if (limit > 0) {
                        ratio = Math.max(0, Math.min(1, debt.balance / limit));
                      } else if (totalAmt > 0) {
                        ratio = Math.max(0, Math.min(1, debt.balance / totalAmt));
                      }

                      const barColor =
                        isLoan || isInst ? "#5AD6C9" : "#F0A663";

                      const payoffDate = new Date(projectionDate);
                      payoffDate.setMonth(
                        payoffDate.getMonth() + debt.monthsRemaining
                      );
                      const payoffStr = debt.neverPaysOff
                        ? "Payment < interest"
                        : payoffDate.toLocaleDateString("en-US", {
                            month: "short",
                            year: "numeric",
                          });

                      return (
                        <button
                          key={debt.id}
                          type="button"
                          onClick={() => setEditingDebt(debt)}
                          className="text-left bg-[#141416] hover:bg-[#1B1B1F] rounded-[22px] p-5 space-y-4 transition-colors"
                        >
                          {/* Top Row: Name + Card Art */}
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <p className="text-[15.5px] font-semibold text-white truncate">
                                {debt.name}
                              </p>
                              <p className="text-xs text-[#636366] mt-0.5 tabular-nums">
                                {isInst
                                  ? `${paidInst} of ${totalInst} paid`
                                  : isLoan
                                  ? `Est. payoff ${payoffStr}`
                                  : `${(debt.interestRate || 24.99).toFixed(1)}% APR`}
                              </p>
                            </div>

                            {debt.cardImageUrl && (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={debt.cardImageUrl}
                                alt={debt.name}
                                data-light-invert={shouldInvertLogoInLightMode(debt.cardImageUrl) ? "true" : undefined}
                                className="w-12 h-8 object-contain rounded-md shrink-0"
                              />
                            )}
                          </div>

                          {/* Balance + Monthly Payment */}
                          <div className="flex items-baseline justify-between gap-2 tabular-nums">
                            <p className="text-3xl font-bold tracking-[-0.03em] text-white">
                              {fmtUSD(debt.balance)}
                            </p>
                            <p className="text-xs font-medium text-[#8E8E93]">
                              {fmtUSD(debt.minimumPayment)}/mo
                            </p>
                          </div>

                          {/* Minimal Slim Progress Track */}
                          {isInst ? (
                            <div className="flex gap-1 h-1.5 w-full">
                              {Array.from({
                                length: Math.max(1, totalInst),
                              }).map((_, i) => (
                                <div
                                  key={i}
                                  className="flex-1 rounded-full overflow-hidden bg-white/[0.07]"
                                >
                                  {i < paidInst && (
                                    <div
                                      className="h-full w-full rounded-full"
                                      style={{ backgroundColor: barColor }}
                                    />
                                  )}
                                </div>
                              ))}
                            </div>
                          ) : (
                            <div className="h-1.5 w-full rounded-full bg-white/[0.07] overflow-hidden">
                              <div
                                className="h-full rounded-full transition-all duration-500"
                                style={{
                                  width: `${ratio * 100}%`,
                                  backgroundColor: barColor,
                                }}
                              />
                            </div>
                          )}

                          {/* Quiet Single-Line Footer */}
                          <div className="flex items-center justify-between text-xs text-[#8E8E93] tabular-nums pt-0.5">
                            {isInst ? (
                              <>
                                <span>{fmtUSD(totalAmt)} total</span>
                                <span className="text-[#5AD6C9] font-medium">
                                  {Math.max(0, totalInst - paidInst)} left
                                </span>
                              </>
                            ) : isLoan ? (
                              <>
                                <span>{fmtCompact(totalAmt)} original</span>
                                <span>{debt.monthsRemaining} mo left</span>
                              </>
                            ) : (
                              <>
                                <span>
                                  {limit > 0
                                    ? `${fmtCompact(limit)} limit · ${Math.round(
                                        (debt.balance / limit) * 100
                                      )}%`
                                    : `${debt.monthsRemaining} mo left`}
                                </span>
                                <span className="text-[#E56B6F]">
                                  {fmtUSD(debt.monthlyInterest || 0)}/mo int.
                                </span>
                              </>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </section>
            );
          })}

          {/* Paid Off History */}
          {historyDebts.length > 0 && (
            <section className="space-y-3 pt-2">
              <h2 className="text-sm font-semibold text-[#636366] px-1">
                Paid off
              </h2>
              <div className="bg-[#141416] rounded-[22px] divide-y divide-white/[0.05] overflow-hidden">
                {historyDebts.map((debt) => (
                  <button
                    key={debt.id}
                    type="button"
                    onClick={() => setEditingDebt(debt)}
                    className="w-full px-5 py-3.5 flex items-center justify-between hover:bg-white/[0.03] text-left"
                  >
                    <div>
                      <p className="text-sm font-medium text-white">
                        {debt.name}
                      </p>
                      <p className="text-xs text-[#636366] mt-0.5">
                        {fmtUSD(debt.totalAmount || debt.startingBalance)} paid off
                      </p>
                    </div>
                    <span className="text-xs font-medium text-[#8EC65A]">
                      Completed
                    </span>
                  </button>
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      {/* ==================== 4. ASSETS (CLEAN GROUPED HOLDINGS) ==================== */}
      {subTab === "investments" && (
        <div className="space-y-8">
          {invSections.map((section) => {
            const list = finance.investments.filter(
              (i) => resolvedInvType(i) === section
            );
            if (list.length === 0) return null;
            const sectionTotal = list.reduce((s, i) => s + i.currentValue, 0);

            return (
              <section key={section} className="space-y-3">
                <div className="flex items-center justify-between px-1">
                  <div className="flex items-baseline gap-2.5">
                    <h2 className="text-base font-semibold text-white">
                      {section}
                    </h2>
                    <span className="text-xs font-medium text-[#8E8E93] tabular-nums">
                      {fmtUSD(sectionTotal)}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setEditingInv({ type: section })}
                    className="h-7 px-3 rounded-full bg-[#141416] hover:bg-[#1E1E22] text-xs font-medium text-[#8E8E93] hover:text-white"
                  >
                    + Add
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                  {list.map((inv) => {
                    const pct = inv.monthlyPercentIncrease || 0;
                    const contr = inv.monthlyContribution || 0;
                    const monthlyGrowth =
                      inv.currentValue * (pct / 100) + contr;

                    return (
                      <button
                        key={inv.id}
                        type="button"
                        onClick={() => setEditingInv(inv)}
                        className="text-left bg-[#141416] hover:bg-[#1B1B1F] rounded-[22px] p-5 space-y-4 transition-colors"
                      >
                        <div className="flex items-center justify-between gap-3">
                          <div className="flex items-center gap-3 min-w-0">
                            <EntityAvatar
                              name={inv.name}
                              logoUrl={inv.logoUrl}
                            />
                            <div className="min-w-0">
                              <p className="text-[15px] font-semibold text-white truncate">
                                {inv.name}
                              </p>
                              <p className="text-xs text-[#636366] font-medium mt-0.5">
                                {inv.symbol || resolvedInvType(inv)}
                              </p>
                            </div>
                          </div>
                        </div>

                        <div className="flex items-baseline justify-between gap-2 tabular-nums">
                          <p className="text-3xl font-bold tracking-[-0.03em] text-white">
                            {fmtUSD(inv.currentValue)}
                          </p>
                          <div className="text-right">
                            <p
                              className={`text-xs font-semibold ${
                                monthlyGrowth >= 0
                                  ? "text-[#8EC65A]"
                                  : "text-[#E56B6F]"
                              }`}
                            >
                              {monthlyGrowth >= 0 ? "+" : ""}
                              {fmtUSD(monthlyGrowth)}/mo
                            </p>
                            {contr > 0 && (
                              <p className="text-[10.5px] text-[#636366] mt-0.5">
                                +{fmtUSD(contr)} contr.
                              </p>
                            )}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      )}

      {/* ==================== EDIT / ADD MODALS ==================== */}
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
          onDelete={(id) =>
            onMutate({ action: "delete_debt", id, projectedMonths })
          }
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
