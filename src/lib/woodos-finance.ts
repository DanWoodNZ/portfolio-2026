export interface WoodFiRawTransaction {
  id: string;
  description: string;
  type: string;
  date: string;
  amount: number;
  is_recurring?: boolean;
  payment_method?: string;
  covered_by_expense?: boolean;
  linked_debt_id?: string;
  deleted?: boolean;
  created_at?: string;
}

export interface WoodFiRawDebt {
  id: string;
  name: string;
  type: "Credit cards" | "Installments" | "Loans" | string;
  balance: number;
  starting_balance?: number;
  total_amount?: number;
  interest_rate?: number;
  minimum_payment?: number;
  credit_limit?: number;
  total_installments?: number;
  installments_paid?: number;
  hide_from_net_worth?: boolean;
  created_at?: string;
}

export interface WoodFiRawInvestment {
  id: string;
  name: string;
  symbol?: string;
  type?: string;
  category?: string;
  asset_class?: string;
  current_value: number;
  cost_basis?: number;
  monthly_contribution?: number;
  monthly_percent_increase?: number;
  hide_from_net_worth?: boolean;
  created_at?: string;
}

export interface WoodFiRawStore {
  transactions: WoodFiRawTransaction[];
  debts: WoodFiRawDebt[];
  investments: WoodFiRawInvestment[];
  snapshots?: Record<string, unknown>[];
}

export const WOODFI_CATEGORY_COLORS: Record<string, string> = {
  Debt: "#FC8142",
  Entertainment: "#805AB4",
  Groceries: "#73A477",
  Healthcare: "#E9B90D",
  Housing: "#96EDE0",
  Miscellaneous: "#888474",
  Shopping: "#5272CD",
  Transportation: "#F4DBD3",
  Utilities: "#AE2D47",
  "Food & Dining": "#C2410C",
  Pets: "#BE185D",
};

export function computeWoodFiDashboard(store: WoodFiRawStore, projectedMonths = 0) {
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth() + 1;
  const startDate = `${year}-${String(month).padStart(2, "0")}-01`;
  const nextMonth = month === 12 ? 1 : month + 1;
  const nextYear = month === 12 ? year + 1 : year;
  const endDate = `${nextYear}-${String(nextMonth).padStart(2, "0")}-01`;

  const allTx = (store.transactions || []).filter((t) => !t.deleted);
  const activeMonthTx = allTx.filter(
    (t) => (t.is_recurring || (t.date >= startDate && t.date < endDate)) && !t.covered_by_expense
  );

  const monthlyIncome = activeMonthTx
    .filter((t) => t.type.toLowerCase() === "income")
    .reduce((sum, t) => sum + Number(t.amount || 0), 0);

  const monthlyExpenses = activeMonthTx
    .filter((t) => t.type.toLowerCase() !== "income")
    .reduce((sum, t) => sum + Number(t.amount || 0), 0);

  const monthlySurplus = monthlyIncome - monthlyExpenses;

  const catTotals: Record<string, number> = {};
  for (const t of activeMonthTx) {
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

  const debts = (store.debts || []).map((d) => {
    const baseBalance = Number(d.balance || 0);
    const startingBalance = Math.max(
      Number(d.starting_balance || d.total_amount || baseBalance),
      baseBalance
    );
    let minimumPayment = Number(d.minimum_payment || 0);
    let monthsRemaining = minimumPayment > 0 ? Math.ceil(baseBalance / minimumPayment) : 0;

    if (d.type === "Installments") {
      const total = Number(d.total_installments || 0);
      const paid = Number(d.installments_paid || 0);
      const totalAmt = Number(d.total_amount || d.starting_balance || baseBalance);
      if (total > 0) {
        minimumPayment = Number((totalAmt / total).toFixed(2));
        monthsRemaining = Math.max(0, total - paid);
      }
    }

    const projectedBalance =
      projectedMonths > 0
        ? Math.max(0, baseBalance - minimumPayment * projectedMonths)
        : baseBalance;

    return {
      id: String(d.id),
      name: String(d.name || "Debt"),
      type: String(d.type || "Debt"),
      balance: projectedBalance,
      startingBalance,
      minimumPayment,
      interestRate: Number(d.interest_rate || 0),
      monthsRemaining: Math.max(0, monthsRemaining - projectedMonths),
      hideFromNetWorth: Boolean(d.hide_from_net_worth),
    };
  });

  const investments = (store.investments || []).map((i) => {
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
    return {
      id: String(i.id),
      name: String(i.name || "Account"),
      category: String(i.category || i.type || i.asset_class || "Investment"),
      currentValue: val,
      monthlyContribution: contr,
      hideFromNetWorth: Boolean(i.hide_from_net_worth),
    };
  });

  const totalDebt = debts.reduce((s, d) => (d.hideFromNetWorth ? s : s + d.balance), 0);
  const totalAssets = investments.reduce((s, i) => (i.hideFromNetWorth ? s : s + i.currentValue), 0);
  const accumulatedSurplus = projectedMonths > 0 ? monthlySurplus * projectedMonths : 0;
  const netWorth = totalAssets - totalDebt + accumulatedSurplus;

  const recentTransactions = allTx
    .slice()
    .sort((a, b) => (a.date < b.date ? 1 : -1))
    .slice(0, 60)
    .map((t) => ({
      id: String(t.id),
      description: String(t.description || "Transaction"),
      type: String(t.type || "Miscellaneous"),
      amount: Number(t.amount || 0),
      date: String(t.date || ""),
      isRecurring: Boolean(t.is_recurring),
    }));

  return {
    netWorth,
    monthlyIncome,
    monthlyExpenses,
    monthlySurplus,
    totalDebt,
    totalAssets,
    expenseCategories,
    debts: debts.map((d) => ({
      id: d.id,
      name: d.name,
      type: d.type,
      balance: d.balance,
      startingBalance: d.startingBalance,
      minimumPayment: d.minimumPayment,
      interestRate: d.interestRate,
      monthsRemaining: d.monthsRemaining,
    })),
    investments: investments.map((i) => ({
      id: i.id,
      name: i.name,
      category: i.category,
      currentValue: i.currentValue,
      monthlyContribution: i.monthlyContribution,
    })),
    recentTransactions,
    raw: store,
    lastUpdated: now.toISOString(),
  };
}

export const SAMPLE_WOODFI_STORE: WoodFiRawStore = {
  transactions: [
    { id: "t1", description: "Paycheck Deposit", type: "income", amount: 5700, date: "2026-12-15", is_recurring: true },
    { id: "t2", description: "Paycheck Deposit", type: "income", amount: 5700, date: "2026-12-01", is_recurring: true },
    { id: "t3", description: "Mortgage & HOA", type: "Housing", amount: 2850, date: "2026-12-01", is_recurring: true },
    { id: "t4", description: "Whole Foods Market", type: "Groceries", amount: 940, date: "2026-12-18", is_recurring: true },
    { id: "t5", description: "Debt Payment: Auto Loan", type: "Debt", amount: 520, date: "2026-12-10", is_recurring: true },
    { id: "t6", description: "Utilities & Fiber", type: "Utilities", amount: 390, date: "2026-12-05", is_recurring: true },
  ],
  debts: [
    { id: "d1", name: "Auto Loan", type: "Loans", balance: 18400, starting_balance: 26000, minimum_payment: 520, interest_rate: 4.9 },
    { id: "d2", name: "Sapphire Reserve", type: "Credit cards", balance: 4200, starting_balance: 6500, minimum_payment: 450, interest_rate: 21.4 },
    { id: "d3", name: "Home Improvement", type: "Installments", balance: 5800, starting_balance: 9600, minimum_payment: 450, total_installments: 24, installments_paid: 11 },
  ],
  investments: [
    { id: "i1", name: "401(k) Retirement", type: "Stocks", current_value: 96400, monthly_contribution: 1250, monthly_percent_increase: 0.6 },
    { id: "i2", name: "Brokerage Index", type: "Stocks", current_value: 48250, monthly_contribution: 600, monthly_percent_increase: 0.6 },
    { id: "i3", name: "High-Yield Savings", type: "Liquid", current_value: 26400, monthly_contribution: 400, monthly_percent_increase: 0.35 },
  ],
  snapshots: [],
};
