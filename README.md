# BriefReady

**Turn vague, messy client messages into structured, quote-verified, sign-off-ready project briefs — with zero AI APIs.**

BriefReady is a deterministic project-scoping workspace built for freelancers, agencies, and clients. It analyzes raw requests (plain text, casual chat messages, or uploaded `.txt` / `.docx` / `.pdf` files), detects missing requirements, contradictions, and scope risks, guides clients through fast one-tap clarifications, and generates a branded PDF sign-off brief that syncs live across devices.

---

## Key Features

- **100% Deterministic Rule Engine (No AI / LLM API Keys Required)**  
  All brief extraction, gap detection, scope-risk scoring, contradiction checks, and gibberish validation run locally in the browser—fast, predictable, private, and free of hallucinations.
- **Quote-Verified Evidence & PII Masking**  
  Every extracted requirement links directly back to the exact quote in the client's original message, with optional automatic masking for emails, phone numbers, and personal details.
- **Smart Input Validation**  
  Automatically catches gibberish, keyboard-smash text, or meaningless inputs and prompts for a valid project request before generating a brief.
- **3-Step Client Guided Flow & Freelancer Workspace**  
  Clients describe their project, tap quick clarification chips for missing details (budget, timeline, deliverables, platform, etc.), and lock in a clear scope. Freelancers receive an organized brief with risk radar, contradiction alerts, stage tracking, and change-request handling.
- **Live Cross-Device Sync (`BR-XXXXXX` Share Codes)**  
  Publish any brief to generate a short `BR-XXXXXX` code synced via Firebase Firestore so clients and freelancers can collaborate across tabs or devices in real time.
- **Client Request History**  
  Automatically tracks sent and saved client requests with quick re-open and post-send navigation prompts.
- **Multi-Format Import & Branded Exports**  
  Import `.txt`, `.docx`, or `.pdf` files directly into the brief analyzer, and export finished briefs as a **Branded PDF Scope Sign-Off**, Markdown, JSON, Email, or WhatsApp-ready summary.
- **5-Language Support**  
  Complete UI and brief localization in **English**, **Hinglish**, **Hindi**, **German**, and **Russian**.

---

## Quick Start (Run Locally)

No external AI API keys or `.env` configuration are required to run BriefReady locally.

### Prerequisites
- **Node.js** v18 or higher
- **npm** v9 or higher

### 1. Clone the Repository
```bash
git clone <your-github-repo-url>
cd <your-repo-folder>
```

### 2. Install Dependencies
```bash
npm install
```

### 3. Start the Development Server
```bash
npm run dev
```

The app (React frontend + Express backend via Vite middleware) will start on:

```
http://localhost:3000
```

> **Note:** If you only want to run a static frontend build (for example, when previewing a production bundle):
> ```bash
> npm run build
> npm run preview
> ```

---

## Available Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Starts the local full-stack development server on `http://localhost:3000` |
| `npm run build` | Builds the production client bundle into `dist/` |
| `npm start` | Runs the production Express server (`server.ts`) serving the built app |
| `npm run preview` | Serves the Vite production build locally |
| `npm run lint` | Runs TypeScript strict type checking (`tsc --noEmit`) |

---

## Demo Login Accounts

Clicking **Get Started** or **Explore Freelancer Demo** on the landing page opens the demo login dialog. Judges can either enter the credentials below or click **Auto-fill** / **Continue with Demo Account** inside the dialog:

| Role | Email | Password |
| --- | --- | --- |
| **Client Demo** | `demo.client@briefready.app` | `BriefReady2026` |
| **Freelancer Demo** | `demo.freelancer@briefready.app` | `BriefReady2026` |

---

## 2-Minute Judge Walkthrough

1. **Explore the Landing Page & Live Audit Flow**  
   Open `http://localhost:3000` and switch between the **Website**, **Mobile App**, and **Casual Chat** presets in the Live Audit section to see instant gap detection and readiness scoring in action.
2. **Test the Client Guided Flow (`Write a Request`)**  
   - Try typing random gibberish (e.g., `asdfghjkl qwert`) to verify instant meaningless-input validation.  
   - Then paste a real messy request (or upload a `.txt` / `.docx` / `.pdf` file) and click analyze.  
   - Tap the suggested clarification chips to resolve missing scope items and watch the readiness score and Scope Risk Radar update live.
3. **Export & Send**  
   - Download the **Branded PDF Scope Sign-Off** or copy Markdown/WhatsApp formats.  
   - Send/publish the brief to see it appended to **Client Request History** along with a post-send confirmation modal.
4. **Try Live Cross-Device Sync & Freelancer Mode**  
   - Copy the generated `BR-XXXXXX` share code and open it in the **Freelancer Workspace** (in another tab or device) to inspect contradictions, add follow-up questions, and track project stages.
5. **Switch Languages**  
   - Use the language switcher in the header to toggle between **English, Hinglish, Hindi, German, and Russian**.

---

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4, Motion (`motion/react`), Lucide Icons
- **Document Parsing & PDF Export:** `pdfjs-dist`, `mammoth` (DOCX), `jsPDF`
- **Backend & Persistence:** Express (`server.ts` + local JSON store `serverStore.ts`), Firebase Firestore & Auth (`firebase-applet-config.json`, `firestore.rules`)

---

## Project Structure

```text
├── index.html                  # App entry HTML & font configuration
├── package.json                # Dependencies & npm scripts
├── server.ts                   # Express API server & Vite dev middleware (port 3000)
├── serverStore.ts              # Local server-side session & brief store
├── firestore.rules             # Firebase Firestore security rules
├── firebase-applet-config.json # Public Firebase client configuration
├── vite.config.ts              # Vite + Tailwind v4 configuration
└── src/
    ├── App.tsx                 # Main application shell & view routing
    ├── index.css               # Global theme tokens & glass/editorial styles
    ├── types/
    │   └── brief.ts            # Shared TypeScript interfaces
    ├── components/             # UI views (Landing, Client Flow, Freelancer Workspace,
    │                           # Risk Radar, Contradiction Panel, Request History, etc.)
    └── lib/
        ├── ruleDetector.ts     # Deterministic requirement & gap detection engine
        ├── briefBuilder.ts     # Structured brief assembler
        ├── contradictionCheck.ts # Scope conflict & timeline/budget contradiction detector
        ├── inputValidation.ts  # Gibberish & low-signal text validator
        ├── quoteVerify.ts      # Source quote verification engine
        ├── piiMask.ts          # Automatic PII redaction utilities
        ├── documentParser.ts   # Client-side .txt / .docx / .pdf parser
        ├── pdfBriefExport.ts   # Branded PDF Scope Sign-Off generator
        ├── cloudBriefSync.ts   # Firestore real-time BR-XXXXXX share sync
        ├── clientHistory.ts    # Persistent client request history store
        ├── translations.ts     # 5-language dictionary (EN, Hinglish, HI, DE, RU)
        └── i18n.tsx            # Localization provider & hook
```

---

## Privacy & Verification Notes

- **Zero External AI Calls:** Client messages are analyzed locally using deterministic rules—no text is sent to third-party LLM APIs.
- **Local Storage + Optional Live Sync:** Drafts and request history are stored locally in the browser; publishing a live share code syncs the brief via Firebase Firestore for cross-device collaboration.
- **Deployment Ready:** Deploying directly to Vercel (static Vite build) works out of the box using `npm run build` with output directory `dist`. For full Express API routes locally or on a Node host, run `npm start`.
