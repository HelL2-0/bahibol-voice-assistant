import test from "node:test";
import assert from "node:assert/strict";
import { parseCommand, answerCommand, makeTransaction, reverseTransaction } from "../src/lib/voice.js";
import { getCustomerBalance, getDailyTotals, getOverallOutstanding } from "../src/lib/ledger.js";

const customers = [
  { id: "r", name: "Ramesh Sharma" },
  { id: "s", name: "Sita Verma" }
];
const transactions = [
  { id: "old-r", customerId: "r", type: "credit", amount: 500, createdAt: new Date().toISOString() },
  { id: "old-s", customerId: "s", type: "credit", amount: 600, createdAt: new Date().toISOString() },
  { id: "pay-s", customerId: "s", type: "payment", amount: 300, createdAt: new Date().toISOString() }
];

test("recognises Hinglish credit command", () => {
  const result = parseCommand("Ramesh ko 250 rupaye udhaar likho", customers, transactions);
  assert.equal(result.type, "credit");
  assert.equal(result.customer.id, "r");
  assert.equal(result.amount, 250);
});

test("recognises Devanagari Hindi credit command and digits", () => {
  const result = parseCommand("रमेश को २५० रुपये उधार लिख दो", customers, transactions);
  assert.equal(result.type, "credit");
  assert.equal(result.customer.id, "r");
  assert.equal(result.amount, 250);
});

test("recognises Hindi payment command", () => {
  const result = parseCommand("सीता ने ५०० रुपये दे दिए", customers, transactions);
  assert.equal(result.type, "payment");
  assert.equal(result.customer.id, "s");
  assert.equal(result.amount, 500);
});

test("answers outstanding balance from ledger records", () => {
  const result = parseCommand("रमेश पर कितना उधार बाकी है", customers, transactions);
  assert.equal(result.type, "balance");
  assert.match(answerCommand(result, { customers, transactions }), /₹500/);
});

test("answers query for daily summary", () => {
  const result = parseCommand("आज का हिसाब बताओ", customers, transactions);
  assert.equal(result.type, "daily_summary");
  assert.match(answerCommand(result, { customers, transactions }), /Aaj ki bikri/);
});

test("asks for customer when payment command lacks a customer", () => {
  const result = parseCommand("500 rupaye payment mil gaye", customers, transactions);
  assert.equal(result.type, "missing_customer");
  assert.equal(result.amount, 500);
});

test("does not invent a transaction for an unclear sentence", () => {
  const result = parseCommand("kal mausam achha tha", customers, transactions);
  assert.equal(result.type, "unknown");
});

test("ledger applies credits, payments and correction audit entries", () => {
  const original = transactions[0];
  const reversal = reverseTransaction(original, customers[0]);
  assert.equal(reversal.type, "adjustment");
  assert.equal(reversal.reversalOf, original.id);
  assert.equal(reversal.balanceDelta, -500);
  assert.equal(getCustomerBalance("r", [...transactions, reversal]), 0);
});

test("rejecting a command does not create transactions", () => {
  const before = transactions.length;
  const pending = parseCommand("Ramesh ko 250 rupaye udhaar likho", customers, transactions);
  assert.equal(pending.type, "credit");
  assert.equal(transactions.length, before);
});

test("daily totals include only today's activity", () => {
  const today = new Date().toISOString();
  const yesterday = new Date(Date.now() - 86400000).toISOString();
  const rows = [
    { type: "cash_sale", amount: 100, createdAt: today },
    { type: "upi_sale", amount: 200, createdAt: today },
    { type: "credit", amount: 50, createdAt: today },
    { type: "credit", amount: 999, createdAt: yesterday }
  ];
  const totals = getDailyTotals(rows);
  assert.equal(totals.cash, 100);
  assert.equal(totals.upi, 200);
  assert.equal(totals.credit, 50);
  assert.equal(totals.sales, 350);
});

test("overall outstanding excludes settled and negative balances", () => {
  const rows = [
    { customerId: "r", type: "credit", amount: 100 },
    { customerId: "s", type: "payment", amount: 20 }
  ];
  assert.equal(getOverallOutstanding(customers, rows), 100);
});

test("parses combined English number words", () => {
  const result = parseCommand("Ramesh ko two hundred fifty rupees udhaar", customers, transactions);
  assert.equal(result.type, "credit");
  assert.equal(result.amount, 250);
});

test("recognises Hindi spoken number words", () => {
  const result = parseCommand("Ramesh ko do sau pachaas rupaye udhaar", customers, transactions);
  assert.equal(result.type, "credit");
  assert.equal(result.amount, 250);
});

test("recognises customer ledger navigation in Devanagari", () => {
  const result = parseCommand("रमेश का खाता दिखाओ", customers, transactions);
  assert.equal(result.type, "customer_ledger");
  assert.equal(result.customer.id, "r");
});

test("does not allow a previously reversed entry to be reversed twice", () => {
  const reversal = reverseTransaction(transactions[0], customers[0]);
  const result = parseCommand("undo", customers, [...transactions, reversal]);
  assert.equal(result.type, "undo");
  assert.notEqual(result.transaction.id, transactions[0].id);
});

test("parses Indian comma-grouped currency amounts without truncation", () => {
  const result = parseCommand("Ramesh ko ₹1,25,000 rupaye udhaar", customers, transactions);
  assert.equal(result.type, "credit");
  assert.equal(result.amount, 125000);
});


test("asks the shopkeeper to disambiguate duplicate customer names", () => {
  const duplicates = [
    { id: "r1", name: "Ramesh Sharma" },
    { id: "r2", name: "Ramesh Yadav" }
  ];
  const result = parseCommand("Ramesh ko 250 rupaye udhaar likho", duplicates, []);
  assert.equal(result.type, "ambiguous_customer");
  assert.deepEqual(result.candidates.map((c) => c.id), ["r1", "r2"]);
});

test("a spoken full name resolves the correct customer among duplicates", () => {
  const duplicates = [
    { id: "r1", name: "Ramesh Sharma" },
    { id: "r2", name: "Ramesh Yadav" }
  ];
  const result = parseCommand("Ramesh Yadav ko 250 rupaye udhaar likho", duplicates, []);
  assert.equal(result.type, "credit");
  assert.equal(result.customer.id, "r2");
});

test("daily totals exclude both a reversal adjustment and the reversed original", () => {
  const today = new Date().toISOString();
  const rows = [
    { id: "sale-1", type: "cash_sale", amount: 100, createdAt: today },
    { id: "credit-1", customerId: "r", type: "credit", amount: 250, createdAt: today },
    { id: "reversal-1", customerId: "r", type: "adjustment", amount: 250, balanceDelta: -250, reversalOf: "credit-1", createdAt: today }
  ];
  const totals = getDailyTotals(rows);
  assert.equal(totals.cash, 100);
  assert.equal(totals.credit, 0);
  assert.equal(totals.sales, 100);
});

test("spoken daily summary excludes reversed credits", () => {
  const today = new Date().toISOString();
  const rows = [
    { id: "sale-1", type: "cash_sale", amount: 100, createdAt: today },
    { id: "credit-1", customerId: "r", type: "credit", amount: 250, createdAt: today },
    { id: "reversal-1", customerId: "r", type: "adjustment", amount: 250, balanceDelta: -250, reversalOf: "credit-1", createdAt: today }
  ];
  const answer = answerCommand({ type: "daily_summary" }, { customers, transactions: rows });
  assert.match(answer, /Aaj ki bikri ₹100/);
  assert.match(answer, /udhaar ₹0/);
});


test("understands a natural credit phrase using naam pe and chadha do", () => {
  const result = parseCommand("Ramesh ke naam pe 250 chadha do", customers, transactions);
  assert.equal(result.type, "credit");
  assert.equal(result.customer.id, "r");
  assert.equal(result.amount, 250);
});

test("understands dhai sau in a khata instruction", () => {
  const result = parseCommand("Ramesh ke khate me dhai sau jod do", customers, transactions);
  assert.equal(result.type, "credit");
  assert.equal(result.amount, 250);
});

test("understands Devanagari command with natural chadha phrasing", () => {
  const result = parseCommand("रमेश के खाते में २५० रुपये चढ़ा दो", customers, transactions);
  assert.equal(result.type, "credit");
  assert.equal(result.amount, 250);
});

test("understands payment received through jama kar diye", () => {
  const result = parseCommand("Sita ne 500 rupaye jama kar diye", customers, transactions);
  assert.equal(result.type, "payment");
  assert.equal(result.customer.id, "s");
  assert.equal(result.amount, 500);
});

test("understands payment received through paise aa gaye", () => {
  const result = parseCommand("Sita se 500 rupaye aa gaye", customers, transactions);
  assert.equal(result.type, "payment");
  assert.equal(result.customer.id, "s");
  assert.equal(result.amount, 500);
});

test("understands payment received through bhej diye", () => {
  const result = parseCommand("Sita ne 500 rupaye bhej diye", customers, transactions);
  assert.equal(result.type, "payment");
  assert.equal(result.customer.id, "s");
  assert.equal(result.amount, 500);
});

test("understands an account balance phrased as baki kitna hai", () => {
  const result = parseCommand("Ramesh ka kitna baki hai", customers, transactions);
  assert.equal(result.type, "balance");
  assert.equal(result.customer.id, "r");
});

test("understands a direct request to open a customer khata", () => {
  const result = parseCommand("Ramesh ka khata kholo", customers, transactions);
  assert.equal(result.type, "customer_ledger");
  assert.equal(result.customer.id, "r");
});

test("understands a daily sales question in natural Hindi", () => {
  const result = parseCommand("Aaj ki total bikri kitni hui", customers, transactions);
  assert.equal(result.type, "daily_summary");
});

test("understands account me add kar do as a credit entry", () => {
  const result = parseCommand("Ramesh ke account me 500 add kar do", customers, transactions);
  assert.equal(result.type, "credit");
  assert.equal(result.amount, 500);
});

test("understands numeric Indian currency grouping", () => {
  const result = parseCommand("Ramesh ko 1,25,000 rupaye udhaar likho", customers, transactions);
  assert.equal(result.type, "credit");
  assert.equal(result.amount, 125000);
});

test("understands spoken lakh and thousand amounts", () => {
  const result = parseCommand("Ramesh ke naam par ek lakh bees hazaar likh do", customers, transactions);
  assert.equal(result.type, "credit");
  assert.equal(result.amount, 120000);
});

test("fuzzy customer recognition tolerates a small ASR spelling change", () => {
  const result = parseCommand("Rames ko 250 rupaye udhaar likho", customers, transactions);
  assert.equal(result.type, "credit");
  assert.equal(result.customer.id, "r");
  assert.equal(result.amount, 250);
});

test("still refuses unclear commands without creating a transaction", () => {
  const result = parseCommand("Ramesh kal bazaar ja raha hai", customers, transactions);
  assert.equal(result.type, "unknown");
});
