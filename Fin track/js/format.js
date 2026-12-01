/**
 * js/format.js
 * Indian Rupee formatting (en-IN), month/date helpers, and safe HTML escaping.
 */
(function (global) {
  'use strict';

  const FinTrack = (global.FinTrack = global.FinTrack || {});

  const inrWholeFormatter = new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
    minimumFractionDigits: 0
  });

  const inrDecimalFormatter = new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
    minimumFractionDigits: 0
  });

  /**
   * Format a number as Indian Rupees, e.g. ₹1,25,000 or ₹1,25,000.50.
   * Shows decimals only when the value has a fractional rupee part.
   */
  function formatINR(amount, options = {}) {
    const num = Number(amount);
    if (!Number.isFinite(num)) return '₹0';
    const abs = Math.abs(num);
    const hasPaise = !options.whole && Math.abs(abs - Math.round(abs)) > 0.005;
    const formatted = hasPaise ? inrDecimalFormatter.format(abs) : inrWholeFormatter.format(Math.round(abs));
    if (num < -0.005) return '-' + formatted;
    if (options.showPlus && num > 0.005) return '+' + formatted;
    return formatted;
  }

  /**
   * Compact Indian Rupee format for chart axes (e.g., ₹1.2L, ₹45k, ₹800).
   */
  function formatCompactINR(amount) {
    const num = Number(amount) || 0;
    const abs = Math.abs(num);
    const sign = num < 0 ? '-' : '';
    if (abs >= 10000000) {
      return sign + '₹' + (abs / 10000000).toFixed(1).replace(/\.0$/, '') + 'Cr';
    }
    if (abs >= 100000) {
      return sign + '₹' + (abs / 100000).toFixed(1).replace(/\.0$/, '') + 'L';
    }
    if (abs >= 1000) {
      return sign + '₹' + (abs / 1000).toFixed(1).replace(/\.0$/, '') + 'k';
    }
    return sign + '₹' + Math.round(abs);
  }

  /**
   * Return YYYY-MM key for a Date object (defaults to today in local timezone).
   */
  function getMonthKey(date = new Date()) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    return `${y}-${m}`;
  }

  /**
   * Return YYYY-MM-DD string for a Date object (local timezone).
   */
  function getDateISO(date = new Date()) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  /**
   * Parse YYYY-MM into { year, monthIndex (0-11) }.
   */
  function parseMonthKey(monthKey) {
    const parts = String(monthKey || '').split('-');
    const year = Number(parts[0]) || new Date().getFullYear();
    const monthIndex = (Number(parts[1]) || 1) - 1;
    return { year, monthIndex };
  }

  /**
   * Shift a YYYY-MM month key by `deltaMonths` (e.g. -1 for previous month).
   */
  function shiftMonth(monthKey, deltaMonths) {
    const { year, monthIndex } = parseMonthKey(monthKey);
    const d = new Date(year, monthIndex + deltaMonths, 1);
    return getMonthKey(d);
  }

  /**
   * Number of calendar days in a YYYY-MM month.
   */
  function getDaysInMonth(monthKey) {
    const { year, monthIndex } = parseMonthKey(monthKey);
    return new Date(year, monthIndex + 1, 0).getDate();
  }

  /**
   * Format YYYY-MM into readable label, e.g. "December 2026" or "Dec 2026".
   */
  function formatMonthLabel(monthKey, short = false) {
    const { year, monthIndex } = parseMonthKey(monthKey);
    const d = new Date(year, monthIndex, 1);
    return d.toLocaleDateString('en-IN', {
      month: short ? 'short' : 'long',
      year: 'numeric'
    });
  }

  /**
   * Format YYYY-MM into short month only if same year, or "Nov '26".
   */
  function formatMonthShortAxis(monthKey) {
    const { year, monthIndex } = parseMonthKey(monthKey);
    const d = new Date(year, monthIndex, 1);
    const mon = d.toLocaleDateString('en-IN', { month: 'short' });
    return `${mon} '${String(year).slice(-2)}`;
  }

  /**
   * Format YYYY-MM-DD into friendly Indian date e.g. "14 Nov 2026".
   */
  function formatDateDisplay(isoDate) {
    if (!isoDate) return '';
    const parts = String(isoDate).split('-');
    if (parts.length !== 3) return isoDate;
    const d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
    if (Number.isNaN(d.getTime())) return isoDate;
    return d.toLocaleDateString('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric'
    });
  }

  /**
   * Determine if monthKey is current, past, or future relative to today.
   */
  function getMonthTemporalState(monthKey) {
    const current = getMonthKey(new Date());
    if (monthKey === current) return 'current';
    return monthKey < current ? 'past' : 'future';
  }

  /**
   * Return default date inside a given monthKey (today if current month, else 1st of month).
   */
  function getDefaultDateForMonth(monthKey) {
    const today = new Date();
    if (monthKey === getMonthKey(today)) {
      return getDateISO(today);
    }
    return `${monthKey}-01`;
  }

  /**
   * Escape user-supplied text before inserting into HTML.
   */
  function escapeHTML(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  FinTrack.Format = {
    formatINR,
    formatCompactINR,
    getMonthKey,
    getDateISO,
    parseMonthKey,
    shiftMonth,
    getDaysInMonth,
    formatMonthLabel,
    formatMonthShortAxis,
    formatDateDisplay,
    getMonthTemporalState,
    getDefaultDateForMonth,
    escapeHTML
  };
})(window);
