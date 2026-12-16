# BriefReady

**Turn messy, vague client messages into clear, quote-verified, sign-off-ready project briefs — with zero AI APIs.**

BriefReady is a deterministic project-scoping workspace for freelancers, agencies, and clients. It analyzes raw requests (plain text, casual chat/Hinglish messages, or uploaded `.txt` / `.docx` / `.pdf` files), catches missing requirements, contradictions, and gibberish inputs, guides clients through fast one-tap clarifications, and generates a branded PDF sign-off brief that syncs live across devices.

---

## Run Locally in 3 Steps

> **Zero setup required:** No `.env` file and no external AI API keys are needed. Clone, install, and run.

### Prerequisites
- **Node.js** `v18` or higher (`node -v`)
- **npm** `v9` or higher (`npm -v`)

### 1. Clone the repository
```bash
git clone https://github.com/<your-username>/<your-repo-name>.git
cd <your-repo-name>
```

### 2. Install dependencies
```bash
npm install
```

### 3. Start the app
```bash
npm run dev
```

Open **`http://localhost:3000`** in your browser.

### Quick Troubleshooting

| Issue | Fix |
| --- | --- |
| Port `3000` is already in use | Run `PORT=3001 npm run dev` and open `http://localhost:3001` |
| Static production preview only | Run `npm run build && npm run preview` |
| Verify TypeScript types | Run `npm run lint` |

---

## Demo Login Accounts

Clicking **Get Started** or **Explore Freelancer Demo** on the landing page opens the themed login dialog. You can either enter the credentials below manually or click **Auto-fill** / **Continue with Demo Account** inside the dialog. Once signed in, use the **Sign out** button in the top bar to switch accounts or return to the login prompt.

| Role | Email | Password |
| --- | --- | --- |
| **Client Demo** | `demo.client@briefready.app` | `BriefReady2026` |
| **Freelancer Demo** | `demo.freelancer@briefready.app` | `BriefReady2026` |

---

## 2-Minute Judge Walkthrough

1. **Landing Page & Live Audit Preview (`http://localhost:3000`)**  
   Switch between the **Website**, **Mobile App**, and **Casual Chat** tabs in the Live Audit section to inspect instant gap detection, vague-phrase highlights, and readiness scoring.
2. **Demo Login & Client Guided Flow**  
   Click **Get Started**, sign in with the Client demo account, and try:
   - Typing gibberish (e.g., `asdfghjkl qwert`) to verify instant meaningless-input validation.
   - Pasting a messy request (or uploading a `.txt`, `.docx`, or `.pdf` file) and analyzing it.
   - Clicking one-tap clarification chips to fill missing scope items and watching the readiness score and Scope Risk Radar update live.
3. **Export, Send & Client Request History**  
   - Download the **Branded PDF Scope Sign-Off** or copy Markdown/WhatsApp formats.
   - Send the brief to see it appended to **Client Request History** along with the post-send confirmation modal asking whether to return to the homepage or stay.
4. **Freelancer Demo & Live Cross-Device Sync**  
   Sign out, click **Explore Freelancer Demo**, sign in with the Freelancer demo account, and inspect incoming briefs, contradictions, stage tracking, and `BR-XXXXXX` live share codes synced via Firebase Firestore.
5. **Multilingual UI (5 Languages)**  
   Use the globe button in the top navigation bar to switch seamlessly between **English**, **Hinglish**, **Hindi**, **German**, and **Russian**.

---

## Key Improvements Delivered

1. **Guided Demo Access & Session Controls**  
   Role-aware Client/Freelancer login modal matching the app's visual theme with manual credential validation, one-click Auto-fill, instant demo sign-in, and a top-bar Sign out flow.
2. **Deterministic Input Validation & Quality Guardrails**  
   Local gibberish and low-signal text detection blocks meaningless inputs before analysis, paired with automatic PII masking (emails/phone numbers), source-quote verification, contradiction detection, and Scope Risk Radar.
3. **Persistent Client Request History & Post-Send Workflow**  
   Every sent or live-published brief is automatically appended to Client Request History with status tracking, one-click re-opening, and a post-send navigation modal.
4. **Branded PDF Sign-Off, Multi-Format Import & Cross-Device Sync**  
   Direct client-side `.txt` / `.docx` / `.pdf` file parsing, branded PDF scope sign-off generation (`jsPDF`), real-time `BR-XXXXXX` Firestore syncing, and complete 5-language localization.

---

## Available Scripts

| Command | What It Does |
| --- | --- |
| `npm run dev` | Starts the Express + Vite full-stack dev server on `http://localhost:3000` |
| `npm run build` | Builds the optimized production frontend bundle into `dist/` |
| `npm start` | Runs the production Express server (`server.ts`) |
| `npm run preview` | Serves the Vite production build locally |
| `npm run lint` | Runs strict TypeScript type-checking (`tsc --noEmit`) |

---

## Architecture & Project Structure

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4, Motion (`motion/react`), Lucide Icons
- **Document Import & Export:** `pdfjs-dist` (PDF parsing), `mammoth` (DOCX parsing), `jsPDF` (Branded PDF Sign-Off)
- **Backend & Live Sync:** Express (`server.ts` + `serverStore.ts`), Firebase Firestore & Auth (`firebase-applet-config.json`, `firestore.rules`)

```text
├── index.html                  # HTML entry point & typography setup
├── package.json                # Dependencies and npm scripts
├── server.ts                   # Express server + Vite dev middleware (port 3000)
├── serverStore.ts              # Local server-side session & brief store
├── firestore.rules             # Firestore security rules for live BR-XXXXXX briefs
├── firebase-applet-config.json # Public Firebase client configuration
├── vite.config.ts              # Vite + Tailwind v4 build config
└── src/
    ├── App.tsx                 # Application shell, state orchestration & view routing
    ├── index.css               # Theme tokens & editorial / liquid-glass styling
    ├── types/brief.ts          # Shared TypeScript interfaces
    ├── components/             # UI views (Landing, DemoLoginModal, ClientGuidedFlow,
    │                           # FreelancerInbox, ScopeRiskRadar, ContradictionPanel,
    │                           # ClientRequestHistory, HeaderBar, FooterReadme)
    └── lib/
        ├── ruleDetector.ts     # Deterministic requirement & vague-phrase detector
        ├── briefBuilder.ts     # Structured brief assembler
        ├── contradictionCheck.ts # Timeline, budget & scope contradiction detector
        ├── inputValidation.ts  # Gibberish & low-signal text validator
        ├── quoteVerify.ts      # Source quote evidence verifier
        ├── piiMask.ts          # Automatic email/phone PII redaction
        ├── documentParser.ts   # Browser-side .txt / .docx / .pdf text extractor
        ├── pdfBriefExport.ts   # Branded PDF Scope Sign-Off generator
        ├── cloudBriefSync.ts   # Real-time Firestore BR-XXXXXX collaboration sync
        ├── clientHistory.ts    # Persistent client request history store
        ├── translations.ts     # 5-language dictionary (EN, Hinglish, HI, DE, RU)
        └── i18n.tsx            # Localization context & hook
```

---

## Deployment

- **Vercel (Static Frontend):** Connect your GitHub repository directly to Vercel using the default Vite preset (`Build Command: npm run build`, `Output Directory: dist`). No environment variables are required.
- **Node.js Host (Full-Stack):** Run `npm run build` followed by `npm start` (set `PORT` if required by your host).

---

## Roadmap

### Phase 1 — Testing, Auth & Hardening (Near-Term: 2–4 Weeks)
- Add automated unit and end-to-end test suites (**Vitest + Playwright**) covering rule detection, gibberish filtering, contradiction checks, and PDF generation.
- Upgrade demo access to full multi-user authentication (email/password + Google sign-in) with persistent cross-device request history per account.
- Add editable freelancer profiles and custom intake link URLs (`briefready.app/u/<handle>`).

### Phase 2 — Scope Intelligence & Agency Workflows (Mid-Term: 1–3 Months)
- **Custom Industry Templates:** Pre-built scoping checklists for Web, Mobile, SaaS, Branding, Video, and Marketing retainers.
- **Versioned Scope Diffs & E-Sign Audit Trail:** Track every change request with side-by-side scope diffs and timestamped approval stamps embedded in the exported PDF.
- **Estimate & Milestone Breakdown:** Auto-structure deliverables into milestone tables exportable to CSV, Notion, and Linear.

### Phase 3 — Real-World Ecosystem Integrations (Long-Term: 3–6 Months)
- **Direct Message Intake:** Forward WhatsApp, Slack, or Gmail threads directly into BriefReady to generate a structured scope draft automatically.
- **Milestone Deposit Links:** Attach Stripe / Razorpay deposit links directly to signed project briefs so work starts as soon as scope is approved.
- **Agency Team Workspace:** Shared multi-freelancer inbox, assignment routing, and client-facing live status portals.

---

## Privacy & Zero-AI Guarantee

- **100% Local Analysis:** Client messages are parsed and verified deterministically in the browser—no prompts or client data are sent to external LLM APIs.
- **Transparent Persistence:** Drafts and request history stay in browser storage by default; cross-device live syncing only occurs when a user explicitly publishes a `BR-XXXXXX` share code.
