/**
 * js/storage.js
 * Clean persistence layer backed by browser localStorage.
 *
 * Designed as a swappable repository so a remote database or user login
 * (e.g., REST API, Firebase, Supabase) can replace this adapter later
 * without changing UI or budget calculation modules.
 */
(function (global) {
  'use strict';

  const FinTrack = (global.FinTrack = global.FinTrack || {});

  const STORAGE_KEY = 'fintrack_data_v1';
  const SCHEMA_VERSION = 1;

  const DEFAULT_ALLOCATIONS = {
    EMI: 30,
    Travel: 5,
    Petrol: 10,
    Food: 15,
    Miscellaneous: 10,
    Savings: 30
  };

  const VALID_PALETTES = ['midnight-emerald', 'cyan-wave', 'coin-gold', 'aurora-teal'];

  function createEmptyState() {
    return {
      version: SCHEMA_VERSION,
      theme: 'dark',
      palette: 'midnight-emerald',
      allocations: Object.assign({}, DEFAULT_ALLOCATIONS),
      salaries: {}, // { "YYYY-MM": number }
      transactions: [], // [{ id, date, monthKey, type, category, amount, note, createdAt }]
      creditCards: [], // [{ id, name, last4, limit, openingBalance, dueDay, createdAt }]
      creditCardEntries: [] // [{ id, cardId, date, monthKey, entryType: 'Payment'|'Charge', amount, note, createdAt }]
    };
  }

  function generateId() {
    if (global.crypto && typeof global.crypto.randomUUID === 'function') {
      return global.crypto.randomUUID();
    }
    return 'tx_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8);
  }

  function sanitizeState(raw) {
    const base = createEmptyState();
    if (!raw || typeof raw !== 'object') return base;

    base.theme = raw.theme === 'light' ? 'light' : 'dark';
    base.palette = VALID_PALETTES.includes(raw.palette) ? raw.palette : 'midnight-emerald';

    if (raw.allocations && typeof raw.allocations === 'object') {
      const merged = {};
      let sum = 0;
      Object.keys(DEFAULT_ALLOCATIONS).forEach((cat) => {
        const val = Number(raw.allocations[cat]);
        const safeVal = Number.isFinite(val) && val >= 0 ? val : DEFAULT_ALLOCATIONS[cat];
        merged[cat] = safeVal;
        sum += safeVal;
      });
      if (Math.abs(sum - 100) < 0.01) {
        base.allocations = merged;
      }
    }

    if (raw.salaries && typeof raw.salaries === 'object') {
      Object.keys(raw.salaries).forEach((monthKey) => {
        const val = Number(raw.salaries[monthKey]);
        if (/^\d{4}-\d{2}$/.test(monthKey) && Number.isFinite(val) && val >= 0) {
          base.salaries[monthKey] = val;
        }
      });
    }

    if (Array.isArray(raw.transactions)) {
      base.transactions = raw.transactions
        .filter((tx) => tx && tx.date && Number.isFinite(Number(tx.amount)) && Number(tx.amount) > 0)
        .map((tx) => ({
          id: String(tx.id || generateId()),
          date: String(tx.date).slice(0, 10),
          monthKey: String(tx.date).slice(0, 7),
          type: tx.type === 'Credit' ? 'Credit' : 'Expense',
          category: String(tx.category || 'Miscellaneous'),
          amount: Math.round(Number(tx.amount) * 100) / 100,
          note: String(tx.note || '').trim().slice(0, 120),
          createdAt: tx.createdAt || Date.now()
        }));
    }

    if (Array.isArray(raw.creditCards)) {
      base.creditCards = raw.creditCards
        .filter((c) => c && c.name && Number.isFinite(Number(c.limit)) && Number(c.limit) > 0)
        .map((c) => ({
          id: String(c.id || generateId()),
          name: String(c.name).trim().slice(0, 60),
          last4: String(c.last4 || '').replace(/\D/g, '').slice(0, 4),
          limit: Math.round(Number(c.limit) * 100) / 100,
          openingBalance: Math.max(0, Math.round((Number(c.openingBalance) || 0) * 100) / 100),
          dueDay: Math.min(31, Math.max(0, Math.round(Number(c.dueDay) || 0))),
          createdAt: c.createdAt || Date.now()
        }));
    }

    const validCardIds = new Set(base.creditCards.map((c) => c.id));
    if (Array.isArray(raw.creditCardEntries)) {
      base.creditCardEntries = raw.creditCardEntries
        .filter(
          (e) =>
            e &&
            validCardIds.has(String(e.cardId)) &&
            e.date &&
            Number.isFinite(Number(e.amount)) &&
            Number(e.amount) > 0
        )
        .map((e) => ({
          id: String(e.id || generateId()),
          cardId: String(e.cardId),
          date: String(e.date).slice(0, 10),
          monthKey: String(e.date).slice(0, 7),
          entryType: e.entryType === 'Charge' ? 'Charge' : 'Payment',
          amount: Math.round(Number(e.amount) * 100) / 100,
          note: String(e.note || '').trim().slice(0, 120),
          createdAt: e.createdAt || Date.now()
        }));
    }

    return base;
  }

  class LocalStorageAdapter {
    constructor() {
      this._state = this._load();
    }

    _load() {
      try {
        const raw = global.localStorage.getItem(STORAGE_KEY);
        if (!raw) return createEmptyState();
        return sanitizeState(JSON.parse(raw));
      } catch (err) {
        console.warn('FinTrack: Failed to read localStorage, starting fresh.', err);
        return createEmptyState();
      }
    }

    _save() {
      try {
        global.localStorage.setItem(STORAGE_KEY, JSON.stringify(this._state));
        return true;
      } catch (err) {
        console.error('FinTrack: Failed to write localStorage.', err);
        return false;
      }
    }

    getState() {
      return this._state;
    }

    // --- Theme & Color Template ---
    getTheme() {
      return this._state.theme;
    }

    setTheme(theme) {
      this._state.theme = theme === 'light' ? 'light' : 'dark';
      this._save();
      return this._state.theme;
    }

    getPalette() {
      return this._state.palette || 'midnight-emerald';
    }

    setPalette(palette) {
      this._state.palette = VALID_PALETTES.includes(palette) ? palette : 'midnight-emerald';
      this._save();
      return this._state.palette;
    }

    // --- Salaries ---
    getSalary(monthKey) {
      const val = this._state.salaries[monthKey];
      return Number.isFinite(val) ? val : 0;
    }

    hasSalarySet(monthKey) {
      return Object.prototype.hasOwnProperty.call(this._state.salaries, monthKey) && this._state.salaries[monthKey] > 0;
    }

    setSalary(monthKey, amount) {
      const clean = Math.max(0, Math.round(Number(amount) * 100) / 100);
      if (!Number.isFinite(clean)) return false;
      if (clean === 0) {
        delete this._state.salaries[monthKey];
      } else {
        this._state.salaries[monthKey] = clean;
      }
      return this._save();
    }

    // --- Budget Allocations ---
    getAllocations() {
      return Object.assign({}, this._state.allocations);
    }

    setAllocations(newAllocations) {
      const keys = Object.keys(DEFAULT_ALLOCATIONS);
      let sum = 0;
      const clean = {};
      for (const key of keys) {
        const val = Number(newAllocations[key]);
        if (!Number.isFinite(val) || val < 0 || val > 100) {
          return { ok: false, error: 'Each category percentage must be between 0% and 100%.' };
        }
        clean[key] = Math.round(val * 100) / 100;
        sum += clean[key];
      }
      if (Math.abs(sum - 100) > 0.01) {
        return { ok: false, error: `Total must equal 100% (currently ${Math.round(sum * 100) / 100}%).` };
      }
      this._state.allocations = clean;
      this._save();
      return { ok: true, allocations: this.getAllocations() };
    }

    resetAllocations() {
      this._state.allocations = Object.assign({}, DEFAULT_ALLOCATIONS);
      this._save();
      return this.getAllocations();
    }

    // --- Transactions ---
    getAllTransactions() {
      return this._state.transactions.slice();
    }

    getTransactionsByMonth(monthKey) {
      return this._state.transactions
        .filter((tx) => tx.monthKey === monthKey)
        .sort((a, b) => {
          if (b.date !== a.date) return b.date.localeCompare(a.date);
          return (b.createdAt || 0) - (a.createdAt || 0);
        });
    }

    getTransactionById(id) {
      return this._state.transactions.find((tx) => tx.id === id) || null;
    }

    addTransaction({ date, type, category, amount, note }) {
      const cleanDate = String(date).slice(0, 10);
      const tx = {
        id: generateId(),
        date: cleanDate,
        monthKey: cleanDate.slice(0, 7),
        type: type === 'Credit' ? 'Credit' : 'Expense',
        category: String(category),
        amount: Math.round(Number(amount) * 100) / 100,
        note: String(note || '').trim().slice(0, 120),
        createdAt: Date.now()
      };
      this._state.transactions.push(tx);
      this._save();
      return tx;
    }

    updateTransaction(id, updates) {
      const idx = this._state.transactions.findIndex((tx) => tx.id === id);
      if (idx === -1) return null;
      const existing = this._state.transactions[idx];
      const cleanDate = String(updates.date || existing.date).slice(0, 10);
      const updated = {
        id: existing.id,
        date: cleanDate,
        monthKey: cleanDate.slice(0, 7),
        type: updates.type === 'Credit' ? 'Credit' : 'Expense',
        category: String(updates.category || existing.category),
        amount: Math.round(Number(updates.amount) * 100) / 100,
        note: String(updates.note != null ? updates.note : existing.note).trim().slice(0, 120),
        createdAt: existing.createdAt
      };
      this._state.transactions[idx] = updated;
      this._save();
      return updated;
    }

    deleteTransaction(id) {
      const before = this._state.transactions.length;
      this._state.transactions = this._state.transactions.filter((tx) => tx.id !== id);
      if (this._state.transactions.length !== before) {
        this._save();
        return true;
      }
      return false;
    }

    /**
     * Bulk import transactions (deduplicates exact matches on date+type+category+amount+note).
     */
    importTransactions(items) {
      let added = 0;
      let skipped = 0;
      const existingKeys = new Set(
        this._state.transactions.map(
          (tx) => `${tx.date}|${tx.type}|${tx.category}|${tx.amount}|${tx.note}`
        )
      );

      items.forEach((item) => {
        const cleanDate = String(item.date).slice(0, 10);
        const amount = Math.round(Number(item.amount) * 100) / 100;
        const note = String(item.note || '').trim().slice(0, 120);
        const type = item.type === 'Credit' ? 'Credit' : 'Expense';
        const category = String(item.category || 'Miscellaneous');
        const sig = `${cleanDate}|${type}|${category}|${amount}|${note}`;

        if (existingKeys.has(sig)) {
          skipped += 1;
          return;
        }
        existingKeys.add(sig);
        this._state.transactions.push({
          id: generateId(),
          date: cleanDate,
          monthKey: cleanDate.slice(0, 7),
          type,
          category,
          amount,
          note,
          createdAt: Date.now()
        });
        added += 1;
      });

      if (added > 0) this._save();
      return { added, skipped };
    }

    // --- Credit Cards & Credit Card Payments/Charges ---
    getCreditCards() {
      return this._state.creditCards.slice();
    }

    getCreditCardById(id) {
      return this._state.creditCards.find((c) => c.id === id) || null;
    }

    addCreditCard({ name, last4, limit, openingBalance, dueDay }) {
      const card = {
        id: generateId(),
        name: String(name || '').trim().slice(0, 60),
        last4: String(last4 || '').replace(/\D/g, '').slice(0, 4),
        limit: Math.round(Number(limit) * 100) / 100,
        openingBalance: Math.max(0, Math.round((Number(openingBalance) || 0) * 100) / 100),
        dueDay: Math.min(31, Math.max(0, Math.round(Number(dueDay) || 0))),
        createdAt: Date.now()
      };
      this._state.creditCards.push(card);
      this._save();
      return card;
    }

    updateCreditCard(id, updates) {
      const idx = this._state.creditCards.findIndex((c) => c.id === id);
      if (idx === -1) return null;
      const existing = this._state.creditCards[idx];
      const updated = {
        id: existing.id,
        name: String(updates.name != null ? updates.name : existing.name).trim().slice(0, 60),
        last4: String(updates.last4 != null ? updates.last4 : existing.last4).replace(/\D/g, '').slice(0, 4),
        limit: Math.round(Number(updates.limit != null ? updates.limit : existing.limit) * 100) / 100,
        openingBalance: Math.max(
          0,
          Math.round((Number(updates.openingBalance != null ? updates.openingBalance : existing.openingBalance) || 0) * 100) / 100
        ),
        dueDay: Math.min(31, Math.max(0, Math.round(Number(updates.dueDay != null ? updates.dueDay : existing.dueDay) || 0))),
        createdAt: existing.createdAt
      };
      this._state.creditCards[idx] = updated;
      this._save();
      return updated;
    }

    deleteCreditCard(id) {
      const before = this._state.creditCards.length;
      this._state.creditCards = this._state.creditCards.filter((c) => c.id !== id);
      if (this._state.creditCards.length !== before) {
        this._state.creditCardEntries = this._state.creditCardEntries.filter((e) => e.cardId !== id);
        this._save();
        return true;
      }
      return false;
    }

    getCreditCardEntries(cardId) {
      const list = cardId
        ? this._state.creditCardEntries.filter((e) => e.cardId === cardId)
        : this._state.creditCardEntries.slice();
      return list.sort((a, b) => {
        if (b.date !== a.date) return b.date.localeCompare(a.date);
        return (b.createdAt || 0) - (a.createdAt || 0);
      });
    }

    getCreditCardEntryById(id) {
      return this._state.creditCardEntries.find((e) => e.id === id) || null;
    }

    addCreditCardEntry({ cardId, date, entryType, amount, note }) {
      const cleanDate = String(date).slice(0, 10);
      const entry = {
        id: generateId(),
        cardId: String(cardId),
        date: cleanDate,
        monthKey: cleanDate.slice(0, 7),
        entryType: entryType === 'Charge' ? 'Charge' : 'Payment',
        amount: Math.round(Number(amount) * 100) / 100,
        note: String(note || '').trim().slice(0, 120),
        createdAt: Date.now()
      };
      this._state.creditCardEntries.push(entry);
      this._save();
      return entry;
    }

    updateCreditCardEntry(id, updates) {
      const idx = this._state.creditCardEntries.findIndex((e) => e.id === id);
      if (idx === -1) return null;
      const existing = this._state.creditCardEntries[idx];
      const cleanDate = String(updates.date || existing.date).slice(0, 10);
      const updated = {
        id: existing.id,
        cardId: String(updates.cardId || existing.cardId),
        date: cleanDate,
        monthKey: cleanDate.slice(0, 7),
        entryType: updates.entryType === 'Charge' ? 'Charge' : 'Payment',
        amount: Math.round(Number(updates.amount) * 100) / 100,
        note: String(updates.note != null ? updates.note : existing.note).trim().slice(0, 120),
        createdAt: existing.createdAt
      };
      this._state.creditCardEntries[idx] = updated;
      this._save();
      return updated;
    }

    deleteCreditCardEntry(id) {
      const before = this._state.creditCardEntries.length;
      this._state.creditCardEntries = this._state.creditCardEntries.filter((e) => e.id !== id);
      if (this._state.creditCardEntries.length !== before) {
        this._save();
        return true;
      }
      return false;
    }

    /**
     * Replace entire state (e.g., loading sample data).
     */
    replaceData({ salaries, transactions, allocations, creditCards, creditCardEntries }) {
      const currentTheme = this._state.theme;
      const currentPalette = this._state.palette;
      this._state = sanitizeState({
        version: SCHEMA_VERSION,
        theme: currentTheme,
        palette: currentPalette,
        allocations: allocations || this._state.allocations,
        salaries: salaries || {},
        transactions: transactions || [],
        creditCards: creditCards || [],
        creditCardEntries: creditCardEntries || []
      });
      this._save();
    }

    /**
     * Clear all user data while preserving chosen UI theme & color template.
     */
    resetAll() {
      const currentTheme = this._state.theme;
      const currentPalette = this._state.palette;
      this._state = createEmptyState();
      this._state.theme = currentTheme;
      this._state.palette = currentPalette;
      this._save();
    }
  }

  FinTrack.DEFAULT_ALLOCATIONS = DEFAULT_ALLOCATIONS;
  FinTrack.Storage = new LocalStorageAdapter();
})(window);
