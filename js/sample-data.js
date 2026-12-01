/**
 * js/sample-data.js
 * Generates 4 realistic months of Indian cash-salary budget data ending on
 * the current month so users can explore dashboard, comparisons, charts, and tips.
 */
(function (global) {
  'use strict';

  const FinTrack = (global.FinTrack = global.FinTrack || {});

  function buildSampleDataset() {
    const Format = FinTrack.Format;
    const today = new Date();
    const m0 = Format.getMonthKey(today); // Current month
    const m1 = Format.shiftMonth(m0, -1);
    const m2 = Format.shiftMonth(m0, -2);
    const m3 = Format.shiftMonth(m0, -3);

    const clampDay = (monthKey, day) => {
      const maxD = Format.getDaysInMonth(monthKey);
      const todayDay = monthKey === m0 ? today.getDate() : maxD;
      const d = Math.max(1, Math.min(day, todayDay, maxD));
      return `${monthKey}-${String(d).padStart(2, '0')}`;
    };

    const salaries = {
      [m3]: 45000,
      [m2]: 45000,
      [m1]: 45000,
      [m0]: 48000
    };

    const transactions = [
      // --- 3 months ago ---
      { date: clampDay(m3, 3), type: 'Expense', category: 'EMI', amount: 12500, note: 'Two-wheeler & home appliance EMI' },
      { date: clampDay(m3, 6), type: 'Expense', category: 'Food', amount: 3100, note: 'Monthly kirana & vegetables' },
      { date: clampDay(m3, 10), type: 'Expense', category: 'Petrol', amount: 2100, note: 'Bike fuel refills' },
      { date: clampDay(m3, 14), type: 'Expense', category: 'Travel', amount: 1400, note: 'Monthly metro & bus pass' },
      { date: clampDay(m3, 18), type: 'Expense', category: 'Food', amount: 2600, note: 'Milk, fruits, groceries' },
      { date: clampDay(m3, 22), type: 'Expense', category: 'Petrol', amount: 1700, note: 'Fuel refill' },
      { date: clampDay(m3, 25), type: 'Expense', category: 'Miscellaneous', amount: 3200, note: 'Mobile recharge, electricity, pharmacy' },
      { date: clampDay(m3, 27), type: 'Expense', category: 'Savings', amount: 14000, note: 'Deposited into recurring deposit' },

      // --- 2 months ago ---
      { date: clampDay(m2, 3), type: 'Expense', category: 'EMI', amount: 12500, note: 'Monthly loan EMI' },
      { date: clampDay(m2, 5), type: 'Expense', category: 'Food', amount: 3400, note: 'Weekly groceries & rations' },
      { date: clampDay(m2, 9), type: 'Expense', category: 'Petrol', amount: 2200, note: 'Petrol pump cash' },
      { date: clampDay(m2, 12), type: 'Expense', category: 'Travel', amount: 1650, note: 'Bus pass & auto fares' },
      { date: clampDay(m2, 16), type: 'Credit', category: 'Refund', amount: 1200, note: 'Medical reimbursement from office' },
      { date: clampDay(m2, 19), type: 'Expense', category: 'Food', amount: 2950, note: 'Vegetables & family dinner' },
      { date: clampDay(m2, 23), type: 'Expense', category: 'Petrol', amount: 1950, note: 'Bike petrol' },
      { date: clampDay(m2, 26), type: 'Expense', category: 'Miscellaneous', amount: 4100, note: 'Festival clothes & household items' },
      { date: clampDay(m2, 28), type: 'Expense', category: 'Savings', amount: 13500, note: 'Bank savings deposit' },

      // --- Last month ---
      { date: clampDay(m1, 2), type: 'Expense', category: 'EMI', amount: 12500, note: 'Monthly loan EMI' },
      { date: clampDay(m1, 5), type: 'Expense', category: 'Travel', amount: 1500, note: 'Monthly bus & metro pass' },
      { date: clampDay(m1, 7), type: 'Expense', category: 'Food', amount: 3200, note: 'Supermarket groceries' },
      { date: clampDay(m1, 11), type: 'Expense', category: 'Petrol', amount: 2300, note: 'Petrol refill' },
      { date: clampDay(m1, 15), type: 'Expense', category: 'Food', amount: 2500, note: 'Fresh produce & tiffin' },
      { date: clampDay(m1, 18), type: 'Expense', category: 'Miscellaneous', amount: 2900, note: 'Wi-Fi, phone & haircut' },
      { date: clampDay(m1, 21), type: 'Expense', category: 'Petrol', amount: 1800, note: 'Petrol refill' },
      { date: clampDay(m1, 24), type: 'Credit', category: 'Bonus', amount: 3000, note: 'Attendance & overtime cash bonus' },
      { date: clampDay(m1, 27), type: 'Expense', category: 'Savings', amount: 15000, note: 'Cash moved to savings account' },

      // --- Current month (triggers realistic budget progress, over-budget & jump tips) ---
      { date: clampDay(m0, 1), type: 'Expense', category: 'EMI', amount: 13500, note: 'Monthly loan EMI' },
      { date: clampDay(m0, 1), type: 'Expense', category: 'Travel', amount: 2100, note: 'Train tickets & local auto' },
      { date: clampDay(m0, 1), type: 'Expense', category: 'Food', amount: 4800, note: 'Monthly groceries & weekend dinner' },
      { date: clampDay(m0, 1), type: 'Expense', category: 'Food', amount: 3100, note: 'Dining out & snacks with colleagues' },
      { date: clampDay(m0, 1), type: 'Expense', category: 'Petrol', amount: 4400, note: 'Frequent commute fuel refills' },
      { date: clampDay(m0, 1), type: 'Expense', category: 'Miscellaneous', amount: 4300, note: 'Home repair, pharmacy & gifts' },
      { date: clampDay(m0, 1), type: 'Credit', category: 'Family / Gift', amount: 2000, note: 'Cash gift from parents' },
      { date: clampDay(m0, 1), type: 'Expense', category: 'Savings', amount: 6000, note: 'First cash deposit to savings box' }
    ];

    const creditCards = [
      {
        id: 'sample_cc_hdfc',
        name: 'HDFC Millennia',
        last4: '4821',
        limit: 100000,
        openingBalance: 14000,
        dueDay: 15
      },
      {
        id: 'sample_cc_sbi',
        name: 'SBI SimplyCLICK',
        last4: '9104',
        limit: 50000,
        openingBalance: 19500,
        dueDay: 22
      }
    ];

    const creditCardEntries = [
      { cardId: 'sample_cc_hdfc', date: clampDay(m1, 10), entryType: 'Charge', amount: 6500, note: 'Online electronics & groceries' },
      { cardId: 'sample_cc_hdfc', date: clampDay(m1, 14), entryType: 'Payment', amount: 14000, note: 'Paid full monthly statement' },
      { cardId: 'sample_cc_hdfc', date: clampDay(m0, 1), entryType: 'Charge', amount: 2200, note: 'Mobile broadband & utility bill' },
      { cardId: 'sample_cc_sbi', date: clampDay(m1, 18), entryType: 'Charge', amount: 5200, note: 'Family shopping & fuel' },
      { cardId: 'sample_cc_sbi', date: clampDay(m1, 21), entryType: 'Payment', amount: 6500, note: 'Partial credit card bill payment' }
    ];

    return {
      salaries,
      transactions,
      creditCards,
      creditCardEntries,
      allocations: Object.assign({}, FinTrack.DEFAULT_ALLOCATIONS)
    };
  }

  FinTrack.SampleData = {
    buildSampleDataset
  };
})(window);
