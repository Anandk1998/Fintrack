/**
 * js/csv.js
 * Export a month's salary + transactions to CSV (UTF-8 BOM for Excel)
 * and import CSV files safely back into localStorage.
 */
(function (global) {
  'use strict';

  const FinTrack = (global.FinTrack = global.FinTrack || {});

  function escapeCSVField(value) {
    const str = String(value == null ? '' : value);
    if (/[",\r\n]/.test(str)) {
      return '"' + str.replace(/"/g, '""') + '"';
    }
    return str;
  }

  /**
   * Build RFC 4180 CSV text for the selected month.
   * Monthly cash salary is exported as a special `Credit / Salary` row so
   * importing the CSV back restores both salary and every transaction.
   */
  function exportMonthToCSV(monthKey) {
    const Storage = FinTrack.Storage;
    const salary = Storage.getSalary(monthKey);
    const transactions = Storage.getTransactionsByMonth(monthKey).slice().reverse();

    const rows = [['date', 'type', 'category', 'amount', 'note']];

    if (salary > 0) {
      rows.push([`${monthKey}-01`, 'Credit', 'Salary', salary, 'Monthly Cash Salary']);
    }

    transactions.forEach((tx) => {
      rows.push([tx.date, tx.type, tx.category, tx.amount, tx.note || '']);
    });

    const csvBody = rows
      .map((cols) => cols.map(escapeCSVField).join(','))
      .join('\r\n');

    // Prepend UTF-8 BOM so Microsoft Excel displays ₹ and Unicode cleanly
    return '\uFEFF' + csvBody;
  }

  function triggerCSVDownload(monthKey) {
    const csvContent = exportMonthToCSV(monthKey);
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `FinTrack-${monthKey}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  /**
   * Parse RFC 4180 CSV text into an array of string arrays.
   */
  function parseCSV(text) {
    const clean = String(text || '').replace(/^\uFEFF/, '');
    const rows = [];
    let row = [];
    let field = '';
    let inQuotes = false;

    for (let i = 0; i < clean.length; i++) {
      const ch = clean[i];
      const next = clean[i + 1];

      if (inQuotes) {
        if (ch === '"' && next === '"') {
          field += '"';
          i += 1;
        } else if (ch === '"') {
          inQuotes = false;
        } else {
          field += ch;
        }
      } else if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        row.push(field);
        field = '';
      } else if (ch === '\r' && next === '\n') {
        row.push(field);
        rows.push(row);
        row = [];
        field = '';
        i += 1;
      } else if (ch === '\n' || ch === '\r') {
        row.push(field);
        rows.push(row);
        row = [];
        field = '';
      } else {
        field += ch;
      }
    }

    if (field.length > 0 || row.length > 0) {
      row.push(field);
      rows.push(row);
    }

    return rows.filter((r) => r.some((cell) => cell.trim() !== ''));
  }

  /**
   * Import CSV text into FinTrack Storage.
   * Returns { ok, added, skipped, salariesUpdated, invalidRows, error }.
   */
  function importFromCSVText(csvText) {
    const Storage = FinTrack.Storage;
    const rows = parseCSV(csvText);

    if (rows.length < 2) {
      return {
        ok: false,
        error: 'The CSV file looks empty. Expected header row: date,type,category,amount,note'
      };
    }

    const header = rows[0].map((h) => h.trim().toLowerCase());
    const dateIdx = header.indexOf('date');
    const typeIdx = header.indexOf('type');
    const catIdx = header.indexOf('category');
    const amtIdx = header.indexOf('amount');
    const noteIdx = header.indexOf('note');

    if (dateIdx === -1 || typeIdx === -1 || catIdx === -1 || amtIdx === -1) {
      return {
        ok: false,
        error: 'Missing required columns. CSV must include: date, type, category, amount.'
      };
    }

    const toImport = [];
    let salariesUpdated = 0;
    let invalidRows = 0;

    for (let i = 1; i < rows.length; i++) {
      const cols = rows[i];
      const rawDate = (cols[dateIdx] || '').trim();
      const rawType = (cols[typeIdx] || '').trim();
      const rawCategory = (cols[catIdx] || '').trim();
      const rawAmount = (cols[amtIdx] || '').replace(/[₹,\s]/g, '');
      const rawNote = noteIdx !== -1 ? (cols[noteIdx] || '').trim() : '';

      const amount = Number(rawAmount);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(rawDate) || !Number.isFinite(amount) || amount <= 0) {
        invalidRows += 1;
        continue;
      }

      const type = rawType.toLowerCase() === 'credit' ? 'Credit' : 'Expense';
      const monthKey = rawDate.slice(0, 7);

      if (type === 'Credit' && rawCategory.toLowerCase() === 'salary') {
        Storage.setSalary(monthKey, amount);
        salariesUpdated += 1;
        continue;
      }

      toImport.push({
        date: rawDate,
        type,
        category: rawCategory || (type === 'Credit' ? 'Other Credit' : 'Miscellaneous'),
        amount,
        note: rawNote
      });
    }

    const { added, skipped } = Storage.importTransactions(toImport);

    return {
      ok: true,
      added,
      skipped,
      salariesUpdated,
      invalidRows
    };
  }

  FinTrack.CSV = {
    exportMonthToCSV,
    triggerCSVDownload,
    importFromCSVText
  };
})(window);
