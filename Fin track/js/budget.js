/**
 * js/budget.js
 * Category metadata, monthly budget summary, progress bar states,
 * month-to-month comparisons, and 3-to-6 month spending series.
 */
(function (global) {
  'use strict';

  const FinTrack = (global.FinTrack = global.FinTrack || {});

  const SPENDING_CATEGORIES = ['EMI', 'Travel', 'Petrol', 'Food', 'Miscellaneous'];
  const ALL_BUDGET_CATEGORIES = ['EMI', 'Travel', 'Petrol', 'Food', 'Miscellaneous', 'Savings'];

  const CREDIT_CATEGORIES = [
    'Bonus',
    'Refund',
    'Family / Gift',
    'Side Income',
    'Other Credit'
  ];

  const CATEGORY_META = {
    EMI: {
      label: 'EMI',
      icon: '🏦',
      colorVar: '--cat-emi',
      hex: '#4f46e5',
      description: 'Loans, bike/car EMI, rent-to-own installments'
    },
    Travel: {
      label: 'Travel',
      icon: '🚆',
      colorVar: '--cat-travel',
      hex: '#0284c7',
      description: 'Bus, metro, train, auto, cab fares'
    },
    Petrol: {
      label: 'Petrol',
      icon: '⛽',
      colorVar: '--cat-petrol',
      hex: '#d97706',
      description: 'Two-wheeler or car fuel'
    },
    Food: {
      label: 'Food',
      icon: '🍛',
      colorVar: '--cat-food',
      hex: '#e11d48',
      description: 'Groceries, vegetables, tiffin, dining out'
    },
    Miscellaneous: {
      label: 'Miscellaneous',
      icon: '🛍️',
      colorVar: '--cat-misc',
      hex: '#7c3aed',
      description: 'Bills, shopping, medical, personal spends'
    },
    Savings: {
      label: 'Savings',
      icon: '💰',
      colorVar: '--savings-bar',
      hex: '#0d9488',
      description: 'Goal — cash set aside, RD, FD, emergency fund'
    },
    Bonus: { label: 'Bonus', icon: '🎉', hex: '#16a34a' },
    Refund: { label: 'Refund', icon: '↩️', hex: '#16a34a' },
    'Family / Gift': { label: 'Family / Gift', icon: '🎁', hex: '#16a34a' },
    'Side Income': { label: 'Side Income', icon: '💼', hex: '#16a34a' },
    'Other Credit': { label: 'Other Credit', icon: '💵', hex: '#16a34a' }
  };

  function getCategoryMeta(name) {
    return CATEGORY_META[name] || { label: name, icon: '📌', hex: '#64748b' };
  }

  /**
   * Compute full monthly summary for a given YYYY-MM monthKey.
   */
  function getMonthSummary(monthKey) {
    const Storage = FinTrack.Storage;
    const Format = FinTrack.Format;

    const salary = Storage.getSalary(monthKey);
    const allocations = Storage.getAllocations();
    const transactions = Storage.getTransactionsByMonth(monthKey);

    let extraCredits = 0;
    let totalSpent = 0;
    let explicitSavings = 0;

    const spentByCategory = {};
    SPENDING_CATEGORIES.forEach((cat) => {
      spentByCategory[cat] = 0;
    });

    transactions.forEach((tx) => {
      if (tx.type === 'Credit') {
        extraCredits += tx.amount;
      } else if (tx.category === 'Savings') {
        explicitSavings += tx.amount;
      } else {
        totalSpent += tx.amount;
        if (Object.prototype.hasOwnProperty.call(spentByCategory, tx.category)) {
          spentByCategory[tx.category] += tx.amount;
        } else {
          spentByCategory.Miscellaneous += tx.amount;
        }
      }
    });

    const totalInflow = salary + extraCredits;
    const cashRemaining = totalInflow - totalSpent; // Total unspent money (includes explicit savings)
    const cashInHand = cashRemaining - explicitSavings;

    const spendingBudgetPct = SPENDING_CATEGORIES.reduce(
      (acc, cat) => acc + (allocations[cat] || 0),
      0
    );
    const totalSpendingBudget = Math.round((salary * spendingBudgetPct) / 100);
    const savingsPct = allocations.Savings || 0;
    const savingsTarget = Math.round((salary * savingsPct) / 100);

    // Build per-category breakdown with bar color status:
    // green (< 80%), amber (80-100%), red (> 100% / over budget)
    const categories = SPENDING_CATEGORIES.map((cat) => {
      const pct = allocations[cat] || 0;
      const budget = Math.round((salary * pct) / 100);
      const spent = Math.round(spentByCategory[cat] * 100) / 100;
      const remaining = budget - spent;

      let percentUsed = 0;
      if (budget > 0) {
        percentUsed = (spent / budget) * 100;
      } else if (spent > 0) {
        percentUsed = 101;
      }

      let status = 'safe'; // green under 80%
      if (spent > budget && (budget > 0 || spent > 0)) {
        status = 'over'; // red over budget
      } else if (percentUsed >= 80) {
        status = 'warn'; // amber 80-100%
      }

      return {
        name: cat,
        meta: getCategoryMeta(cat),
        allocationPct: pct,
        budget,
        spent,
        remaining,
        percentUsed,
        barWidth: Math.min(100, Math.max(0, percentUsed)),
        status
      };
    });

    // Temporal pace & projected month-end spend
    const temporal = Format.getMonthTemporalState(monthKey);
    const totalDays = Format.getDaysInMonth(monthKey);
    let daysElapsed = totalDays;
    if (temporal === 'current') {
      daysElapsed = Math.max(1, new Date().getDate());
    } else if (temporal === 'future') {
      daysElapsed = 0;
    }

    const daysRemaining = temporal === 'current' ? Math.max(0, totalDays - daysElapsed) : 0;
    const dailyAverage = daysElapsed > 0 ? totalSpent / daysElapsed : 0;
    const projectedSpend =
      temporal === 'current'
        ? Math.round(dailyAverage * totalDays)
        : Math.round(totalSpent);

    const projectedSavings = totalInflow - projectedSpend;
    const actualSaved = Math.max(0, cashRemaining);

    // Determine savings goal display figure:
    // - Past month: net unspent cash (actualSaved) is what you truly saved.
    // - Current month: if user logged explicit Savings deposits, show set-aside amount
    //   and also report projected month-end savings; otherwise track projected savings vs target.
    let savingsDisplayAmount = actualSaved;
    let savingsDisplayMode = 'actual'; // 'actual' | 'explicit' | 'projected'
    if (temporal === 'current') {
      if (explicitSavings > 0) {
        savingsDisplayAmount = explicitSavings;
        savingsDisplayMode = 'explicit';
      } else {
        savingsDisplayAmount = Math.max(0, projectedSavings);
        savingsDisplayMode = 'projected';
      }
    }

    const savingsProgressPct =
      savingsTarget > 0
        ? Math.min(100, Math.max(0, (savingsDisplayAmount / savingsTarget) * 100))
        : 0;

    return {
      monthKey,
      temporal,
      totalDays,
      daysElapsed,
      daysRemaining,
      salary,
      extraCredits,
      totalInflow,
      totalSpent,
      explicitSavings,
      cashRemaining,
      cashInHand,
      totalSpendingBudget,
      spendingBudgetPct,
      savingsPct,
      savingsTarget,
      actualSaved,
      projectedSpend,
      projectedSavings,
      dailyAverage,
      savingsDisplayAmount,
      savingsDisplayMode,
      savingsProgressPct,
      categories,
      spentByCategory,
      transactions,
      hasExpenses: totalSpent > 0,
      hasAnyData: salary > 0 || transactions.length > 0
    };
  }

  /**
   * Compare selected month against the immediately previous month, category by category.
   */
  function compareWithPreviousMonth(monthKey) {
    const Format = FinTrack.Format;
    const prevKey = Format.shiftMonth(monthKey, -1);
    const current = getMonthSummary(monthKey);
    const previous = getMonthSummary(prevKey);

    let biggestIncrease = null;

    const rows = SPENDING_CATEGORIES.map((cat) => {
      const currVal = current.spentByCategory[cat] || 0;
      const prevVal = previous.spentByCategory[cat] || 0;
      const diff = currVal - prevVal;

      let pctChange = null;
      if (prevVal > 0) {
        pctChange = (diff / prevVal) * 100;
      } else if (currVal > 0) {
        pctChange = 100; // new spend where last month was 0
      } else {
        pctChange = 0;
      }

      const direction = diff > 0.5 ? 'up' : diff < -0.5 ? 'down' : 'flat';

      const row = {
        category: cat,
        meta: getCategoryMeta(cat),
        previous: prevVal,
        current: currVal,
        diff,
        pctChange,
        hadPreviousBase: prevVal > 0,
        direction
      };

      if (diff > 0 && (!biggestIncrease || diff > biggestIncrease.diff)) {
        biggestIncrease = row;
      }

      return row;
    });

    const totalDiff = current.totalSpent - previous.totalSpent;
    const totalPctChange =
      previous.totalSpent > 0
        ? (totalDiff / previous.totalSpent) * 100
        : current.totalSpent > 0
        ? 100
        : 0;

    const currSaved =
      current.temporal === 'current' ? Math.max(0, current.projectedSavings) : current.actualSaved;
    const prevSaved = previous.actualSaved;
    const savingsDiff = currSaved - prevSaved;

    return {
      monthKey,
      prevKey,
      current,
      previous,
      rows,
      biggestIncrease,
      totalDiff,
      totalPctChange,
      totalDirection: totalDiff > 0.5 ? 'up' : totalDiff < -0.5 ? 'down' : 'flat',
      currSaved,
      prevSaved,
      savingsDiff
    };
  }

  /**
   * Build multi-month spending dataset (e.g. last 3 or 6 months ending at `endMonthKey`).
   */
  function getMultiMonthSeries(endMonthKey, monthCount) {
    const Format = FinTrack.Format;
    const count = Math.max(3, Math.min(6, Number(monthCount) || 6));
    const series = [];

    for (let i = count - 1; i >= 0; i--) {
      const mKey = Format.shiftMonth(endMonthKey, -i);
      const summary = getMonthSummary(mKey);
      series.push({
        monthKey: mKey,
        shortLabel: Format.formatMonthShortAxis(mKey),
        fullLabel: Format.formatMonthLabel(mKey, false),
        totalSpent: summary.totalSpent,
        spendingBudget: summary.totalSpendingBudget,
        salary: summary.salary,
        byCategory: Object.assign({}, summary.spentByCategory)
      });
    }

    return series;
  }

  /**
   * Credit Card utilization thresholds:
   * - Ideal utilization: below 10% of credit limit
   * - Healthy utilization: below 30% of credit limit
   * - High utilization: 30% or more of credit limit
   */
  const CC_IDEAL_PCT = 10;
  const CC_MAX_SAFE_PCT = 30;

  function classifyUtilization(pct) {
    if (pct < CC_IDEAL_PCT) return 'ideal';
    if (pct < CC_MAX_SAFE_PCT) return 'safe';
    return 'high';
  }

  /**
   * Compute full credit card summary across all cards, plus selected-month
   * payment and charge totals.
   */
  function getCreditCardOverview(monthKey) {
    const Storage = FinTrack.Storage;
    const rawCards = Storage.getCreditCards();
    const allEntries = Storage.getCreditCardEntries();

    let totalLimit = 0;
    let totalOutstanding = 0;
    let totalPaidThisMonth = 0;
    let totalChargedThisMonth = 0;

    const cards = rawCards.map((card) => {
      const cardEntries = allEntries.filter((e) => e.cardId === card.id);
      let totalCharges = 0;
      let totalPayments = 0;
      let paidThisMonth = 0;
      let chargedThisMonth = 0;

      cardEntries.forEach((e) => {
        if (e.entryType === 'Charge') {
          totalCharges += e.amount;
          if (e.monthKey === monthKey) chargedThisMonth += e.amount;
        } else {
          totalPayments += e.amount;
          if (e.monthKey === monthKey) paidThisMonth += e.amount;
        }
      });

      const rawBalance = card.openingBalance + totalCharges - totalPayments;
      const outstanding = Math.max(0, Math.round(rawBalance * 100) / 100);
      const availableLimit = Math.max(0, Math.round((card.limit - outstanding) * 100) / 100);
      const utilizationPct = card.limit > 0 ? (outstanding / card.limit) * 100 : 0;
      const status = classifyUtilization(utilizationPct);

      const idealCap10 = Math.floor(card.limit * (CC_IDEAL_PCT / 100));
      const safeCap30 = Math.floor(card.limit * (CC_MAX_SAFE_PCT / 100));
      const payToReach30 =
        utilizationPct >= CC_MAX_SAFE_PCT ? Math.max(1, Math.ceil(outstanding - safeCap30 + 1)) : 0;
      const payToReach10 =
        utilizationPct >= CC_IDEAL_PCT ? Math.max(1, Math.ceil(outstanding - idealCap10 + 1)) : 0;

      totalLimit += card.limit;
      totalOutstanding += outstanding;
      totalPaidThisMonth += paidThisMonth;
      totalChargedThisMonth += chargedThisMonth;

      return {
        id: card.id,
        name: card.name,
        last4: card.last4,
        limit: card.limit,
        openingBalance: card.openingBalance,
        dueDay: card.dueDay,
        outstanding,
        availableLimit,
        utilizationPct,
        barWidth: Math.min(100, Math.max(0, utilizationPct)),
        status,
        idealCap10,
        safeCap30,
        payToReach30,
        payToReach10,
        paidThisMonth,
        chargedThisMonth,
        entryCount: cardEntries.length
      };
    });

    const totalAvailable = Math.max(0, Math.round((totalLimit - totalOutstanding) * 100) / 100);
    const totalUtilizationPct = totalLimit > 0 ? (totalOutstanding / totalLimit) * 100 : 0;
    const overallStatus = classifyUtilization(totalUtilizationPct);

    const overallIdealCap10 = Math.floor(totalLimit * (CC_IDEAL_PCT / 100));
    const overallSafeCap30 = Math.floor(totalLimit * (CC_MAX_SAFE_PCT / 100));
    const overallPayToReach30 =
      totalUtilizationPct >= CC_MAX_SAFE_PCT
        ? Math.max(1, Math.ceil(totalOutstanding - overallSafeCap30 + 1))
        : 0;
    const overallPayToReach10 =
      totalUtilizationPct >= CC_IDEAL_PCT
        ? Math.max(1, Math.ceil(totalOutstanding - overallIdealCap10 + 1))
        : 0;

    return {
      cards,
      allEntries,
      totalLimit,
      totalOutstanding,
      totalAvailable,
      totalUtilizationPct,
      barWidth: Math.min(100, Math.max(0, totalUtilizationPct)),
      overallStatus,
      overallIdealCap10,
      overallSafeCap30,
      overallPayToReach30,
      overallPayToReach10,
      totalPaidThisMonth,
      totalChargedThisMonth,
      hasCards: cards.length > 0
    };
  }

  FinTrack.Budget = {
    SPENDING_CATEGORIES,
    ALL_BUDGET_CATEGORIES,
    CREDIT_CATEGORIES,
    CATEGORY_META,
    CC_IDEAL_PCT,
    CC_MAX_SAFE_PCT,
    getCategoryMeta,
    getMonthSummary,
    compareWithPreviousMonth,
    getMultiMonthSeries,
    getCreditCardOverview
  };
})(window);
