# BahiBol — Your voice-powered bahi-khata

BahiBol is a mobile-first, voice-first bookkeeping prototype for Indian kirana shopkeepers. It helps a shopkeeper record customer credit (udhaar), collect payments, check balances and review the day's activity using natural Hindi, Hinglish or English commands.

> **Prototype / hackathon demo:** This project uses browser LocalStorage and seeded sample data. It is not a production accounting system. Do not enter real customer financial information.

## Why BahiBol

Small retailers often record customer credit in handwritten notebooks or from memory. BahiBol adapts bookkeeping to the way a shopkeeper already communicates: by speaking. Each financial command is interpreted and presented for explicit shopkeeper confirmation before it is saved.

## What works in this prototype

- **Voice-first command panel:** Browser speech recognition (where supported) and spoken replies through speech synthesis.
- **Typed fallback:** Every voice command can also be entered as text.
- **Confirmation-first transactions:** The assistant reads back customer, amount and transaction type before writing to the ledger.
- **Customer ledger:** Customer balances are derived from transaction history, not manually maintained totals.
- **Payments and credit:** Credit increases the outstanding balance; payments reduce it. Over-collection is blocked.
- **Voice questions:** Ask for a customer's balance or today's summary.
- **Corrections:** The last eligible credit/payment can be reversed with an audit-trail adjustment; an entry cannot be reversed twice. Reversed entries are excluded from daily sales totals.
- **Dashboard and reports:** Sales, collections, outstanding credit, customer list and transaction history.
- **Payment reminders:** Generates Hindi WhatsApp text. It opens WhatsApp only when a customer phone number exists; otherwise it offers a copy fallback.
- **Local persistence:** Demo data and transactions remain in the same browser after refresh.
- **Demo reset:** Restore the original sample customers and transactions from the footer.

## Example commands

Hinglish:
- `Ramesh ko 250 rupaye udhaar likho`
- `Sita ne 500 rupaye de diye`
- `Ramesh par kitna udhaar baaki hai?`
- `Aaj ka hisaab batao`
- `Galti ho gayi, last entry hata do`

Devanagari:
- `रमेश को २५० रुपये उधार लिख दो`
- `सीता ने ५०० रुपये दे दिए`
- `रमेश पर कितना उधार बाकी है`
- `आज का हिसाब बताओ`

English:
- `Ramesh credit 250` is intentionally not auto-saved; use a clear phrase such as `Ramesh 250 rupees udhaar` or the typed transaction form.
- The intent parser supports a focused set of phrases; it is not a general-purpose language model. If a spoken name matches more than one customer, BahiBol asks you to choose rather than guessing.

## Run locally

Requirements: Node.js 22 or newer and npm.

```bash
git clone https://github.com/HelL2-0/bahibol-voice-assistant.git
cd bahibol-voice-assistant
git checkout main
npm install
npm test
npm run dev
```

Vite prints a local URL (normally `http://localhost:5173`). Open it in Chrome or Edge and allow microphone access to test voice input. Speech recognition support varies by browser and may rely on a browser-managed remote service. Speech synthesis voices also vary by operating system. The text-command fallback is always available.

To create a production bundle:

```bash
npm run build
npm run preview
```

## Demo walkthrough (about 3 minutes)

For the exact timed narration and Mac recording checklist, see [DEMO_SCRIPT.md](./DEMO_SCRIPT.md).

1. Start on Overview. Point out total sales, outstanding udhaar and today's collections.
2. Use the voice button or quick command: `Ramesh ko 250 rupaye udhaar likho`.
3. Show the confirmation card. Confirm and show the success response.
4. Open Customers → Ramesh. Show that the balance and ledger entry changed.
5. Ask: `Ramesh par kitna udhaar baaki hai?` and show the spoken / displayed answer.
6. Record a payment: `Sita ne 500 rupaye de diye`. Confirm and show Sita's balance reducing.
7. Open Reports or Reminders and close with the promise: bookkeeping by speaking, with confirmation before money records change.

The demo begins with seeded sample data. The reset button restores it so the recording can be repeated.


## Open a browser preview without local setup

The public repository can be opened as a runnable browser workspace on [StackBlitz](https://stackblitz.com/github/HelL2-0/bahibol-voice-assistant). StackBlitz imports public GitHub repositories and starts the `dev` script from `package.json` when supported. The app's microphone will still depend on browser permission and speech-recognition support.

## Deploy a hosted preview with Vercel

The repository includes `vercel.json` with the Vite build command, `dist` output directory and SPA fallback. To publish a stable public URL:

1. Open [Vercel New Project](https://vercel.com/new).
2. Import `HelL2-0/bahibol-voice-assistant` from GitHub.
3. Use the `main` branch and keep the detected Vite settings (Build: `npm run build`, Output: `dist`).
4. Select Deploy. Vercel will provide a shareable HTTPS URL and deploy subsequent commits automatically once Git integration is enabled.

## Tech stack

- React 18 + Vite
- Tailwind-free custom responsive CSS
- Lucide icons
- Web Speech API for microphone input and spoken response
- LocalStorage for this no-backend MVP
- Node's built-in test runner for parser and ledger tests
- GitHub Actions for automated tests and production build

## Known limitations

- Speech recognition depends on browser and language availability; browser behavior must be tested on the actual recording device.
- Hindi and Hinglish command parsing is deliberately scoped to the demo phrases and supported number words. Unclear commands are not saved.
- LocalStorage is browser/device-specific. No login, cloud sync, multi-user collaboration, backups or access control are implemented.
- WhatsApp reminders are user-shared links, not automated messages.
- Sample customer names and mobile numbers are fictional demo data.
- No real payment processing, GST accounting or banking integrations are included.

## Data safety

Use only fictitious demo records. This prototype is for a hackathon demonstration and should not be used as a source of truth for actual customer balances.

## Evaluation alignment

- **Voice-first experience:** speak, transcribe, understand, confirm, save and hear the result.
- **India relevance:** Hindi/Devanagari/Hinglish commands and familiar udhaar workflows.
- **Working product:** transactions update customer balances, persist locally and drive reports.
- **Originality / trust:** explicit confirmation and reversible, auditable corrections.

## Wispr Flow

Wispr Flow was used by the builder to dictate product requirements and iterate on prompts and development instructions. Keep the final submission wording aligned with the actual workflow used by the team.
