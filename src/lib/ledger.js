const STORAGE_KEY = "bahibol-store-v1";

export function makeId(prefix = "id") {
  if (typeof crypto !== "undefined" && crypto.randomUUID) return prefix + "-" + crypto.randomUUID();
  return prefix + "-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 8);
}

export function localDayKey(input = new Date()) {
  const date = new Date(input);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return year + "-" + month + "-" + day;
}

function daysAgo(count) {
  const date = new Date();
  date.setDate(date.getDate() - count);
  date.setHours(11 + (count % 5), 15, 0, 0);
  return date.toISOString();
}

function seedStore() {
  const customers = [
    { id: "c-ramesh", name: "Ramesh Sharma", phone: "9876543210", createdAt: daysAgo(18) },
    { id: "c-sita", name: "Sita Verma", phone: "9876543211", createdAt: daysAgo(16) },
    { id: "c-mohan", name: "Mohan Yadav", phone: "9876543212", createdAt: daysAgo(12) },
    { id: "c-priya", name: "Priya Gupta", phone: "9876543213", createdAt: daysAgo(10) },
    { id: "c-amit", name: "Amit Kumar", phone: "9876543214", createdAt: daysAgo(7) }
  ];
  const transactions = [
    { id: "tx-1", customerId: "c-ramesh", type: "credit", amount: 500, createdAt: daysAgo(1), note: "Monthly grocery", source: "sample" },
    { id: "tx-2", customerId: "c-sita", type: "credit", amount: 800, createdAt: daysAgo(2), note: "Household items", source: "sample" },
    { id: "tx-3", customerId: "c-sita", type: "payment", amount: 300, createdAt: daysAgo(1), note: "Part payment", source: "sample" },
    { id: "tx-4", customerId: "c-priya", type: "credit", amount: 1000, createdAt: daysAgo(4), note: "Monthly grocery", source: "sample" },
    { id: "tx-5", customerId: "c-priya", type: "payment", amount: 250, createdAt: daysAgo(2), note: "UPI payment", source: "sample" },
    { id: "tx-6", customerId: null, type: "cash_sale", amount: 8250, createdAt: new Date(new Date().setHours(10, 12, 0, 0)).toISOString(), note: "Daily cash sales", source: "sample" },
    { id: "tx-7", customerId: null, type: "upi_sale", amount: 5400, createdAt: new Date(new Date().setHours(12, 36, 0, 0)).toISOString(), note: "Daily UPI sales", source: "sample" }
  ];
  return { shop: { name: "Shree Balaji Kirana", owner: "Shop owner", city: "Lucknow" }, customers, transactions };
}

export function loadStore() {
  if (typeof window === "undefined") return seedStore();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return seedStore();
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed.customers) || !Array.isArray(parsed.transactions)) return seedStore();
    return parsed;
  } catch {
    return seedStore();
  }
}

export function resetStore() {
  const fresh = seedStore();
  saveStore(fresh);
  return fresh;
}

export function saveStore(store) {
  if (typeof window !== "undefined") {
    try { window.localStorage.setItem(STORAGE_KEY, JSON.stringify(store)); } catch (error) { console.warn("Could not persist BahiBol data", error); }
  }
}

export function formatINR(amount) {
  return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(Number(amount) || 0);
}

export function formatDate(input, options = {}) {
  return new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", ...options }).format(new Date(input));
}

export function formatTime(input) {
  return new Intl.DateTimeFormat("en-IN", { hour: "numeric", minute: "2-digit" }).format(new Date(input));
}

export function getCustomerBalance(customerId, transactions) {
  return transactions.reduce((balance, tx) => {
    if (tx.customerId !== customerId) return balance;
    if (tx.type === "credit") return balance + Number(tx.amount);
    if (tx.type === "payment") return balance - Number(tx.amount);
    if (tx.type === "adjustment") return balance + Number(tx.balanceDelta || 0);
    return balance;
  }, 0);
}

export function getCustomerTransactions(customerId, transactions) {
  return transactions.filter((tx) => tx.customerId === customerId).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
}

export function getTransactionLabel(type) {
  const labels = { credit: "Udhaar diya", payment: "Payment received", cash_sale: "Cash sale", upi_sale: "UPI sale", adjustment: "Correction" };
  return labels[type] || "Transaction";
}

export function getDailyTotals(transactions, day = localDayKey()) {
  const reversedIds = new Set(transactions.filter((tx) => tx.reversalOf).map((tx) => tx.reversalOf));
  const today = transactions.filter((tx) =>
    localDayKey(tx.createdAt) === day && !tx.reversalOf && !reversedIds.has(tx.id)
  );
  const sum = (type) => today.filter((tx) => tx.type === type).reduce((total, tx) => total + Number(tx.amount), 0);
  const cash = sum("cash_sale");
  const upi = sum("upi_sale");
  const credit = sum("credit");
  const payments = sum("payment");
  return { cash, upi, credit, payments, sales: cash + upi + credit, transactionCount: today.length };
}

export function getOverallOutstanding(customers, transactions) {
  return customers.reduce((total, customer) => total + Math.max(0, getCustomerBalance(customer.id, transactions)), 0);
}

export function getCustomerInitials(name) {
  return String(name || "?").trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase();
}
