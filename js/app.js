/**
 * js/app.js
 * Main FinTrack Single-Page Application controller.
 * Manages navigation across all 6 screens, shared month state, modals,
 * form validation, theme switching, and reactive rendering.
 */
(function (global) {
  'use strict';

  const FinTrack = (global.FinTrack = global.FinTrack || {});

  const SUN_SVG =
    '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="5"></circle><line x1="12" y1="1" x2="12" y2="3"></line><line x1="12" y1="21" x2="12" y2="23"></line><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"></line><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"></line><line x1="1" y1="12" x2="3" y2="12"></line><line x1="21" y1="12" x2="23" y2="12"></line><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"></line><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"></line></svg>';

  const MOON_SVG =
    '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"></path></svg>';

  const AppState = {
    currentScreen: 'dashboard',
    previousScreen: 'dashboard',
    selectedMonth: '',
    chartMonths: 6,
    chartCategory: 'total',
    showAllTips: false,
    modalConfirmCallback: null,
    modalRequiresWord: null,
    editingTxId: null
  };

  const $ = (id) => document.getElementById(id);

  // =========================================================================
  // Toast Notifications
  // =========================================================================
  function showToast(message) {
    const container = $('toast-container');
    if (!container) return;
    const toast = document.createElement('div');
    toast.className = 'toast';
    toast.textContent = message;
    container.appendChild(toast);
    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transition = 'opacity 0.25s ease';
      setTimeout(() => toast.remove(), 260);
    }, 2800);
  }

  // =========================================================================
  // Theme & Color Template Management
  // =========================================================================
  const PALETTE_LABELS = {
    'midnight-emerald': 'Midnight Emerald',
    'cyan-wave': 'Cyan Wave',
    'coin-gold': 'Coin Gold',
    'aurora-teal': 'Aurora Teal'
  };

  function applyTheme(theme) {
    const safeTheme = theme === 'light' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', safeTheme);
    const isDark = safeTheme === 'dark';

    document.querySelectorAll('.theme-icon-wrap').forEach((el) => {
      el.innerHTML = isDark ? SUN_SVG : MOON_SVG;
    });
    document.querySelectorAll('.theme-label').forEach((el) => {
      el.textContent = isDark ? 'Light Mode' : 'Dark Mode';
    });
  }

  function applyPalette(palette) {
    const safe = PALETTE_LABELS[palette] ? palette : 'midnight-emerald';
    document.documentElement.setAttribute('data-palette', safe);

    document.querySelectorAll('[data-palette-pick]').forEach((btn) => {
      const isActive = btn.getAttribute('data-palette-pick') === safe;
      btn.classList.toggle('active', isActive);
      if (btn.hasAttribute('aria-pressed')) {
        btn.setAttribute('aria-pressed', String(isActive));
      }
    });
  }

  function selectPalette(palette) {
    const saved = FinTrack.Storage.setPalette(palette);
    applyPalette(saved);
    if (AppState.currentScreen === 'compare') {
      renderCompareScreen();
    }
    showToast(`Color template: ${PALETTE_LABELS[saved] || saved}`);
  }

  function toggleTheme() {
    const next = FinTrack.Storage.getTheme() === 'dark' ? 'light' : 'dark';
    FinTrack.Storage.setTheme(next);
    applyTheme(next);
    // Re-render SVG chart if compare screen is active so CSS vars update immediately
    if (AppState.currentScreen === 'compare') {
      renderCompareScreen();
    }
  }

  // =========================================================================
  // Navigation & Month Picker
  // =========================================================================
  function navigateTo(screenName, options = {}) {
    const valid = ['dashboard', 'transaction', 'history', 'cards', 'compare', 'suggestions', 'settings', 'about'];
    const target = valid.includes(screenName) ? screenName : 'dashboard';

    if (target !== 'transaction') {
      AppState.previousScreen = target;
    }
    AppState.currentScreen = target;

    document.querySelectorAll('.screen').forEach((sec) => {
      sec.classList.toggle('active', sec.id === `screen-${target}`);
    });

    // Update active state on sidebar & bottom nav
    document.querySelectorAll('[data-screen]').forEach((btn) => {
      if (btn.classList.contains('nav-item') || btn.classList.contains('bottom-nav-item')) {
        const isActive = btn.getAttribute('data-screen') === target;
        btn.classList.toggle('active', isActive);
        if (isActive) {
          btn.setAttribute('aria-current', 'page');
        } else {
          btn.removeAttribute('aria-current');
        }
      }
    });

    if (!options.skipRender) {
      renderCurrentScreen();
    }

    const mainEl = $('main-content');
    if (mainEl && !options.skipScroll) {
      window.scrollTo({ top: 0, behavior: 'instant' });
    }
  }

  function setSelectedMonth(monthKey) {
    if (!/^\d{4}-\d{2}$/.test(monthKey)) return;
    AppState.selectedMonth = monthKey;
    AppState.showAllTips = false;

    const picker = $('month-picker');
    if (picker) picker.value = monthKey;

    const todayMonth = FinTrack.Format.getMonthKey(new Date());
    const jumpBtn = $('btn-jump-current');
    if (jumpBtn) {
      jumpBtn.classList.toggle('hidden', monthKey === todayMonth);
    }

    // Clear date filter when switching months so user doesn't see an empty list by accident
    const filterDate = $('filter-date');
    if (filterDate) filterDate.value = '';

    renderAllBadges();
    renderCurrentScreen();
  }

  function renderAllBadges() {
    const { suggestions } = FinTrack.Suggestions.analyzeMonth(AppState.selectedMonth);
    const alertCount = suggestions.filter(
      (s) => s.severity === 'critical' || s.severity === 'warning'
    ).length;

    const sideBadge = $('sidebar-tips-badge');
    const mobileBadge = $('mobile-tips-badge');

    if (sideBadge) {
      sideBadge.textContent = String(alertCount);
      sideBadge.classList.toggle('hidden', alertCount === 0);
    }
    if (mobileBadge) {
      mobileBadge.classList.toggle('hidden', alertCount === 0);
    }
  }

  function renderCurrentScreen() {
    switch (AppState.currentScreen) {
      case 'dashboard':
        renderDashboard();
        break;
      case 'history':
        renderHistoryScreen();
        break;
      case 'cards':
        renderCardsScreen();
        break;
      case 'compare':
        renderCompareScreen();
        break;
      case 'suggestions':
        renderSuggestionsScreen();
        break;
      case 'settings':
        renderSettingsScreen();
        break;
      case 'transaction':
        // Form is initialized by openAddTransaction / openEditTransaction
        break;
    }
  }

  // =========================================================================
  // SCREEN 1: DASHBOARD
  // =========================================================================
  function renderDashboard() {
    const Format = FinTrack.Format;
    const Budget = FinTrack.Budget;
    const inr = Format.formatINR;
    const esc = Format.escapeHTML;

    const monthKey = AppState.selectedMonth;
    const summary = Budget.getMonthSummary(monthKey);
    const monthLabel = Format.formatMonthLabel(monthKey);

    $('dashboard-month-label').textContent = monthLabel;
    $('banner-month-name').textContent = monthLabel;

    // Salary setup prompt banner when salary is not set
    const banner = $('salary-prompt-banner');
    banner.classList.toggle('hidden', summary.salary > 0);
    if (summary.salary === 0) {
      $('inline-salary-input').value = '';
    }

    // Top KPI cards
    $('kpi-total-inflow').textContent = inr(summary.totalInflow);
    $('kpi-inflow-breakdown').textContent =
      `Salary ${inr(summary.salary)} · Extra credits ${inr(summary.extraCredits)}`;

    $('kpi-total-spent').textContent = inr(summary.totalSpent);
    if (summary.totalSpendingBudget > 0) {
      const pctOfBudget = Math.round((summary.totalSpent / summary.totalSpendingBudget) * 100);
      $('kpi-spent-breakdown').textContent =
        `${pctOfBudget}% of ${inr(summary.totalSpendingBudget)} spending budget`;
    } else {
      $('kpi-spent-breakdown').textContent =
        summary.hasExpenses ? 'Set salary to compare with budget' : 'No expenses recorded yet';
    }

    const remCard = $('kpi-cash-remaining').closest('.kpi-card');
    $('kpi-cash-remaining').textContent = inr(summary.cashRemaining);
    remCard.classList.toggle('is-negative', summary.cashRemaining < 0);

    if (summary.cashRemaining < 0) {
      $('kpi-remaining-breakdown').textContent = 'Spent more than cash received this month';
    } else if (summary.explicitSavings > 0) {
      $('kpi-remaining-breakdown').textContent =
        `${inr(Math.max(0, summary.cashInHand))} in hand · ${inr(summary.explicitSavings)} set aside`;
    } else {
      $('kpi-remaining-breakdown').textContent = 'Available cash in hand';
    }

    // Savings Goal Card (Goal, not a spend)
    $('savings-target-pct').textContent = `${summary.savingsPct}%`;
    $('savings-target-val').textContent = inr(summary.savingsTarget);
    $('savings-current-val').textContent = inr(summary.savingsDisplayAmount);

    const savingsLabel = $('savings-primary-label');
    if (summary.savingsDisplayMode === 'explicit') {
      savingsLabel.textContent = 'Set Aside in Savings';
    } else if (summary.savingsDisplayMode === 'projected') {
      savingsLabel.textContent = 'Projected Month-End Savings';
    } else {
      savingsLabel.textContent = 'Saved This Month';
    }

    const savingsBar = $('savings-progress-bar');
    const savingsFill = $('savings-progress-fill');
    const roundedSavPct = Math.round(summary.savingsProgressPct);
    savingsBar.setAttribute('aria-valuenow', String(roundedSavPct));
    savingsFill.style.width = `${summary.savingsProgressPct}%`;

    const statusEl = $('savings-status-text');
    if (summary.salary === 0) {
      statusEl.textContent = 'Set your cash salary to calculate your monthly savings target.';
    } else if (summary.savingsDisplayMode === 'explicit') {
      const diff = summary.savingsTarget - summary.explicitSavings;
      if (diff <= 0) {
        statusEl.textContent = `Goal reached! You set aside ${inr(summary.explicitSavings)} (projected total month-end savings: ${inr(Math.max(0, summary.projectedSavings))}).`;
      } else {
        statusEl.textContent = `${inr(diff)} more to set aside to hit your ${inr(summary.savingsTarget)} goal · Projected month-end unspent cash: ${inr(Math.max(0, summary.projectedSavings))}.`;
      }
    } else if (summary.temporal === 'current') {
      if (summary.projectedSavings >= summary.savingsTarget) {
        statusEl.textContent = `On track! At your current spending pace, you will meet your ${inr(summary.savingsTarget)} savings goal. Tap "+ Record Savings" whenever you lock cash aside.`;
      } else {
        const short = Math.ceil(summary.savingsTarget - Math.max(0, summary.projectedSavings));
        statusEl.textContent = `Projected to fall short by ${inr(short)} at current pace. Check Smart Tips for a daily savings plan.`;
      }
    } else {
      if (summary.actualSaved >= summary.savingsTarget) {
        statusEl.textContent = `Well done! You saved ${inr(summary.actualSaved)} (${Math.round((summary.actualSaved / summary.savingsTarget) * 100)}% of your goal).`;
      } else {
        const short = Math.ceil(summary.savingsTarget - summary.actualSaved);
        statusEl.textContent = `Saved ${inr(summary.actualSaved)} — ${inr(short)} below your ${inr(summary.savingsTarget)} goal.`;
      }
    }

    // Spending Category Budgets Grid
    const catContainer = $('category-budgets-list');
    catContainer.innerHTML = summary.categories
      .map((cat) => {
        const barClass =
          cat.status === 'over'
            ? 'progress-over'
            : cat.status === 'warn'
            ? 'progress-warn'
            : 'progress-safe';
        const remClass =
          cat.status === 'over'
            ? 'cat-remaining-over'
            : cat.status === 'warn'
            ? 'cat-remaining-warn'
            : 'cat-remaining-safe';

        let remText = '';
        if (summary.salary === 0 && cat.spent === 0) {
          remText = 'Set salary to view budget';
        } else if (cat.remaining < 0) {
          remText = `Over by ${inr(Math.abs(cat.remaining))}`;
        } else {
          remText = `${inr(cat.remaining)} left`;
        }

        const pctBadge =
          cat.budget > 0
            ? `${Math.round(cat.percentUsed)}%`
            : cat.spent > 0
            ? 'Over'
            : '0%';

        return `
          <article class="card cat-card">
            <div class="cat-top">
              <div class="cat-identity">
                <span class="cat-dot" style="background: var(${cat.meta.colorVar}, ${cat.meta.hex})" aria-hidden="true"></span>
                <span class="cat-name">${esc(cat.name)}</span>
              </div>
              <span class="cat-pct-tag">${cat.allocationPct}% of salary</span>
            </div>
            <div class="cat-amounts tabular-nums">
              <span class="cat-spent-val">${inr(cat.spent)}</span>
              <span class="cat-budget-val">of ${inr(cat.budget)}</span>
            </div>
            <div class="progress-track" role="progressbar" aria-label="${esc(cat.name)} budget used" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.min(100, Math.round(cat.percentUsed))}">
              <div class="progress-fill ${barClass}" style="width: ${cat.barWidth}%"></div>
            </div>
            <div class="cat-bottom">
              <span class="${remClass} tabular-nums">${esc(remText)}</span>
              <span class="cat-pct-tag tabular-nums">${esc(pctBadge)}</span>
            </div>
          </article>
        `;
      })
      .join('');

    // Credit Cards Snapshot Widget on Dashboard (shown when user has added cards)
    const ccWidget = $('dashboard-cards-widget');
    const ccBody = $('dashboard-cards-body');
    const ccOverview = Budget.getCreditCardOverview(monthKey);
    if (ccOverview.hasCards) {
      ccWidget.classList.remove('hidden');
      const pctStr = ccOverview.totalUtilizationPct.toFixed(1).replace(/\.0$/, '');
      const statusPill =
        ccOverview.overallStatus === 'ideal'
          ? '<span class="pill pill-safe">Ideal (&lt; 10%)</span>'
          : ccOverview.overallStatus === 'safe'
          ? '<span class="pill pill-warn">Healthy (&lt; 30%)</span>'
          : '<span class="pill pill-danger">High (30%+)</span>';
      const fillClass =
        ccOverview.overallStatus === 'ideal'
          ? 'progress-safe'
          : ccOverview.overallStatus === 'safe'
          ? 'progress-warn'
          : 'progress-over';

      ccBody.innerHTML = `
        <div class="savings-stats" style="margin-bottom:8px">
          <div>
            ${statusPill}
            <div class="stat-value tabular-nums" style="margin-top:4px;color:var(--text-primary)">${inr(ccOverview.totalOutstanding)} <span style="font-size:0.86rem;font-weight:600;color:var(--text-muted)">(${pctStr}%)</span></div>
          </div>
          <div class="text-right">
            <span class="stat-label">Total Limit</span>
            <div class="stat-value stat-value-muted tabular-nums">${inr(ccOverview.totalLimit)}</div>
          </div>
        </div>
        <div class="cc-bar-wrapper" style="margin-bottom:10px">
          <div class="progress-track cc-util-track" role="progressbar" aria-label="Overall credit card utilization" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.min(100, Math.round(ccOverview.totalUtilizationPct))}">
            <div class="progress-fill ${fillClass}" style="width:${ccOverview.barWidth}%"></div>
            <span class="cc-marker cc-marker-10"></span>
            <span class="cc-marker cc-marker-30"></span>
          </div>
          <div class="cc-marker-labels" aria-hidden="true">
            <span style="left:10%">10% Ideal</span>
            <span style="left:30%">30% Max</span>
          </div>
        </div>
        <div class="section-hint">Paid in ${esc(Format.formatMonthLabel(monthKey, true))}: <strong class="tabular-nums">${inr(ccOverview.totalPaidThisMonth)}</strong> · ${ccOverview.cards.length} ${ccOverview.cards.length === 1 ? 'card' : 'cards'}</div>
      `;
    } else {
      ccWidget.classList.add('hidden');
      ccBody.innerHTML = '';
    }

    // Top Smart Tip Preview
    const { suggestions } = FinTrack.Suggestions.analyzeMonth(monthKey);
    const tipBox = $('dashboard-top-tip');
    if (suggestions.length > 0) {
      const top = suggestions[0];
      const badgeClass =
        top.severity === 'critical'
          ? 'pill-danger'
          : top.severity === 'warning'
          ? 'pill-warn'
          : top.severity === 'positive'
          ? 'pill-safe'
          : 'pill-info';

      tipBox.innerHTML = `
        <div class="pill ${badgeClass}" style="margin-bottom:8px">${esc(top.icon)} ${esc(top.badge)}</div>
        <h3 class="tip-title" style="margin-bottom:4px">${esc(top.title)}</h3>
        <p class="tip-summary">${esc(top.summary)}</p>
        <p class="tip-action">${esc(top.action)}</p>
      `;
    } else {
      tipBox.innerHTML = `<p class="empty-desc">Add your salary and expenses to get personalized money-saving tips.</p>`;
    }

    // Recent Transactions Preview (up to 4)
    const recentBox = $('dashboard-recent-list');
    const recent = summary.transactions.slice(0, 4);
    if (recent.length === 0) {
      recentBox.innerHTML = `
        <div class="empty-state empty-state-compact">
          <div class="empty-icon" aria-hidden="true">📝</div>
          <p class="empty-title">No expenses yet. Add your first one.</p>
          <p class="empty-desc">Tap the + button anytime you spend cash or receive extra money.</p>
          <button type="button" class="btn btn-primary btn-sm" data-action="open-add">+ Add Transaction</button>
        </div>
      `;
    } else {
      recentBox.innerHTML = recent
        .map((tx) => {
          const meta = Budget.getCategoryMeta(tx.category);
          const isCredit = tx.type === 'Credit';
          const isSav = !isCredit && tx.category === 'Savings';
          const amtClass = isCredit
            ? 'tx-amount-credit'
            : isSav
            ? 'tx-amount-savings'
            : 'tx-amount-expense';
          const signPrefix = isCredit ? '+' : isSav ? '' : '-';

          return `
            <div class="recent-row">
              <div class="tx-left">
                <span class="tx-icon ${isCredit ? 'tx-icon-credit' : isSav ? 'tx-icon-savings' : ''}" aria-hidden="true">${esc(meta.icon)}</span>
                <div class="tx-info">
                  <div class="tx-category">${esc(tx.category)}</div>
                  <div class="tx-date">${esc(Format.formatDateDisplay(tx.date))}${tx.note ? ' · ' + esc(tx.note) : ''}</div>
                </div>
              </div>
              <span class="tx-amount tabular-nums ${amtClass}">${signPrefix}${inr(tx.amount)}</span>
            </div>
          `;
        })
        .join('');
    }
  }

  // =========================================================================
  // SCREEN 2: ADD / EDIT TRANSACTION
  // =========================================================================
  function populateTxCategories(type, selectedCategory) {
    const Budget = FinTrack.Budget;
    const select = $('tx-category');
    const hint = $('tx-category-hint');

    let options = [];
    if (type === 'Credit') {
      options = Budget.CREDIT_CATEGORIES.map((c) => ({ value: c, label: c }));
      hint.textContent = 'Extra money received (your monthly salary is set separately).';
    } else {
      options = Budget.SPENDING_CATEGORIES.map((c) => ({ value: c, label: c })).concat([
        { value: 'Savings', label: 'Savings (Put Aside — Goal)' }
      ]);
      hint.textContent = 'Pick a spending category, or choose Savings when you set cash aside.';
    }

    select.innerHTML = options
      .map(
        (opt) =>
          `<option value="${FinTrack.Format.escapeHTML(opt.value)}">${FinTrack.Format.escapeHTML(opt.label)}</option>`
      )
      .join('');

    if (selectedCategory && options.some((o) => o.value === selectedCategory)) {
      select.value = selectedCategory;
    }
  }

  function openAddTransaction(preset = {}) {
    AppState.editingTxId = null;
    const type = preset.type === 'Credit' ? 'Credit' : 'Expense';

    $('tx-form-heading').textContent = preset.category === 'Savings' ? 'Record Savings' : 'Add Transaction';
    $('tx-form-subtitle').textContent =
      preset.category === 'Savings'
        ? 'Log cash you have safely set aside toward your savings goal.'
        : 'Record a cash expense, savings deposit, or extra credit.';
    $('tx-id').value = '';
    $('tx-amount').value = '';
    $('tx-note').value = '';
    $('tx-date').value = FinTrack.Format.getDefaultDateForMonth(AppState.selectedMonth);
    $('btn-save-tx').textContent = 'Save Transaction';
    $('btn-delete-tx-form').classList.add('hidden');
    clearTxErrors();

    document.querySelectorAll('input[name="tx-type"]').forEach((r) => {
      r.checked = r.value === type;
    });
    populateTxCategories(type, preset.category);

    navigateTo('transaction', { skipRender: true });
    setTimeout(() => $('tx-amount').focus(), 60);
  }

  function openEditTransaction(id) {
    const tx = FinTrack.Storage.getTransactionById(id);
    if (!tx) return;

    AppState.editingTxId = tx.id;
    $('tx-form-heading').textContent = 'Edit Transaction';
    $('tx-form-subtitle').textContent = 'Update the details or delete this entry.';
    $('tx-id').value = tx.id;
    $('tx-amount').value = tx.amount;
    $('tx-date').value = tx.date;
    $('tx-note').value = tx.note || '';
    $('btn-save-tx').textContent = 'Save Changes';
    $('btn-delete-tx-form').classList.remove('hidden');
    clearTxErrors();

    document.querySelectorAll('input[name="tx-type"]').forEach((r) => {
      r.checked = r.value === tx.type;
    });
    populateTxCategories(tx.type, tx.category);

    navigateTo('transaction', { skipRender: true });
    setTimeout(() => $('tx-amount').focus(), 60);
  }

  function clearTxErrors() {
    $('tx-amount-error').classList.add('hidden');
    $('tx-amount-error').textContent = '';
    $('tx-date-error').classList.add('hidden');
    $('tx-date-error').textContent = '';
  }

  function handleTxFormSubmit(e) {
    e.preventDefault();
    clearTxErrors();

    const type = document.querySelector('input[name="tx-type"]:checked').value;
    const amount = Number($('tx-amount').value);
    const category = $('tx-category').value;
    const date = $('tx-date').value;
    const note = $('tx-note').value.trim();

    let hasError = false;
    if (!Number.isFinite(amount) || amount <= 0) {
      $('tx-amount-error').textContent = 'Please enter a valid amount greater than ₹0.';
      $('tx-amount-error').classList.remove('hidden');
      hasError = true;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      $('tx-date-error').textContent = 'Please choose a valid date.';
      $('tx-date-error').classList.remove('hidden');
      hasError = true;
    }
    if (hasError) return;

    const txMonth = date.slice(0, 7);

    if (AppState.editingTxId) {
      FinTrack.Storage.updateTransaction(AppState.editingTxId, {
        date,
        type,
        category,
        amount,
        note
      });
      showToast('Transaction updated.');
    } else {
      FinTrack.Storage.addTransaction({ date, type, category, amount, note });
      showToast(
        type === 'Credit'
          ? `Credit of ${FinTrack.Format.formatINR(amount)} added.`
          : category === 'Savings'
          ? `Savings of ${FinTrack.Format.formatINR(amount)} recorded.`
          : `Expense of ${FinTrack.Format.formatINR(amount)} added.`
      );
    }

    // If user logged into another month, switch to that month so they see it immediately
    if (txMonth !== AppState.selectedMonth) {
      AppState.selectedMonth = txMonth;
      $('month-picker').value = txMonth;
    }

    renderAllBadges();
    navigateTo(AppState.previousScreen || 'dashboard');
  }

  // =========================================================================
  // SCREEN 3: TRANSACTION HISTORY
  // =========================================================================
  function populateHistoryCategoryFilter() {
    const Budget = FinTrack.Budget;
    const select = $('filter-category');
    const prevVal = select.value;

    const allCats = [
      ...Budget.SPENDING_CATEGORIES,
      'Savings',
      ...Budget.CREDIT_CATEGORIES
    ];

    select.innerHTML =
      '<option value="all">All categories</option>' +
      allCats
        .map(
          (c) =>
            `<option value="${FinTrack.Format.escapeHTML(c)}">${FinTrack.Format.escapeHTML(c)}</option>`
        )
        .join('');

    if (prevVal && Array.from(select.options).some((o) => o.value === prevVal)) {
      select.value = prevVal;
    }
  }

  function renderHistoryScreen() {
    const Format = FinTrack.Format;
    const Budget = FinTrack.Budget;
    const esc = Format.escapeHTML;
    const inr = Format.formatINR;

    populateHistoryCategoryFilter();

    const monthKey = AppState.selectedMonth;
    const allMonthTx = FinTrack.Storage.getTransactionsByMonth(monthKey);
    const salary = FinTrack.Storage.getSalary(monthKey);

    $('history-month-summary').textContent =
      `${Format.formatMonthLabel(monthKey)} · Starting salary: ${inr(salary)}`;

    const typeFilter = $('filter-type').value;
    const catFilter = $('filter-category').value;
    const dateFilter = $('filter-date').value;
    const searchFilter = $('filter-search').value.trim().toLowerCase();

    const hasActiveFilters =
      typeFilter !== 'all' || catFilter !== 'all' || dateFilter !== '' || searchFilter !== '';

    $('btn-clear-filters').classList.toggle('hidden', !hasActiveFilters);

    const filtered = allMonthTx.filter((tx) => {
      if (typeFilter !== 'all' && tx.type !== typeFilter) return false;
      if (catFilter !== 'all' && tx.category !== catFilter) return false;
      if (dateFilter && tx.date !== dateFilter) return false;
      if (searchFilter) {
        const hay = `${tx.note} ${tx.category} ${tx.type}`.toLowerCase();
        if (!hay.includes(searchFilter)) return false;
      }
      return true;
    });

    $('history-filter-count').textContent = `${filtered.length} ${filtered.length === 1 ? 'entry' : 'entries'} shown`;

    const listEl = $('history-list');
    if (allMonthTx.length === 0) {
      listEl.innerHTML = `
        <div class="empty-state">
          <div class="empty-icon" aria-hidden="true">🧾</div>
          <p class="empty-title">No transactions yet for ${esc(Format.formatMonthLabel(monthKey))}</p>
          <p class="empty-desc">No expenses yet. Add your first one to start tracking your cash budget.</p>
          <button type="button" class="btn btn-primary" data-action="open-add">+ Add First Transaction</button>
        </div>
      `;
      return;
    }

    if (filtered.length === 0) {
      listEl.innerHTML = `
        <div class="empty-state">
          <div class="empty-icon" aria-hidden="true">🔍</div>
          <p class="empty-title">No matching transactions</p>
          <p class="empty-desc">Try clearing or changing your filters to see all entries for this month.</p>
          <button type="button" class="btn btn-secondary" id="btn-empty-clear-filters">Clear Filters</button>
        </div>
      `;
      const clearBtn = $('btn-empty-clear-filters');
      if (clearBtn) clearBtn.addEventListener('click', clearHistoryFilters);
      return;
    }

    listEl.innerHTML = filtered
      .map((tx) => {
        const meta = Budget.getCategoryMeta(tx.category);
        const isCredit = tx.type === 'Credit';
        const isSav = !isCredit && tx.category === 'Savings';

        const badgeClass = isCredit ? 'pill-safe' : isSav ? 'pill-savings' : 'pill-info';
        const badgeText = isCredit ? 'Credit' : isSav ? 'Savings' : 'Expense';
        const amtClass = isCredit
          ? 'tx-amount-credit'
          : isSav
          ? 'tx-amount-savings'
          : 'tx-amount-expense';
        const sign = isCredit ? '+' : isSav ? '' : '-';

        return `
          <article class="tx-item">
            <div class="tx-left">
              <span class="tx-icon ${isCredit ? 'tx-icon-credit' : isSav ? 'tx-icon-savings' : ''}" aria-hidden="true">${esc(meta.icon)}</span>
              <div class="tx-info">
                <div class="tx-title-row">
                  <span class="tx-category">${esc(tx.category)}</span>
                  <span class="tx-type-badge ${badgeClass}">${badgeText}</span>
                </div>
                ${tx.note ? `<div class="tx-note" title="${esc(tx.note)}">${esc(tx.note)}</div>` : ''}
                <div class="tx-date">${esc(Format.formatDateDisplay(tx.date))}</div>
              </div>
            </div>
            <div class="tx-right">
              <div class="tx-amount tabular-nums ${amtClass}">${sign}${inr(tx.amount)}</div>
              <div class="tx-actions">
                <button type="button" class="tx-action-btn" data-edit-tx="${esc(tx.id)}" aria-label="Edit ${esc(tx.category)} transaction">Edit</button>
                <button type="button" class="tx-action-btn tx-action-del" data-delete-tx="${esc(tx.id)}" aria-label="Delete ${esc(tx.category)} transaction">Delete</button>
              </div>
            </div>
          </article>
        `;
      })
      .join('');
  }

  function clearHistoryFilters() {
    $('filter-type').value = 'all';
    $('filter-category').value = 'all';
    $('filter-date').value = '';
    $('filter-search').value = '';
    renderHistoryScreen();
  }

  // =========================================================================
  // SCREEN 4: COMPARE MONTHS
  // =========================================================================
  function renderCompareScreen() {
    const Format = FinTrack.Format;
    const Budget = FinTrack.Budget;
    const inr = Format.formatINR;
    const esc = Format.escapeHTML;

    const comp = Budget.compareWithPreviousMonth(AppState.selectedMonth);
    const currLabel = Format.formatMonthLabel(comp.monthKey, true);
    const prevLabel = Format.formatMonthLabel(comp.prevKey, true);

    $('compare-subtitle').textContent = `Comparing ${Format.formatMonthLabel(comp.monthKey)} with ${Format.formatMonthLabel(comp.prevKey)}`;
    $('compare-months-pair').textContent = `${currLabel} vs ${prevLabel}`;
    $('col-prev-month').textContent = prevLabel;
    $('col-curr-month').textContent = currLabel;

    // Highlight category that increased the most
    const highlightEl = $('compare-highlight');
    if (comp.biggestIncrease) {
      const bi = comp.biggestIncrease;
      const pctText = bi.hadPreviousBase
        ? ` (+${Math.round(bi.pctChange)}%)`
        : ' (new this month)';
      highlightEl.className = 'card highlight-card';
      highlightEl.innerHTML = `
        <span style="font-size:1.4rem" aria-hidden="true">🔺</span>
        <div>
          <div class="highlight-title">Highest increase: ${esc(bi.category)}</div>
          <p class="highlight-text">
            <strong>${esc(bi.category)}</strong> rose the most compared to ${esc(prevLabel)} — up by
            <strong>${inr(bi.diff)}</strong>${esc(pctText)} (${inr(bi.previous)} → ${inr(bi.current)}).
          </p>
        </div>
      `;
    } else if (comp.current.totalSpent > 0 || comp.previous.totalSpent > 0) {
      highlightEl.className = 'card highlight-card is-good';
      highlightEl.innerHTML = `
        <span style="font-size:1.4rem" aria-hidden="true">✅</span>
        <div>
          <div class="highlight-title">No spending increases over ${esc(prevLabel)}</div>
          <p class="highlight-text">Every spending category is equal to or lower than last month.</p>
        </div>
      `;
    } else {
      highlightEl.className = 'card highlight-card hidden';
      highlightEl.innerHTML = '';
    }

    // Summary comparison cards
    const spendDeltaClass =
      comp.totalDirection === 'up'
        ? 'delta-up'
        : comp.totalDirection === 'down'
        ? 'delta-down'
        : 'delta-flat';
    const spendArrow = comp.totalDirection === 'up' ? '▲' : comp.totalDirection === 'down' ? '▼' : '•';

    const saveDirection = comp.savingsDiff > 0.5 ? 'up' : comp.savingsDiff < -0.5 ? 'down' : 'flat';
    // For savings, UP is good (green) and DOWN is bad (red)
    const saveDeltaClass =
      saveDirection === 'up' ? 'delta-down' : saveDirection === 'down' ? 'delta-up' : 'delta-flat';
    const saveArrow = saveDirection === 'up' ? '▲' : saveDirection === 'down' ? '▼' : '•';

    $('compare-summary-row').innerHTML = `
      <article class="card kpi-card">
        <div class="kpi-label">Total Spending (${esc(currLabel)})</div>
        <div class="kpi-value tabular-nums">${inr(comp.current.totalSpent)}</div>
        <div class="kpi-meta">
          <span class="${spendDeltaClass} tabular-nums">${spendArrow} ${inr(comp.totalDiff, { showPlus: true })} (${Math.round(Math.abs(comp.totalPctChange))}%)</span>
          vs ${inr(comp.previous.totalSpent)} in ${esc(prevLabel)}
        </div>
      </article>
      <article class="card kpi-card">
        <div class="kpi-label">${comp.current.temporal === 'current' ? 'Projected' : 'Actual'} Savings (${esc(currLabel)})</div>
        <div class="kpi-value tabular-nums" style="color:var(--savings)">${inr(comp.currSaved)}</div>
        <div class="kpi-meta">
          <span class="${saveDeltaClass} tabular-nums">${saveArrow} ${inr(comp.savingsDiff, { showPlus: true })}</span>
          vs ${inr(comp.prevSaved)} saved in ${esc(prevLabel)}
        </div>
      </article>
    `;

    // Category-by-category table
    const tbody = $('compare-table-body');
    const biggestName = comp.biggestIncrease ? comp.biggestIncrease.category : null;

    const rowsHTML = comp.rows
      .map((row) => {
        const isBiggest = row.category === biggestName;
        const deltaClass =
          row.direction === 'up'
            ? 'delta-up'
            : row.direction === 'down'
            ? 'delta-down'
            : 'delta-flat';
        const arrow = row.direction === 'up' ? '▲' : row.direction === 'down' ? '▼' : '–';
        const pctLabel =
          row.direction === 'flat'
            ? '0%'
            : !row.hadPreviousBase && row.current > 0
            ? 'New'
            : `${row.diff > 0 ? '+' : ''}${Math.round(row.pctChange)}%`;

        return `
          <tr class="${isBiggest ? 'row-highlight' : ''}">
            <td>
              <strong>${esc(row.meta.icon)} ${esc(row.category)}</strong>
              ${isBiggest ? '<span class="pill pill-warn" style="margin-left:6px">Highest rise</span>' : ''}
            </td>
            <td class="num">${inr(row.previous)}</td>
            <td class="num"><strong>${inr(row.current)}</strong></td>
            <td class="num ${deltaClass}">${inr(row.diff, { showPlus: true })}</td>
            <td class="num ${deltaClass}">${arrow} ${esc(pctLabel)}</td>
          </tr>
        `;
      })
      .join('');

    const totalPctLabel =
      comp.totalDirection === 'flat'
        ? '0%'
        : comp.previous.totalSpent === 0 && comp.current.totalSpent > 0
        ? 'New'
        : `${comp.totalDiff > 0 ? '+' : ''}${Math.round(comp.totalPctChange)}%`;

    const totalRowHTML = `
      <tr class="row-total">
        <td>Total Spending</td>
        <td class="num">${inr(comp.previous.totalSpent)}</td>
        <td class="num">${inr(comp.current.totalSpent)}</td>
        <td class="num ${spendDeltaClass}">${inr(comp.totalDiff, { showPlus: true })}</td>
        <td class="num ${spendDeltaClass}">${spendArrow} ${esc(totalPctLabel)}</td>
      </tr>
    `;

    tbody.innerHTML = rowsHTML + totalRowHTML;

    // Multi-month chart (3 or 6 months)
    const series = Budget.getMultiMonthSeries(AppState.selectedMonth, AppState.chartMonths);
    FinTrack.Charts.renderMultiMonthChart(
      $('multi-month-chart'),
      $('chart-legend'),
      series,
      AppState.chartCategory
    );
  }

  // =========================================================================
  // SCREEN 5: SMART SUGGESTIONS
  // =========================================================================
  function renderSuggestionsScreen() {
    const Format = FinTrack.Format;
    const inr = Format.formatINR;
    const esc = Format.escapeHTML;

    const { projection, suggestions } = FinTrack.Suggestions.analyzeMonth(AppState.selectedMonth);
    const monthLabel = Format.formatMonthLabel(AppState.selectedMonth);

    // Projection Card
    $('projection-amount').textContent = inr(projection.projectedSpend);

    if (projection.temporal === 'current') {
      $('projection-badge').textContent = 'Month-End Projection';
      if (projection.totalSpent === 0) {
        $('projection-detail').textContent =
          `No expenses logged yet in ${monthLabel}. Your projected spend will update automatically as you record daily expenses.`;
      } else {
        const diffText =
          projection.spendingBudget > 0
            ? projection.projectedDiffFromBudget > 0
              ? `That is ${inr(projection.projectedDiffFromBudget)} over your ${inr(projection.spendingBudget)} spending budget.`
              : `That is ${inr(Math.abs(projection.projectedDiffFromBudget))} under your ${inr(projection.spendingBudget)} spending budget.`
            : 'Set your monthly salary to compare this against your spending budget.';

        $('projection-detail').textContent =
          `Based on your daily average of ${inr(projection.dailyAverage)}/day across ${projection.daysElapsed} ${projection.daysElapsed === 1 ? 'day' : 'days'} so far. ${diffText}`;
      }
    } else if (projection.temporal === 'past') {
      $('projection-badge').textContent = 'Final Month Spend';
      $('projection-detail').textContent =
        `Total spending in ${monthLabel} averaged ${inr(projection.dailyAverage)}/day over ${projection.totalDays} days.`;
    } else {
      $('projection-badge').textContent = 'Upcoming Month';
      $('projection-detail').textContent =
        `${monthLabel} hasn't started yet. Any pre-logged expenses are shown above.`;
    }

    $('projection-metrics').innerHTML = `
      <div class="metric-chip">
        <div class="metric-chip-label">Daily Average</div>
        <div class="metric-chip-val tabular-nums">${inr(projection.dailyAverage)}/day</div>
      </div>
      <div class="metric-chip">
        <div class="metric-chip-label">Spending Budget</div>
        <div class="metric-chip-val tabular-nums">${inr(projection.spendingBudget)}</div>
      </div>
      <div class="metric-chip">
        <div class="metric-chip-label">${projection.temporal === 'current' ? 'Safe Daily Limit Left' : 'Days in Month'}</div>
        <div class="metric-chip-val tabular-nums">${
          projection.temporal === 'current'
            ? projection.daysRemaining > 0 && projection.spendingBudget > 0
              ? `${inr(projection.recommendedDailyCap)}/day`
              : '—'
            : `${projection.totalDays} days`
        }</div>
      </div>
    `;

    // Suggestions list: Top 3 first, with "See all" toggle
    const totalCount = suggestions.length;
    const visible = AppState.showAllTips ? suggestions : suggestions.slice(0, 3);

    $('tips-showing-label').textContent =
      totalCount > 0 ? `Showing ${visible.length} of ${totalCount}` : '';

    const listEl = $('suggestions-list');
    listEl.innerHTML = visible
      .map((tip) => {
        const cardClass =
          tip.severity === 'critical'
            ? 'tip-critical'
            : tip.severity === 'warning'
            ? 'tip-warning'
            : tip.severity === 'positive'
            ? 'tip-positive'
            : '';

        const pillClass =
          tip.severity === 'critical'
            ? 'pill-danger'
            : tip.severity === 'warning'
            ? 'pill-warn'
            : tip.severity === 'positive'
            ? 'pill-safe'
            : 'pill-info';

        return `
          <article class="card tip-card ${cardClass}">
            <div class="tip-icon" aria-hidden="true">${esc(tip.icon)}</div>
            <div class="tip-body">
              <div class="tip-head">
                <h3 class="tip-title">${esc(tip.title)}</h3>
                <span class="pill ${pillClass}">${esc(tip.badge)}</span>
              </div>
              <p class="tip-summary">${esc(tip.summary)}</p>
              <div class="tip-action"><strong>Tip:</strong> ${esc(tip.action)}</div>
            </div>
          </article>
        `;
      })
      .join('');

    const toggleBtn = $('btn-toggle-all-tips');
    if (totalCount > 3) {
      toggleBtn.classList.remove('hidden');
      toggleBtn.textContent = AppState.showAllTips
        ? 'Show top 3 only'
        : `See all ${totalCount} suggestions`;
    } else {
      toggleBtn.classList.add('hidden');
    }
  }

  // =========================================================================
  // SCREEN 6: SETTINGS
  // =========================================================================
  function renderSettingsScreen() {
    const Format = FinTrack.Format;
    const Budget = FinTrack.Budget;
    const esc = Format.escapeHTML;

    const monthKey = AppState.selectedMonth;
    const monthLabel = Format.formatMonthLabel(monthKey);
    const salary = FinTrack.Storage.getSalary(monthKey);
    const allocations = FinTrack.Storage.getAllocations();

    $('settings-month-label').textContent = monthLabel;
    $('csv-month-label').textContent = monthLabel;
    $('settings-salary-input').value = salary > 0 ? salary : '';

    const grid = $('allocations-grid');
    grid.innerHTML = Budget.ALL_BUDGET_CATEGORIES.map((cat) => {
      const meta = Budget.getCategoryMeta(cat);
      const pct = allocations[cat] || 0;
      const rupeeAmt = Math.round((salary * pct) / 100);
      const subText = cat === 'Savings' ? 'Goal (not a spend)' : 'Spending budget';

      return `
        <div class="alloc-row">
          <div>
            <div class="alloc-name">${esc(meta.icon)} ${esc(cat)}</div>
            <div class="alloc-sub">${subText}</div>
          </div>
          <div class="alloc-input-wrap">
            <label for="alloc-${esc(cat)}" class="sr-only">${esc(cat)} budget percentage</label>
            <input type="number" id="alloc-${esc(cat)}" data-alloc-cat="${esc(cat)}" min="0" max="100" step="1" value="${pct}" inputmode="numeric">
            <span aria-hidden="true">%</span>
          </div>
          <div class="alloc-rupee tabular-nums" data-alloc-rupee="${esc(cat)}">${Format.formatINR(rupeeAmt)}</div>
        </div>
      `;
    }).join('');

    updateAllocationValidationUI();
  }

  function updateAllocationValidationUI() {
    const salary = FinTrack.Storage.getSalary(AppState.selectedMonth);
    const inputs = document.querySelectorAll('[data-alloc-cat]');
    let sum = 0;

    inputs.forEach((inp) => {
      const cat = inp.getAttribute('data-alloc-cat');
      const val = Number(inp.value);
      const safe = Number.isFinite(val) && val >= 0 ? val : 0;
      sum += safe;

      const rupeeEl = document.querySelector(`[data-alloc-rupee="${cat}"]`);
      if (rupeeEl) {
        rupeeEl.textContent = FinTrack.Format.formatINR(Math.round((salary * safe) / 100));
      }
    });

    const roundedSum = Math.round(sum * 100) / 100;
    const isValid = Math.abs(roundedSum - 100) < 0.01;

    $('allocation-total-pct').textContent = `${roundedSum}%`;
    $('allocation-total-bar').classList.toggle('is-invalid', !isValid);

    const warnEl = $('allocation-warning');
    if (isValid) {
      warnEl.classList.add('hidden');
    } else {
      const diff = Math.round((100 - roundedSum) * 100) / 100;
      warnEl.textContent =
        diff > 0
          ? `Total is ${roundedSum}%. Please add ${diff}% more so the total equals 100%.`
          : `Total is ${roundedSum}%. Please reduce by ${Math.abs(diff)}% so the total equals 100%.`;
      warnEl.classList.remove('hidden');
    }

    $('btn-save-allocations').disabled = !isValid;
  }

  // =========================================================================
  // SCREEN 8: CREDIT CARDS
  // =========================================================================
  function getUtilizationMeta(status) {
    if (status === 'ideal') {
      return { pillClass: 'pill-safe', barClass: 'progress-safe', label: 'Ideal (< 10%)' };
    }
    if (status === 'safe') {
      return { pillClass: 'pill-warn', barClass: 'progress-warn', label: 'Healthy (< 30%)' };
    }
    return { pillClass: 'pill-danger', barClass: 'progress-over', label: 'High (30%+)' };
  }

  function renderCardsScreen() {
    const Format = FinTrack.Format;
    const Budget = FinTrack.Budget;
    const inr = Format.formatINR;
    const esc = Format.escapeHTML;

    const monthKey = AppState.selectedMonth;
    const overview = Budget.getCreditCardOverview(monthKey);
    const meta = getUtilizationMeta(overview.overallStatus);
    const pctDisplay = overview.totalUtilizationPct.toFixed(1).replace(/\.0$/, '') + '%';

    // Overall Utilization Card
    const badgeEl = $('cc-overall-badge');
    badgeEl.className = `pill ${overview.hasCards ? meta.pillClass : 'pill-info'}`;
    badgeEl.textContent = overview.hasCards ? meta.label : 'No Cards Yet';

    $('cc-overall-pct').textContent = pctDisplay;
    const barEl = $('cc-overall-bar');
    const fillEl = $('cc-overall-fill');
    barEl.setAttribute('aria-valuenow', String(Math.min(100, Math.round(overview.totalUtilizationPct))));
    fillEl.className = `progress-fill ${meta.barClass}`;
    fillEl.style.width = `${overview.barWidth}%`;

    $('cc-total-outstanding').textContent = inr(overview.totalOutstanding);
    $('cc-total-limit').textContent = inr(overview.totalLimit);
    $('cc-total-available').textContent = inr(overview.totalAvailable);
    $('cc-month-paid-label').textContent = `Paid (${Format.formatMonthLabel(monthKey, true)})`;
    $('cc-month-paid').textContent = inr(overview.totalPaidThisMonth);

    const guidanceEl = $('cc-overall-guidance');
    if (!overview.hasCards) {
      guidanceEl.textContent =
        'Add your credit cards to track limits, log every bill payment, and keep utilization below 30% (below 10% is ideal).';
    } else if (overview.overallStatus === 'ideal') {
      guidanceEl.textContent =
        `Excellent! Overall utilization is ${pctDisplay} — inside the ideal below-10% zone (under ${inr(overview.overallIdealCap10)}).`;
    } else if (overview.overallStatus === 'safe') {
      guidanceEl.textContent =
        `Healthy! Utilization is ${pctDisplay} (safely below 30% / ${inr(overview.overallSafeCap30)}). Pay down ${inr(overview.overallPayToReach10)} to reach the ideal below-10% zone.`;
    } else {
      guidanceEl.textContent =
        `High utilization (${pctDisplay} — above 30%). Pay at least ${inr(overview.overallPayToReach30)} to get below 30%, or ${inr(overview.overallPayToReach10)} for ideal below-10% utilization.`;
    }

    // Cards Grid
    const cardsListEl = $('cc-cards-list');
    if (!overview.hasCards) {
      cardsListEl.innerHTML = `
        <div class="empty-state" style="grid-column: 1 / -1">
          <div class="empty-icon" aria-hidden="true">💳</div>
          <p class="empty-title">No credit cards added yet</p>
          <p class="empty-desc">Add your credit cards and limits to track every payment and stay below 30% utilization (below 10% ideal).</p>
          <button type="button" class="btn btn-primary" data-action="open-add-card">+ Add First Credit Card</button>
        </div>
      `;
    } else {
      cardsListEl.innerHTML = overview.cards
        .map((card) => {
          const cMeta = getUtilizationMeta(card.status);
          const cPct = card.utilizationPct.toFixed(1).replace(/\.0$/, '') + '%';
          const digitsText = card.last4 ? `•••• ${card.last4}` : 'Credit Card';
          const dueText = card.dueDay > 0 ? ` · Due on day ${card.dueDay}` : '';

          let noteText = '';
          if (card.status === 'ideal') {
            noteText = `Ideal zone! Staying below 10% (${inr(card.idealCap10)}) boosts your credit score.`;
          } else if (card.status === 'safe') {
            noteText = `Below 30% safe limit. Pay ${inr(card.payToReach10)} to reach ideal < 10%.`;
          } else {
            noteText = `Above 30% limit! Pay ${inr(card.payToReach30)} to get under 30% (or ${inr(card.payToReach10)} for < 10%).`;
          }

          return `
            <article class="card cc-card">
              <div class="cc-card-head">
                <div>
                  <div class="cc-card-name">💳 ${esc(card.name)}</div>
                  <div class="cc-card-digits">${esc(digitsText)}${esc(dueText)}</div>
                </div>
                <span class="pill ${cMeta.pillClass}">${esc(cMeta.label)}</span>
              </div>

              <div class="cc-card-amounts tabular-nums">
                <div>
                  <span class="cc-card-balance">${inr(card.outstanding)}</span>
                  <span class="cat-budget-val"> used (${cPct})</span>
                </div>
                <span class="cat-budget-val">Limit ${inr(card.limit)}</span>
              </div>

              <div class="cc-bar-wrapper" style="margin:0 0 14px">
                <div class="progress-track cc-util-track" role="progressbar" aria-label="${esc(card.name)} utilization" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.min(100, Math.round(card.utilizationPct))}">
                  <div class="progress-fill ${cMeta.barClass}" style="width:${card.barWidth}%"></div>
                  <span class="cc-marker cc-marker-10" title="10% Ideal: ${inr(card.idealCap10)}"></span>
                  <span class="cc-marker cc-marker-30" title="30% Max Safe: ${inr(card.safeCap30)}"></span>
                </div>
                <div class="cc-marker-labels" aria-hidden="true">
                  <span style="left:10%">10%</span>
                  <span style="left:30%">30%</span>
                </div>
              </div>

              <div class="cc-card-targets tabular-nums">
                <span>10% Ideal: <strong>${inr(card.idealCap10)}</strong></span>
                <span>30% Max: <strong>${inr(card.safeCap30)}</strong></span>
                <span>Available: <strong>${inr(card.availableLimit)}</strong></span>
              </div>

              <p class="cc-card-note">${esc(noteText)}</p>

              <div class="cc-card-actions">
                <button type="button" class="btn btn-primary btn-sm" data-pay-card="${esc(card.id)}">+ Log Payment</button>
                <button type="button" class="btn btn-secondary btn-sm" data-charge-card="${esc(card.id)}">+ Spend</button>
                <button type="button" class="tx-action-btn" data-edit-card="${esc(card.id)}">Edit</button>
                <button type="button" class="tx-action-btn tx-action-del" data-delete-card="${esc(card.id)}">Delete</button>
              </div>
            </article>
          `;
        })
        .join('');
    }

    // Update Card Filter dropdown
    const cardFilterEl = $('cc-filter-card');
    const prevFilter = cardFilterEl.value;
    cardFilterEl.innerHTML =
      '<option value="all">All cards</option>' +
      overview.cards
        .map((c) => `<option value="${esc(c.id)}">${esc(c.name)}</option>`)
        .join('');
    if (prevFilter && Array.from(cardFilterEl.options).some((o) => o.value === prevFilter)) {
      cardFilterEl.value = prevFilter;
    }

    renderCardEntriesList(overview);
  }

  function renderCardEntriesList(overview) {
    const Format = FinTrack.Format;
    const inr = Format.formatINR;
    const esc = Format.escapeHTML;

    const cardFilter = $('cc-filter-card').value;
    const typeFilter = $('cc-filter-type').value;
    const cardNameMap = {};
    overview.cards.forEach((c) => {
      cardNameMap[c.id] = c.name + (c.last4 ? ` (••${c.last4})` : '');
    });

    const filtered = overview.allEntries.filter((e) => {
      if (cardFilter !== 'all' && e.cardId !== cardFilter) return false;
      if (typeFilter !== 'all' && e.entryType !== typeFilter) return false;
      return true;
    });

    const listEl = $('cc-entries-list');
    if (overview.allEntries.length === 0) {
      listEl.innerHTML = `
        <div class="empty-state">
          <div class="empty-icon" aria-hidden="true">🧾</div>
          <p class="empty-title">No credit card payments or spends recorded yet</p>
          <p class="empty-desc">Use "+ Record Payment / Spend" to keep a clear log of every credit card bill payment and swipe.</p>
        </div>
      `;
      return;
    }

    if (filtered.length === 0) {
      listEl.innerHTML = `
        <div class="empty-state">
          <p class="empty-title">No matching card entries</p>
          <p class="empty-desc">Try switching the card or entry type filter above.</p>
        </div>
      `;
      return;
    }

    listEl.innerHTML = filtered
      .map((entry) => {
        const isPayment = entry.entryType === 'Payment';
        const cardLabel = cardNameMap[entry.cardId] || 'Credit Card';
        return `
          <article class="tx-item">
            <div class="tx-left">
              <span class="tx-icon ${isPayment ? 'tx-icon-credit' : ''}" aria-hidden="true">${isPayment ? '✅' : '💳'}</span>
              <div class="tx-info">
                <div class="tx-title-row">
                  <span class="tx-category">${esc(cardLabel)}</span>
                  <span class="tx-type-badge ${isPayment ? 'pill-safe' : 'pill-warn'}">${isPayment ? 'Bill Payment' : 'Card Spend'}</span>
                </div>
                ${entry.note ? `<div class="tx-note" title="${esc(entry.note)}">${esc(entry.note)}</div>` : ''}
                <div class="tx-date">${esc(Format.formatDateDisplay(entry.date))}</div>
              </div>
            </div>
            <div class="tx-right">
              <div class="tx-amount tabular-nums ${isPayment ? 'tx-amount-credit' : 'tx-amount-expense'}">${isPayment ? '-' : '+'}${inr(entry.amount)}</div>
              <div class="tx-actions">
                <button type="button" class="tx-action-btn" data-edit-cc-entry="${esc(entry.id)}">Edit</button>
                <button type="button" class="tx-action-btn tx-action-del" data-delete-cc-entry="${esc(entry.id)}">Delete</button>
              </div>
            </div>
          </article>
        `;
      })
      .join('');
  }

  // --- Credit Card Modals ---
  function openCardModal(cardId) {
    $('card-form-error').classList.add('hidden');
    if (cardId) {
      const card = FinTrack.Storage.getCreditCardById(cardId);
      if (!card) return;
      $('card-modal-title').textContent = 'Edit Credit Card';
      $('card-id').value = card.id;
      $('card-name').value = card.name;
      $('card-limit').value = card.limit;
      $('card-opening').value = card.openingBalance || '';
      $('card-last4').value = card.last4 || '';
      $('card-due-day').value = card.dueDay || '';
      $('card-modal-submit').textContent = 'Save Changes';
    } else {
      $('card-modal-title').textContent = 'Add Credit Card';
      $('card-id').value = '';
      $('card-name').value = '';
      $('card-limit').value = '';
      $('card-opening').value = '';
      $('card-last4').value = '';
      $('card-due-day').value = '';
      $('card-modal-submit').textContent = 'Add Card';
    }
    $('card-modal').classList.remove('hidden');
    setTimeout(() => $('card-name').focus(), 30);
  }

  function closeCardModal() {
    $('card-modal').classList.add('hidden');
  }

  function openCardEntryModal(options = {}) {
    const cards = FinTrack.Storage.getCreditCards();
    if (cards.length === 0) {
      showToast('Please add a credit card first.');
      openCardModal();
      return;
    }

    $('cc-entry-error').classList.add('hidden');
    const selectEl = $('cc-entry-card');
    selectEl.innerHTML = cards
      .map(
        (c) =>
          `<option value="${FinTrack.Format.escapeHTML(c.id)}">${FinTrack.Format.escapeHTML(
            c.name + (c.last4 ? ` (••${c.last4})` : '')
          )}</option>`
      )
      .join('');

    if (options.entryId) {
      const existing = FinTrack.Storage.getCreditCardEntryById(options.entryId);
      if (!existing) return;
      $('card-entry-modal-title').textContent = 'Edit Card Entry';
      $('card-entry-id').value = existing.id;
      $('cc-entry-card').value = existing.cardId;
      $('cc-entry-amount').value = existing.amount;
      $('cc-entry-date').value = existing.date;
      $('cc-entry-note').value = existing.note || '';
      $('cc-sync-cash').checked = false;
      $('cc-sync-cash-wrap').classList.add('hidden');
      document.querySelectorAll('input[name="cc-entry-type"]').forEach((r) => {
        r.checked = r.value === existing.entryType;
      });
      $('card-entry-submit').textContent = 'Save Changes';
    } else {
      const entryType = options.entryType === 'Charge' ? 'Charge' : 'Payment';
      $('card-entry-modal-title').textContent =
        entryType === 'Payment' ? 'Record Credit Card Payment' : 'Record Credit Card Spend';
      $('card-entry-id').value = '';
      if (options.cardId) selectEl.value = options.cardId;
      $('cc-entry-amount').value = '';
      $('cc-entry-date').value = FinTrack.Format.getDefaultDateForMonth(AppState.selectedMonth);
      $('cc-entry-note').value = '';
      $('cc-sync-cash').checked = false;
      $('cc-sync-cash-wrap').classList.toggle('hidden', entryType !== 'Payment');
      document.querySelectorAll('input[name="cc-entry-type"]').forEach((r) => {
        r.checked = r.value === entryType;
      });
      $('card-entry-submit').textContent = entryType === 'Payment' ? 'Save Payment' : 'Save Spend';
    }

    $('card-entry-modal').classList.remove('hidden');
    setTimeout(() => $('cc-entry-amount').focus(), 30);
  }

  function closeCardEntryModal() {
    $('card-entry-modal').classList.add('hidden');
  }

  // =========================================================================
  // Modals (Confirmation & Quick Salary)
  // =========================================================================
  function openConfirmModal({ title, description, confirmLabel, requireWord, onConfirm }) {
    AppState.modalConfirmCallback = onConfirm;
    AppState.modalRequiresWord = requireWord || null;

    $('modal-title').textContent = title;
    $('modal-desc').textContent = description;
    $('modal-confirm-btn').textContent = confirmLabel || 'Confirm';

    const inputWrap = $('modal-confirm-input-wrap');
    const inputEl = $('modal-confirm-input');

    if (requireWord) {
      inputWrap.classList.remove('hidden');
      inputEl.value = '';
      $('modal-confirm-btn').disabled = true;
    } else {
      inputWrap.classList.add('hidden');
      $('modal-confirm-btn').disabled = false;
    }

    $('confirm-modal').classList.remove('hidden');
    setTimeout(() => {
      if (requireWord) inputEl.focus();
      else $('modal-confirm-btn').focus();
    }, 30);
  }

  function closeConfirmModal() {
    $('confirm-modal').classList.add('hidden');
    AppState.modalConfirmCallback = null;
    AppState.modalRequiresWord = null;
  }

  function openSalaryModal() {
    const monthLabel = FinTrack.Format.formatMonthLabel(AppState.selectedMonth);
    const currentSalary = FinTrack.Storage.getSalary(AppState.selectedMonth);
    $('salary-modal-month').textContent = monthLabel;
    $('modal-salary-input').value = currentSalary > 0 ? currentSalary : '';
    $('salary-modal').classList.remove('hidden');
    setTimeout(() => $('modal-salary-input').focus(), 30);
  }

  function closeSalaryModal() {
    $('salary-modal').classList.add('hidden');
  }

  // =========================================================================
  // Event Binding & Boot
  // =========================================================================
  function bindEvents() {
    // Delegated clicks for navigation & dynamic buttons
    document.addEventListener('click', (e) => {
      const screenBtn = e.target.closest('[data-screen]');
      if (screenBtn) {
        navigateTo(screenBtn.getAttribute('data-screen'));
        return;
      }

      const actionBtn = e.target.closest('[data-action]');
      if (actionBtn) {
        const action = actionBtn.getAttribute('data-action');
        if (action === 'open-add') openAddTransaction();
        if (action === 'open-add-card') openCardModal();
        if (action === 'toggle-theme') toggleTheme();
        return;
      }

      const payCardBtn = e.target.closest('[data-pay-card]');
      if (payCardBtn) {
        openCardEntryModal({ cardId: payCardBtn.getAttribute('data-pay-card'), entryType: 'Payment' });
        return;
      }

      const chargeCardBtn = e.target.closest('[data-charge-card]');
      if (chargeCardBtn) {
        openCardEntryModal({ cardId: chargeCardBtn.getAttribute('data-charge-card'), entryType: 'Charge' });
        return;
      }

      const editCardBtn = e.target.closest('[data-edit-card]');
      if (editCardBtn) {
        openCardModal(editCardBtn.getAttribute('data-edit-card'));
        return;
      }

      const deleteCardBtn = e.target.closest('[data-delete-card]');
      if (deleteCardBtn) {
        const cid = deleteCardBtn.getAttribute('data-delete-card');
        const card = FinTrack.Storage.getCreditCardById(cid);
        if (!card) return;
        openConfirmModal({
          title: `Delete ${card.name}?`,
          description: 'This removes the card and all its payment/spend entries from FinTrack.',
          confirmLabel: 'Delete Card',
          onConfirm: () => {
            FinTrack.Storage.deleteCreditCard(cid);
            renderAllBadges();
            renderCurrentScreen();
            showToast(`${card.name} removed.`);
          }
        });
        return;
      }

      const editCcEntryBtn = e.target.closest('[data-edit-cc-entry]');
      if (editCcEntryBtn) {
        openCardEntryModal({ entryId: editCcEntryBtn.getAttribute('data-edit-cc-entry') });
        return;
      }

      const deleteCcEntryBtn = e.target.closest('[data-delete-cc-entry]');
      if (deleteCcEntryBtn) {
        const eid = deleteCcEntryBtn.getAttribute('data-delete-cc-entry');
        const entry = FinTrack.Storage.getCreditCardEntryById(eid);
        if (!entry) return;
        openConfirmModal({
          title: 'Delete Card Entry?',
          description: `Remove this ${entry.entryType.toLowerCase()} of ${FinTrack.Format.formatINR(entry.amount)} on ${FinTrack.Format.formatDateDisplay(entry.date)}?`,
          confirmLabel: 'Delete',
          onConfirm: () => {
            FinTrack.Storage.deleteCreditCardEntry(eid);
            renderAllBadges();
            renderCurrentScreen();
            showToast('Card entry deleted.');
          }
        });
        return;
      }

      const paletteBtn = e.target.closest('[data-palette-pick]');
      if (paletteBtn) {
        selectPalette(paletteBtn.getAttribute('data-palette-pick'));
        return;
      }

      const editBtn = e.target.closest('[data-edit-tx]');
      if (editBtn) {
        openEditTransaction(editBtn.getAttribute('data-edit-tx'));
        return;
      }

      const delBtn = e.target.closest('[data-delete-tx]');
      if (delBtn) {
        const id = delBtn.getAttribute('data-delete-tx');
        const tx = FinTrack.Storage.getTransactionById(id);
        if (!tx) return;
        openConfirmModal({
          title: 'Delete Transaction?',
          description: `Remove ${tx.category} (${FinTrack.Format.formatINR(tx.amount)}) on ${FinTrack.Format.formatDateDisplay(tx.date)}?`,
          confirmLabel: 'Delete',
          onConfirm: () => {
            FinTrack.Storage.deleteTransaction(id);
            renderAllBadges();
            renderCurrentScreen();
            showToast('Transaction deleted.');
          }
        });
        return;
      }

      const chartMonthsBtn = e.target.closest('[data-chart-months]');
      if (chartMonthsBtn) {
        AppState.chartMonths = Number(chartMonthsBtn.getAttribute('data-chart-months')) || 6;
        document.querySelectorAll('[data-chart-months]').forEach((b) => {
          b.classList.toggle('active', b === chartMonthsBtn);
        });
        renderCompareScreen();
      }
    });

    // Month Selector controls
    $('btn-prev-month').addEventListener('click', () => {
      setSelectedMonth(FinTrack.Format.shiftMonth(AppState.selectedMonth, -1));
    });
    $('btn-next-month').addEventListener('click', () => {
      setSelectedMonth(FinTrack.Format.shiftMonth(AppState.selectedMonth, 1));
    });
    $('month-picker').addEventListener('change', (e) => {
      if (e.target.value) setSelectedMonth(e.target.value);
    });
    $('btn-jump-current').addEventListener('click', () => {
      setSelectedMonth(FinTrack.Format.getMonthKey(new Date()));
    });

    // Dashboard Salary & Savings buttons
    $('btn-quick-salary').addEventListener('click', openSalaryModal);
    $('btn-log-savings').addEventListener('click', () => {
      openAddTransaction({ type: 'Expense', category: 'Savings' });
    });

    $('inline-salary-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const val = Number($('inline-salary-input').value);
      if (!Number.isFinite(val) || val <= 0) {
        showToast('Please enter a valid salary amount greater than ₹0.');
        $('inline-salary-input').focus();
        return;
      }
      FinTrack.Storage.setSalary(AppState.selectedMonth, val);
      renderAllBadges();
      renderDashboard();
      showToast(`Salary set to ${FinTrack.Format.formatINR(val)}.`);
    });

    $('btn-load-sample-inline').addEventListener('click', loadSampleDataAction);
    $('btn-load-sample-settings').addEventListener('click', loadSampleDataAction);

    // Quick Salary Modal
    $('salary-modal-cancel').addEventListener('click', closeSalaryModal);
    $('salary-modal').addEventListener('click', (e) => {
      if (e.target === $('salary-modal')) closeSalaryModal();
    });
    $('modal-salary-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const val = Number($('modal-salary-input').value);
      if (!Number.isFinite(val) || val < 0) {
        showToast('Please enter a valid amount.');
        return;
      }
      FinTrack.Storage.setSalary(AppState.selectedMonth, val);
      closeSalaryModal();
      renderAllBadges();
      renderCurrentScreen();
      showToast(
        val > 0
          ? `Salary updated to ${FinTrack.Format.formatINR(val)}.`
          : 'Salary cleared for this month.'
      );
    });

    // Add / Edit Transaction Form
    document.querySelectorAll('input[name="tx-type"]').forEach((radio) => {
      radio.addEventListener('change', (e) => {
        populateTxCategories(e.target.value);
      });
    });

    $('tx-form').addEventListener('submit', handleTxFormSubmit);
    $('btn-cancel-tx').addEventListener('click', () => {
      navigateTo(AppState.previousScreen || 'dashboard');
    });

    $('btn-delete-tx-form').addEventListener('click', () => {
      const id = AppState.editingTxId;
      if (!id) return;
      openConfirmModal({
        title: 'Delete Transaction?',
        description: 'This transaction will be permanently removed from this browser.',
        confirmLabel: 'Delete',
        onConfirm: () => {
          FinTrack.Storage.deleteTransaction(id);
          renderAllBadges();
          navigateTo(AppState.previousScreen || 'history');
          showToast('Transaction deleted.');
        }
      });
    });

    // History Filters
    ['filter-type', 'filter-category', 'filter-date'].forEach((id) => {
      $(id).addEventListener('change', renderHistoryScreen);
    });
    $('filter-search').addEventListener('input', renderHistoryScreen);
    $('btn-clear-filters').addEventListener('click', clearHistoryFilters);

    // Compare Chart Category selector
    $('chart-category-select').addEventListener('change', (e) => {
      AppState.chartCategory = e.target.value;
      renderCompareScreen();
    });

    // Suggestions "See all" toggle
    $('btn-toggle-all-tips').addEventListener('click', () => {
      AppState.showAllTips = !AppState.showAllTips;
      renderSuggestionsScreen();
    });

    // Settings: Salary update
    $('settings-salary-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const val = Number($('settings-salary-input').value);
      if (!Number.isFinite(val) || val < 0) {
        showToast('Please enter a valid salary amount.');
        return;
      }
      FinTrack.Storage.setSalary(AppState.selectedMonth, val);
      renderAllBadges();
      renderSettingsScreen();
      showToast(
        val > 0
          ? `Salary updated to ${FinTrack.Format.formatINR(val)}.`
          : 'Salary cleared for this month.'
      );
    });

    // Settings: Budget Split live validation & save
    $('allocations-grid').addEventListener('input', (e) => {
      if (e.target.matches('[data-alloc-cat]')) {
        updateAllocationValidationUI();
      }
    });

    $('allocations-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const updated = {};
      document.querySelectorAll('[data-alloc-cat]').forEach((inp) => {
        updated[inp.getAttribute('data-alloc-cat')] = Number(inp.value) || 0;
      });
      const res = FinTrack.Storage.setAllocations(updated);
      if (!res.ok) {
        showToast(res.error);
        return;
      }
      renderAllBadges();
      renderSettingsScreen();
      showToast('Budget split saved.');
    });

    $('btn-reset-allocations').addEventListener('click', () => {
      FinTrack.Storage.resetAllocations();
      renderAllBadges();
      renderSettingsScreen();
      showToast('Budget split reset to defaults (30/5/10/15/10/30).');
    });

    // Settings: CSV Export & Import
    $('btn-export-csv').addEventListener('click', () => {
      const monthKey = AppState.selectedMonth;
      const summary = FinTrack.Budget.getMonthSummary(monthKey);
      if (!summary.hasAnyData) {
        showToast('No data to export for this month yet.');
        return;
      }
      FinTrack.CSV.triggerCSVDownload(monthKey);
      showToast(`Exported FinTrack-${monthKey}.csv`);
    });

    // Keyboard activation for the styled file label
    const fileLabel = document.querySelector('label[for="csv-import-input"]');
    if (fileLabel) {
      fileLabel.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          $('csv-import-input').click();
        }
      });
    }

    $('csv-import-input').addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        const res = FinTrack.CSV.importFromCSVText(String(reader.result || ''));
        const statusEl = $('csv-import-status');
        if (!res.ok) {
          statusEl.textContent = res.error;
          showToast(res.error);
        } else {
          const parts = [];
          if (res.salariesUpdated > 0) parts.push(`${res.salariesUpdated} salary entry updated`);
          parts.push(`${res.added} transactions imported`);
          if (res.skipped > 0) parts.push(`${res.skipped} duplicates skipped`);
          if (res.invalidRows > 0) parts.push(`${res.invalidRows} invalid rows ignored`);
          const msg = 'Import complete: ' + parts.join(', ') + '.';
          statusEl.textContent = msg;
          showToast(msg);
          renderAllBadges();
          renderSettingsScreen();
        }
        e.target.value = '';
      };
      reader.onerror = () => {
        showToast('Could not read the selected file.');
        e.target.value = '';
      };
      reader.readAsText(file);
    });

    // Settings: Reset All Data with confirmation step
    $('btn-open-reset-modal').addEventListener('click', () => {
      openConfirmModal({
        title: 'Reset All FinTrack Data?',
        description:
          'This will erase all monthly salaries, transactions, and custom budget percentages stored in this browser. Export a CSV first if you want a backup.',
        confirmLabel: 'Reset Everything',
        requireWord: 'RESET',
        onConfirm: () => {
          FinTrack.Storage.resetAll();
          AppState.showAllTips = false;
          renderAllBadges();
          renderCurrentScreen();
          showToast('All data has been reset.');
        }
      });
    });

    // Confirm Modal controls
    $('modal-confirm-input').addEventListener('input', (e) => {
      if (!AppState.modalRequiresWord) return;
      const matched = e.target.value.trim().toUpperCase() === AppState.modalRequiresWord;
      $('modal-confirm-btn').disabled = !matched;
    });

    $('modal-cancel-btn').addEventListener('click', closeConfirmModal);
    $('confirm-modal').addEventListener('click', (e) => {
      if (e.target === $('confirm-modal')) closeConfirmModal();
    });
    $('modal-confirm-btn').addEventListener('click', () => {
      const cb = AppState.modalConfirmCallback;
      closeConfirmModal();
      if (typeof cb === 'function') cb();
    });

    // Credit Cards screen & modal controls
    $('btn-add-card').addEventListener('click', () => openCardModal());
    $('btn-add-card-payment').addEventListener('click', () => openCardEntryModal({ entryType: 'Payment' }));

    $('cc-filter-card').addEventListener('change', () => {
      renderCardEntriesList(FinTrack.Budget.getCreditCardOverview(AppState.selectedMonth));
    });
    $('cc-filter-type').addEventListener('change', () => {
      renderCardEntriesList(FinTrack.Budget.getCreditCardOverview(AppState.selectedMonth));
    });

    $('card-modal-cancel').addEventListener('click', closeCardModal);
    $('card-modal').addEventListener('click', (e) => {
      if (e.target === $('card-modal')) closeCardModal();
    });
    $('card-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const errEl = $('card-form-error');
      errEl.classList.add('hidden');

      const id = $('card-id').value;
      const name = $('card-name').value.trim();
      const limit = Number($('card-limit').value);
      const openingBalance = Number($('card-opening').value) || 0;
      const last4 = $('card-last4').value.replace(/\D/g, '').slice(0, 4);
      const dueDay = Number($('card-due-day').value) || 0;

      if (!name) {
        errEl.textContent = 'Please enter a credit card name.';
        errEl.classList.remove('hidden');
        return;
      }
      if (!Number.isFinite(limit) || limit <= 0) {
        errEl.textContent = 'Please enter a valid credit limit greater than ₹0.';
        errEl.classList.remove('hidden');
        return;
      }
      if (openingBalance < 0) {
        errEl.textContent = 'Current balance cannot be negative.';
        errEl.classList.remove('hidden');
        return;
      }

      if (id) {
        FinTrack.Storage.updateCreditCard(id, { name, limit, openingBalance, last4, dueDay });
        showToast(`${name} updated.`);
      } else {
        FinTrack.Storage.addCreditCard({ name, limit, openingBalance, last4, dueDay });
        showToast(`${name} added.`);
      }
      closeCardModal();
      renderAllBadges();
      renderCurrentScreen();
    });

    document.querySelectorAll('input[name="cc-entry-type"]').forEach((radio) => {
      radio.addEventListener('change', (e) => {
        const isPay = e.target.value === 'Payment';
        const isEditing = Boolean($('card-entry-id').value);
        if (!isEditing) {
          $('card-entry-modal-title').textContent = isPay
            ? 'Record Credit Card Payment'
            : 'Record Credit Card Spend';
          $('card-entry-submit').textContent = isPay ? 'Save Payment' : 'Save Spend';
          $('cc-sync-cash-wrap').classList.toggle('hidden', !isPay);
        }
      });
    });

    $('card-entry-cancel').addEventListener('click', closeCardEntryModal);
    $('card-entry-modal').addEventListener('click', (e) => {
      if (e.target === $('card-entry-modal')) closeCardEntryModal();
    });
    $('card-entry-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const errEl = $('cc-entry-error');
      errEl.classList.add('hidden');

      const id = $('card-entry-id').value;
      const cardId = $('cc-entry-card').value;
      const entryType = document.querySelector('input[name="cc-entry-type"]:checked').value;
      const amount = Number($('cc-entry-amount').value);
      const date = $('cc-entry-date').value;
      const note = $('cc-entry-note').value.trim();
      const syncCash = !id && entryType === 'Payment' && $('cc-sync-cash').checked;

      if (!cardId) {
        errEl.textContent = 'Please select a credit card.';
        errEl.classList.remove('hidden');
        return;
      }
      if (!Number.isFinite(amount) || amount <= 0) {
        errEl.textContent = 'Please enter a valid amount greater than ₹0.';
        errEl.classList.remove('hidden');
        return;
      }
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
        errEl.textContent = 'Please choose a valid date.';
        errEl.classList.remove('hidden');
        return;
      }

      if (id) {
        FinTrack.Storage.updateCreditCardEntry(id, { cardId, entryType, amount, date, note });
        showToast('Card entry updated.');
      } else {
        FinTrack.Storage.addCreditCardEntry({ cardId, entryType, amount, date, note });
        if (syncCash) {
          const card = FinTrack.Storage.getCreditCardById(cardId);
          const cardLabel = card ? card.name : 'Credit Card';
          FinTrack.Storage.addTransaction({
            date,
            type: 'Expense',
            category: 'EMI',
            amount,
            note: note ? `${cardLabel} bill: ${note}` : `${cardLabel} credit card payment`
          });
        }
        showToast(
          entryType === 'Payment'
            ? `Card payment of ${FinTrack.Format.formatINR(amount)} recorded.`
            : `Card spend of ${FinTrack.Format.formatINR(amount)} recorded.`
        );
      }

      closeCardEntryModal();
      renderAllBadges();
      renderCurrentScreen();
    });

    // Escape key closes open modals
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (!$('confirm-modal').classList.contains('hidden')) closeConfirmModal();
        if (!$('salary-modal').classList.contains('hidden')) closeSalaryModal();
        if (!$('card-modal').classList.contains('hidden')) closeCardModal();
        if (!$('card-entry-modal').classList.contains('hidden')) closeCardEntryModal();
      }
    });
  }

  function loadSampleDataAction() {
    const dataset = FinTrack.SampleData.buildSampleDataset();
    FinTrack.Storage.replaceData(dataset);
    AppState.selectedMonth = FinTrack.Format.getMonthKey(new Date());
    $('month-picker').value = AppState.selectedMonth;
    $('btn-jump-current').classList.add('hidden');
    renderAllBadges();
    navigateTo('dashboard');
    showToast('Loaded 4 months of sample budget data.');
  }

  function init() {
    applyTheme(FinTrack.Storage.getTheme());
    applyPalette(FinTrack.Storage.getPalette());
    bindEvents();
    const currentMonth = FinTrack.Format.getMonthKey(new Date());
    setSelectedMonth(currentMonth);
    navigateTo('dashboard');
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})(window);
