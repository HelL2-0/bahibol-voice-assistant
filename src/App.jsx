import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Activity, ArrowDownLeft, ArrowRight, ArrowUpRight, BarChart3, BookOpen, Languages,
  CalendarDays, Check, ChevronRight, Clock3, CreditCard, IndianRupee,
  LayoutDashboard, Menu, MessageCircle, Mic, MicOff, Plus, ReceiptText,
  Search, Send, ShieldCheck, Sparkles, TrendingUp, Users, Volume2,
  Wallet, X, Undo2, Store
} from "lucide-react";
import {
  formatDate, formatINR, formatTime, getCustomerBalance,
  getCustomerInitials, getCustomerTransactions, getDailyTotals,
  getOverallOutstanding, getTransactionLabel, loadStore, saveStore, resetStore as resetDemoStore, makeId
} from "./lib/ledger";
import { answerCommand, makeTransaction, parseCommand, reverseTransaction } from "./lib/voice";

const NAV = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "customers", label: "Customers", icon: Users },
  { id: "transactions", label: "Transactions", icon: ReceiptText },
  { id: "reports", label: "Reports", icon: BarChart3 },
  { id: "reminders", label: "Reminders", icon: MessageCircle }
];

const QUICK_COMMANDS = [
  "Ramesh ko 250 rupaye udhaar likho",
  "Sita ne 500 rupaye de diye",
  "Ramesh par kitna udhaar baaki hai?",
  "Aaj ka hisaab batao"
];

function TransactionIcon({ type }) {
  if (type === "credit") return <ArrowUpRight size={17} />;
  if (type === "payment") return <ArrowDownLeft size={17} />;
  if (type === "cash_sale" || type === "upi_sale") return <IndianRupee size={16} />;
  return <Undo2 size={16} />;
}

function Avatar({ name, tone = "sage", small = false }) {
  return <div className={"avatar " + tone + (small ? " avatar-small" : "")}>{getCustomerInitials(name)}</div>;
}

function MetricCard({ label, value, detail, icon: Icon, tone = "navy", trend }) {
  return (
    <div className="metric-card">
      <div className={"metric-icon " + tone}><Icon size={19} /></div>
      <div className="metric-label">{label}</div>
      <div className="metric-value">{value}</div>
      <div className="metric-detail">{trend ? <span className="positive"><TrendingUp size={13} /> {trend}</span> : null}{detail}</div>
    </div>
  );
}

function TransactionRow({ tx, customers }) {
  const customer = customers.find((item) => item.id === tx.customerId);
  const signedAmount = tx.type === "adjustment"
    ? Number(tx.balanceDelta || 0)
    : tx.type === "payment" ? -Number(tx.amount) : Number(tx.amount);
  const isPositive = signedAmount >= 0;
  return (
    <div className="transaction-row">
      <div className={"tx-icon " + (tx.type === "payment" ? "tx-payment" : tx.type === "adjustment" ? "tx-adjustment" : "")}>
        <TransactionIcon type={tx.type} />
      </div>
      <div className="tx-main">
        <div className="tx-title">{customer ? customer.name : getTransactionLabel(tx.type)}</div>
        <div className="tx-subtitle">{getTransactionLabel(tx.type)}{tx.note ? " · " + tx.note : ""}</div>
      </div>
      <div className="tx-meta">
        <div className={"tx-amount " + (isPositive ? "amount-dark" : "amount-green")}>{isPositive ? "+" : "−"}{formatINR(Math.abs(signedAmount))}</div>
        <div className="tx-time">{formatTime(tx.createdAt)}</div>
      </div>
    </div>
  );
}

function EmptyState({ icon: Icon = ReceiptText, title, note }) {
  return <div className="empty-state"><div className="empty-icon"><Icon size={23} /></div><strong>{title}</strong><span>{note}</span></div>;
}

function App() {
  const [store, setStore] = useState(loadStore);
  const [page, setPage] = useState("overview");
  const [language, setLanguage] = useState("hi-IN");
  const [listening, setListening] = useState(false);
  const [voiceStatus, setVoiceStatus] = useState("Tap the mic and speak naturally");
  const [transcript, setTranscript] = useState("");
  const [commandDraft, setCommandDraft] = useState("");
  const [assistantReply, setAssistantReply] = useState("Namaste! Main aapka hisaab sambhalne ke liye taiyaar hoon.");
  const [pending, setPending] = useState(null);
  const [search, setSearch] = useState("");
  const [selectedCustomerId, setSelectedCustomerId] = useState("c-ramesh");
  const [showAddCustomer, setShowAddCustomer] = useState(false);
  const [showManualEntry, setShowManualEntry] = useState(false);
  const [customerForm, setCustomerForm] = useState({ name: "", phone: "" });
  const [manualForm, setManualForm] = useState({ customerId: "c-ramesh", type: "credit", amount: "" });
  const [toast, setToast] = useState("");
  const [activity, setActivity] = useState([]);
  const recognitionRef = useRef(null);

  useEffect(() => { saveStore(store); }, [store]);
  useEffect(() => {
    document.documentElement.lang = language === "hi-IN" ? "hi" : "en";
  }, [language]);
  useEffect(() => {
    if (!toast) return undefined;
    const timer = window.setTimeout(() => setToast(""), 2800);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const daily = useMemo(() => getDailyTotals(store.transactions), [store.transactions]);
  const outstanding = useMemo(() => getOverallOutstanding(store.customers, store.transactions), [store]);
  const customersWithDues = useMemo(() => store.customers.filter((c) => getCustomerBalance(c.id, store.transactions) > 0), [store]);
  const selectedCustomer = store.customers.find((c) => c.id === selectedCustomerId) || store.customers[0];
  const filteredCustomers = store.customers.filter((c) => (c.name + " " + (c.phone || "")).toLowerCase().includes(search.toLowerCase()));
  const recentTransactions = [...store.transactions].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)).slice(0, 6);

  function speak(text) {
    if (!("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = language;
    utterance.rate = 0.92;
    const voices = window.speechSynthesis.getVoices();
    const matching = voices.find((voice) => voice.lang.toLowerCase() === language.toLowerCase()) ||
      voices.find((voice) => voice.lang.toLowerCase().startsWith(language.slice(0, 2).toLowerCase()));
    if (matching) utterance.voice = matching;
    window.speechSynthesis.speak(utterance);
  }

  function addActivity(label, detail) {
    setActivity((items) => [{ id: makeId("activity"), label, detail, time: new Date().toISOString() }, ...items].slice(0, 5));
  }

  function processCommand(raw) {
    const clean = String(raw || "").trim();
    if (!clean) return;
    setTranscript(clean);
    setCommandDraft("");

    if (pending) {
      if (/^(haan|han|haan ji|han ji|hanji|yes|yep|okay|ok|bilkul|sahi hai|theek|thik hai|confirm|confirm kar do|save|save karo|save kar do|haan save karo|theek hai|ठीक है|ठीक|हाँ|हां|हाँ जी|हां जी|जी हाँ|जी हां|सही है|बिल्कुल|कर दो|कर दीजिए|लिख दो|हाँ कर दो|हां कर दो)$/i.test(clean)) {
        confirmPending();
        return;
      }
      if (/^(nahi|nahin|no|nope|cancel|cancel karo|not now|rehne do|abhi nahi|mat likho|नहीं|ना|मत करो|मत लिखो|रहने दो|अभी नहीं)$/i.test(clean)) {
        cancelPending();
        return;
      }
      const reply = "Pehle pending entry ko haan bolkar confirm karein ya nahi bolkar cancel karein.";
      setAssistantReply(reply); setVoiceStatus("Please confirm or cancel the pending entry"); speak(reply);
      return;
    }

    const command = parseCommand(clean, store.customers, store.transactions);

    if (command.type === "ambiguous_customer") {
      setPending({
        type: "choose_customer",
        intent: command.intent,
        transactionType: command.transactionType,
        candidates: command.candidates,
        amount: command.amount,
        rawText: command.rawText,
        label: command.transactionType === "payment" ? "Payment received" : "Udhaar entry",
        customerName: "Choose customer"
      });
      const reply = "Is naam ke ek se zyada customer hain. Sahi customer chuniyé; main kisi ka account khud se select nahi karunga.";
      setAssistantReply(reply); setVoiceStatus("Customer confirmation required"); speak(reply);
      return;
    }

    if (command.type === "missing_customer") {
      const message = command.intent === "balance" || command.intent === "customer_ledger"
        ? "Kis customer ka balance ya khata dekhna hai? Unka naam boliye."
        : "Kis customer ke account mein entry karni hai? Customer ka naam boliye.";
      setAssistantReply(message); setVoiceStatus("Customer name needed"); speak(message); return;
    }
    if (command.type === "missing_amount") {
      const message = "Amount samajh nahi aaya. Kripya rakam dobara boliye, jaise 250 rupaye.";
      setAssistantReply(message); setVoiceStatus("Amount needed"); speak(message); return;
    }
    if (command.type === "needs_intent") {
      const message = command.customer.name + " aur " + formatINR(command.amount) + " samajh aaya. Batayein, ye udhaar hai ya payment mili hai?";
      setAssistantReply(message); setVoiceStatus("Please clarify credit or payment"); speak(message); return;
    }

    if (["credit", "payment", "cash_sale", "upi_sale"].includes(command.type)) {
      const customerName = command.customer ? command.customer.name : "Daily sale";
      const label = command.type === "credit" ? "Udhaar entry" : command.type === "payment" ? "Payment received" : command.type === "cash_sale" ? "Cash sale" : "UPI sale";
      setPending({ ...command, label, customerName });
      const question = command.type === "credit"
        ? customerName + " ke account mein " + formatINR(command.amount) + " udhaar add karna hai. Confirm karein?"
        : command.type === "payment"
          ? customerName + " se " + formatINR(command.amount) + " payment mili hai. Confirm karein?"
          : label + " " + formatINR(command.amount) + " record karni hai. Confirm karein?";
      setAssistantReply(question); setVoiceStatus("Confirmation required"); speak(question);
      addActivity("Command understood", label + " · " + formatINR(command.amount));
      return;
    }

    if (command.type === "balance" || command.type === "daily_summary") {
      const reply = answerCommand(command, store);
      setPending(null); setAssistantReply(reply); setVoiceStatus("Answer ready"); speak(reply);
      addActivity("Voice question answered", reply);
      return;
    }

    if (command.type === "customer_ledger") {
      setSelectedCustomerId(command.customer.id); setPage("customers");
      const reply = command.customer.name + " ka ledger khol diya hai.";
      setAssistantReply(reply); setVoiceStatus("Customer ledger opened"); speak(reply);
      return;
    }

    if (command.type === "undo") {
      setPending({ ...command, label: "Reverse last entry", customerName: command.customer ? command.customer.name : "Customer" });
      const reply = "Aakhri entry " + formatINR(command.transaction.amount) + " ki hai. Kya ise reverse kar doon?";
      setAssistantReply(reply); setVoiceStatus("Reversal confirmation required"); speak(reply);
      return;
    }

    const reply = command.message || "Maaf kijiye, main is command ko samajh nahi paaya. Aap bol sakte hain: Ramesh ko 250 udhaar likho, Sita se 500 payment mili, ya Ramesh ka baki batao.";
    setPending(null); setAssistantReply(reply); setVoiceStatus("Try another command"); speak(reply);
  }

  function startListening() {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      setVoiceStatus("Voice recognition is not available in this browser. Use the text box below.");
      setToast("Voice recognition unavailable — text entry is ready.");
      return;
    }
    try {
      const recognition = new SpeechRecognition();
      recognition.lang = language;
      recognition.continuous = false;
      recognition.interimResults = true;
      recognition.maxAlternatives = 3;
      recognitionRef.current = recognition;
      setListening(true); setVoiceStatus("Listening… speak now"); setTranscript("");
      recognition.onresult = (event) => {
        const result = event.results[event.results.length - 1];
        const alternatives = Array.from({ length: result.length }, (_, index) => result[index]);
        const words = alternatives[0]?.transcript || "";
        setTranscript(words);
        if (result.isFinal) {
          setListening(false);
          // If the browser's first transcript is not understood, try its other
          // speech hypotheses. Never override an understood or ambiguous first choice.
          let selectedWords = words;
          const firstCommand = parseCommand(words, store.customers, store.transactions);
          if (["unknown", "needs_intent"].includes(firstCommand.type)) {
            const fallback = alternatives.slice(1).find((alternative) => {
              const candidate = parseCommand(alternative.transcript, store.customers, store.transactions);
              return !["unknown", "needs_intent"].includes(candidate.type);
            });
            if (fallback) selectedWords = fallback.transcript;
          }
          setTranscript(selectedWords);
          processCommand(selectedWords);
        }
      };
      recognition.onnomatch = () => {
        setListening(false);
        const message = "I couldn't recognise that. Please try again or type your command.";
        setVoiceStatus(message); setToast(message);
      };
      recognition.onerror = (event) => {
        setListening(false);
        const messages = {
          "not-allowed": "Microphone permission denied. Allow microphone access in browser settings.",
          "service-not-allowed": "Speech recognition service is unavailable. Use the text command box.",
          "language-not-supported": "This browser does not support the selected speech language. Switch language or type your command.",
          "no-speech": "No speech detected. Please try again."
        };
        const message = messages[event.error] || "Voice input stopped. Please try again or type your command.";
        setVoiceStatus(message); setToast(message);
      };
      recognition.onend = () => {
        setListening(false);
        if (recognitionRef.current === recognition) recognitionRef.current = null;
      };
      recognition.start();
    } catch {
      setListening(false); setVoiceStatus("Could not start the microphone. Please try again.");
    }
  }

  function stopListening() {
    if (recognitionRef.current) {
      try { recognitionRef.current.stop(); } catch { /* The browser may already have ended the session. */ }
    }
    setListening(false); setVoiceStatus("Voice input stopped");
  }

  function choosePendingCustomer(customer) {
    if (!pending || pending.type !== "choose_customer") return;
    const choice = pending;
    if (choice.intent === "balance") {
      const reply = answerCommand({ type: "balance", customer }, store);
      setPending(null); setAssistantReply(reply); setVoiceStatus("Answer ready"); speak(reply);
      return;
    }
    if (choice.intent === "customer_ledger") {
      setSelectedCustomerId(customer.id); setPage("customers"); setPending(null);
      const reply = customer.name + " ka ledger khol diya hai.";
      setAssistantReply(reply); setVoiceStatus("Customer ledger opened"); speak(reply);
      return;
    }
    if (choice.intent === "transaction") {
      const transactionType = choice.transactionType;
      setPending({
        ...choice,
        type: transactionType,
        customer,
        customerName: customer.name,
        label: transactionType === "payment" ? "Payment received" : "Udhaar entry"
      });
      const reply = transactionType === "payment"
        ? customer.name + " se " + formatINR(choice.amount) + " payment mili hai. Confirm karein?"
        : customer.name + " ke account mein " + formatINR(choice.amount) + " udhaar add karna hai. Confirm karein?";
      setAssistantReply(reply); setVoiceStatus("Confirmation required"); speak(reply);
      return;
    }
    setPending(null);
    setAssistantReply("Customer choose nahi hua. Kripya poora naam boliye.");
    setVoiceStatus("Try another command");
  }

  function confirmPending() {
    if (!pending || pending.type === "choose_customer") return;
    if (pending.type === "payment") {
      const currentBalance = getCustomerBalance(pending.customer.id, store.transactions);
      if (pending.amount > currentBalance) {
        const reply = pending.customer.name + " ka baaki " + formatINR(currentBalance) + " hai. Payment amount is higher than the outstanding balance. Please correct the amount.";
        setAssistantReply(reply); setVoiceStatus("Amount needs correction"); speak(reply); setPending(null);
        return;
      }
    }
    if (pending.type === "undo") {
      const correction = reverseTransaction(pending.transaction, pending.customer);
      setStore((old) => ({ ...old, transactions: [correction, ...old.transactions] }));
      const reply = "Entry reverse kar di gayi hai. Ledger update ho gaya hai.";
      setPending(null); setAssistantReply(reply); setVoiceStatus("Correction saved"); speak(reply);
      addActivity("Entry reversed", pending.customerName + " · " + formatINR(pending.transaction.amount));
      setToast("Correction saved successfully");
      return;
    }
    const tx = makeTransaction({
      customerId: pending.customer ? pending.customer.id : null,
      type: pending.type,
      amount: pending.amount,
      note: "Voice entry: " + pending.rawText,
      source: "voice"
    });
    setStore((old) => ({ ...old, transactions: [tx, ...old.transactions] }));
    const reply = pending.type === "credit"
      ? "Ho gaya! " + pending.customerName + " ka naya balance " + formatINR(getCustomerBalance(pending.customer.id, store.transactions) + pending.amount) + " hai."
      : pending.type === "payment"
        ? "Payment record ho gayi. " + pending.customerName + " ka naya balance " + formatINR(getCustomerBalance(pending.customer.id, store.transactions) - pending.amount) + " hai."
        : "Ho gaya! " + pending.label + " " + formatINR(pending.amount) + " record ho gayi.";
    setPending(null); setAssistantReply(reply); setVoiceStatus("Saved successfully"); speak(reply);
    addActivity("Transaction saved", pending.label + " · " + formatINR(pending.amount));
    setToast("Transaction saved to the digital bahi-khata");
  }

  function cancelPending() {
    setPending(null);
    const reply = "Theek hai, entry save nahi ki gayi.";
    setAssistantReply(reply); setVoiceStatus("Nothing was saved"); speak(reply);
  }

  function handleTextSubmit(event) {
    event.preventDefault();
    processCommand(commandDraft);
  }

  function addCustomer(event) {
    event.preventDefault();
    if (!customerForm.name.trim()) return;
    const customer = { id: makeId("customer"), name: customerForm.name.trim(), phone: customerForm.phone.trim(), createdAt: new Date().toISOString() };
    setStore((old) => ({ ...old, customers: [...old.customers, customer] }));
    setSelectedCustomerId(customer.id);
    setCustomerForm({ name: "", phone: "" }); setShowAddCustomer(false);
    setToast("Customer added successfully");
  }

  function addManualEntry(event) {
    event.preventDefault();
    const amount = Number(manualForm.amount);
    if (!amount || amount <= 0) { setToast("Please enter a valid amount"); return; }
    if (manualForm.type === "payment") {
      const currentBalance = getCustomerBalance(manualForm.customerId, store.transactions);
      if (amount > currentBalance) { setToast("Payment cannot exceed the customer's outstanding balance"); return; }
    }
    const tx = makeTransaction({ customerId: manualForm.customerId, type: manualForm.type, amount, note: "Manual entry", source: "manual" });
    setStore((old) => ({ ...old, transactions: [tx, ...old.transactions] }));
    setManualForm((old) => ({ ...old, amount: "" })); setShowManualEntry(false);
    setToast("Entry added to the ledger");
  }

  const nav = (item) => setPage(item);
  const title = NAV.find((item) => item.id === page)?.label || "Overview";

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand-lockup">
          <div className="brand-mark"><BookOpen size={21} strokeWidth={2.2} /></div>
          <div><div className="brand-name">bahi<span>bol</span></div><div className="brand-caption">THE VOICE KHATA</div></div>
        </div>
        <div className="shop-switcher">
          <div className="shop-avatar"><Store size={18} /></div>
          <div className="shop-info"><strong>{store.shop.name}</strong><span>{store.shop.city}, India</span></div>
          <ChevronRight size={16} className="muted-icon" />
        </div>
        <div className="side-label">WORKSPACE</div>
        <nav className="side-nav">
          {NAV.map((item) => {
            const Icon = item.icon;
            return <button key={item.id} className={"nav-link " + (page === item.id ? "active" : "")} onClick={() => nav(item.id)}>
              <Icon size={18} /><span>{item.label}</span>{item.id === "reminders" && customersWithDues.length > 0 ? <span className="nav-count">{customersWithDues.length}</span> : null}
            </button>;
          })}
        </nav>
        <div className="sidebar-bottom">
          <div className="trust-card"><div className="trust-icon"><ShieldCheck size={17} /></div><strong>Your bahi, your control</strong><p>Every voice entry is confirmed before it is saved.</p></div>
          <div className="profile-row"><div className="profile-avatar">SB</div><div><strong>Shop owner</strong><span>Owner account</span></div><span className="online-dot" /></div>
        </div>
      </aside>

      <main className="main-area">
        <header className="topbar">
          <div className="mobile-brand"><div className="brand-mark"><BookOpen size={18} /></div><strong>bahibol</strong></div>
          <div className="breadcrumb"><span>Workspace</span><ChevronRight size={14} /><strong>{title}</strong></div>
          <div className="top-actions">
            <div className="today-pill"><CalendarDays size={15} />{new Intl.DateTimeFormat("en-IN", { weekday: "short", day: "numeric", month: "short" }).format(new Date())}</div>
            <button className="language-select" onClick={() => setLanguage((old) => old === "hi-IN" ? "en-IN" : "hi-IN")} title="Switch voice language"><Languages size={15} />{language === "hi-IN" ? "हिंदी" : "English"}</button>
          </div>
        </header>

        <div className="page-content">
          {page === "overview" && (
            <>
              <div className="page-heading">
                <div><div className="eyebrow">YOUR STORE AT A GLANCE</div><h1>Namaste, {store.shop.name.split(" ")[0]} <span className="wave">✳</span></h1><p>Here’s what’s happening at your store today.</p></div>
                <button className="button button-primary" onClick={() => setShowManualEntry(true)}><Plus size={17} /> Add entry</button>
              </div>

              <section className="voice-hero">
                <div className="hero-copy">
                  <div className="hero-kicker"><span className="live-dot" /> YOUR VOICE ASSISTANT IS READY</div>
                  <h2>Aap boliye.<br /><em>BahiBol likhega.</em></h2>
                  <p>Record udhaar, collect payments and ask about your business — just by speaking naturally.</p>
                  <div className="hero-language"><span><span className="tiny-check">✓</span> Hindi & Hinglish</span><span><span className="tiny-check">✓</span> English</span><span><ShieldCheck size={14} /> Confirm before saving</span></div>
                </div>
                <div className="voice-console">
                  <div className="voice-console-top"><span>BAHIBOL ASSISTANT</span><span className="voice-ready"><span className="live-dot" /> READY</span></div>
                  <button className={"mic-orb " + (listening ? "is-listening" : "")} onClick={listening ? stopListening : startListening} aria-label={listening ? "Stop listening" : "Start voice command"}>
                    {listening ? <MicOff size={29} /> : <Mic size={29} />}
                    <span className="mic-ring ring-one" /><span className="mic-ring ring-two" />
                  </button>
                  <div className="voice-prompt">{listening ? "Sun raha hoon… boliye" : "Tap to speak"}</div>
                  <div className="voice-status">{voiceStatus}</div>
                  {transcript ? <div className="transcript-chip">“{transcript}”</div> : null}
                </div>
              </section>

              <section className="metrics-grid">
                <MetricCard label="Today's sales" value={formatINR(daily.sales)} detail="Cash + UPI + udhaar" icon={TrendingUp} tone="navy" />
                <MetricCard label="Outstanding udhaar" value={formatINR(outstanding)} detail={customersWithDues.length + " customers with pending balance"} icon={Wallet} tone="amber" />
                <MetricCard label="Cash + UPI sales" value={formatINR(daily.cash + daily.upi)} detail="Today's recorded sales" icon={ArrowDownLeft} tone="green" />
                <MetricCard label="Credit given today" value={formatINR(daily.credit)} detail={daily.transactionCount + " entries today"} icon={CreditCard} tone="violet" />
              </section>

              <section className="content-grid">
                <div className="surface-card recent-card">
                  <div className="section-heading"><div><h3>Recent activity</h3><p>Your latest entries across the shop</p></div><button className="text-button" onClick={() => setPage("transactions")}>View all <ArrowRight size={14} /></button></div>
                  {recentTransactions.length ? recentTransactions.map((tx) => <TransactionRow key={tx.id} tx={tx} customers={store.customers} />) : <EmptyState title="No transactions yet" note="Your new entries will appear here." />}
                </div>
                <div className="surface-card pending-card">
                  <div className="section-heading"><div><h3>Udhaar to collect</h3><p>Customers with outstanding balances</p></div><button className="icon-button" onClick={() => setPage("reminders")}><ArrowRight size={16} /></button></div>
                  {customersWithDues.slice(0, 4).map((customer) => (
                    <button className="due-customer" key={customer.id} onClick={() => { setSelectedCustomerId(customer.id); setPage("customers"); }}>
                      <Avatar name={customer.name} /><span className="due-name"><strong>{customer.name}</strong><small>Pending payment</small></span><strong className="due-amount">{formatINR(getCustomerBalance(customer.id, store.transactions))}</strong><ChevronRight size={15} className="muted-icon" />
                    </button>
                  ))}
                  {!customersWithDues.length ? <EmptyState title="All settled!" note="No outstanding customer balances." /> : null}
                  <button className="outline-full-button" onClick={() => setPage("reminders")}>View payment reminders <ArrowRight size={14} /></button>
                </div>
              </section>

              <section className="voice-bottom-grid">
                <div className="surface-card quick-card">
                  <div className="section-heading"><div><h3>Try saying</h3><p>Tap any example to test the voice workflow</p></div><Sparkles size={18} className="accent-icon" /></div>
                  <div className="quick-chips">{QUICK_COMMANDS.map((sample) => <button key={sample} className="quick-chip" onClick={() => processCommand(sample)}><Volume2 size={14} />{sample}</button>)}</div>
                  <form className="text-command" onSubmit={handleTextSubmit}><input value={commandDraft} onChange={(e) => setCommandDraft(e.target.value)} placeholder="Or type a command in Hindi / English…" /><button type="submit" aria-label="Send command"><Send size={17} /></button></form>
                  <div className="assistant-reply"><div className="bot-badge"><Sparkles size={15} /></div><div><strong>BahiBol</strong><p>{assistantReply}</p></div><button className="speak-again" onClick={() => speak(assistantReply)} title="Hear response"><Volume2 size={15} /></button></div>
                  {pending ? <div className="confirm-box">
                    {pending.type === "choose_customer" ? <>
                      <div className="confirm-heading"><ShieldCheck size={17} /> Which customer did you mean?</div>
                      <p className="choice-help">BahiBol found multiple matches. Choose the correct account before continuing.</p>
                      <div className="customer-choices">{pending.candidates.map((customer) => (
                        <button key={customer.id} className="customer-choice" onClick={() => choosePendingCustomer(customer)}>
                          <span>{customer.name}</span><ChevronRight size={15} />
                        </button>
                      ))}</div>
                      <div className="confirm-actions"><button className="button button-quiet" onClick={cancelPending}>Cancel</button></div>
                    </> : <>
                      <div className="confirm-heading"><ShieldCheck size={17} /> Please confirm this entry</div>
                      <div className="confirm-details"><div><small>ENTRY</small><strong>{pending.label}</strong></div><div><small>CUSTOMER</small><strong>{pending.customerName}</strong></div><div><small>AMOUNT</small><strong>{formatINR(pending.amount || pending.transaction?.amount)}</strong></div></div>
                      <div className="confirm-actions"><button className="button button-primary" onClick={confirmPending}><Check size={16} /> Confirm & save</button><button className="button button-quiet" onClick={cancelPending}>Cancel</button></div>
                    </>}
                  </div> : null}
                </div>
                <div className="surface-card trust-summary">
                  <div className="trust-summary-icon"><ShieldCheck size={20} /></div><h3>Built for financial trust</h3><p>Your accounts should be accurate, clear and always under your control.</p>
                  <div className="trust-points"><div><Check size={15} /> Every entry is confirmed</div><div><Check size={15} /> Balances update instantly</div><div><Check size={15} /> Corrections leave an audit trail</div></div>
                </div>
              </section>
            </>
          )}

          {page === "customers" && (
            <>
              <div className="page-heading"><div><div className="eyebrow">YOUR CUSTOMER BOOK</div><h1>Customers & khata</h1><p>Every relationship, every balance, in one simple place.</p></div><button className="button button-primary" onClick={() => setShowAddCustomer(true)}><Plus size={17} /> Add customer</button></div>
              <div className="customer-layout">
                <div className="surface-card customer-list-card">
                  <div className="list-toolbar"><div><h3>All customers <span className="subtle-count">{store.customers.length}</span></h3><p>Search your customer book</p></div></div>
                  <div className="search-box"><Search size={16} /><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search name or phone…" /></div>
                  <div className="customer-list">
                    {filteredCustomers.map((customer, index) => {
                      const balance = getCustomerBalance(customer.id, store.transactions);
                      return <button key={customer.id} className={"customer-list-item " + (selectedCustomer?.id === customer.id ? "selected" : "")} onClick={() => setSelectedCustomerId(customer.id)}>
                        <Avatar name={customer.name} tone={["sage","lavender","peach","blue"][index % 4]} />
                        <span className="customer-list-name"><strong>{customer.name}</strong><small>{customer.phone || "No phone added"}</small></span>
                        <span className={"customer-balance " + (balance > 0 ? "due" : "clear")}>{formatINR(balance)}</span>
                      </button>;
                    })}
                    {!filteredCustomers.length ? <EmptyState icon={Search} title="No customers found" note="Try another name or phone number." /> : null}
                  </div>
                </div>
                {selectedCustomer ? <div className="surface-card customer-detail-card">
                  <div className="detail-top"><div className="detail-person"><Avatar name={selectedCustomer.name} /><div><h2>{selectedCustomer.name}</h2><p>{selectedCustomer.phone || "Phone number not added"}</p></div></div><span className="customer-since">CUSTOMER SINCE {formatDate(selectedCustomer.createdAt)}</span></div>
                  <div className="balance-banner"><div><small>OUTSTANDING BALANCE</small><strong>{formatINR(getCustomerBalance(selectedCustomer.id, store.transactions))}</strong><span>{getCustomerBalance(selectedCustomer.id, store.transactions) > 0 ? "Payment pending" : "All settled"}</span></div><div className="balance-stamp"><BookOpen size={23} /></div></div>
                  <div className="detail-section-title"><div><h3>Transaction history</h3><p>All entries for this customer</p></div><button className="small-outline" onClick={() => { setManualForm({ customerId: selectedCustomer.id, type: "credit", amount: "" }); setShowManualEntry(true); }}><Plus size={14} /> Add entry</button></div>
                  <div className="detail-transactions">
                    {getCustomerTransactions(selectedCustomer.id, store.transactions).map((tx) => <TransactionRow key={tx.id} tx={tx} customers={store.customers} />)}
                    {!getCustomerTransactions(selectedCustomer.id, store.transactions).length ? <EmptyState title="No entries yet" note="Add the first transaction for this customer." /> : null}
                  </div>
                </div> : null}
              </div>
            </>
          )}

          {page === "transactions" && (
            <>
              <div className="page-heading"><div><div className="eyebrow">YOUR DAILY BOOK</div><h1>Transactions</h1><p>A clear, chronological record of money in and credit given.</p></div><button className="button button-primary" onClick={() => setShowManualEntry(true)}><Plus size={17} /> Add entry</button></div>
              <div className="metrics-grid compact-metrics">
                <MetricCard label="Cash sales" value={formatINR(daily.cash)} detail="Today" icon={IndianRupee} tone="navy" />
                <MetricCard label="UPI sales" value={formatINR(daily.upi)} detail="Today" icon={CreditCard} tone="violet" />
                <MetricCard label="Udhaar issued" value={formatINR(daily.credit)} detail="Today" icon={ArrowUpRight} tone="amber" />
                <MetricCard label="Payments received" value={formatINR(daily.payments)} detail="Today" icon={ArrowDownLeft} tone="green" />
              </div>
              <div className="surface-card full-table-card"><div className="section-heading"><div><h3>All transactions</h3><p>{store.transactions.length} records · newest first</p></div><span className="status-pill"><span className="live-dot" /> Live ledger</span></div>
                {[...store.transactions].sort((a,b) => new Date(b.createdAt)-new Date(a.createdAt)).map((tx) => <TransactionRow key={tx.id} tx={tx} customers={store.customers} />)}
              </div>
            </>
          )}

          {page === "reports" && (
            <>
              <div className="page-heading"><div><div className="eyebrow">KNOW YOUR BUSINESS</div><h1>Reports & insights</h1><p>A simple view of today's business performance.</p></div><span className="today-pill"><CalendarDays size={15} /> Today</span></div>
              <div className="metrics-grid">
                <MetricCard label="Total sales" value={formatINR(daily.sales)} detail="Cash + UPI + credit" icon={TrendingUp} tone="navy" />
                <MetricCard label="Cash received" value={formatINR(daily.cash)} detail="Cash sales" icon={IndianRupee} tone="green" />
                <MetricCard label="UPI received" value={formatINR(daily.upi)} detail="Digital collections" icon={CreditCard} tone="violet" />
                <MetricCard label="Credit outstanding" value={formatINR(outstanding)} detail="Across all customers" icon={Wallet} tone="amber" />
              </div>
              <div className="reports-grid">
                <div className="surface-card report-card"><div className="section-heading"><div><h3>Today's breakdown</h3><p>Sales by payment type</p></div><Activity size={18} className="accent-icon" /></div>
                  {[{label:"Cash sales",value:daily.cash,color:"bar-navy"},{label:"UPI sales",value:daily.upi,color:"bar-violet"},{label:"Credit issued",value:daily.credit,color:"bar-amber"}].map((item) => <div className="bar-row" key={item.label}><div className="bar-label"><span>{item.label}</span><strong>{formatINR(item.value)}</strong></div><div className="bar-track"><div className={"bar-fill " + item.color} style={{ width: (Math.max(daily.cash,daily.upi,daily.credit,1) ? item.value / Math.max(daily.cash,daily.upi,daily.credit,1) * 100 : 0) + "%" }} /></div></div>)}
                  <div className="report-total"><span>Total recorded sales</span><strong>{formatINR(daily.sales)}</strong></div>
                </div>
                <div className="surface-card report-card"><div className="section-heading"><div><h3>Collection health</h3><p>Customer credit status</p></div><ShieldCheck size={18} className="accent-icon" /></div>
                  <div className="health-number">{customersWithDues.length}<span> / {store.customers.length}</span></div><div className="health-caption">customers have a pending balance</div>
                  <div className="health-track"><div style={{ width: (store.customers.length ? customersWithDues.length / store.customers.length * 100 : 0) + "%" }} /></div>
                  <div className="health-foot"><span>{store.customers.length - customersWithDues.length} fully settled</span><span>{customersWithDues.length} pending</span></div>
                </div>
              </div>
            </>
          )}

          {page === "reminders" && (
            <>
              <div className="page-heading"><div><div className="eyebrow">FOLLOW UP, WITHOUT THE FRICTION</div><h1>Payment reminders</h1><p>Friendly, clear reminders for customers with pending udhaar.</p></div><span className="status-pill"><MessageCircle size={14} /> WhatsApp ready</span></div>
              <div className="reminder-intro"><div className="reminder-icon"><MessageCircle size={22} /></div><div><h3>A gentle nudge goes a long way.</h3><p>Review the amount and message before sharing. BahiBol never sends reminders without your approval.</p></div></div>
              <div className="reminder-list">
                {customersWithDues.map((customer) => {
                  const amount = getCustomerBalance(customer.id, store.transactions);
                  const message = "Namaste " + customer.name.split(" ")[0] + " ji, aapke Shree Balaji Kirana account mein " + formatINR(amount) + " ka balance pending hai. Kripya suvidha anusar payment kar dein. Dhanyavaad!";
                  return <div className="surface-card reminder-card" key={customer.id}>
                    <Avatar name={customer.name} />
                    <div className="reminder-customer"><strong>{customer.name}</strong><span>{customer.phone || "Phone number not added"}</span></div>
                    <div className="reminder-amount"><small>AMOUNT DUE</small><strong>{formatINR(amount)}</strong></div>
                    <a className="button button-whatsapp" href={"https://wa.me/" + (customer.phone ? "91" + customer.phone.replace(/\D/g, "") : "") + "?text=" + encodeURIComponent(message)} target="_blank" rel="noreferrer" onClick={(event) => { if (!customer.phone) { event.preventDefault(); if (navigator.clipboard?.writeText) { navigator.clipboard.writeText(message).then(() => setToast("Reminder copied. Add a phone number to open WhatsApp chat.")).catch(() => setToast("Add a phone number to share this reminder.")); } else { setToast("Add a phone number to share this reminder."); } } }}><Send size={15} /> Share reminder</a>
                  </div>;
                })}
                {!customersWithDues.length ? <div className="surface-card"><EmptyState icon={Check} title="No pending payments" note="All customer balances are clear." /></div> : null}
              </div>
            </>
          )}
        </div>

        <footer className="app-footer"><span>© 2026 BahiBol</span><span><ShieldCheck size={13} /> Demo data is stored locally in this browser</span><span>Made for Bharat <span className="footer-heart">♥</span></span><button className="reset-demo" onClick={() => { if (window.confirm("Reset the sample demo accounts and transactions? This clears changes saved in this browser.")) { const fresh = resetDemoStore(); setStore(fresh); setSelectedCustomerId("c-ramesh"); setPage("overview"); setPending(null); setTranscript(""); setAssistantReply("Demo data reset. Namaste! Main taiyaar hoon."); setToast("Sample demo data restored"); } }}>Reset demo data</button></footer>
      </main>

      {showAddCustomer && <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setShowAddCustomer(false); }}><div className="modal-card"><div className="modal-header"><div><h2>Add a customer</h2><p>Add someone to your digital bahi-khata.</p></div><button className="icon-button" onClick={() => setShowAddCustomer(false)}><X size={18} /></button></div><form onSubmit={addCustomer} className="modal-form"><label>Customer name<input autoFocus value={customerForm.name} onChange={(e) => setCustomerForm({ ...customerForm, name: e.target.value })} placeholder="e.g. Rahul Verma" required /></label><label>Mobile number <span className="optional-label">Optional</span><input value={customerForm.phone} onChange={(e) => setCustomerForm({ ...customerForm, phone: e.target.value })} placeholder="10-digit mobile number" inputMode="numeric" /></label><button className="button button-primary full-button" type="submit"><Plus size={16} /> Save customer</button></form></div></div>}

      {showManualEntry && <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setShowManualEntry(false); }}><div className="modal-card"><div className="modal-header"><div><h2>Add a ledger entry</h2><p>Record a credit or payment manually.</p></div><button className="icon-button" onClick={() => setShowManualEntry(false)}><X size={18} /></button></div><form onSubmit={addManualEntry} className="modal-form"><label>Entry type<select value={manualForm.type} onChange={(e) => setManualForm({ ...manualForm, type: e.target.value })}><option value="credit">Udhaar given</option><option value="payment">Payment received</option></select></label><label>Customer<select value={manualForm.customerId} onChange={(e) => setManualForm({ ...manualForm, customerId: e.target.value })}>{store.customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label><label>Amount (₹)<input type="number" min="1" step="1" value={manualForm.amount} onChange={(e) => setManualForm({ ...manualForm, amount: e.target.value })} placeholder="Enter amount" required /></label><button className="button button-primary full-button" type="submit"><Check size={16} /> Save entry</button></form></div></div>}

      {toast ? <div className="toast"><Check size={16} />{toast}</div> : null}
      <nav className="mobile-nav">{NAV.map((item) => { const Icon = item.icon; return <button key={item.id} className={page === item.id ? "active" : ""} onClick={() => setPage(item.id)}><Icon size={19} /><span>{item.label}</span></button>; })}</nav>
    </div>
  );
}

export default App;
