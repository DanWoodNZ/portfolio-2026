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

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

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
  if (debt.type === "Installments") return 0;
  if (
    debt.interest_rate !== undefined &&
    debt.interest_rate !== null &&
    debt.interest_rate > 0
  ) {
    return debt.interest_rate <= 1
      ? Number((debt.interest_rate * 100).toFixed(2))
      : Number(debt.interest_rate);
  }
  // Only default to standard card APR for Credit cards; Loans default to 0% unless explicitly set
  if (!debt.type || debt.type === "Credit cards") {
    return getStandardCardApr(debt.name);
  }
  return 0;
}

export function calculateMonthlyInterest(balance: number, apr: number): number {
  if (balance <= 0 || apr <= 0) return 0;
  return round2((balance * (apr / 100)) / 12);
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
    return round2(total / totalInstallments);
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

interface MonthlyDebtStep {
  /** Ending balance after this month's interest + payment */
  balance: number;
  /** Monthly interest accrued on start-of-month balance */
  interest: number;
  /** Principal paid down during this month */
  principal: number;
  /** Total actual cash payment made during this month (interest + principal) */
  totalPayment: number;
  /** True once balance reaches $0 */
  isPaidOff: boolean;
  installmentsPaid: number;
}

interface SimulatedDebt {
  raw: WoodFiRawDebt;
  baseBalance: number;
  totalAmount: number;
  startingBalance: number;
  totalInstallments: number;
  baseInstallmentsPaid: number;
  minimumPayment: number;
  apr: number;
  baseMonthsRemaining: number;
  neverPaysOff: boolean;
  /** Index 0 = current month (now), Index m = after m months of compound amortization */
  steps: MonthlyDebtStep[];
}

/**
 * Single source-of-truth month-by-month compound amortization simulator.
 * - Credit cards & APR loans accrue monthly interest = balance * (APR/100) / 12.
 * - Each monthly payment covers accrued interest first, with the remainder reducing principal.
 * - Final payoff month automatically caps totalPayment to remaining balance + interest.
 * - Installments follow exact remaining count (0% APR).
 */
function simulateDebtSchedule(d: WoodFiRawDebt, horizonMonths: number): SimulatedDebt {
  const baseBalance = Math.max(0, Number(d.balance || 0));
  const totalAmount = Math.max(0, Number(d.total_amount || d.starting_balance || baseBalance));
  const startingBalance = Math.max(totalAmount, baseBalance);
  const totalInstallments = Math.max(0, Math.round(Number(d.total_installments || 0)));
  const baseInstallmentsPaid = Math.max(0, Math.round(Number(d.installments_paid || 0)));
  const apr = getDebtApr(d);
  const monthlyRate = apr > 0 ? apr / 100 / 12 : 0;

  let minimumPayment = Math.max(0, Number(d.minimum_payment || 0));
  if (d.type === "Installments") {
    minimumPayment = calculateInstallmentMonthlyPayment(d);
  }

  // Month 0 snapshot (current state before future months advance)
  const month0Interest = apr > 0 && baseBalance > 0 ? round2(baseBalance * monthlyRate) : 0;
  const month0TotalDue = round2(baseBalance + month0Interest);
  const month0Payment =
    baseBalance > 0 && minimumPayment > 0 ? Math.min(minimumPayment, month0TotalDue) : 0;
  const month0Principal =
    month0Payment > 0 ? Math.max(0, round2(month0Payment - month0Interest)) : 0;

  const steps: MonthlyDebtStep[] = [
    {
      balance: baseBalance,
      interest: month0Interest,
      principal: month0Principal,
      totalPayment: month0Payment,
      isPaidOff:
        baseBalance <= 0.005 ||
        (d.type === "Installments" && totalInstallments > 0 && baseInstallmentsPaid >= totalInstallments),
      installmentsPaid: baseInstallmentsPaid,
    },
  ];

  // Exact payoff count calculation (simulates up to 600 months = 50 years)
  let baseMonthsRemaining = 0;
  let neverPaysOff = false;

  if (d.type === "Installments") {
    if (totalInstallments > 0) {
      baseMonthsRemaining = Math.max(0, totalInstallments - baseInstallmentsPaid);
    } else if (minimumPayment > 0 && baseBalance > 0) {
      baseMonthsRemaining = Math.ceil(baseBalance / minimumPayment);
    }

    let prevBal = baseBalance;
    for (let m = 1; m <= horizonMonths; m++) {
      const nextPaid =
        totalInstallments > 0
          ? Math.min(totalInstallments, baseInstallmentsPaid + m)
          : baseInstallmentsPaid + m;
      const alreadyPaid = prevBal <= 0.005 || (totalInstallments > 0 && baseInstallmentsPaid + m - 1 >= totalInstallments);
      if (alreadyPaid) {
        steps.push({
          balance: 0,
          interest: 0,
          principal: 0,
          totalPayment: 0,
          isPaidOff: true,
          installmentsPaid: nextPaid,
        });
        prevBal = 0;
      } else {
        const nextBal =
          totalInstallments > 0
            ? Math.max(0, round2(totalAmount - nextPaid * minimumPayment))
            : Math.max(0, round2(prevBal - minimumPayment));
        const actualPay = round2(Math.max(0, prevBal - nextBal));
        const paidNow = nextBal <= 0.005 || (totalInstallments > 0 && nextPaid >= totalInstallments);
        steps.push({
          balance: paidNow ? 0 : nextBal,
          interest: 0,
          principal: actualPay,
          totalPayment: actualPay,
          isPaidOff: paidNow,
          installmentsPaid: nextPaid,
        });
        prevBal = paidNow ? 0 : nextBal;
      }
    }
  } else {
    // Credit cards, Loans, Miscellaneous: true compound monthly amortization
    const maxSim = Math.max(horizonMonths, 600);
    let bal = baseBalance;
    let paidAtMonth: number | null = bal <= 0.005 ? 0 : null;

    if (bal > 0.005 && minimumPayment > 0 && monthlyRate > 0) {
      const firstInterest = bal * monthlyRate;
      if (minimumPayment <= firstInterest + 0.005) {
        neverPaysOff = true;
      }
    }

    for (let m = 1; m <= maxSim; m++) {
      if (bal <= 0.005) {
        if (m <= horizonMonths) {
          steps.push({
            balance: 0,
            interest: 0,
            principal: 0,
            totalPayment: 0,
            isPaidOff: true,
            installmentsPaid: 0,
          });
        }
        if (m > horizonMonths && paidAtMonth !== null) break;
        continue;
      }

      const interest = monthlyRate > 0 ? round2(bal * monthlyRate) : 0;
      const totalDue = round2(bal + interest);
      const actualPayment = minimumPayment > 0 ? Math.min(minimumPayment, totalDue) : 0;
      const nextBal = Math.max(0, round2(totalDue - actualPayment));
      const principal = Math.max(0, round2(actualPayment - interest));
      const paidNow = nextBal <= 0.005;

      if (paidNow && paidAtMonth === null) {
        paidAtMonth = m;
      }

      if (m <= horizonMonths) {
        steps.push({
          balance: paidNow ? 0 : nextBal,
          interest,
          principal,
          totalPayment: actualPayment,
          isPaidOff: paidNow,
          installmentsPaid: 0,
        });
      }

      bal = paidNow ? 0 : nextBal;
      if (m > horizonMonths && (paidAtMonth !== null || neverPaysOff || minimumPayment <= 0)) {
        break;
      }
    }

    if (neverPaysOff || minimumPayment <= 0) {
      baseMonthsRemaining = 0;
    } else if (paidAtMonth !== null) {
      baseMonthsRemaining = paidAtMonth;
    } else {
      baseMonthsRemaining = 600;
    }
  }

  return {
    raw: d,
    baseBalance,
    totalAmount,
    startingBalance,
    totalInstallments,
    baseInstallmentsPaid,
    minimumPayment,
    apr,
    baseMonthsRemaining,
    neverPaysOff,
    steps,
  };
}

function projectTransactionsForMonth(
  transactions: WoodFiRawTransaction[],
  simDebts: SimulatedDebt[],
  monthIndex: number
): WoodFiRawTransaction[] {
  const byId = new Map<string, SimulatedDebt>();
  const byName = new Map<string, SimulatedDebt>();
  for (const s of simDebts) {
    byId.set(s.raw.id, s);
    byName.set(String(s.raw.name || "").toLowerCase().trim(), s);
  }

  // Detect which debts have a separate Interest transaction in the ledger so we NEVER double-count
  // interest on top of the total monthly payment.
  const hasSeparateInterestTx = new Set<string>();
  for (const tx of transactions) {
    const linkedId = tx.linked_debt_id;
    if (typeof linkedId === "string" && linkedId.endsWith("_interest")) {
      hasSeparateInterestTx.add(linkedId.replace(/_interest$/, ""));
    } else if (typeof tx.description === "string" && tx.description.startsWith("Interest: ")) {
      const cardName = tx.description.replace(/^Interest:\s*/, "").toLowerCase().trim();
      const matched = byName.get(cardName);
      if (matched) hasSeparateInterestTx.add(matched.raw.id);
    }
  }

  const out: WoodFiRawTransaction[] = [];

  for (const tx of transactions) {
    const linkedId = tx.linked_debt_id;

    // 1. Linked Interest transaction
    if (typeof linkedId === "string" && linkedId.endsWith("_interest")) {
      const debtId = linkedId.replace(/_interest$/, "");
      const sim = byId.get(debtId);
      if (!sim) continue;
      const step = sim.steps[Math.min(monthIndex, sim.steps.length - 1)];
      // Interest paid this month is capped at actual payment if negative-amortizing
      const effectiveInterest =
        step.totalPayment > 0 ? Math.min(step.interest, step.totalPayment) : step.interest;
      if (effectiveInterest <= 0.005 || (monthIndex > 0 && step.totalPayment <= 0)) continue;
      out.push({ ...tx, amount: round2(effectiveInterest) });
      continue;
    }

    if (typeof tx.description === "string" && tx.description.startsWith("Interest: ")) {
      const cardName = tx.description.replace(/^Interest:\s*/, "").toLowerCase().trim();
      const sim = byName.get(cardName);
      if (sim) {
        const step = sim.steps[Math.min(monthIndex, sim.steps.length - 1)];
        const effectiveInterest =
          step.totalPayment > 0 ? Math.min(step.interest, step.totalPayment) : step.interest;
        if (effectiveInterest <= 0.005 || (monthIndex > 0 && step.totalPayment <= 0)) continue;
        out.push({ ...tx, amount: round2(effectiveInterest) });
        continue;
      }
    }

    // 2. Linked Debt Payment transaction
    let matchedDebt: SimulatedDebt | undefined;
    if (linkedId && !linkedId.endsWith("_interest")) {
      matchedDebt = byId.get(linkedId);
    } else if (typeof tx.description === "string" && tx.description.startsWith("Debt Payment: ")) {
      const debtName = tx.description.replace(/^Debt Payment:\s*/, "").toLowerCase().trim();
      matchedDebt = byName.get(debtName);
    }

    if (matchedDebt) {
      const step = matchedDebt.steps[Math.min(monthIndex, matchedDebt.steps.length - 1)];
      if (step.totalPayment <= 0.005) continue;
      // If a separate Interest row exists for this card, show principal here so
      // Debt Payment (principal) + Interest = Exact Total Monthly Payment (no double-counting!)
      const hasIntRow = hasSeparateInterestTx.has(matchedDebt.raw.id) && step.interest > 0.005;
      const amt = hasIntRow ? step.principal : step.totalPayment;
      if (amt <= 0.005) continue;
      out.push({ ...tx, amount: round2(amt) });
      continue;
    }

    out.push(tx);
  }

  return out;
}

/**
 * Keeps linked recurring Debt Payment and Interest transactions aligned whenever
 * a debt is added, updated, or deleted in WoodOS.
 */
export function syncLinkedDebtTransactions(store: WoodFiRawStore, debt: WoodFiRawDebt): void {
  const desc = `Debt Payment: ${debt.name}`;
  const existingIdx = store.transactions.findIndex((t) => t.linked_debt_id === debt.id);

  let monthlyAmount = Number(debt.minimum_payment) || 0;
  let isCompleted = false;

  if (debt.type === "Installments") {
    monthlyAmount = calculateInstallmentMonthlyPayment(debt);
    if (isInstallmentCompleted(debt)) isCompleted = true;
  } else if (Number(debt.balance) <= 0) {
    isCompleted = true;
  }

  if (isCompleted || monthlyAmount <= 0) {
    if (existingIdx !== -1) store.transactions.splice(existingIdx, 1);
  } else if (existingIdx !== -1) {
    store.transactions[existingIdx] = {
      ...store.transactions[existingIdx],
      amount: monthlyAmount,
      description: desc,
      logo_url: debt.card_image_url ?? null,
      type: "Debt",
      deleted: false,
    };
  } else {
    store.transactions.push({
      id: `tx-debt-${debt.id}`,
      description: desc,
      type: "Debt",
      date: new Date().toISOString().slice(0, 10),
      is_recurring: true,
      payment_method: "Debt Payment",
      amount: monthlyAmount,
      covered_by_expense: false,
      linked_debt_id: debt.id,
      logo_url: debt.card_image_url ?? null,
      deleted: false,
      created_at: new Date().toISOString(),
    });
  }

  const interestLinkedId = `${debt.id}_interest`;
  const existingIntIdx = store.transactions.findIndex(
    (t) => t.linked_debt_id === interestLinkedId
  );
  const apr = getDebtApr(debt);
  const monthlyInterest =
    !isCompleted && apr > 0 ? calculateMonthlyInterest(Number(debt.balance) || 0, apr) : 0;

  if (monthlyInterest <= 0) {
    if (existingIntIdx !== -1) store.transactions.splice(existingIntIdx, 1);
  } else if (existingIntIdx !== -1) {
    store.transactions[existingIntIdx] = {
      ...store.transactions[existingIntIdx],
      amount: monthlyInterest,
      description: `Interest: ${debt.name}`,
      logo_url: debt.card_image_url ?? null,
      type: "Debt",
      deleted: false,
    };
  } else {
    store.transactions.push({
      id: `tx-int-${debt.id}`,
      description: `Interest: ${debt.name}`,
      type: "Debt",
      date: new Date().toISOString().slice(0, 10),
      is_recurring: true,
      payment_method: "Interest Charge",
      amount: monthlyInterest,
      covered_by_expense: false,
      linked_debt_id: interestLinkedId,
      logo_url: debt.card_image_url ?? null,
      deleted: false,
      created_at: new Date().toISOString(),
    });
  }
}

export function computeWoodFiDashboard(store: WoodFiRawStore, projectedMonths = 0) {
  const safeHorizon = Math.max(0, Math.min(120, Math.round(projectedMonths)));
  const now = new Date();
  const baseYear = now.getFullYear();
  const baseMonth = now.getMonth() + 1;

  const monthBounds = (offset: number) => {
    const d = new Date(baseYear, baseMonth - 1 + offset, 1);
    const y = d.getFullYear();
    const m = d.getMonth() + 1;
    const start = `${y}-${String(m).padStart(2, "0")}-01`;
    const ny = m === 12 ? y + 1 : y;
    const nm = m === 12 ? 1 : m + 1;
    const end = `${ny}-${String(nm).padStart(2, "0")}-01`;
    return { y, m, start, end };
  };

  const targetBounds = monthBounds(safeHorizon);
  const rawDebts = store.debts || [];
  const rawInvestments = store.investments || [];
  const rawTransactions = store.transactions || [];
  const nonDeletedBase = rawTransactions.filter((t) => !t.deleted);

  // 1. Run exact compound amortization for every debt across the requested horizon
  const simDebts = rawDebts.map((d) => simulateDebtSchedule(d, safeHorizon));

  // Helper to compute exact active transactions & cash flow for any month offset m
  const computeMonthCashFlow = (mOffset: number) => {
    const { start, end } = monthBounds(mOffset);
    const monthPool = nonDeletedBase.filter(
      (t) => t.is_recurring || (t.date >= start && t.date < end)
    );
    const projectedPool = projectTransactionsForMonth(monthPool, simDebts, mOffset);
    const counted = projectedPool.filter((t) => !t.covered_by_expense);
    const income = counted
      .filter((t) => t.type.toLowerCase() === "income")
      .reduce((sum, t) => sum + Number(t.amount || 0), 0);
    const expenses = counted
      .filter((t) => t.type.toLowerCase() !== "income")
      .reduce((sum, t) => sum + Number(t.amount || 0), 0);
    return { projectedPool, counted, income: round2(income), expenses: round2(expenses), surplus: round2(income - expenses) };
  };

  const targetFlow = computeMonthCashFlow(safeHorizon);
  const monthlyIncome = targetFlow.income;
  const monthlyExpenses = targetFlow.expenses;
  const monthlySurplus = targetFlow.surplus;

  // 2. Exact accumulated surplus across months 1..safeHorizon (automatically reflects
  //    every shrinking interest charge, exact final-month payoff, and freed payments!)
  let projectedSurplusAccumulated = monthlySurplus;
  if (safeHorizon > 0) {
    projectedSurplusAccumulated = 0;
    for (let m = 1; m <= safeHorizon; m++) {
      projectedSurplusAccumulated = round2(
        projectedSurplusAccumulated + computeMonthCashFlow(m).surplus
      );
    }
  }

  // 3. Expense category breakdown for target month
  const catTotals: Record<string, number> = {};
  for (const t of targetFlow.counted) {
    if (t.type.toLowerCase() === "income") continue;
    const key = t.type || "Miscellaneous";
    catTotals[key] = round2((catTotals[key] || 0) + Number(t.amount || 0));
  }

  const expenseCategories = Object.entries(catTotals)
    .map(([name, amount]) => ({
      name,
      amount,
      hexColor: WOODFI_CATEGORY_COLORS[name] || "#A3A3A3",
    }))
    .sort((a, b) => b.amount - a.amount);

  // 4. Debt cards payload at target month
  const debts = simDebts.map((s) => {
    const step = s.steps[Math.min(safeHorizon, s.steps.length - 1)];
    const monthsRemaining = s.neverPaysOff
      ? 0
      : Math.max(0, s.baseMonthsRemaining - safeHorizon);
    // For display on target month, show next month's monthly interest on the projected balance
    const displayedMonthlyInterest =
      s.apr > 0 && step.balance > 0 ? calculateMonthlyInterest(step.balance, s.apr) : 0;

    return {
      id: String(s.raw.id),
      name: String(s.raw.name || "Debt"),
      type: String(s.raw.type || "Miscellaneous"),
      balance: step.balance,
      baseBalance: s.baseBalance,
      startingBalance: s.startingBalance,
      totalAmount: s.totalAmount,
      minimumPayment: s.minimumPayment,
      interestRate: s.apr,
      monthlyInterest: displayedMonthlyInterest,
      creditLimit: Number(s.raw.credit_limit || 0),
      totalInstallments: s.totalInstallments,
      installmentsPaid: step.installmentsPaid,
      baseInstallmentsPaid: s.baseInstallmentsPaid,
      cardImageUrl: s.raw.card_image_url || null,
      hideFromNetWorth: Boolean(s.raw.hide_from_net_worth),
      monthsRemaining,
      baseMonthsRemaining: s.baseMonthsRemaining,
      isPaid: safeHorizon > 0 && step.isPaidOff && s.baseBalance > 0,
      neverPaysOff: s.neverPaysOff,
      lastSyncedAt: s.raw.last_synced_at || null,
    };
  });

  // 5. Investments compound projection
  const investments = rawInvestments.map((i) => {
    const baseVal = Number(i.current_value || 0);
    const contr = Number(i.monthly_contribution || 0);
    const pct = Number(i.monthly_percent_increase || 0);
    let val = baseVal;
    if (safeHorizon > 0) {
      if (pct !== 0) {
        const r = pct / 100;
        val =
          baseVal * Math.pow(1 + r, safeHorizon) +
          (contr > 0 ? contr * ((Math.pow(1 + r, safeHorizon) - 1) / r) : 0);
      } else {
        val = baseVal + contr * safeHorizon;
      }
      val = Math.max(0, round2(val));
    }
    const resolvedType =
      i.type || (i.asset_class === "Cash" ? "Liquid" : i.asset_class) || i.category || "Stocks";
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

  const totalDebt = round2(
    debts.reduce((s, d) => (d.hideFromNetWorth ? s : s + d.balance), 0)
  );
  const totalAssets = round2(
    investments.reduce((s, i) => (i.hideFromNetWorth ? s : s + i.currentValue), 0)
  );
  const netWorth =
    safeHorizon > 0
      ? round2(totalAssets - totalDebt + projectedSurplusAccumulated)
      : round2(totalAssets - totalDebt);

  // All transactions for Activity list (including soft-deleted for restore)
  const projectedAll = [
    ...projectTransactionsForMonth(nonDeletedBase, simDebts, safeHorizon),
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
    projectedMonths: safeHorizon,
    targetMonth: targetBounds.m,
    targetYear: targetBounds.y,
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
