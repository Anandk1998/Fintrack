/**
 * js/suggestions.js
 * Rule-based smart suggestion engine that analyzes real user spending,
 * month-over-month jumps, EMI load, projected month-end spend, and savings pace.
 */
(function (global) {
  'use strict';

  const FinTrack = (global.FinTrack = global.FinTrack || {});

  const CATEGORY_TIPS = {
    Food: 'Plan weekly groceries with a list, cook at home more often, and limit eating out or food delivery.',
    Petrol: 'Combine nearby errands into one trip, share rides when possible, check tyre pressure regularly, and use public transport on some days.',
    Travel: 'Consider a monthly bus/metro/train pass and plan or book longer trips in advance to avoid last-minute fares.',
    Miscellaneous: 'Set a fixed weekly spending limit for extras and wait 24 hours before making any non-essential purchase.',
    EMI: 'Check if you can refinance at a lower interest rate, avoid adding new EMIs, and make a part-payment whenever extra money or a bonus comes in.'
  };

  /**
   * Generate prioritized suggestions and projection info for `monthKey`.
   * Returns { projection, suggestions } where suggestions are sorted from
   * highest priority to lowest.
   */
  function analyzeMonth(monthKey) {
    const Budget = FinTrack.Budget;
    const Format = FinTrack.Format;
    const inr = Format.formatINR;

    const summary = Budget.getMonthSummary(monthKey);
    const comparison = Budget.compareWithPreviousMonth(monthKey);
    const suggestions = [];

    // Projection object
    const projection = {
      temporal: summary.temporal,
      projectedSpend: summary.projectedSpend,
      totalSpent: summary.totalSpent,
      dailyAverage: Math.round(summary.dailyAverage),
      daysElapsed: summary.daysElapsed,
      daysRemaining: summary.daysRemaining,
      totalDays: summary.totalDays,
      spendingBudget: summary.totalSpendingBudget,
      salary: summary.salary,
      projectedDiffFromBudget: summary.projectedSpend - summary.totalSpendingBudget,
      recommendedDailyCap:
        summary.temporal === 'current' && summary.daysRemaining > 0
          ? Math.max(0, Math.floor((summary.totalSpendingBudget - summary.totalSpent) / summary.daysRemaining))
          : 0
    };

    // If no salary and no transactions yet, give a helpful getting-started tip
    if (!summary.hasAnyData) {
      suggestions.push({
        id: 'setup-start',
        severity: 'info',
        priority: 50,
        icon: '👋',
        badge: 'Get Started',
        title: 'Set your monthly salary to unlock personal tips',
        summary: `Enter your cash salary for ${Format.formatMonthLabel(monthKey)} and log a few expenses. FinTrack will watch your category limits and savings pace automatically.`,
        action: 'Go to Dashboard or Settings to enter your cash salary.'
      });
      return { projection, suggestions };
    }

    const overBudgetCategories = [];

    // -----------------------------------------------------------------------
    // RULE 1: Over-budget spending categories (with tailored practical tips)
    // -----------------------------------------------------------------------
    summary.categories.forEach((cat) => {
      if (cat.status === 'over' && cat.spent > cat.budget) {
        const overBy = cat.spent - cat.budget;
        overBudgetCategories.push(cat.name);

        let tipText = CATEGORY_TIPS[cat.name] || 'Review recent transactions in this category and trim non-essential spends.';
        if (cat.name === 'EMI' && summary.salary > 0 && (cat.spent / summary.salary) * 100 > 30) {
          tipText =
            'Your EMI is taking up more than 30% of your salary. ' + CATEGORY_TIPS.EMI;
        }

        suggestions.push({
          id: `over-${cat.name}`,
          severity: 'critical',
          priority: 100 + Math.min(40, Math.round(overBy / 500)),
          icon: cat.meta.icon,
          badge: 'Over Budget',
          title: `${cat.name} is over budget by ${inr(overBy)}`,
          summary:
            cat.budget > 0
              ? `You have spent ${inr(cat.spent)} against your ${inr(cat.budget)} budget (${Math.round(cat.percentUsed)}%).`
              : `You have spent ${inr(cat.spent)} in ${cat.name}, which has a ₹0 budget allocation.`,
          action: tipText
        });
      }
    });

    // -----------------------------------------------------------------------
    // RULE 2: EMI ratio above 30% of salary (even if user raised EMI % in Settings)
    // -----------------------------------------------------------------------
    const emiCat = summary.categories.find((c) => c.name === 'EMI');
    if (summary.salary > 0 && emiCat) {
      const actualEmiShare = (emiCat.spent / summary.salary) * 100;
      const plannedEmiShare = emiCat.allocationPct;
      if ((actualEmiShare > 30 || plannedEmiShare > 30) && !overBudgetCategories.includes('EMI')) {
        const displayPct = Math.round(Math.max(actualEmiShare, plannedEmiShare));
        suggestions.push({
          id: 'emi-above-30',
          severity: 'warning',
          priority: 92,
          icon: '🏦',
          badge: 'High EMI Load',
          title: `EMI is ${displayPct}% of your salary (above the 30% safe limit)`,
          summary: `Keeping EMIs under 30% leaves room for daily living and savings.`,
          action: CATEGORY_TIPS.EMI
        });
      }
    }

    // -----------------------------------------------------------------------
    // RULE 3: Savings target pace check (per day / per week needed)
    // -----------------------------------------------------------------------
    if (summary.salary > 0 && summary.savingsTarget > 0) {
      const target = summary.savingsTarget;

      if (summary.temporal === 'current') {
        const projectedSavings = summary.projectedSavings;
        const cashOnHand = summary.cashRemaining;
        const daysLeft = Math.max(1, summary.daysRemaining);
        const weeksLeft = Math.max(1, Math.ceil(daysLeft / 7));

        if (projectedSavings < target) {
          const shortfall = Math.ceil(target - Math.max(0, projectedSavings));
          // Also check how much cash is still left relative to savings goal
          const needToPreserve = Math.max(0, target - summary.explicitSavings);
          const perDayCut = Math.ceil(shortfall / daysLeft);
          const perWeekCut = Math.ceil(shortfall / weeksLeft);

          let detailText = `At your current pace, you are projected to save ${inr(Math.max(0, projectedSavings))} against your ${inr(target)} (${summary.savingsPct}%) target — short by ${inr(shortfall)}.`;
          let actionText = `Save or cut spending by about ${inr(perDayCut)}/day (or ${inr(perWeekCut)}/week) for the remaining ${daysLeft} ${daysLeft === 1 ? 'day' : 'days'} to reach your goal.`;

          if (cashOnHand < target) {
            const cashShort = Math.ceil(target - Math.max(0, cashOnHand));
            detailText = `Your remaining cash (${inr(cashOnHand)}) is already ${inr(cashShort)} below your ${inr(target)} savings target.`;
            actionText = `Avoid non-essential spending for the rest of the month, and put any extra income (bonus, refund, or side earnings) straight into Savings.`;
          } else if (summary.explicitSavings > 0 && needToPreserve > 0) {
            const setAsidePerDay = Math.ceil(needToPreserve / daysLeft);
            const setAsidePerWeek = Math.ceil(needToPreserve / weeksLeft);
            actionText = `Set aside ${inr(setAsidePerDay)}/day (or ${inr(setAsidePerWeek)}/week) over the next ${daysLeft} ${daysLeft === 1 ? 'day' : 'days'} and slow daily spending by ${inr(perDayCut)}/day to hit ${inr(target)}.`;
          }

          suggestions.push({
            id: 'savings-off-track',
            severity: 'critical',
            priority: 96,
            icon: '💰',
            badge: 'Savings Goal',
            title: 'Savings target is at risk at your current pace',
            summary: detailText,
            action: actionText
          });
        }
      } else if (summary.temporal === 'past') {
        if (summary.actualSaved < target) {
          const missedBy = Math.ceil(target - summary.actualSaved);
          suggestions.push({
            id: 'savings-missed-past',
            severity: 'warning',
            priority: 82,
            icon: '💰',
            badge: 'Savings Shortfall',
            title: `Saved ${inr(summary.actualSaved)} vs ${inr(target)} goal`,
            summary: `You fell short of your ${summary.savingsPct}% savings target by ${inr(missedBy)} in ${Format.formatMonthLabel(monthKey)}.`,
            action: 'Next month, try setting aside your savings amount in a separate envelope or bank account right on payday.'
          });
        }
      }
    }

    // -----------------------------------------------------------------------
    // RULE 4: Category rose more than 20% over last month
    // -----------------------------------------------------------------------
    comparison.rows.forEach((row) => {
      if (row.hadPreviousBase && row.pctChange > 20 && row.diff >= 100) {
        const roundedPct = Math.round(row.pctChange);
        suggestions.push({
          id: `jump-${row.category}`,
          severity: 'warning',
          priority: 85 + Math.min(15, Math.round(roundedPct / 10)),
          icon: '📈',
          badge: `+${roundedPct}% vs Last Month`,
          title: `${row.category} spending jumped ${roundedPct}% over last month`,
          summary: `You spent ${inr(row.current)} this month compared to ${inr(row.previous)} last month (an increase of ${inr(row.diff)}).`,
          action: CATEGORY_TIPS[row.category] || 'Review your recent entries to spot what drove the increase.'
        });
      }
    });

    // -----------------------------------------------------------------------
    // RULE 5: Projected month-end overspend (current month)
    // -----------------------------------------------------------------------
    if (
      summary.temporal === 'current' &&
      summary.salary > 0 &&
      summary.totalSpent > 0 &&
      summary.projectedSpend > summary.totalSpendingBudget
    ) {
      const overProj = summary.projectedSpend - summary.totalSpendingBudget;
      const dailyCap = projection.recommendedDailyCap;
      suggestions.push({
        id: 'projected-overspend',
        severity: 'warning',
        priority: 88,
        icon: '⏱️',
        badge: 'Spending Pace',
        title: `On track to overspend total budget by ${inr(overProj)}`,
        summary: `Your daily average is ${inr(projection.dailyAverage)}/day, projecting ${inr(summary.projectedSpend)} by month-end vs your ${inr(summary.totalSpendingBudget)} spending budget.`,
        action:
          summary.daysRemaining > 0 && dailyCap > 0
            ? `Try keeping daily spending under ${inr(dailyCap)}/day for the remaining ${summary.daysRemaining} days.`
            : 'Pause non-essential purchases for the rest of the month to protect your cash balance.'
      });
    }

    // -----------------------------------------------------------------------
    // RULE 6: Near-budget heads-up (80% - 100%) during current month
    // -----------------------------------------------------------------------
    if (summary.temporal === 'current') {
      summary.categories.forEach((cat) => {
        if (cat.status === 'warn' && cat.budget > 0) {
          suggestions.push({
            id: `near-${cat.name}`,
            severity: 'info',
            priority: 65,
            icon: cat.meta.icon,
            badge: `${Math.round(cat.percentUsed)}% Used`,
            title: `${cat.name} is getting close to its limit`,
            summary: `Only ${inr(cat.remaining)} left out of your ${inr(cat.budget)} ${cat.name} budget.`,
            action: CATEGORY_TIPS[cat.name]
          });
        }
      });
    }

    // -----------------------------------------------------------------------
    // RULE 6B: Credit Card Utilization checks (< 10% Ideal, < 30% Max Safe)
    // -----------------------------------------------------------------------
    const ccOverview = Budget.getCreditCardOverview(monthKey);
    if (ccOverview.hasCards && ccOverview.totalLimit > 0) {
      const highCards = ccOverview.cards.filter((c) => c.status === 'high');
      if (highCards.length > 0) {
        highCards.forEach((card) => {
          const pctStr = card.utilizationPct.toFixed(1).replace(/\.0$/, '');
          suggestions.push({
            id: `cc-high-${card.id}`,
            severity: 'critical',
            priority: 94 + Math.min(20, Math.round(card.utilizationPct / 5)),
            icon: '💳',
            badge: `Card ${pctStr}% Used`,
            title: `${card.name} utilization is ${pctStr}% (above 30% limit)`,
            summary: `Outstanding balance is ${inr(card.outstanding)} out of your ${inr(card.limit)} credit limit. Keeping utilization below 30% protects your credit score (below 10% is ideal).`,
            action: `Make a payment of at least ${inr(card.payToReach30)} before your statement date to bring it below 30%, or ${inr(card.payToReach10)} to reach the ideal below-10% zone.`
          });
        });
      } else if (ccOverview.overallStatus === 'safe' && ccOverview.totalOutstanding > 0) {
        const pctStr = ccOverview.totalUtilizationPct.toFixed(1).replace(/\.0$/, '');
        suggestions.push({
          id: 'cc-aim-ideal',
          severity: 'info',
          priority: 60,
          icon: '💳',
          badge: `Cards ${pctStr}% Used`,
          title: `Credit card utilization is healthy (${pctStr}% — below 30%)`,
          summary: `Your total card balance is ${inr(ccOverview.totalOutstanding)} across ${inr(ccOverview.totalLimit)} total limit.`,
          action: `For ideal utilization (below 10% / under ${inr(ccOverview.overallIdealCap10)}), pay down ${inr(ccOverview.overallPayToReach10)} before your next statement generates.`
        });
      }
    }

    // -----------------------------------------------------------------------
    // RULE 7: Encouraging message if the month is going well!
    // -----------------------------------------------------------------------
    const hasCriticalOrWarning = suggestions.some(
      (s) => s.severity === 'critical' || s.severity === 'warning'
    );

    if (!hasCriticalOrWarning && summary.salary > 0) {
      if (summary.hasExpenses) {
        const expectedSave =
          summary.temporal === 'current'
            ? Math.max(0, summary.projectedSavings)
            : summary.actualSaved;
        suggestions.unshift({
          id: 'going-well',
          severity: 'positive',
          priority: 95,
          icon: '🌟',
          badge: 'On Track',
          title: 'Great job! Your budget is on track this month',
          summary: `Every spending category is within limit, and you are on pace to save ${inr(expectedSave)} against your ${inr(summary.savingsTarget)} goal.`,
          action: 'Keep logging daily cash expenses — small habits protect big savings!'
        });
      } else {
        suggestions.unshift({
          id: 'fresh-month',
          severity: 'positive',
          priority: 70,
          icon: '✨',
          badge: 'Ready to Go',
          title: 'Your monthly budget is all set!',
          summary: `You have ${inr(summary.totalInflow)} ready for ${Format.formatMonthLabel(monthKey)} with a ${inr(summary.savingsTarget)} savings goal.`,
          action: 'Record each cash expense right after paying so you never lose track of small spends.'
        });
      }
    }

    // Sort highest priority first
    suggestions.sort((a, b) => b.priority - a.priority);

    return { projection, suggestions };
  }

  FinTrack.Suggestions = {
    CATEGORY_TIPS,
    analyzeMonth
  };
})(window);
