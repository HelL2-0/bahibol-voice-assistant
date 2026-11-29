import { formatINR, makeId, getDailyTotals } from "./ledger.js";

// BahiBol intentionally uses a deterministic parser: uncertain commands must never
// create a ledger entry. These aliases cover common Hindi, Hinglish and ASR variants.
const HINDI_DIGITS = { "०":"0", "१":"1", "२":"2", "३":"3", "४":"4", "५":"5", "६":"6", "७":"7", "८":"8", "९":"9" };

const WORD_ALIASES = {
  "रमेश":"ramesh", "रमेशजी":"ramesh", "रमेश जी":"ramesh",
  "शर्मा":"sharma", "सीता":"sita", "सीताजी":"sita", "वर्मा":"verma",
  "मोहन":"mohan", "यादव":"yadav", "प्रिया":"priya", "गुप्ता":"gupta",
  "अमित":"amit", "कुमार":"kumar",
  "को":"ko", "के":"ke", "का":"ka", "की":"ki", "की":"ki", "पर":"par",
  "पे":"pe", "पै":"pe", "ने":"ne", "से":"se", "में":"mein", "मे":"mein",
  "नाम":"naam", "खाते":"khate", "खाता":"khata", "अकाउंट":"account",
  "हिसाब":"hisaab", "लेजर":"ledger", "बही":"bahi",
  "कितना":"kitna", "कितने":"kitne", "कितनी":"kitni", "बाकी":"baaki",
  "बकाया":"baaki", "बचा":"bacha", "बचे":"bache", "बची":"bachi",
  "बताओ":"batao", "बताइए":"bataiye", "दिखाओ":"dikhao",
  "दिखाइए":"dikhao", "खोलो":"kholo", "खोलिए":"kholo",
  "आज":"aaj", "कल":"kal", "उधार":"udhaar", "उधारी":"udhaar",
  "लिखो":"likho", "लिख":"likho", "लिखना":"likhna", "लिखदो":"likho",
  "जोड़ो":"jodo", "जोड़":"jodo", "जमा":"jama", "डालो":"daalo",
  "डाल":"daalo", "चढ़ा":"chadha", "चढ़ाओ":"chadha", "चढ़ा दो":"chadha do",
  "दिया":"diya", "दिए":"diye", "दी":"di", "दे":"de", "दो":"do",
  "देना":"dena", "देंगे":"denge", "दे दिए":"de diye", "दे दिया":"de diya",
  "भेज":"bhej", "भेजा":"bheja", "भेजे":"bheje", "भेज दिए":"bhej diye",
  "आया":"aaya", "आए":"aaye", "आ गए":"aa gaye", "मिले":"mile",
  "मिल":"mil", "मिल गए":"mil gaye", "मिल गये":"mil gaye",
  "कर":"kar", "करो":"karo", "करिए":"kariye", "कर दो":"kar do",
  "कर दिया":"kar diya", "कर दी":"kar di", "कर दिए":"kar diye",
  "है":"hai", "हैं":"hain", "था":"tha", "हुआ":"hua", "हुई":"hui",
  "रुपये":"rupaye", "रुपया":"rupaya", "रुपए":"rupaye", "रुपी":"rupee",
  "पैसे":"paise", "पैसा":"paisa", "नकद":"nakad", "कैश":"cash",
  "यूपीआई":"upi", "ऑनलाइन":"online", "पेमेंट":"payment",
  "भुगतान":"payment", "बिक्री":"bikri", "सेल":"sale",
  "गलती":"galti", "हटा":"hata", "रद्द":"cancel", "वापस":"wapas",
  "एक":"ek", "दो":"do", "तीन":"teen", "चार":"char", "पांच":"paanch",
  "पाँच":"paanch", "छह":"chhe", "छः":"chhe", "सात":"saat", "आठ":"aath",
  "नौ":"nau", "दस":"das", "ग्यारह":"gyarah", "बारह":"barah",
  "पंद्रह":"pandrah", "सोलह":"solah", "सत्रह":"satrah", "अठारह":"atharah", "उन्नीस":"unnis", "बीस":"bees", "पच्चीस":"pachis", "तीस":"tees", "चालीस":"chaalis",
  "पचास":"pachaas", "साठ":"saath", "सत्तर":"sattar", "अस्सी":"assi",
  "नब्बे":"nabbe", "सौ":"sau", "हज़ार":"hazaar", "हजार":"hazaar",
  "लाख":"lakh", "करोड़":"crore", "करोड":"crore"
};

const NUMBER_WORDS = {
  zero:0, shunya:0, ek:1, aik:1, one:1,
  do:2, two:2, teen:3, tin:3, three:3,
  char:4, chaar:4, four:4, paanch:5, panch:5, five:5,
  chhe:6, che:6, six:6, saat:7, sat:7, seven:7,
  aath:8, aat:8, eight:8, nau:9, nine:9,
  das:10, ten:10, gyarah:11, eleven:11, barah:12, bara:12, twelve:12,
  terah:13, thirteen:13, chaudah:14, fourteen:14, pandrah:15, fifteen:15,
  solah:16, sixteen:16, satrah:17, seventeen:17, atharah:18, eighteen:18,
  unnis:19, nineteen:19, bees:20, bis:20, twenty:20,
  pachis:25, pachees:25, tees:30, thirty:30,
  chaalis:40, chalis:40, forty:40, pachaas:50, pachas:50, fifty:50,
  saath:60, sixty:60, sattar:70, seventy:70, assi:80, eighty:80,
  nabbe:90, ninety:90, sau:100, hundred:100,
  hazaar:1000, hajar:1000, thousand:1000,
  lakh:100000, lac:100000, laccha:100000, crore:10000000,
  dedh:1.5, dhai:2.5, adhai:2.5, sawa:1.25
};

const NUMBER_FILLERS = new Set(["and", "aur", "rupaye", "rupaya", "rupees", "rupee", "rs", "ka", "ke", "ki"]);
const CUSTOMER_STOPWORDS = new Set([
  "ko","ke","ka","ki","par","pe","ne","se","mein","naam","account","khata",
  "khate","hisaab","ledger","kitna","kitne","kitni","baaki","baki","bacha",
  "bache","batao","dikhao","kholo","udhaar","udhari","credit","likho","likhna",
  "jodo","daalo","chadha","payment","jama","mil","gaye","diye","diya","de",
  "paisa","paise","rupaye","rupaya","rupees","rupee","cash","upi","sale","bikri",
  "aaj","today","daily","hisab","report","summary","kar","do","ji"
]);

function normalize(input) {
  let text = String(input || "").toLowerCase().normalize("NFKC")
    .replace(/[०-९]/g, (digit) => HINDI_DIGITS[digit]);
  // Preserve comma-separated currency numbers, but strip other punctuation.
  text = text.replace(/[₹]/g, " ")
    .replace(/[.,!?।;:'"()[\]{}]/g, (char, index, source) => {
      const digitBefore = /[0-9]/.test(source[index - 1] || "");
      const digitAfter = /[0-9]/.test(source[index + 1] || "");
      return (char === "," || char === ".") && digitBefore && digitAfter ? char : " ";
    });
  return text.split(/\s+/).filter(Boolean)
    .map((token) => WORD_ALIASES[token] || token)
    .join(" ").replace(/\s+/g, " ").trim();
}

function parseSpokenNumber(input) {
  const text = normalize(input);
  const numeric = text.match(/(?:rs\s*)?([0-9][0-9,]*(?:\.[0-9]+)?)/i);
  if (numeric) {
    const value = Number(numeric[1].replace(/,/g, ""));
    return Number.isFinite(value) && value > 0 ? value : null;
  }

  const tokens = text.split(" ");
  let total = 0;
  let current = 0;
  let found = false;

  for (const token of tokens) {
    if (Object.prototype.hasOwnProperty.call(NUMBER_WORDS, token)) {
      found = true;
      const value = NUMBER_WORDS[token];
      if (value === 100) {
        total += (current || 1) * 100;
        current = 0;
      } else if (value >= 1000) {
        total += (current || 1) * value;
        current = 0;
      } else {
        current += value;
      }
    } else if (found && NUMBER_FILLERS.has(token)) {
      if (["rupaye", "rupaya", "rupees", "rupee", "rs"].includes(token)) break;
    } else if (found) {
      break;
    }
  }

  const amount = total + current;
  return found && Number.isFinite(amount) && amount > 0 ? amount : null;
}

function editDistance(a, b) {
  const previous = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i += 1) {
    let diagonal = previous[0];
    previous[0] = i;
    for (let j = 1; j <= b.length; j += 1) {
      const above = previous[j];
      previous[j] = Math.min(previous[j] + 1, previous[j - 1] + 1, diagonal + (a[i - 1] === b[j - 1] ? 0 : 1));
      diagonal = above;
    }
  }
  return previous[b.length];
}

function findCustomerMatches(text, customers) {
  const tokens = normalize(text).split(" ").filter((token) => !CUSTOMER_STOPWORDS.has(token) && !NUMBER_WORDS[token] && !/^\d+$/.test(token));
  const exact = customers.filter((customer) => {
    const parts = normalize(customer.name).split(" ").filter(Boolean);
    return parts.some((part) => tokens.includes(part));
  });
  const fullNameMatches = exact.filter((customer) => {
    const parts = normalize(customer.name).split(" ").filter(Boolean);
    return parts.length > 1 && parts.every((part) => tokens.includes(part));
  });
  if (fullNameMatches.length) return fullNameMatches;
  if (exact.length) return exact;

  // Speech-to-text often changes one character in a person's name. A fuzzy
  // match is only a suggestion; multiple matches are always sent for selection.
  const fuzzy = customers.filter((customer) => {
    const parts = normalize(customer.name).split(" ").filter(Boolean);
    return parts.some((part) => tokens.some((token) =>
      token.length >= 5 && part.length >= 5 && editDistance(part, token) <= (Math.min(part.length, token.length) >= 8 ? 2 : 1)
    ));
  });
  return fuzzy;
}

function has(text, pattern) {
  return pattern.test(text);
}

function isDailySummary(text) {
  const day = has(text, /\b(aaj|aj|today|daily|din ka)\b/);
  const report = has(text, /\b(hisaab|hisab|sale|sales|bikri|collection|jama|report|summary|total)\b/);
  return (day && report) || has(text, /\b(aaj ki|aaj ka|today.s)\b.*\b(kitni|kitna|total|sale|bikri|collection|hisaab|hisab)\b/);
}

function isBalanceQuestion(text) {
  return has(text, /\b(balance|outstanding|due|kitna|kitne|kitni|baaki|baki|bacha|bache|bachi|dena hai|lena hai|udhaar kitna|udhaar baki|hisaab bata|hisab bata|hisaab dikha|hisab dikha)\b/);
}

function isLedgerQuestion(text) {
  return has(text, /\b(khata kholo|khata dikha|khata dikhao|khate ka|account kholo|account dikha|ledger|history|entries dikha|transaction history)\b/);
}

function isPaymentIntent(text) {
  return has(text, /\b(payment|jama|vasool|mil gaya|mil gaye|mil gayi|aa gaya|aa gaye|aa gayi|aaye|aaya|bhej|bheja|bheje|chuka|chukai|paid|received|settle|transfer|le liye|le liya|payment kar|paise aa|paisa aa|de diye|de diya|de di|diye hain|diya hai|upi aa|cash aa)\b/);
}

function isCreditIntent(text) {
  return has(text, /\b(udhaar|udhari|credit|baad mein|khate mein|khate me|khata mein|khata me|account mein|account me|naam pe|naam par|chadha|jodo|jod do|add karo|add kar|likho|likh do|likh|daalo|daal do|maal diya|samaan diya|saman diya)\b/);
}

function isCashSale(text) {
  return has(text, /\b(cash|nakad)\b/) && has(text, /\b(sale|sales|bikri|becha|bechi|beche|maal becha|cash hua|cash mila|cash collection)\b/);
}

function isUpiSale(text) {
  return has(text, /\b(upi|online)\b/) && has(text, /\b(sale|sales|bikri|collection|total|mila|aaya)\b/);
}

export function parseCommand(rawText, customers = [], transactions = []) {
  const text = normalize(rawText);
  if (!text) return { type: "unknown", reason: "empty" };

  if (has(text, /\b(undo|cancel last|reverse last|galti|hata do|wapas lo|last entry|pichli entry|aakhri entry|last transaction)\b/)) {
    const alreadyReversed = new Set(transactions.filter((tx) => tx.reversalOf).map((tx) => tx.reversalOf));
    const last = [...transactions]
      .filter((tx) => ["credit", "payment"].includes(tx.type) && !tx.reversalOf && !alreadyReversed.has(tx.id))
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))[0];
    return last
      ? { type: "undo", transaction: last, customer: customers.find((c) => c.id === last.customerId) || null, rawText }
      : { type: "unknown", message: "Abhi reverse karne ke liye koi entry nahi hai.", rawText };
  }

  if (isDailySummary(text)) return { type: "daily_summary", rawText };

  const customerMatches = findCustomerMatches(text, customers);
  const customer = customerMatches.length === 1 ? customerMatches[0] : null;
  const wantsLedger = isLedgerQuestion(text);
  const wantsBalance = isBalanceQuestion(text);

  if (wantsLedger || wantsBalance) {
    if (customerMatches.length > 1) {
      return { type: "ambiguous_customer", intent: wantsLedger ? "customer_ledger" : "balance", candidates: customerMatches, rawText };
    }
    if (customer) return { type: wantsLedger ? "customer_ledger" : "balance", customer, rawText };
    return { type: "missing_customer", intent: wantsLedger ? "customer_ledger" : "balance", rawText };
  }

  const amount = parseSpokenNumber(text);
  // Customer payments take priority over generic UPI/cash words.
  const paymentIntent = isPaymentIntent(text);
  const creditIntent = isCreditIntent(text);
  const paymentType = paymentIntent && !creditIntent ? "payment" : paymentIntent && creditIntent
    ? (has(text, /\b(udhaar|udhari|credit|baad mein|naam pe|naam par|chadha|likho|likh do)\b/) ? "credit" : "payment")
    : null;

  if (!paymentType && (isCashSale(text) || isUpiSale(text))) {
    if (!amount) return { type: "missing_amount", rawText };
    return { type: isUpiSale(text) ? "upi_sale" : "cash_sale", amount, rawText };
  }

  const transactionType = paymentType || (creditIntent ? "credit" : null);
  if (transactionType) {
    if (customerMatches.length > 1) {
      return { type: "ambiguous_customer", intent: "transaction", transactionType, candidates: customerMatches, amount, rawText };
    }
    if (!customer) return { type: "missing_customer", amount, transactionType, rawText };
    if (!amount) return { type: "missing_amount", customer, transactionType, rawText };
    return { type: transactionType, customer, amount, rawText };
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
