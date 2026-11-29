import { formatINR, makeId } from "./ledger";

const HINDI_DIGITS = { "०":"0", "१":"1", "२":"2", "३":"3", "४":"4", "५":"5", "६":"6", "७":"7", "८":"8", "९":"9" };
const NUMBER_WORDS = {
  zero:0, shunya:0, ek:1, aik:1, one:1, do:2, two:2, teen:3, tin:3, three:3, char:4, chaar:4, four:4,
  paanch:5, panch:5, five:5, chhe:6, che:6, six:6, saat:7, sat:7, seven:7, aath:8, aat:8, eight:8,
  nau:9, nine:9, das:10, ten:10, gyarah:11, barah:12, bara:12, pandrah:15, bees:20, bis:20,
  pachis:25, pachees:25, tees:30, chaalis:40, chalis:40, pachaas:50, pachas:50,
  saath:60, sattar:70, assi:80, nabbe:90, sau:100, hundred:100, hazaar:1000, hajar:1000, thousand:1000
};

function normalize(text) {
  return String(text || "").toLowerCase()
    .replace(/[०-९]/g, (digit) => HINDI_DIGITS[digit])
    .replace(/[.,!?।]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function parseSpokenNumber(text) {
  const cleaned = normalize(text);
  const numeric = cleaned.match(/(?:₹|rs\.?\s*)?([0-9]+(?:,[0-9]{3})*(?:\.[0-9]+)?)/i);
  if (numeric) return Number(numeric[1].replace(/,/g, ""));
  const tokens = cleaned.split(" ");
  let total = 0;
  let current = 0;
  let found = false;
  for (const token of tokens) {
    if (Object.prototype.hasOwnProperty.call(NUMBER_WORDS, token)) {
      const value = NUMBER_WORDS[token];
      found = true;
      if (value >= 100) {
        total += (current || 1) * value;
        current = 0;
      } else {
        current += value;
      }
    } else if (found && ["rupaye", "rupya", "rupees", "rupee", "rs", "ka", "ke", "ki"].includes(token)) {
      if (["rupaye", "rupya", "rupees", "rupee", "rs"].includes(token)) break;
    } else if (found) {
      break;
    }
  }
  return found ? total + current : null;
}

function findCustomer(text, customers) {
  const tokens = normalize(text).split(" ");
  return customers.find((customer) => normalize(customer.name).split(" ").some((part) => part.length > 2 && tokens.includes(part))) || null;
}

export function parseCommand(rawText, customers, transactions) {
  const text = normalize(rawText);
  if (!text) return { type: "unknown" };

  if (/(undo|cancel last|reverse last|galti|hata do|wapas lo|last entry)/.test(text)) {
    const last = [...transactions].filter((tx) => ["credit", "payment"].includes(tx.type) && !tx.reversalOf).sort((a,b) => new Date(b.createdAt)-new Date(a.createdAt))[0];
    return last ? { type: "undo", transaction: last, customer: customers.find((c) => c.id === last.customerId) || null, rawText } : { type: "unknown", message: "Abhi reverse karne ke liye koi entry nahi hai." };
  }

  if (/(aaj|today|daily).*(hisab|hisaab|sale|bikri|summary|report)|(hisab|hisaab).*(aaj|today)/.test(text)) {
    return { type: "daily_summary", rawText };
  }

  const customer = findCustomer(text, customers);
  if (/(balance|kitna|kitne|baaki|bacha|udhaar.*bata|hisab.*dikha|account.*dikha)/.test(text) && customer) {
    return { type: "balance", customer, rawText };
  }
  if (/(account|khata|ledger|history).*(dikha|show|open|bata)/.test(text) && customer) {
    return { type: "customer_ledger", customer, rawText };
  }

  const amount = parseSpokenNumber(text);
  const isPayment = /(ne .*de diye|ne .*diye|jama|payment|vasool|mil gaye|wapas kiye|chuka diye|paid|received)/.test(text);
  const isCash = /(cash sale|nakad bikri|cash mein sale|cash becha)/.test(text);
  const isUpi = /(upi sale|upi mein sale|upi bikri|online payment sale)/.test(text);
  const isCredit = /(udhaar|khata|baad mein dena|credit)/.test(text);

  if (isCash || isUpi) {
    if (!amount) return { type: "missing_amount", rawText };
    return { type: isUpi ? "upi_sale" : "cash_sale", amount, rawText };
  }
  if (isPayment || isCredit) {
    if (!customer) return { type: "missing_customer", amount, transactionType: isPayment && !isCredit ? "payment" : "credit", rawText };
    if (!amount) return { type: "missing_amount", customer, transactionType: isPayment && !isCredit ? "payment" : "credit", rawText };
    return { type: isPayment && !isCredit ? "payment" : "credit", customer, amount, rawText };
  }
  if (customer && amount) return { type: "needs_intent", customer, amount, rawText };
  return { type: "unknown", rawText };
}

export function answerCommand(command, store) {
  if (command.type === "balance") {
    const balance = store.transactions.reduce((total, tx) => {
      if (tx.customerId !== command.customer.id) return total;
      if (tx.type === "credit") return total + tx.amount;
      if (tx.type === "payment") return total - tx.amount;
      if (tx.type === "adjustment") return total + (tx.balanceDelta || 0);
      return total;
    }, 0);
    return command.customer.name + " par " + formatINR(balance) + " baaki hai.";
  }
  if (command.type === "daily_summary") {
    const today = new Date();
    const key = today.getFullYear() + "-" + String(today.getMonth() + 1).padStart(2, "0") + "-" + String(today.getDate()).padStart(2, "0");
    const rows = store.transactions.filter((tx) => {
      const d = new Date(tx.createdAt);
      return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0") === key && !tx.reversalOf;
    });
    const sum = (type) => rows.filter((tx) => tx.type === type).reduce((n, tx) => n + Number(tx.amount), 0);
    const cash = sum("cash_sale"), upi = sum("upi_sale"), credit = sum("credit"), payments = sum("payment");
    return "Aaj ki bikri " + formatINR(cash + upi + credit) + " hai. Cash " + formatINR(cash) +
      ", UPI " + formatINR(upi) + ", udhaar " + formatINR(credit) + " aur payment collection " + formatINR(payments) + " hai.";
  }
  return "";
}

export function makeTransaction({ customerId = null, type, amount, note = "", source = "voice", extra = {} }) {
  return { id: makeId("tx"), customerId, type, amount: Number(amount), createdAt: new Date().toISOString(), note, source, ...extra };
}

export function reverseTransaction(transaction, customer) {
  const delta = transaction.type === "credit" ? -transaction.amount : transaction.amount;
  return makeTransaction({
    customerId: transaction.customerId, type: "adjustment", amount: transaction.amount,
    note: "Reversal of " + transaction.id + (customer ? " for " + customer.name : ""),
    source: "voice", extra: { balanceDelta: delta, reversalOf: transaction.id }
  });
}
