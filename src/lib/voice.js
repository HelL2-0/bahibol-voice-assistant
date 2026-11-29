import { formatINR, makeId, getDailyTotals } from "./ledger.js";

const HINDI_DIGITS = { "०":"0", "१":"1", "२":"2", "३":"3", "४":"4", "५":"5", "६":"6", "७":"7", "८":"8", "९":"9" };
const DEVANAGARI_WORDS = {
  "रमेश":"ramesh", "शर्मा":"sharma", "सीता":"sita", "वर्मा":"verma", "मोहन":"mohan",
  "यादव":"yadav", "प्रिया":"priya", "गुप्ता":"gupta", "अमित":"amit", "कुमार":"kumar",
  "को":"ko", "के":"ke", "का":"ka", "की":"ki", "में":"mein", "पर":"par", "ने":"ne",
  "कितना":"kitna", "कितने":"kitne", "बाकी":"baaki", "बकाया":"baaki", "बचा":"bacha", "बताओ":"batao",
  "बताइए":"bataiye", "दिखाओ":"dikhao", "दिखाइए":"dikhaie", "खोलो":"kholo", "अकाउंट":"account", "हिसाब":"hisaab", "खाता":"khata",
  "आज":"aaj", "उधार":"udhaar", "लिखो":"likho", "लिख":"likh", "लिख दो":"likh do",
  "दिया":"diya", "दिए":"diye", "दे":"de", "दे दो":"de do", "दे दिए":"de diye",
  "जमा":"jama", "भुगतान":"payment", "पेमेंट":"payment", "नकद":"nakad", "बिक्री":"bikri",
  "यूपीआई":"upi", "यूपीआई में":"upi mein", "कैश":"cash", "सेल":"sale",
  "गलती":"galti", "हटा":"hata", "रद्द":"cancel", "वापस":"wapas", "करो":"karo",
  "सौ":"sau", "हज़ार":"hazaar", "हजार":"hazaar", "रुपये":"rupaye", "रुपया":"rupya",
  "एक":"ek", "दो":"do", "तीन":"teen", "चार":"char", "पांच":"paanch", "पाँच":"paanch",
  "छह":"chhe", "छः":"chhe", "सात":"saat", "आठ":"aath", "नौ":"nau", "दस":"das",
  "ग्यारह":"gyarah", "बारह":"barah", "पंद्रह":"pandrah", "बीस":"bees", "पच्चीस":"pachis",
  "तीस":"tees", "चालीस":"chaalis", "पचास":"pachaas", "साठ":"saath", "सत्तर":"sattar",
  "अस्सी":"assi", "नब्बे":"nabbe"
};
const NUMBER_WORDS = {
  zero:0, shunya:0,
  ek:1, aik:1, one:1,
  do:2, two:2,
  teen:3, tin:3, three:3,
  char:4, chaar:4, four:4,
  paanch:5, panch:5, five:5,
  chhe:6, che:6, six:6,
  saat:7, sat:7, seven:7,
  aath:8, aat:8, eight:8,
  nau:9, nine:9,
  das:10, ten:10,
  gyarah:11, eleven:11,
  barah:12, bara:12, twelve:12,
  thirteen:13, fourteen:14, pandrah:15, fifteen:15,
  sixteen:16, seventeen:17, eighteen:18, nineteen:19,
  bees:20, bis:20, twenty:20,
  pachis:25, pachees:25, tees:30, thirty:30,
  chaalis:40, chalis:40, forty:40,
  pachaas:50, pachas:50, fifty:50,
  saath:60, sixty:60, sattar:70, seventy:70,
  assi:80, eighty:80, nabbe:90, ninety:90,
  sau:100, hundred:100,
  hazaar:1000, hajar:1000, thousand:1000
};

function normalize(text) {
  return String(text || "").toLowerCase()
    .replace(/[०-९]/g, (digit) => HINDI_DIGITS[digit])
    .replace(/[.,!?।]/g, (char, index, source) => char === "," && /\d/.test(source[index - 1] || "") && /\d/.test(source[index + 1] || "") ? "," : " ")
    .split(/\s+/)
    .map((token) => DEVANAGARI_WORDS[token] || token)
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();
}

function parseSpokenNumber(text) {
  const cleaned = normalize(text);
  const numeric = cleaned.match(/(?:₹|rs\.?\s*)?([0-9][0-9,]*(?:\.[0-9]+)?)/i);
  if (numeric) {
    const value = Number(numeric[1].replace(/,/g, ""));
    return Number.isFinite(value) && value > 0 ? value : null;
  }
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

function findCustomerMatches(text, customers) {
  const tokens = new Set(normalize(text).split(" "));
  const possible = customers.filter((customer) =>
    normalize(customer.name).split(" ").some((part) => part.length > 2 && tokens.has(part))
  );
  const fullNameMatches = possible.filter((customer) => {
    const nameParts = normalize(customer.name).split(" ").filter(Boolean);
    return nameParts.length > 1 && nameParts.every((part) => tokens.has(part));
  });
  if (fullNameMatches.length) return fullNameMatches;

  const givenNameMatches = possible.filter((customer) =>
    tokens.has(normalize(customer.name).split(" ")[0])
  );
  return givenNameMatches.length ? givenNameMatches : possible;
}

export function parseCommand(rawText, customers, transactions) {
  const text = normalize(rawText);
  if (!text) return { type: "unknown" };

  if (/(undo|cancel last|reverse last|galti|hata do|wapas lo|last entry)/.test(text)) {
    const alreadyReversed = new Set(transactions.filter((tx) => tx.reversalOf).map((tx) => tx.reversalOf));
    const last = [...transactions].filter((tx) => ["credit", "payment"].includes(tx.type) && !tx.reversalOf && !alreadyReversed.has(tx.id)).sort((a,b) => new Date(b.createdAt)-new Date(a.createdAt))[0];
    return last ? { type: "undo", transaction: last, customer: customers.find((c) => c.id === last.customerId) || null, rawText } : { type: "unknown", message: "Abhi reverse karne ke liye koi entry nahi hai." };
  }

  if (/(aaj|today|daily).*(hisab|hisaab|sale|bikri|summary|report)|(hisab|hisaab).*(aaj|today)/.test(text)) {
    return { type: "daily_summary", rawText };
  }

  const customerMatches = findCustomerMatches(text, customers);
  const customer = customerMatches.length === 1 ? customerMatches[0] : null;
  const wantsLedger = /(account|khata|ledger|history).*(dikha|dikhao|dikhaie|show|open|bata|khol)/.test(text);
  const wantsBalance = /(balance|kitna|kitne|baaki|bacha|udhaar.*bata|hisab.*dikha)/.test(text);

  if (wantsLedger || wantsBalance) {
    if (customerMatches.length > 1) {
      return { type: "ambiguous_customer", intent: wantsLedger ? "customer_ledger" : "balance", candidates: customerMatches, rawText };
    }
    if (customer) return { type: wantsLedger ? "customer_ledger" : "balance", customer, rawText };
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
    const transactionType = isPayment && !isCredit ? "payment" : "credit";
    if (customerMatches.length > 1) {
      return { type: "ambiguous_customer", intent: "transaction", transactionType, candidates: customerMatches, amount, rawText };
    }
    if (!customer) return { type: "missing_customer", amount, transactionType, rawText };
    if (!amount) return { type: "missing_amount", customer, transactionType, rawText };
    return { type: transactionType, customer, amount, rawText };
  }
  if (customerMatches.length > 1) return { type: "ambiguous_customer", intent: "unknown", candidates: customerMatches, rawText };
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
    const { cash, upi, credit, payments } = getDailyTotals(store.transactions);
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
