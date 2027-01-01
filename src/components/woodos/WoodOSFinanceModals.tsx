"use client";

import React, { useState } from "react";
import { Trash2, X } from "lucide-react";
import WoodOSLogoPicker from "./WoodOSLogoPickerModal";
import { DEFAULT_CREDIT_CARD_APR, getStandardCardApr } from "@/lib/woodos-finance";
import type {
  WebFinanceDebt,
  WebFinanceInvestment,
  WebFinanceTx,
} from "./WoodOSFinancesView";

const TX_TYPES = [
  "income",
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

const PREDEFINED_PAYMENT_METHODS = [
  "Robinhood Gold Card",
  "Chase Sapphire",
  "Chase Bank",
  "Apple Card",
  "Current Bank",
];

const DEBT_TYPES = [
  "Credit cards",
  "Loans",
  "Installments",
  "Miscellaneous",
] as const;

const INV_TYPES = [
  "Stocks",
  "ETFs",
  "Crypto",
  "Real estate",
  "Bonds",
  "Liquid",
  "Other",
] as const;

const inputCls =
  "w-full h-10 rounded-xl bg-[#1B1B1F] px-3 text-sm text-white placeholder:text-[#6E6E73] outline-none focus:ring-1 focus:ring-white/25";

// ==================== EDIT / ADD TRANSACTION MODAL ====================

export function EditTransactionModal({
  tx,
  onClose,
  onSave,
  onDelete,
}: {
  tx: Partial<WebFinanceTx>;
  onClose: () => void;
  onSave: (payload: Record<string, unknown>) => Promise<void>;
  onDelete?: (id: string) => Promise<void>;
}) {
  const isNew = !tx.id;
  const isLinked = Boolean(tx.linkedDebtId);

  const initialPredefined =
    tx.paymentMethod && PREDEFINED_PAYMENT_METHODS.includes(tx.paymentMethod);

  const [description, setDescription] = useState(tx.description || "");
  const [type, setType] = useState(tx.type || "Miscellaneous");
  const [amount, setAmount] = useState(
    tx.amount !== undefined ? String(tx.amount) : ""
  );
  const [date, setDate] = useState(
    tx.date || new Date().toISOString().slice(0, 10)
  );
  const [isRecurring, setIsRecurring] = useState(
    isNew ? true : Boolean(tx.isRecurring)
  );
  const [isCovered, setIsCovered] = useState(Boolean(tx.coveredByExpense));
  const [logoUrl, setLogoUrl] = useState<string | null>(tx.logoUrl ?? null);
  const [pmMode, setPmMode] = useState<"predefined" | "custom">(
    tx.paymentMethod && !initialPredefined && tx.paymentMethod !== "N/A"
      ? "custom"
      : "predefined"
  );
  const [selectedPM, setSelectedPM] = useState(
    initialPredefined ? tx.paymentMethod! : PREDEFINED_PAYMENT_METHODS[0]
  );
  const [customPM, setCustomPM] = useState(
    tx.paymentMethod && !initialPredefined && tx.paymentMethod !== "N/A"
      ? tx.paymentMethod
      : ""
  );
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsedAmount = parseFloat(amount);
    if (!description.trim() || !Number.isFinite(parsedAmount)) return;
    const finalPM =
      type === "income" || isCovered
        ? "N/A"
        : pmMode === "predefined"
        ? selectedPM
        : customPM.trim() || "N/A";

    setSaving(true);
    try {
      const fields = {
        description: description.trim(),
        type,
        amount: parsedAmount,
        date,
        is_recurring: isRecurring,
        covered_by_expense: isCovered,
        payment_method: finalPM,
        logo_url: logoUrl,
      };
      if (isNew) {
        await onSave({ action: "add_transaction", item: fields });
      } else {
        await onSave({ action: "update_transaction", id: tx.id, updates: fields });
      }
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[460px] bg-[#141416] rounded-[24px] p-6 text-white shadow-2xl max-h-[92vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-bold">
            {isNew ? "Add transaction" : "Edit item"}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-white/[0.06] hover:bg-white/[0.12] flex items-center justify-center text-[#8E8E93] hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="flex items-center gap-4">
            <WoodOSLogoPicker value={logoUrl} onChange={setLogoUrl} />
            <div className="flex-1 space-y-1">
              <label className="text-xs font-medium text-[#8E8E93]">Description</label>
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                required
                disabled={isLinked}
                placeholder="Spotify, Rent, Paycheck..."
                className={`${inputCls} disabled:opacity-50`}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-xs font-medium text-[#8E8E93]">Type</label>
              <select
                value={type}
                onChange={(e) => setType(e.target.value)}
                disabled={isLinked}
                className={`${inputCls} disabled:opacity-50`}
              >
                {TX_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t === "income" ? "Income" : t}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-[#8E8E93]">Amount ($)</label>
              <input
                type="number"
                step="0.01"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                required
                placeholder="0.00"
                className={inputCls}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-xs font-medium text-[#8E8E93]">Date</label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                required
                disabled={isLinked}
                className={`${inputCls} disabled:opacity-50`}
              />
            </div>

            <div
              className={`space-y-1 ${
                type === "income" || isCovered ? "opacity-45 pointer-events-none" : ""
              }`}
            >
              <div className="flex items-center justify-between">
                <label className="text-xs font-medium text-[#8E8E93]">Payment</label>
                <div className="flex gap-1">
                  {(["predefined", "custom"] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setPmMode(m)}
                      className={`text-[10px] px-2 py-0.5 rounded-full font-semibold ${
                        pmMode === m
                          ? "bg-white text-black"
                          : "bg-white/[0.08] text-[#8E8E93]"
                      }`}
                    >
                      {m === "predefined" ? "Select" : "Custom"}
                    </button>
                  ))}
                </div>
              </div>
              {pmMode === "predefined" ? (
                <select
                  value={selectedPM}
                  onChange={(e) => setSelectedPM(e.target.value)}
                  disabled={isLinked}
                  className={inputCls}
                >
                  {PREDEFINED_PAYMENT_METHODS.map((pm) => (
                    <option key={pm} value={pm}>
                      {pm}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  type="text"
                  value={customPM}
                  onChange={(e) => setCustomPM(e.target.value)}
                  placeholder="e.g. Amex Gold"
                  disabled={isLinked}
                  className={inputCls}
                />
              )}
            </div>
          </div>

          <label className="flex items-center gap-3 cursor-pointer pt-1">
            <input
              type="checkbox"
              checked={isRecurring}
              onChange={(e) => setIsRecurring(e.target.checked)}
              disabled={isLinked}
              className="w-4 h-4 accent-white rounded"
            />
            <span className="text-sm text-white/85">Monthly recurring</span>
          </label>

          {/* Covered by Verizon toggle */}
          <div className="space-y-1.5">
            <span className="text-xs font-medium text-[#8E8E93]">Covered by</span>
            <button
              type="button"
              onClick={() => setIsCovered((v) => !v)}
              className={`w-full flex items-center gap-3 p-3 rounded-2xl transition-colors text-left ${
                isCovered
                  ? "bg-white/12 ring-1 ring-white/30"
                  : "bg-black/60 hover:bg-black/80"
              }`}
            >
              <div className="h-5 px-1 flex items-center shrink-0">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/logos/verizon-full-width.png"
                  alt="Verizon"
                  className="h-full w-auto object-contain"
                />
              </div>
              <div>
                <p className="text-sm font-semibold text-white">Verizon</p>
                <p className="text-[11px] text-[#8E8E93]">
                  Won&apos;t be added to dashboard totals
                </p>
              </div>
            </button>
          </div>

          <div className="flex items-center gap-3 pt-2">
            {!isNew && !isLinked && onDelete && tx.id && (
              <button
                type="button"
                disabled={saving}
                onClick={async () => {
                  setSaving(true);
                  try {
                    await onDelete(tx.id!);
                    onClose();
                  } finally {
                    setSaving(false);
                  }
                }}
                className="w-11 h-11 rounded-full bg-white/[0.06] hover:bg-[#FF6B6B]/20 text-[#8E8E93] hover:text-[#FF6B6B] flex items-center justify-center shrink-0"
                title="Delete transaction"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
            <button
              type="submit"
              disabled={saving}
              className="flex-1 h-11 rounded-full bg-white hover:bg-white/90 text-black font-semibold text-sm disabled:opacity-50"
            >
              {saving ? "Saving..." : isNew ? "Add" : "Save changes"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ==================== EDIT / ADD DEBT MODAL ====================

export function EditDebtModal({
  debt,
  onClose,
  onSave,
  onDelete,
}: {
  debt: Partial<WebFinanceDebt>;
  onClose: () => void;
  onSave: (payload: Record<string, unknown>) => Promise<void>;
  onDelete?: (id: string) => Promise<void>;
}) {
  const isNew = !debt.id;
  const [name, setName] = useState(debt.name || "");
  const [type, setType] = useState<string>(debt.type || "Credit cards");
  const [balance, setBalance] = useState(
    debt.baseBalance !== undefined
      ? String(debt.baseBalance)
      : debt.balance !== undefined
      ? String(debt.balance)
      : ""
  );
  const [minimumPayment, setMinimumPayment] = useState(
    debt.minimumPayment !== undefined ? String(debt.minimumPayment) : ""
  );
  const [creditLimit, setCreditLimit] = useState(
    debt.creditLimit !== undefined && debt.creditLimit > 0
      ? String(debt.creditLimit)
      : ""
  );
  const [apr, setApr] = useState(
    debt.interestRate !== undefined && debt.interestRate > 0
      ? String(debt.interestRate)
      : String(debt.name ? getStandardCardApr(debt.name) : DEFAULT_CREDIT_CARD_APR)
  );
  const [totalAmount, setTotalAmount] = useState(
    debt.totalAmount !== undefined && debt.totalAmount > 0
      ? String(debt.totalAmount)
      : debt.startingBalance !== undefined && debt.startingBalance > 0
      ? String(debt.startingBalance)
      : ""
  );
  const [totalInstallments, setTotalInstallments] = useState(
    debt.totalInstallments !== undefined && debt.totalInstallments > 0
      ? String(debt.totalInstallments)
      : ""
  );
  const [installmentsPaid, setInstallmentsPaid] = useState(
    debt.baseInstallmentsPaid !== undefined
      ? String(debt.baseInstallmentsPaid)
      : debt.installmentsPaid !== undefined
      ? String(debt.installmentsPaid)
      : "0"
  );
  const [cardImageUrl, setCardImageUrl] = useState<string | null>(
    debt.cardImageUrl ?? null
  );
  const [hideFromNetWorth, setHideFromNetWorth] = useState(
    Boolean(debt.hideFromNetWorth)
  );
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    try {
      const parsedTotal = parseFloat(totalAmount) || 0;
      const parsedInstTotal = parseInt(totalInstallments, 10) || 0;
      const parsedInstPaid = parseInt(installmentsPaid, 10) || 0;
      let finalBal = parseFloat(balance) || 0;
      let finalMin = parseFloat(minimumPayment) || 0;
      if (type === "Installments" && parsedInstTotal > 0) {
        finalMin = Number((parsedTotal / parsedInstTotal).toFixed(2));
        finalBal = Math.max(0, parsedTotal - parsedInstPaid * finalMin);
      }

      const fields = {
        name: name.trim(),
        type,
        balance: finalBal,
        starting_balance: isNew
          ? type === "Installments"
            ? parsedTotal
            : parsedTotal || finalBal
          : debt.startingBalance ?? (parsedTotal || finalBal),
        minimum_payment: finalMin,
        credit_limit: parseFloat(creditLimit) || 0,
        interest_rate:
          type === "Credit cards"
            ? parseFloat(apr) || getStandardCardApr(name)
            : 0,
        total_amount: parsedTotal || undefined,
        total_installments: type === "Installments" ? parsedInstTotal : undefined,
        installments_paid: type === "Installments" ? parsedInstPaid : undefined,
        card_image_url: cardImageUrl,
        hide_from_net_worth: hideFromNetWorth,
      };

      if (isNew) {
        await onSave({ action: "add_debt", item: fields });
      } else {
        await onSave({ action: "update_debt", id: debt.id, updates: fields });
      }
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[460px] bg-[#141416] rounded-[24px] p-6 text-white shadow-2xl max-h-[92vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-bold">{isNew ? "Add debt" : "Edit debt"}</h3>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-white/[0.06] hover:bg-white/[0.12] flex items-center justify-center text-[#8E8E93] hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="flex items-start gap-4">
            <div className="flex-1 space-y-1">
              <label className="text-xs font-medium text-[#8E8E93]">Name</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                placeholder="Chase Sapphire, Auto Loan..."
                className={inputCls}
              />
            </div>
            <div className="flex flex-col items-center gap-1 shrink-0">
              <span className="text-xs font-medium text-[#8E8E93]">Image</span>
              <WoodOSLogoPicker
                value={cardImageUrl}
                onChange={setCardImageUrl}
                defaultTab={type === "Credit cards" ? "credit-cards" : "logos"}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-xs font-medium text-[#8E8E93]">Type</label>
              <select
                value={type}
                onChange={(e) => setType(e.target.value)}
                className={inputCls}
              >
                {DEBT_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>

            {type === "Installments" ? (
              <div className="space-y-1">
                <label className="text-xs font-medium text-[#8E8E93]">
                  Total amount ($)
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={totalAmount}
                  onChange={(e) => setTotalAmount(e.target.value)}
                  required
                  className={inputCls}
                />
              </div>
            ) : (
              <div className="space-y-1">
                <label className="text-xs font-medium text-[#8E8E93]">
                  Current balance ($)
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={balance}
                  onChange={(e) => setBalance(e.target.value)}
                  required
                  className={inputCls}
                />
                {debt.baseBalance !== undefined &&
                  debt.balance !== undefined &&
                  Math.abs(debt.baseBalance - debt.balance) > 1 && (
                    <p className="text-[10px] text-[#8E8E93]">
                      Projected balance: ${Math.round(debt.balance).toLocaleString()}
                    </p>
                  )}
              </div>
            )}
          </div>

          {type === "Credit cards" && (
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-medium text-[#8E8E93]">
                  Min payment ($)
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={minimumPayment}
                  onChange={(e) => setMinimumPayment(e.target.value)}
                  className={inputCls}
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-[#8E8E93]">
                  Credit limit ($)
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={creditLimit}
                  onChange={(e) => setCreditLimit(e.target.value)}
                  placeholder="0"
                  className={inputCls}
                />
              </div>
              <div className="col-span-2 space-y-1">
                <div className="flex justify-between">
                  <label className="text-xs font-medium text-[#8E8E93]">
                    Interest rate / APR (%)
                  </label>
                  <span className="text-[10px] text-[#6E6E73]">
                    Industry standard: 24.99%
                  </span>
                </div>
                <input
                  type="number"
                  step="0.01"
                  value={apr}
                  onChange={(e) => setApr(e.target.value)}
                  className={inputCls}
                />
              </div>
            </div>
          )}

          {type === "Loans" && (
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-medium text-[#8E8E93]">
                  Monthly payment ($)
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={minimumPayment}
                  onChange={(e) => setMinimumPayment(e.target.value)}
                  className={inputCls}
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-[#8E8E93]">
                  Total loan amount ($)
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={totalAmount}
                  onChange={(e) => setTotalAmount(e.target.value)}
                  className={inputCls}
                />
              </div>
            </div>
          )}

          {type === "Installments" && (
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-medium text-[#8E8E93]">
                  Total installments
                </label>
                <input
                  type="number"
                  min="1"
                  value={totalInstallments}
                  onChange={(e) => setTotalInstallments(e.target.value)}
                  required
                  className={inputCls}
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-[#8E8E93]">
                  Installments paid
                </label>
                <input
                  type="number"
                  min="0"
                  value={installmentsPaid}
                  onChange={(e) => setInstallmentsPaid(e.target.value)}
                  className={inputCls}
                />
              </div>
            </div>
          )}

          {type === "Miscellaneous" && (
            <div className="space-y-1">
              <label className="text-xs font-medium text-[#8E8E93]">
                Monthly payment ($)
              </label>
              <input
                type="number"
                step="0.01"
                value={minimumPayment}
                onChange={(e) => setMinimumPayment(e.target.value)}
                className={inputCls}
              />
            </div>
          )}

          {/* Hide from Net Worth */}
          <div className="flex items-center justify-between py-2">
            <div>
              <p className="text-sm font-medium text-white">Hide from net worth</p>
              <p className="text-xs text-[#8E8E93]">
                Exclude this debt from your total net worth calculation
              </p>
            </div>
            <button
              type="button"
              onClick={() => setHideFromNetWorth((v) => !v)}
              className={`w-11 h-6 rounded-full transition-colors flex items-center px-1 shrink-0 ${
                hideFromNetWorth ? "bg-[#B594F5]" : "bg-white/15"
              }`}
            >
              <div
                className={`w-4 h-4 rounded-full bg-white transition-transform ${
                  hideFromNetWorth ? "translate-x-5" : "translate-x-0"
                }`}
              />
            </button>
          </div>

          <div className="flex items-center gap-3 pt-2">
            {!isNew && onDelete && debt.id && (
              <button
                type="button"
                disabled={saving}
                onClick={async () => {
                  if (!confirm("Delete this debt?")) return;
                  setSaving(true);
                  try {
                    await onDelete(debt.id!);
                    onClose();
                  } finally {
                    setSaving(false);
                  }
                }}
                className="w-11 h-11 rounded-full bg-white/[0.06] hover:bg-[#FF6B6B]/20 text-[#8E8E93] hover:text-[#FF6B6B] flex items-center justify-center shrink-0"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
            <button
              type="submit"
              disabled={saving}
              className="flex-1 h-11 rounded-full bg-white hover:bg-white/90 text-black font-semibold text-sm disabled:opacity-50"
            >
              {saving ? "Saving..." : isNew ? "Add" : "Save changes"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ==================== EDIT / ADD INVESTMENT MODAL ====================

export function EditInvestmentModal({
  inv,
  onClose,
  onSave,
  onDelete,
}: {
  inv: Partial<WebFinanceInvestment>;
  onClose: () => void;
  onSave: (payload: Record<string, unknown>) => Promise<void>;
  onDelete?: (id: string) => Promise<void>;
}) {
  const isNew = !inv.id;
  const [name, setName] = useState(inv.name || "");
  const [type, setType] = useState<string>(inv.type || inv.category || "Stocks");
  const [symbol, setSymbol] = useState(inv.symbol || "");
  const [currentValue, setCurrentValue] = useState(
    inv.baseCurrentValue !== undefined
      ? String(inv.baseCurrentValue)
      : inv.currentValue !== undefined
      ? String(inv.currentValue)
      : ""
  );
  const [monthlyPercent, setMonthlyPercent] = useState(
    inv.monthlyPercentIncrease !== undefined && inv.monthlyPercentIncrease !== 0
      ? String(inv.monthlyPercentIncrease)
      : ""
  );
  const [monthlyContribution, setMonthlyContribution] = useState(
    inv.monthlyContribution !== undefined && inv.monthlyContribution !== 0
      ? String(inv.monthlyContribution)
      : ""
  );
  const [logoUrl, setLogoUrl] = useState<string | null>(inv.logoUrl ?? null);
  const [hideFromNetWorth, setHideFromNetWorth] = useState(
    Boolean(inv.hideFromNetWorth)
  );
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    try {
      const fields = {
        name: name.trim(),
        type,
        symbol: symbol.trim(),
        current_value: parseFloat(currentValue) || 0,
        monthly_percent_increase: monthlyPercent ? parseFloat(monthlyPercent) : 0,
        monthly_contribution: monthlyContribution
          ? parseFloat(monthlyContribution)
          : 0,
        logo_url: logoUrl,
        hide_from_net_worth: hideFromNetWorth,
      };
      if (isNew) {
        await onSave({ action: "add_investment", item: fields });
      } else {
        await onSave({ action: "update_investment", id: inv.id, updates: fields });
      }
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[460px] bg-[#141416] rounded-[24px] p-6 text-white shadow-2xl max-h-[92vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-bold">
            {isNew ? "Add asset" : "Edit investment"}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-white/[0.06] hover:bg-white/[0.12] flex items-center justify-center text-[#8E8E93] hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="flex items-start gap-4">
            <div className="flex-1 space-y-1">
              <label className="text-xs font-medium text-[#8E8E93]">Name</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                placeholder="Empower 401(k), Bitcoin..."
                className={inputCls}
              />
            </div>
            <div className="flex flex-col items-center gap-1 shrink-0">
              <span className="text-xs font-medium text-[#8E8E93]">Logo</span>
              <WoodOSLogoPicker value={logoUrl} onChange={setLogoUrl} />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-xs font-medium text-[#8E8E93]">Type</label>
              <select
                value={type}
                onChange={(e) => setType(e.target.value)}
                className={inputCls}
              >
                {INV_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-[#8E8E93]">
                Ticker symbol
              </label>
              <input
                type="text"
                value={symbol}
                onChange={(e) => setSymbol(e.target.value)}
                placeholder="BTC, SHOP, VOO..."
                className={inputCls}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-xs font-medium text-[#8E8E93]">
                Current value ($)
              </label>
              <input
                type="number"
                step="0.01"
                value={currentValue}
                onChange={(e) => setCurrentValue(e.target.value)}
                required
                className={inputCls}
              />
              {inv.baseCurrentValue !== undefined &&
                inv.currentValue !== undefined &&
                Math.abs(inv.baseCurrentValue - inv.currentValue) > 1 && (
                  <p className="text-[10px] text-[#8E8E93]">
                    Projected: ${Math.round(inv.currentValue).toLocaleString()}
                  </p>
                )}
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-[#8E8E93]">
                Monthly increase (%)
              </label>
              <input
                type="number"
                step="0.01"
                value={monthlyPercent}
                onChange={(e) => setMonthlyPercent(e.target.value)}
                placeholder="Optional"
                className={inputCls}
              />
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-medium text-[#8E8E93]">
              Monthly contribution ($)
            </label>
            <input
              type="number"
              step="0.01"
              value={monthlyContribution}
              onChange={(e) => setMonthlyContribution(e.target.value)}
              placeholder="Optional"
              className={inputCls}
            />
          </div>

          <div className="flex items-center justify-between py-2">
            <div>
              <p className="text-sm font-medium text-white">Hide from net worth</p>
              <p className="text-xs text-[#8E8E93]">
                Exclude this item from your total net worth calculation
              </p>
            </div>
            <button
              type="button"
              onClick={() => setHideFromNetWorth((v) => !v)}
              className={`w-11 h-6 rounded-full transition-colors flex items-center px-1 shrink-0 ${
                hideFromNetWorth ? "bg-[#B594F5]" : "bg-white/15"
              }`}
            >
              <div
                className={`w-4 h-4 rounded-full bg-white transition-transform ${
                  hideFromNetWorth ? "translate-x-5" : "translate-x-0"
                }`}
              />
            </button>
          </div>

          <div className="flex items-center gap-3 pt-2">
            {!isNew && onDelete && inv.id && (
              <button
                type="button"
                disabled={saving}
                onClick={async () => {
                  if (!confirm("Delete this investment?")) return;
                  setSaving(true);
                  try {
                    await onDelete(inv.id!);
                    onClose();
                  } finally {
                    setSaving(false);
                  }
                }}
                className="w-11 h-11 rounded-full bg-white/[0.06] hover:bg-[#FF6B6B]/20 text-[#8E8E93] hover:text-[#FF6B6B] flex items-center justify-center shrink-0"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
            <button
              type="submit"
              disabled={saving}
              className="flex-1 h-11 rounded-full bg-white hover:bg-white/90 text-black font-semibold text-sm disabled:opacity-50"
            >
              {saving ? "Saving..." : isNew ? "Add" : "Save changes"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
