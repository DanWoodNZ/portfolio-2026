export interface WoodFiRawTransaction {
  id: string;
  description: string;
  type: string;
  amount: number;
  date: string;
  is_recurring?: boolean;
  payment_method?: string;
  covered_by_expense?: boolean;
  logo_url?: string | null;
  linked_debt_id?: string | null;
  deleted?: boolean;
  created_at?: string;
}

export interface WoodFiRawDebt {
  id: string;
  name: string;
  type?: string;
  balance: number;
  starting_balance?: number;
  minimum_payment?: number;
  interest_rate?: number;
  credit_limit?: number;
  total_amount?: number;
  total_installments?: number;
  installments_paid?: number;
  card_image_url?: string | null;
  hide_from_net_worth?: boolean;
  last_synced_at?: string | null;
  created_at?: string;
}

export interface WoodFiRawInvestment {
  id: string;
  name: string;
  type?: string;
  category?: string;
  asset_class?: string;
  symbol?: string;
  current_value: number;
  cost_basis?: number;
  monthly_contribution?: number | null;
  monthly_percent_increase?: number | null;
  logo_url?: string | null;
  hide_from_net_worth?: boolean;
  last_synced_at?: string | null;
  created_at?: string;
}

export interface WoodFiRawStore {
  transactions: WoodFiRawTransaction[];
  debts: WoodFiRawDebt[];
  investments: WoodFiRawInvestment[];
  snapshots?: Record<string, unknown>[];
}

// Restrained, harmonious WoodOS palette (matches Schedule, Sleep, Weight, Books, Notes)
export const WOODFI_CATEGORY_COLORS: Record<string, string> = {
  Housing: "#5AD6C9",        // WoodOS Teal
  Debt: "#F0A663",           // WoodOS Amber
  Groceries: "#8EC65A",      // WoodOS Sage
  Shopping: "#B594F5",       // WoodOS Lavender
  Entertainment: "#F294C2",  // WoodOS Pink
  "Food & Dining": "#E56B6F",// Soft Coral
  Transportation: "#7AA7F7", // Soft Calendar Blue
  Utilities: "#D4B86A",      // Soft Warm Gold
  Healthcare: "#8AD4B5",     // Soft Mint
  Pets: "#D89BE8",           // Soft Orchid
  Miscellaneous: "#7A7A82",  // Muted Slate
  income: "#8EC65A",         // WoodOS Sage
};

export const DEFAULT_CREDIT_CARD_APR = 24.99;

export const KNOWN_CARD_APRS: Record<string, number> = {
  "chase sapphire": 27.24,
  amazon: 27.99,
  apple: 24.24,
  bilt: 25.49,
  "chase freedom": 24.99,
  robinhood: 24.99,
  "robinhood gold": 24.99,
};

export function getStandardCardApr(cardName?: string | null): number {
  if (!cardName) return DEFAULT_CREDIT_CARD_APR;
  const lower = cardName.toLowerCase().trim();
  for (const [key, apr] of Object.entries(KNOWN_CARD_APRS)) {
    if (lower.includes(key)) return apr;
  }
  return DEFAULT_CREDIT_CARD_APR;
}

export function getDebtApr(debt: {
  name?: string;
  interest_rate?: number | null;
  type?: string;
}): number {
  if (debt.type && debt.type !== "Credit cards") return 0;
  if (
    debt.interest_rate !== undefined &&
    debt.interest_rate !== null &&
    debt.interest_rate > 0
  ) {
    return debt.interest_rate <= 1
      ? Number((debt.interest_rate * 100).toFixed(2))
      : Number(debt.interest_rate);
  }
  return getStandardCardApr(debt.name);
}

export function calculateMonthlyInterest(balance: number, apr: number): number {
  if (balance <= 0 || apr <= 0) return 0;
  return Number(((balance * (apr / 100)) / 12).toFixed(2));
}

export function calculateInstallmentMonthlyPayment(debt: {
  total_amount?: number | null;
  total_installments?: number | null;
  starting_balance?: number | null;
  balance?: number | null;
  minimum_payment?: number | null;
}): number {
  const total =
    Number(debt.total_amount) ||
    Number(debt.starting_balance) ||
    Number(debt.balance) ||
    0;
  const totalInstallments = Number(debt.total_installments) || 0;
  if (totalInstallments > 0 && total > 0) {
    return Number((total / totalInstallments).toFixed(2));
  }
  return Number(debt.minimum_payment) || 0;
}

export function isInstallmentCompleted(debt: {
  type?: string;
  total_installments?: number | null;
  installments_paid?: number | null;
  balance?: number | null;
}): boolean {
  if (debt.type !== "Installments") return false;
  const total = Number(debt.total_installments) || 0;
  const paid = Number(debt.installments_paid) || 0;
  if (total > 0 && paid >= total) return true;
  if (debt.balance !== undefined && Number(debt.balance) <= 0 && paid > 0) return true;
  return false;
}

function projectTransactionsForFuture(
  transactions: WoodFiRawTransaction[],
  debts: WoodFiRawDebt[],
  projectedMonths: number
): WoodFiRawTransaction[] {
  if (projectedMonths <= 0) return transactions;

  const projectedDebtMap = new Map<
    string,
    { isPaidOff: boolean; projectedBalance: number; projectedInterest: number; debtName: string }
  >();

  for (const d of debts) {
    const baseBalance = Number(d.balance) || 0;
    let isPaidOff = false;
    let projectedBalance = baseBalance;
    let projectedInterest = 0;

    if (d.type === "Installments") {
      const totalAmount = Number(d.total_amount) || Number(d.starting_balance) || baseBalance;
      const totalInstallments = Number(d.total_installments) || 0;
      const installmentsPaid = Number(d.installments_paid) || 0;
      const monthlyPayment =
        totalInstallments > 0
          ? totalAmount / totalInstallments
          : Number(d.minimum_payment) || 0;
      const projectedPaid = installmentsPaid + projectedMonths;
      projectedBalance = Math.max(0, totalAmount - projectedPaid * monthlyPayment);
      if (
        (totalInstallments > 0 && projectedPaid >= totalInstallments) ||
        (projectedBalance <= 0 && projectedPaid > 0)
      ) {
        isPaidOff = true;
      }
    } else {
      const payment = Number(d.minimum_payment) || 0;
      if (payment > 0 && baseBalance > 0) {
        projectedBalance = Math.max(0, baseBalance - payment * projectedMonths);
        if (projectedBalance <= 0) isPaidOff = true;
      } else if (baseBalance <= 0) {
        isPaidOff = true;
      }
      if (d.type === "Credit cards" && !isPaidOff && projectedBalance > 0) {
        const apr = getDebtApr(d);
        projectedInterest = calculateMonthlyInterest(projectedBalance, apr);
      }
    }

    projectedDebtMap.set(d.id, {
      isPaidOff,
      projectedBalance,
      projectedInterest,
      debtName: d.name,
    });
  }

  const out: WoodFiRawTransaction[] = [];
  for (const tx of transactions) {
    const linkedId = tx.linked_debt_id;

    if (typeof linkedId === "string" && linkedId.endsWith("_interest")) {
      const debtId = linkedId.replace(/_interest$/, "");
      const state = projectedDebtMap.get(debtId);
      if (!state || state.isPaidOff || state.projectedInterest <= 0) continue;
      out.push({ ...tx, amount: state.projectedInterest });
      continue;
    }

    if (typeof tx.description === "string" && tx.description.startsWith("Interest: ")) {
      const cardName = tx.description.replace(/^Interest:\s*/, "").toLowerCase();
      let handled = false;
      let drop = false;
      let updatedAmt = tx.amount;
      for (const state of projectedDebtMap.values()) {
        if (state.debtName.toLowerCase() === cardName) {
          handled = true;
          if (state.isPaidOff || state.projectedInterest <= 0) {
            drop = true;
          } else {
            updatedAmt = state.projectedInterest;
          }
          break;
        }
      }
      if (drop) continue;
      if (handled) {
        out.push({ ...tx, amount: updatedAmt });
        continue;
      }
    }

    if (linkedId) {
      const state = projectedDebtMap.get(linkedId);
      if (state) {
        if (state.isPaidOff) continue;
        out.push(tx);
        continue;
      }
    }

    if (typeof tx.description === "string" && tx.description.startsWith("Debt Payment: ")) {
      const debtName = tx.description.replace(/^Debt Payment:\s*/, "").toLowerCase();
      let drop = false;
      for (const state of projectedDebtMap.values()) {
        if (state.debtName.toLowerCase() === debtName && state.isPaidOff) {
          drop = true;
          break;
        }
      }
      if (drop) continue;
    }

    out.push(tx);
  }
  return out;
}

export function computeWoodFiDashboard(store: WoodFiRawStore, projectedMonths = 0) {
  const now = new Date();
  const baseYear = now.getFullYear();
  const baseMonth = now.getMonth() + 1;

  const targetDate = new Date(baseYear, baseMonth - 1 + projectedMonths, 1);
  const targetYear = targetDate.getFullYear();
  const targetMonth = targetDate.getMonth() + 1;
  const startDate = `${targetYear}-${String(targetMonth).padStart(2, "0")}-01`;
  const nextMonth = targetMonth === 12 ? 1 : targetMonth + 1;
  const nextYear = targetMonth === 12 ? targetYear + 1 : targetYear;
  const endDate = `${nextYear}-${String(nextMonth).padStart(2, "0")}-01`;

  const rawDebts = store.debts || [];
  const rawInvestments = store.investments || [];
  const rawTransactions = store.transactions || [];

  const nonDeletedBase = rawTransactions.filter((t) => !t.deleted);
  const baseActiveTx = nonDeletedBase.filter(
    (t) =>
      (t.is_recurring ||
        (t.date >= `${baseYear}-${String(baseMonth).padStart(2, "0")}-01` &&
          t.date <
            `${baseMonth === 12 ? baseYear + 1 : baseYear}-${String(
              baseMonth === 12 ? 1 : baseMonth + 1
            ).padStart(2, "0")}-01`)) &&
      !t.covered_by_expense
  );

  // If current month has no dated non-recurring items, recurring items still apply
  const projectedActivePool = projectTransactionsForFuture(
    nonDeletedBase.filter(
      (t) => t.is_recurring || (t.date >= startDate && t.date < endDate)
    ),
    rawDebts,
    projectedMonths
  );
  const countedTx = projectedActivePool.filter((t) => !t.covered_by_expense);

  const monthlyIncome = countedTx
    .filter((t) => t.type.toLowerCase() === "income")
    .reduce((sum, t) => sum + Number(t.amount || 0), 0);

  const monthlyExpenses = countedTx
    .filter((t) => t.type.toLowerCase() !== "income")
    .reduce((sum, t) => sum + Number(t.amount || 0), 0);

  const monthlySurplus = monthlyIncome - monthlyExpenses;

  const baseIncome = baseActiveTx
    .filter((t) => t.type.toLowerCase() === "income")
    .reduce((sum, t) => sum + Number(t.amount || 0), 0);
  const baseExpenses = baseActiveTx
    .filter((t) => t.type.toLowerCase() !== "income")
    .reduce((sum, t) => sum + Number(t.amount || 0), 0);
  const baseSurplus = baseIncome - baseExpenses;

  const catTotals: Record<string, number> = {};
  for (const t of countedTx) {
    if (t.type.toLowerCase() === "income") continue;
    const key = t.type || "Miscellaneous";
    catTotals[key] = (catTotals[key] || 0) + Number(t.amount || 0);
  }

  const expenseCategories = Object.entries(catTotals)
    .map(([name, amount]) => ({
      name,
      amount,
      hexColor: WOODFI_CATEGORY_COLORS[name] || "#A3A3A3",
    }))
    .sort((a, b) => b.amount - a.amount);

  const debts = rawDebts.map((d) => {
    const baseBalance = Number(d.balance || 0);
    const totalAmount = Number(d.total_amount || d.starting_balance || baseBalance);
    const startingBalance = Math.max(totalAmount, baseBalance);
    const totalInstallments = Number(d.total_installments || 0);
    const baseInstallmentsPaid = Number(d.installments_paid || 0);
    let minimumPayment = Number(d.minimum_payment || 0);
    let baseMonthsRemaining =
      minimumPayment > 0 && baseBalance > 0 ? Math.ceil(baseBalance / minimumPayment) : 0;

    if (d.type === "Installments") {
      minimumPayment = calculateInstallmentMonthlyPayment(d);
      if (totalInstallments > 0) {
        baseMonthsRemaining = Math.max(0, totalInstallments - baseInstallmentsPaid);
      }
    }

    const projectedBalance =
      projectedMonths > 0
        ? Math.max(0, baseBalance - minimumPayment * projectedMonths)
        : baseBalance;
    const projectedInstallmentsPaid =
      d.type === "Installments" && projectedMonths > 0
        ? Math.min(totalInstallments || baseInstallmentsPaid + projectedMonths, baseInstallmentsPaid + projectedMonths)
        : baseInstallmentsPaid;
    const monthsRemaining = Math.max(0, baseMonthsRemaining - projectedMonths);
    const apr = getDebtApr(d);
    const monthlyInterest =
      d.type === "Credit cards" ? calculateMonthlyInterest(projectedBalance, apr) : 0;

    return {
      id: String(d.id),
      name: String(d.name || "Debt"),
      type: String(d.type || "Miscellaneous"),
      balance: projectedBalance,
      baseBalance,
      startingBalance,
      totalAmount,
      minimumPayment,
      interestRate: apr,
      monthlyInterest,
      creditLimit: Number(d.credit_limit || 0),
      totalInstallments,
      installmentsPaid: projectedInstallmentsPaid,
      baseInstallmentsPaid,
      cardImageUrl: d.card_image_url || null,
      hideFromNetWorth: Boolean(d.hide_from_net_worth),
      monthsRemaining,
      baseMonthsRemaining,
      isPaid: projectedMonths > 0 && projectedBalance <= 0 && baseBalance > 0,
      lastSyncedAt: d.last_synced_at || null,
    };
  });

  // Accumulated surplus over projectedMonths (rolling in freed debt payments)
  let projectedSurplusAccumulated = monthlySurplus;
  if (projectedMonths > 0) {
    projectedSurplusAccumulated = 0;
    for (let m = 1; m <= projectedMonths; m++) {
      let sThisMonth = baseSurplus;
      for (const d of debts) {
        if (d.baseBalance > 0 && d.minimumPayment > 0 && m > d.baseMonthsRemaining) {
          sThisMonth += d.minimumPayment;
        }
      }
      projectedSurplusAccumulated += sThisMonth;
    }
  }

  const investments = rawInvestments.map((i) => {
    const baseVal = Number(i.current_value || 0);
    const contr = Number(i.monthly_contribution || 0);
    const pct = Number(i.monthly_percent_increase || 0);
    let val = baseVal;
    if (projectedMonths > 0) {
      if (pct > 0) {
        const r = pct / 100;
        val =
          baseVal * Math.pow(1 + r, projectedMonths) +
          (contr > 0 ? contr * ((Math.pow(1 + r, projectedMonths) - 1) / r) : 0);
      } else {
        val = baseVal + contr * projectedMonths;
      }
    }
    const resolvedType = i.type || (i.asset_class === "Cash" ? "Liquid" : i.asset_class) || i.category || "Stocks";
    return {
      id: String(i.id),
      name: String(i.name || "Account"),
      category: String(resolvedType),
      type: String(resolvedType),
      symbol: i.symbol || "",
      currentValue: val,
      baseCurrentValue: baseVal,
      monthlyContribution: contr,
      monthlyPercentIncrease: pct,
      logoUrl: i.logo_url || null,
      hideFromNetWorth: Boolean(i.hide_from_net_worth),
      lastSyncedAt: i.last_synced_at || null,
    };
  });

  const totalDebt = debts.reduce((s, d) => (d.hideFromNetWorth ? s : s + d.balance), 0);
  const totalAssets = investments.reduce(
    (s, i) => (i.hideFromNetWorth ? s : s + i.currentValue),
    0
  );
  const netWorth =
    projectedMonths > 0
      ? totalAssets - totalDebt + projectedSurplusAccumulated
      : totalAssets - totalDebt;

  // All transactions (including soft-deleted so UI can show Deleted Items + Put back)
  const projectedAll = [
    ...projectTransactionsForFuture(nonDeletedBase, rawDebts, projectedMonths),
    ...rawTransactions.filter((t) => t.deleted),
  ];

  const recentTransactions = projectedAll
    .slice()
    .sort((a, b) => {
      const dayA = new Date(`${a.date}T12:00:00`).getDate() || 0;
      const dayB = new Date(`${b.date}T12:00:00`).getDate() || 0;
      return dayA - dayB;
    })
    .map((t) => ({
      id: String(t.id),
      description: String(t.description || "Transaction"),
      type: String(t.type || "Miscellaneous"),
      amount: Number(t.amount || 0),
      date: String(t.date || ""),
      isRecurring: Boolean(t.is_recurring),
      paymentMethod: String(t.payment_method || "N/A"),
      coveredByExpense: Boolean(t.covered_by_expense),
      logoUrl: t.logo_url || null,
      linkedDebtId: t.linked_debt_id || null,
      deleted: Boolean(t.deleted),
    }));

  return {
    netWorth,
    monthlyIncome,
    monthlyExpenses,
    monthlySurplus,
    projectedSurplusAccumulated,
    projectedMonths,
    targetMonth,
    targetYear,
    totalDebt,
    totalAssets,
    expenseCategories,
    debts,
    investments,
    recentTransactions,
    raw: store,
    lastUpdated: now.toISOString(),
  };
}

export const SAMPLE_WOODFI_STORE: WoodFiRawStore = {
  transactions: [
    {
      id: "t1",
      description: "Paycheck Deposit",
      type: "income",
      amount: 5700,
      date: "2026-12-15",
      is_recurring: true,
      logo_url: "/logos/shopify.png",
      payment_method: "N/A",
    },
    {
      id: "t2",
      description: "Spotify",
      type: "Entertainment",
      amount: 18.99,
      date: "2026-12-13",
      is_recurring: true,
      logo_url: "/logos/spotify.png",
      payment_method: "Chase Sapphire",
    },
    {
      id: "t3",
      description: "Rent",
      type: "Housing",
      amount: 2850,
      date: "2026-12-01",
      is_recurring: true,
      logo_url: "/logos/bilt-rent-logo.png",
      payment_method: "Bilt",
    },
  ],
  debts: [
    {
      id: "d1",
      name: "Chase Sapphire",
      type: "Credit cards",
      balance: 4200,
      starting_balance: 6500,
      minimum_payment: 450,
      credit_limit: 15000,
      interest_rate: 27.24,
      card_image_url: "/credit-cards/chase-sapphire-credit.png",
    },
  ],
  investments: [
    {
      id: "i1",
      name: "Empower 401(k)",
      type: "ETFs",
      symbol: "VOO",
      current_value: 96400,
      monthly_contribution: 1250,
      monthly_percent_increase: 0.7,
      logo_url: "/logos/empower.png",
    },
  ],
  snapshots: [],
};
