/**
 * js/charts.js
 * Lightweight, zero-dependency, responsive SVG bar & stacked bar chart renderer
 * for the 3-to-6 month spending comparison view.
 */
(function (global) {
  'use strict';

  const FinTrack = (global.FinTrack = global.FinTrack || {});

  function getCSSVar(name, fallback) {
    const val = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
    return val || fallback;
  }

  /**
   * Render interactive SVG chart inside `containerEl` and legend inside `legendEl`.
   * mode: 'total' | 'stacked' | <categoryName>
   */
  function renderMultiMonthChart(containerEl, legendEl, series, mode) {
    const Format = FinTrack.Format;
    const Budget = FinTrack.Budget;

    containerEl.innerHTML = '';
    legendEl.innerHTML = '';

    if (!series || series.length === 0) {
      containerEl.innerHTML =
        '<div class="empty-state empty-state-compact"><p class="empty-desc">No spending data to chart yet.</p></div>';
      return;
    }

    const isStacked = mode === 'stacked';
    const isTotal = mode === 'total';
    const selectedCategory = !isStacked && !isTotal ? mode : null;

    const categoryColors = {
      EMI: getCSSVar('--cat-emi', '#4f46e5'),
      Travel: getCSSVar('--cat-travel', '#0284c7'),
      Petrol: getCSSVar('--cat-petrol', '#d97706'),
      Food: getCSSVar('--cat-food', '#e11d48'),
      Miscellaneous: getCSSVar('--cat-misc', '#7c3aed')
    };

    const accentColor = getCSSVar('--accent', '#0d7a5f');
    const gridColor = getCSSVar('--border-color', '#e2e8f0');
    const textMuted = getCSSVar('--text-muted', '#64748b');

    // Compute values & max Y
    const values = series.map((item) => {
      if (isTotal || isStacked) return item.totalSpent;
      return item.byCategory[selectedCategory] || 0;
    });

    const maxBudgetLine =
      isTotal ? Math.max(...series.map((s) => s.spendingBudget || 0), 0) : 0;
    const rawMax = Math.max(...values, maxBudgetLine, 0);

    if (rawMax <= 0) {
      containerEl.innerHTML =
        '<div class="empty-state empty-state-compact"><div class="empty-icon" aria-hidden="true">📊</div><p class="empty-title">No spending recorded in this period</p><p class="empty-desc">Add expenses to compare your monthly trend over time.</p></div>';
      return;
    }

    // Nice rounded ceiling for Y axis
    const stepBase = Math.pow(10, Math.floor(Math.log10(rawMax)));
    const niceMax = Math.ceil((rawMax * 1.12) / (stepBase / 2)) * (stepBase / 2);

    const width = 640;
    const height = 250;
    const padLeft = 58;
    const padRight = 18;
    const padTop = 20;
    const padBottom = 38;
    const plotW = width - padLeft - padRight;
    const plotH = height - padTop - padBottom;

    const slotW = plotW / series.length;
    const barW = Math.min(48, Math.max(22, slotW * 0.54));

    const yFor = (val) => padTop + plotH - (val / niceMax) * plotH;

    // Build SVG markup
    let svgParts = [
      `<svg class="chart-svg" viewBox="0 0 ${width} ${height}" role="presentation">`
    ];

    // Horizontal grid lines (4 intervals)
    const ticks = 4;
    for (let i = 0; i <= ticks; i++) {
      const tickVal = (niceMax / ticks) * i;
      const y = yFor(tickVal);
      svgParts.push(
        `<line x1="${padLeft}" y1="${y}" x2="${width - padRight}" y2="${y}" stroke="${gridColor}" stroke-width="1" ${i > 0 ? 'stroke-dasharray="3 3"' : ''}/>`
      );
      svgParts.push(
        `<text x="${padLeft - 8}" y="${y + 4}" text-anchor="end" fill="${textMuted}" font-size="11" font-weight="600">${Format.escapeHTML(Format.formatCompactINR(tickVal))}</text>`
      );
    }

    // Bars per month
    series.forEach((item, idx) => {
      const centerX = padLeft + slotW * idx + slotW / 2;
      const x = centerX - barW / 2;

      if (isStacked) {
        let runningTop = 0;
        Budget.SPENDING_CATEGORIES.forEach((cat) => {
          const val = item.byCategory[cat] || 0;
          if (val <= 0) return;
          const yBottom = yFor(runningTop);
          const yTop = yFor(runningTop + val);
          const segH = Math.max(1.5, yBottom - yTop);
          runningTop += val;

          const tooltipText = `${item.fullLabel} · ${cat}: ${Format.formatINR(val)} (Total ${Format.formatINR(item.totalSpent)})`;
          svgParts.push(
            `<rect class="chart-bar-seg" x="${x}" y="${yTop}" width="${barW}" height="${segH}" rx="2" fill="${categoryColors[cat]}" tabindex="0" data-tip="${Format.escapeHTML(tooltipText)}" data-cx="${centerX}" data-cy="${yTop}"/>`
          );
        });
      } else {
        const val = isTotal ? item.totalSpent : item.byCategory[selectedCategory] || 0;
        const yTop = yFor(val);
        const barH = Math.max(val > 0 ? 3 : 0, padTop + plotH - yTop);
        const fill = isTotal ? accentColor : categoryColors[selectedCategory] || accentColor;
        const labelName = isTotal ? 'Total Spent' : selectedCategory;
        const tooltipText = `${item.fullLabel} · ${labelName}: ${Format.formatINR(val)}`;

        if (val > 0) {
          svgParts.push(
            `<rect class="chart-bar-seg" x="${x}" y="${yTop}" width="${barW}" height="${barH}" rx="5" fill="${fill}" tabindex="0" data-tip="${Format.escapeHTML(tooltipText)}" data-cx="${centerX}" data-cy="${yTop}"/>`
          );
          // Value label above bar
          svgParts.push(
            `<text x="${centerX}" y="${Math.max(12, yTop - 6)}" text-anchor="middle" fill="${textMuted}" font-size="10.5" font-weight="700">${Format.escapeHTML(Format.formatCompactINR(val))}</text>`
          );
        }
      }

      // Budget reference tick on total chart
      if (isTotal && item.spendingBudget > 0) {
        const by = yFor(item.spendingBudget);
        svgParts.push(
          `<line x1="${x - 4}" y1="${by}" x2="${x + barW + 4}" y2="${by}" stroke="#d97706" stroke-width="2" stroke-dasharray="4 2"/>`
        );
      }

      // X-axis month label
      svgParts.push(
        `<text x="${centerX}" y="${height - 12}" text-anchor="middle" fill="${textMuted}" font-size="11.5" font-weight="600">${Format.escapeHTML(item.shortLabel)}</text>`
      );
    });

    svgParts.push('</svg>');

    containerEl.innerHTML = svgParts.join('');

    // Interactive tooltip element
    const tooltip = document.createElement('div');
    tooltip.className = 'chart-tooltip hidden';
    containerEl.appendChild(tooltip);

    const svgEl = containerEl.querySelector('svg');
    const showTip = (el) => {
      const text = el.getAttribute('data-tip');
      const cx = Number(el.getAttribute('data-cx'));
      const cy = Number(el.getAttribute('data-cy'));
      if (!text || !svgEl) return;

      const rect = svgEl.getBoundingClientRect();
      const leftPx = (cx / width) * rect.width;
      const topPx = (cy / height) * rect.height;

      tooltip.textContent = text;
      tooltip.style.left = `${Math.max(70, Math.min(rect.width - 70, leftPx))}px`;
      tooltip.style.top = `${Math.max(26, topPx)}px`;
      tooltip.classList.remove('hidden');
    };

    const hideTip = () => tooltip.classList.add('hidden');

    containerEl.querySelectorAll('.chart-bar-seg').forEach((seg) => {
      seg.addEventListener('mouseenter', () => showTip(seg));
      seg.addEventListener('focus', () => showTip(seg));
      seg.addEventListener('mouseleave', hideTip);
      seg.addEventListener('blur', hideTip);
      seg.addEventListener('click', () => showTip(seg));
    });

    // Legend
    if (isStacked) {
      legendEl.innerHTML = Budget.SPENDING_CATEGORIES.map(
        (cat) =>
          `<span class="legend-item"><span class="legend-swatch" style="background:${categoryColors[cat]}"></span>${Format.escapeHTML(cat)}</span>`
      ).join('');
    } else if (isTotal) {
      legendEl.innerHTML = `
        <span class="legend-item"><span class="legend-swatch" style="background:${accentColor}"></span>Total Spent</span>
        <span class="legend-item"><span class="legend-swatch" style="background:#d97706"></span>Monthly Spending Budget Target</span>
      `;
    } else {
      legendEl.innerHTML = `
        <span class="legend-item"><span class="legend-swatch" style="background:${categoryColors[selectedCategory] || accentColor}"></span>${Format.escapeHTML(selectedCategory)} Spending</span>
      `;
    }
  }

  FinTrack.Charts = {
    renderMultiMonthChart
  };
})(window);
