import type {
  Brief,
  Confirmed,
  Deliverable,
  Missing,
  Question,
  TextSpan,
  Unclear,
} from "../types/brief";

export const MAX_RANKED_QUESTIONS = 7;

type CoveredTopic =
  | "deadline"
  | "budget"
  | "platform"
  | "pages"
  | "content"
  | "audience"
  | "done";

interface VagueRule {
  id: string;
  /** Phrase patterns matched whole-word, case-insensitive, ignoring extra spaces/punctuation */
  phrases?: string[];
  /** Optional custom regex for dynamic phrases such as "like X" or "X jaisa" */
  regex?: RegExp;
  /** Optional filter to reject false positives (e.g. "would like a website") */
  filter?: (text: string, match: RegExpExecArray) => boolean;
  reason: string;
  risk: string;
  questionTemplate: (matchedText: string) => string;
  optionChips: string[];
  importance: number;
  coversTopic?: CoveredTopic;
}

interface CandidateVagueMatch {
  rule: VagueRule;
  start: number;
  end: number;
  matchedText: string;
}

interface CandidateClearMatch {
  id: string;
  category: NonNullable<Confirmed["category"]>;
  requirementLabel: (matchedText: string) => string;
  start: number;
  end: number;
  matchedText: string;
  coversTopic?: CoveredTopic;
  priority: number;
}

const WB_START = "(?<![a-zA-Z0-9_])";
const WB_END = "(?![a-zA-Z0-9_])";

/**
 * Builds a case-insensitive whole-word regex for a phrase that ignores
 * extra spaces and light punctuation (hyphens, commas, slashes) between words.
 */
function buildPhraseRegex(phrase: string): RegExp {
  const tokens = phrase
    .trim()
    .split(/[\s\-]+/)
    .filter(Boolean)
    .map((tok) => tok.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));

  const joined = tokens.join("[\\s,\\-–—]+");
  const trailingOptionalDot = phrase.toLowerCase() === "etc" ? "\\.?" : "";
  return new RegExp(`${WB_START}${joined}${trailingOptionalDot}${WB_END}`, "gi");
}

const LIKE_PRECEDING_STOP_RE =
  /(?:would|should|could|will|i['’]?d|we['’]?d|you['’]?d|they['’]?d|he['’]?d|she['’]?d|don['’]?t|do|did|really|also|just|might|may)\s+$/i;

const LIKE_FOLLOWING_STOP_WORDS = new Set([
  "to",
  "a",
  "an",
  "the",
  "it",
  "me",
  "us",
  "you",
  "them",
  "him",
  "her",
  "my",
  "our",
  "your",
  "some",
  "any",
  "more",
  "for",
  "if",
  "when",
  "how",
  "what",
]);

/**
 * Comprehensive English + Hinglish vague word & phrase catalog.
 * Each rule provides a reason, a risk, a client-friendly question template,
 * 3–4 tap options, and an importance score (deadline > budget > platform > scope > style).
 */
const VAGUE_RULES: VagueRule[] = [
  // --- TIMELINE / URGENCY (Importance 100) ---
  {
    id: "next-week-tak",
    phrases: ["next week tak", "this week tak", "next month tak", "kal tak", "parso tak"],
    reason: "Hinglish timeframe without a fixed delivery date or milestone cutoff.",
    risk: "Mismatch on exact handover day and rushed QA sign-off.",
    questionTemplate: (m) =>
      `You mentioned '${m}' — what exact calendar date and time do you need final delivery?`,
    optionChips: [
      "Strict fixed date (within 7 days)",
      "Within 2 weeks with mid-point check",
      "3–4 weeks phased launch",
      "Flexible timeline, quality first",
    ],
    importance: 100,
    coversTopic: "deadline",
  },
  {
    id: "as-soon-as-possible",
    phrases: ["as soon as possible", "asap"],
    reason: "Signals urgency without giving an actual calendar deadline.",
    risk: "Unrealistic rush expectations or missed launch windows.",
    questionTemplate: (m) =>
      `You said '${m}' — what exact target launch date do you need this live by?`,
    optionChips: [
      "Within 1 week (rush delivery)",
      "Within 2 weeks",
      "3–4 weeks from kickoff",
      "Flexible — no hard launch date",
    ],
    importance: 100,
    coversTopic: "deadline",
  },
  {
    id: "urgent",
    phrases: ["urgent", "urgently"],
    reason: "Indicates high priority without specifying a target handover date.",
    risk: "Disagreement over rush fees, review speed, and final delivery day.",
    questionTemplate: (m) =>
      `You marked this '${m}' — what exact delivery date or turnaround window do you need?`,
    optionChips: [
      "Within 3–5 days (priority)",
      "Within 1–2 weeks",
      "Within 1 month",
      "Need kickoff now, flexible launch",
    ],
    importance: 100,
    coversTopic: "deadline",
  },
  {
    id: "immediately",
    phrases: ["immediately"],
    reason: "Unclear whether this refers to immediate kickoff or immediate finished delivery.",
    risk: "Confusion between starting work right away and finishing on a fixed date.",
    questionTemplate: (m) =>
      `You said '${m}' — do you want to start right away, and what final delivery date do you need?`,
    optionChips: [
      "Start this week, deliver in 1 week",
      "Start this week, deliver in 2–3 weeks",
      "Start this week, 1 month timeline",
      "Flexible delivery once started",
    ],
    importance: 100,
    coversTopic: "deadline",
  },
  {
    id: "jaldi",
    phrases: ["bahut jaldi", "jaldi se", "jaldi"],
    reason: "Hinglish urgency word with no fixed target date or milestone schedule.",
    risk: "Expectation mismatch on delivery speed and revision turnaround.",
    questionTemplate: (m) =>
      `You said '${m}' — what exact delivery date or number of days are you aiming for?`,
    optionChips: [
      "Within 1 week",
      "Within 2 weeks",
      "3–4 weeks with weekly check-ins",
      "Flexible, quality matters most",
    ],
    importance: 100,
    coversTopic: "deadline",
  },
  {
    id: "fatafat",
    phrases: ["fatafat"],
    reason: "Hinglish slang for quick turnaround without specifying an actual deadline.",
    risk: "Rushed scope cuts or unexpected delays during review.",
    questionTemplate: (m) =>
      `You said '${m}' — what exact launch date or turnaround time do you need?`,
    optionChips: [
      "Within 5–7 days",
      "Within 2 weeks",
      "Within 1 month",
      "Flexible timeline",
    ],
    importance: 100,
    coversTopic: "deadline",
  },
  {
    id: "turant",
    phrases: ["turant"],
    reason: "Hinglish word for immediate action without a concrete delivery date.",
    risk: "Unclear whether you need kickoff today or a finished launch this week.",
    questionTemplate: (m) =>
      `You said '${m}' — do you need kickoff today, and what exact date should it be finished by?`,
    optionChips: [
      "Start today, finish in 1 week",
      "Start today, finish in 2 weeks",
      "Start this week, finish in 1 month",
      "Kickoff soon, flexible delivery",
    ],
    importance: 100,
    coversTopic: "deadline",
  },
  {
    id: "abhi",
    phrases: ["abhi ke abhi", "abhi"],
    reason: "Hinglish phrase for 'right now' without defining a realistic delivery date.",
    risk: "Misaligned expectations on kickoff versus final completion.",
    questionTemplate: (m) =>
      `You said '${m}' — what exact start date and final delivery date are you expecting?`,
    optionChips: [
      "Start immediately, deliver in 7 days",
      "Start immediately, deliver in 2 weeks",
      "Start this week, 3–4 week timeline",
      "Flexible delivery date",
    ],
    importance: 100,
    coversTopic: "deadline",
  },
  {
    id: "quickly",
    phrases: ["quickly", "quick"],
    reason: "Relative speed word with no concrete delivery date or duration.",
    risk: "Client and freelancer assume completely different timelines.",
    questionTemplate: (m) =>
      `You mentioned '${m}' — what exact delivery date or timeline are you aiming for?`,
    optionChips: [
      "Within 1 week",
      "Within 2 weeks",
      "3–4 weeks phased delivery",
      "Flexible timeline",
    ],
    importance: 99,
    coversTopic: "deadline",
  },
  {
    id: "soon",
    phrases: ["soon", "next week"],
    reason: "Vague timeframe without a specific date or milestone schedule.",
    risk: "Delivery expectations drift without an agreed target date.",
    questionTemplate: (m) =>
      `You mentioned '${m}' — what exact calendar date would you like this completed by?`,
    optionChips: [
      "Within 1 week",
      "Within 2 weeks",
      "Within 1 month",
      "No fixed date yet",
    ],
    importance: 99,
    coversTopic: "deadline",
  },
  {
    id: "fast",
    phrases: ["fast"],
    reason: "Ambiguous whether 'fast' means quick delivery timeline or high technical speed.",
    risk: "Priority conflict between rushing launch and optimizing performance.",
    questionTemplate: (m) =>
      `When you say '${m}', do you mean a fast delivery timeline, fast page load speed, or both?`,
    optionChips: [
      "Fast delivery (within 1–2 weeks)",
      "Fast performance & load speed",
      "Both fast timeline & performance",
      "Standard timeline, reliable speed",
    ],
    importance: 98,
    coversTopic: "deadline",
  },

  // --- BUDGET / COST (Importance 95) ---
  {
    id: "budget-discuss-kar-lenge",
    phrases: ["budget discuss kar lenge", "discuss kar lenge"],
    reason: "Defers budget and payment terms instead of setting a working range.",
    risk: "High chance of quote shock or wasted design effort out of budget.",
    questionTemplate: (m) =>
      `You wrote '${m}' — what rough budget range should we keep in mind before starting?`,
    optionChips: [
      "Under Rs 15,000 / $200",
      "Rs 15,000 – 50,000 / $200 – $600",
      "Rs 50,000 – 1,50,000 / $600 – $2,000",
      "Rs 1,50,000+ / $2,000+",
    ],
    importance: 95,
    coversTopic: "budget",
  },
  {
    id: "flexible-budget",
    phrases: [
      "budget can be flexible",
      "budget is flexible",
      "flexible budget",
      "budget flexible",
    ],
    reason: "Leaves the spending ceiling open, making scope sizing guesswork.",
    risk: "Proposals may be far above or below what you actually want to invest.",
    questionTemplate: (m) =>
      `You mentioned '${m}' — what rough budget range and payment split feels comfortable?`,
    optionChips: [
      "Rs 10,000 – 25,000 / $150 – $350",
      "Rs 25,000 – 75,000 / $350 – $1,000",
      "Rs 75,000 – 2,00,000 / $1,000 – $2,500",
      "Open to phased milestone pricing",
    ],
    importance: 95,
    coversTopic: "budget",
  },
  {
    id: "low-budget",
    phrases: ["budget is low", "low budget", "tight budget", "small budget"],
    reason: "Signals cost sensitivity without naming a concrete maximum budget.",
    risk: "Scope may exceed what fits the real budget, causing rework.",
    questionTemplate: (m) =>
      `You mentioned '${m}' — what exact maximum budget should we design version 1 around?`,
    optionChips: [
      "Under Rs 10,000 / $150",
      "Rs 10,000 – 25,000 / $150 – $350",
      "Rs 25,000 – 50,000 / $350 – $650",
      "Keep MVP minimal to fit budget",
    ],
    importance: 95,
    coversTopic: "budget",
  },
  {
    id: "cheap-affordable-sasta",
    phrases: ["saste mein", "saste me", "sasta", "affordable", "cheap"],
    reason: "Subjective price expectation with no concrete currency amount.",
    risk: "Misalignment between requested features and expected fee.",
    questionTemplate: (m) =>
      `You said '${m}' — what exact budget range are you targeting so we can size scope to fit?`,
    optionChips: [
      "Under Rs 10,000 / $150",
      "Rs 10,000 – 30,000 / $150 – $400",
      "Rs 30,000 – 75,000 / $400 – $1,000",
      "Start with a small MVP first",
    ],
    importance: 95,
    coversTopic: "budget",
  },

  // --- REFERENCES / COMPARISONS / OPEN-ENDED SCOPE (Importance 84–80) ---
  {
    id: "something-like",
    regex: new RegExp(
      `${WB_START}something[\\s,\\-–—]+like(?:[\\s]+(?:a|an|the)?[\\s]*[a-zA-Z0-9][a-zA-Z0-9\\-']{1,24})?${WB_END}`,
      "gi"
    ),
    reason: "Points to an example without listing which features are actually needed.",
    risk: "Massive scope inflation if full competitor functionality is assumed.",
    questionTemplate: (m) =>
      `You wrote '${m}' — which 2–3 core features from that example do you actually need in version 1?`,
    optionChips: [
      "Just the core browsing & listing flow",
      "Catalog + checkout / orders",
      "Visual style only, simpler features",
      "Full multi-role platform",
    ],
    importance: 84,
  },
  {
    id: "similar-to",
    regex: new RegExp(
      `${WB_START}similar[\\s,\\-–—]+to(?:[\\s]+(?:a|an|the)?[\\s]*[a-zA-Z0-9][a-zA-Z0-9\\-']{1,24})?${WB_END}`,
      "gi"
    ),
    reason: "Compares to another product without specifying exact required features.",
    risk: "Freelancer cannot estimate effort without knowing what to copy vs skip.",
    questionTemplate: (m) =>
      `You said '${m}' — which exact features from that reference do you want in version 1?`,
    optionChips: [
      "Core customer workflow only",
      "Look & feel only, basic features",
      "Include payments & notifications",
      "Multi-role (customer + admin)",
    ],
    importance: 84,
  },
  {
    id: "x-jaisa",
    regex: new RegExp(
      `${WB_START}([a-zA-Z0-9][a-zA-Z0-9\\-']{1,24})[\\s,\\-–—]+(jaisa|jaise)${WB_END}`,
      "gi"
    ),
    reason: "Hinglish reference comparison without specifying which features are in scope.",
    risk: "Building a full clone takes months; version 1 features must be listed explicitly.",
    questionTemplate: (m) =>
      `You mentioned '${m}' — which 2–3 core features from that reference do you need in version 1?`,
    optionChips: [
      "Browse & order MVP only",
      "Orders + online payments",
      "Customer app + admin panel",
      "Full multi-vendor marketplace",
    ],
    importance: 84,
  },
  {
    id: "like-x",
    regex: new RegExp(
      `${WB_START}like[\\s]+([a-zA-Z0-9][a-zA-Z0-9\\-']{1,24})${WB_END}`,
      "gi"
    ),
    filter: (text, match) => {
      const idx = match.index ?? 0;
      const before = text.slice(Math.max(0, idx - 24), idx);
      if (LIKE_PRECEDING_STOP_RE.test(before)) return false;
      const targetWord = (match[1] ?? "").toLowerCase();
      if (LIKE_FOLLOWING_STOP_WORDS.has(targetWord)) return false;
      return true;
    },
    reason: "References another product without defining which features belong in version 1.",
    risk: "Huge effort and cost mismatch between a lightweight MVP and a full clone.",
    questionTemplate: (m) =>
      `You mentioned '${m}' — which 2–3 core features from that product do you need in version 1?`,
    optionChips: [
      "Simple MVP with 1 main flow",
      "Core flow + login & payments",
      "Visual inspiration only",
      "Full multi-role platform",
    ],
    importance: 84,
  },
  {
    id: "jaisa-standalone",
    phrases: ["jaisa", "jaise"],
    reason: "Hinglish comparison word without concrete feature specifications.",
    risk: "Unclear expectations on what to replicate versus simplify.",
    questionTemplate: (m) =>
      `You wrote '${m}' — which specific example or features are you referring to?`,
    optionChips: [
      "Visual style reference only",
      "Core MVP workflow only",
      "I will share 2 reference links",
      "Keep version 1 simple & focused",
    ],
    importance: 82,
  },
  {
    id: "baad-mein-dekhenge",
    phrases: [
      "baad mein dekhenge",
      "baad me dekhenge",
      "bad mein dekhenge",
      "bad me dekhenge",
    ],
    reason: "Defers decisions until later, leaving scope boundaries open.",
    risk: "Deferred items often turn into unpaid mid-project change requests.",
    questionTemplate: (m) =>
      `You wrote '${m}' — should we leave this out of version 1 and quote it separately later?`,
    optionChips: [
      "Exclude from v1, plan for v2",
      "Lock a simple default for v1",
      "Decide before kickoff call",
      "Add as optional paid add-on",
    ],
    importance: 82,
  },
  {
    id: "etc-and-so-on",
    phrases: ["and so on", "etc"],
    reason: "Open-ended list implies extra unstated features or pages.",
    risk: "Unbounded scope creep when unmentioned items are expected for free.",
    questionTemplate: (m) =>
      `You wrote '${m}' — what exact extra features or pages do you expect included in version 1?`,
    optionChips: [
      "Only what is already listed",
      "Add 1–2 small extra sections",
      "I will list exact items now",
      "Leave extras for phase 2",
    ],
    importance: 81,
  },
  {
    id: "whatever-as-needed",
    phrases: ["as needed", "whatever"],
    reason: "Leaves deliverables open-ended instead of setting clear boundaries.",
    risk: "Unlimited extra tasks or revisions without an agreed cutoff.",
    questionTemplate: (m) =>
      `You wrote '${m}' — should we lock a clear default scope for version 1 and treat extras separately?`,
    optionChips: [
      "Yes, lock a clear v1 scope",
      "Include up to 2 revision rounds",
      "Let freelancer propose standard scope",
      "Handle extras via change request",
    ],
    importance: 80,
  },
  {
    id: "vague-quantities",
    phrases: ["a few", "kuch bhi", "kuch", "thoda sa", "thoda", "some", "many"],
    reason: "Unspecified quantity makes workload and pricing impossible to estimate accurately.",
    risk: "Disagreement over whether that means 2 items or 20 items.",
    questionTemplate: (m) =>
      `You wrote '${m}' — roughly how many or which exact items should be included in version 1?`,
    optionChips: [
      "1–3 specific items",
      "4–6 specific items",
      "7–10 items",
      "I will share the exact list",
    ],
    importance: 78,
  },

  // --- TECHNICAL QUALITY / IMPROVEMENT WORDS (Importance 76) ---
  {
    id: "scalable",
    phrases: ["scalable"],
    reason: "Doesn't specify expected traffic, user count, or growth stage.",
    risk: "Over-engineering enterprise infrastructure or under-building for peak traffic.",
    questionTemplate: (m) =>
      `How many active users or orders should '${m}' support at launch?`,
    optionChips: [
      "Under 1,000 users (standard launch)",
      "1,000 – 10,000 users",
      "10,000+ users (high traffic)",
      "Clean architecture ready to grow",
    ],
    importance: 76,
  },
  {
    id: "secure",
    phrases: ["secure"],
    reason: "Doesn't define whether standard login/HTTPS or strict compliance is needed.",
    risk: "Missing required security controls or unexpected compliance overhead.",
    questionTemplate: (m) =>
      `What does '${m}' require for your project?`,
    optionChips: [
      "Standard HTTPS & password login",
      "Role-based access (user + admin)",
      "Secure online payments (Stripe/Razorpay)",
      "Industry compliance / audit standards",
    ],
    importance: 76,
  },
  {
    id: "robust",
    phrases: ["robust"],
    reason: "Broad reliability claim without concrete uptime, testing, or fallback targets.",
    risk: "Unclear engineering depth and QA acceptance criteria.",
    questionTemplate: (m) =>
      `What matters most for making it '${m}'?`,
    optionChips: [
      "Thorough cross-device QA testing",
      "Automated backups & error handling",
      "High traffic stability",
      "Clean, maintainable code handoff",
    ],
    importance: 75,
  },
  {
    id: "improve-better-optimize",
    phrases: ["optimize", "optimise", "improve", "better"],
    reason: "Doesn't state the current baseline or measurable success target.",
    risk: "No clear way to prove the improvement is complete at sign-off.",
    questionTemplate: (m) =>
      `What specifically should we '${m}' first — speed, visual polish, SEO, or user conversion?`,
    optionChips: [
      "Visual design & layout polish",
      "Page speed & mobile usability",
      "SEO & search visibility",
      "Signup / checkout conversion flow",
    ],
    importance: 75,
  },

  // --- VISUAL STYLE / UX ADJECTIVES (Importance 68–65) ---
  {
    id: "modern",
    phrases: ["modern"],
    reason: "Visual style is subjective without concrete design references.",
    risk: "Multiple redesign cycles if aesthetic expectations do not match.",
    questionTemplate: (m) =>
      `What does '${m}' mean to you? Clean and minimal, bold and colourful, or like a site you share?`,
    optionChips: [
      "Clean and minimal",
      "Bold and colourful",
      "Editorial & warm typography",
      "Like a reference site I'll share",
    ],
    importance: 68,
  },
  {
    id: "simple-sa",
    phrases: ["simple sa"],
    reason: "Hinglish phrase that can mean minimal visuals or minimal functionality.",
    risk: "Confusion between a lightweight design and a reduced feature set.",
    questionTemplate: (m) =>
      `What does '${m}' mean to you? Clean minimal look, fewer screens, or basic v1 features only?`,
    optionChips: [
      "Clean, minimal visual design",
      "Fewer screens & simple flow",
      "Basic v1 features only",
      "Easy for anyone to use",
    ],
    importance: 68,
  },
  {
    id: "simple",
    phrases: ["simple"],
    reason: "Can mean minimalist visual design, fewer pages, or basic functionality.",
    risk: "Design looks too plain or features get cut unexpectedly.",
    questionTemplate: (m) =>
      `What does '${m}' mean to you? Clean minimal look, fewer screens, or core features only?`,
    optionChips: [
      "Clean and minimal visual style",
      "Minimal text & easy navigation",
      "Core features only for version 1",
      "Like a reference example I'll share",
    ],
    importance: 68,
  },
  {
    id: "clean-minimal",
    phrases: ["minimalist", "minimal", "clean"],
    reason: "Subjective visual preference without layout or typography references.",
    risk: "Back-and-forth layout revisions over spacing and visual density.",
    questionTemplate: (m) =>
      `What does '${m}' look like to you? Generous whitespace, simple monochrome palette, or like a reference?`,
    optionChips: [
      "Whitespace & crisp typography",
      "Calm neutral palette",
      "Fewer elements per screen",
      "Reference link to follow",
    ],
    importance: 67,
  },
  {
    id: "premium-professional",
    phrases: ["professional", "premium"],
    reason: "Quality bar is subjective without reference sites or polish expectations.",
    risk: "Unbounded visual polish and animation revisions after build.",
    questionTemplate: (m) =>
      `What makes the result feel '${m}' to you? Luxury editorial style, subtle motion, or corporate polish?`,
    optionChips: [
      "Clean corporate & trustworthy",
      "Editorial high-craft typography",
      "Subtle animations & custom graphics",
      "Match a reference brand I'll share",
    ],
    importance: 67,
  },
  {
    id: "nice-good-beautiful-attractive",
    phrases: ["attractive", "beautiful", "stylish", "nice", "good"],
    reason: "Subjective aesthetic word that means different things to every client.",
    risk: "Design direction guesswork leading to avoidable revision rounds.",
    questionTemplate: (m) =>
      `What style feels '${m}' to you? Clean and minimal, bold and colourful, or like an example you share?`,
    optionChips: [
      "Clean and minimal",
      "Bold and colourful",
      "Warm, friendly & approachable",
      "I'll share 1–2 examples I like",
    ],
    importance: 66,
  },
  {
    id: "creative-unique-catchy-trending",
    phrases: ["trending", "creative", "unique", "catchy"],
    reason: "Calls for standout branding or copy without defining boundaries.",
    risk: "Subjective brand exploration cycles outside core build scope.",
    questionTemplate: (m) =>
      `What should feel '${m}' — custom visuals, bold headlines, or an interactive layout?`,
    optionChips: [
      "Standout hero visuals & colour",
      "Sharp, memorable headline copy",
      "Custom interactive sections",
      "Clean layout with one bold accent",
    ],
    importance: 66,
  },
  {
    id: "achha-badhiya",
    phrases: ["achha sa", "badhiya", "badiya", "achha", "accha", "acha"],
    reason: "Hinglish quality word without specific design or outcome criteria.",
    risk: "Different definitions of 'good' lead to extra redesign rounds.",
    questionTemplate: (m) =>
      `What makes the final result '${m}' for you? Clean minimal look, bold visuals, or a specific example?`,
    optionChips: [
      "Clean & professional look",
      "Bold & eye-catching colours",
      "Smooth mobile-friendly experience",
      "Like a reference site I'll share",
    ],
    importance: 66,
  },
  {
    id: "ux-adjectives",
    phrases: ["user-friendly", "user friendly", "easy to use", "intuitive", "seamless", "engaging", "easy"],
    reason: "Usability goal without naming which user flow needs special focus.",
    risk: "Unclear UX priorities across mobile, onboarding, or checkout.",
    questionTemplate: (m) =>
      `Which user journey needs to feel '${m}' most — first-time signup, browsing, or checkout?`,
    optionChips: [
      "Mobile-first simple navigation",
      "Fast 1-minute signup / onboarding",
      "Smooth checkout / booking flow",
      "Easy for non-technical admins to edit",
    ],
    importance: 65,
  },
];

interface ClearPatternSpec {
  id: string;
  category: NonNullable<Confirmed["category"]>;
  regex: RegExp;
  label: (matchedText: string) => string;
  coversTopic?: CoveredTopic;
  priority: number;
}

const MONTH_PATTERN =
  "(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)";

const CLEAR_PATTERNS: ClearPatternSpec[] = [
  // 1. Concrete budgets with numbers + currency
  {
    id: "clear-budget",
    category: "budget",
    regex: new RegExp(
      `${WB_START}(?:(?:rs\\.?|inr|₹|\\$|usd|eur|€|gbp|£)\\s*\\d+(?:,\\d+)*(?:\\.\\d+)?(?:\\s*(?:k|m|lakh|lakhs|lac|lacs|thousand|cr|crore))?(?:\\s*(?:-|to|–|—)\\s*(?:rs\\.?|inr|₹|\\$|usd|eur|€|gbp|£)?\\s*\\d+(?:,\\d+)*(?:\\.\\d+)?(?:\\s*(?:k|m|lakh|lakhs|lac|lacs|thousand))?)?|\\d+(?:,\\d+)*(?:\\.\\d+)?\\s*(?:k|lakh|lakhs|lac|lacs)?\\s*(?:rs\\.?|inr|rupees?|₹|usd|dollars?|eur|euros?|gbp|pounds?))${WB_END}`,
      "gi"
    ),
    label: (m) => `Budget stated (${m})`,
    coversTopic: "budget",
    priority: 100,
  },

  // 2. Concrete dates & numeric timeframes
  {
    id: "clear-date",
    category: "deadline",
    regex: new RegExp(
      `${WB_START}(?:\\d{1,2}(?:st|nd|rd|th)?\\s+${MONTH_PATTERN}(?:\\s*,?\\s*\\d{2,4})?|${MONTH_PATTERN}\\s+\\d{1,2}(?:st|nd|rd|th)?(?:\\s*,?\\s*\\d{2,4})?|\\d{1,2}[\\/\\-]\\d{1,2}(?:[\\/\\-]\\d{2,4})?|\\d{4}-\\d{2}-\\d{2}|\\d+(?:\\s*(?:-|to|–)\\s*\\d+)?\\s+(?:days?|weeks?|months?))${WB_END}`,
      "gi"
    ),
    label: (m) => `Target date / timeframe (${m})`,
    coversTopic: "deadline",
    priority: 95,
  },

  // 3. Concrete page / screen / count numbers
  {
    id: "clear-count",
    category: "count",
    regex: new RegExp(
      `${WB_START}\\d+(?:\\s*(?:-|to|–)\\s*\\d+)?\\s+(?:pages?|screens?|views?|sections?|revisions?|users?|roles?|products?|items?)${WB_END}`,
      "gi"
    ),
    label: (m) => `Specific count (${m})`,
    coversTopic: "pages",
    priority: 90,
  },

  // 4. Platform & deliverable type words (longest first)
  {
    id: "clear-platform",
    category: "platform",
    regex: new RegExp(
      `${WB_START}(?:landing[\\s\\-]+page|web[\\s\\-]+application|web[\\s\\-]+app|mobile[\\s\\-]+app|desktop[\\s\\-]+app|online[\\s\\-]+store|e[\\-\\s]?commerce|chrome[\\s\\-]+extension|web[\\s\\-]+portal|website|webapp|android|ios|logo|app|shopify|wordpress|saas)${WB_END}`,
      "gi"
    ),
    label: (m) => `Platform / deliverable (${m})`,
    coversTopic: "platform",
    priority: 85,
  },

  // 5. Named features (longest first)
  {
    id: "clear-feature",
    category: "feature",
    regex: new RegExp(
      `${WB_START}(?:payment[\\s\\-]+gateway|shopping[\\s\\-]+cart|push[\\s\\-]+notifications?|live[\\s\\-]+tracking|live[\\s\\-]+chat|whatsapp[\\s\\-]+integration|api[\\s\\-]+integration|admin[\\s\\-]+dashboard|admin[\\s\\-]+panel|video[\\s\\-]+call|file[\\s\\-]+upload|pdf[\\s\\-]+export|dark[\\s\\-]+mode|sign[\\s\\-]+up|authentication|notifications?|messaging|invoicing|inventory|multilingual|analytics|payments?|checkout|booking|calendar|tracking|razorpay|wishlist|reviews?|ratings?|coupons?|reports?|invoices?|filters?|signup|stripe|search|login|oauth|email|chat|cart|auth|maps?|blog|upi|gps|otp|sms|cms)${WB_END}`,
      "gi"
    ),
    label: (m) => `Named feature (${m})`,
    priority: 80,
  },
];

interface MissingTopicSpec {
  id: string;
  topic: CoveredTopic;
  category: string;
  prompt: string;
  optionChips: string[];
  importance: number;
  mentionRegex: RegExp;
}

const MISSING_TOPICS: MissingTopicSpec[] = [
  {
    id: "miss-deadline",
    topic: "deadline",
    category: "Exact Deadline",
    prompt: "What exact date or target timeline do you need this delivered by?",
    optionChips: [
      "Within 1 week",
      "Within 2 weeks",
      "3–4 weeks from kickoff",
      "Flexible — no fixed deadline",
    ],
    importance: 100,
    mentionRegex: new RegExp(
      `${WB_START}(?:deadline|launch\\s+date|due\\s+date|by\\s+(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday|tomorrow|tonight)|\\d+\\s*(?:days?|weeks?|months?)|${MONTH_PATTERN})${WB_END}`,
      "i"
    ),
  },
  {
    id: "miss-budget",
    topic: "budget",
    category: "Budget & Payment Terms",
    prompt: "What budget range and payment split works best for you?",
    optionChips: [
      "Rs 10,000 – 25,000 / $150 – $350",
      "Rs 25,000 – 75,000 / $350 – $1,000",
      "Rs 75,000+ / $1,000+",
      "50% upfront, 50% on delivery",
    ],
    importance: 95,
    mentionRegex: new RegExp(
      `${WB_START}(?:budget|pricing|price\\s+range|payment\\s+terms|rs\\.?\\s*\\d|inr\\s*\\d|₹\\s*\\d|\\$\\s*\\d|\\d+\\s*(?:rupees?|dollars?|lakhs?))${WB_END}`,
      "i"
    ),
  },
  {
    id: "miss-platform",
    topic: "platform",
    category: "Platform / Device",
    prompt: "Which platform or device should this be built for?",
    optionChips: [
      "Responsive Website (desktop & mobile)",
      "Mobile App (Android & iOS)",
      "Android App only",
      "Web App + Admin Dashboard",
    ],
    importance: 90,
    mentionRegex: new RegExp(
      `${WB_START}(?:website|web\\s*app|mobile\\s*app|app|android|ios|landing\\s+page|logo|e[\\-\\s]?commerce|shopify|wordpress|desktop|browser|saas)${WB_END}`,
      "i"
    ),
  },
  {
    id: "miss-pages",
    topic: "pages",
    category: "Pages / Screens",
    prompt: "How many pages, screens, or design variations are needed in version 1?",
    optionChips: [
      "1 single landing page / asset",
      "3–5 core pages or screens",
      "6–10 pages + admin view",
      "Not sure — recommend a simple set",
    ],
    importance: 74,
    mentionRegex: new RegExp(
      `${WB_START}(?:\\d+\\s*(?:pages?|screens?|views?|sections?)|single[\\s\\-]+page|one[\\s\\-]+page|landing\\s+page|home\\s*page|multi[\\s\\-]+page)${WB_END}`,
      "i"
    ),
  },
  {
    id: "miss-audience",
    topic: "audience",
    category: "Who Will Use It",
    prompt: "Who will use this (e.g. customers, admins, students, or your internal team)?",
    optionChips: [
      "Public customers / buyers",
      "Customers + 1 admin owner",
      "Internal team / staff only",
      "Multiple roles (buyers, sellers, admin)",
    ],
    importance: 60,
    mentionRegex: new RegExp(
      `${WB_START}(?:customers?|buyers?|shoppers?|students?|doctors?|patients?|teachers?|parents?|employees?|staff|internal\\s+team|vendors?|sellers?|admins?|b2b|b2c|target\\s+audience|end\\s+users?)${WB_END}`,
      "i"
    ),
  },
  {
    id: "miss-content",
    topic: "content",
    category: "Content & Assets",
    prompt: "Who will provide the text copy, images, and brand assets (colors/fonts)?",
    optionChips: [
      "I will provide all text & images",
      "Freelancer drafts copy & stock photos",
      "We already have a brand kit / Figma",
      "Need help creating content too",
    ],
    importance: 52,
    mentionRegex: new RegExp(
      `${WB_START}(?:copywriting|website\\s+copy|brand\\s+kit|brand\\s+guidelines|wireframes?|mockups?|figma|photos?|images?|assets?|content\\s+ready|have\\s+(?:the\\s+)?content|provide\\s+(?:the\\s+)?content)${WB_END}`,
      "i"
    ),
  },
  {
    id: "miss-done",
    topic: "done",
    category: "How We Know It's Done",
    prompt: "How will we know the project is complete and ready for final sign-off?",
    optionChips: [
      "Staging preview + 2 revision rounds",
      "Checklist QA + live deployment",
      "Final source files delivered",
      "Milestone sign-off at each stage",
    ],
    importance: 44,
    mentionRegex: new RegExp(
      `${WB_START}(?:acceptance\\s+criteria|definition\\s+of\\s+done|sign[\\s\\-]?off|revision\\s+rounds?|revisions?|staging|qa\\s+testing|final\\s+approval|live\\s+deployment)${WB_END}`,
      "i"
    ),
  },
];

function spansOverlap(a: TextSpan, b: TextSpan): boolean {
  return a.start < b.end && b.start < a.end;
}

function findAllRegexMatches(text: string, regex: RegExp): RegExpExecArray[] {
  const results: RegExpExecArray[] = [];
  const flags = regex.flags.includes("g") ? regex.flags : `${regex.flags}g`;
  const clone = new RegExp(regex.source, flags);
  let m: RegExpExecArray | null;
  let guard = 0;
  while ((m = clone.exec(text)) !== null && guard < 500) {
    guard += 1;
    if (m[0].length === 0) {
      clone.lastIndex += 1;
      continue;
    }
    results.push(m);
  }
  return results;
}

function detectVagueMatches(text: string): CandidateVagueMatch[] {
  const candidates: CandidateVagueMatch[] = [];

  for (const rule of VAGUE_RULES) {
    try {
      if (rule.phrases && rule.phrases.length > 0) {
        for (const phrase of rule.phrases) {
          const re = buildPhraseRegex(phrase);
          const matches = findAllRegexMatches(text, re);
          for (const m of matches) {
            if (rule.filter && !rule.filter(text, m)) continue;
            const start = m.index;
            const end = start + m[0].length;
            candidates.push({
              rule,
              start,
              end,
              matchedText: text.slice(start, end),
            });
          }
        }
      }

      if (rule.regex) {
        const matches = findAllRegexMatches(text, rule.regex);
        for (const m of matches) {
          if (rule.filter && !rule.filter(text, m)) continue;
          const start = m.index;
          const end = start + m[0].length;
          candidates.push({
            rule,
            start,
            end,
            matchedText: text.slice(start, end),
          });
        }
      }
    } catch {
      // Never skip other rules if one rule fails
    }
  }

  // Prefer longer phrases over shorter ones ("next week tak" before "next", "simple sa" before "simple")
  candidates.sort(
    (a, b) =>
      b.end - b.start - (a.end - a.start) ||
      b.rule.importance - a.rule.importance ||
      a.start - b.start
  );

  const selected: CandidateVagueMatch[] = [];
  for (const cand of candidates) {
    if (selected.some((existing) => spansOverlap(existing, cand))) {
      continue;
    }
    selected.push(cand);
  }

  return selected.sort((a, b) => a.start - b.start);
}

function detectClearMatches(
  text: string,
  vagueSpans: TextSpan[]
): CandidateClearMatch[] {
  const candidates: CandidateClearMatch[] = [];

  for (const spec of CLEAR_PATTERNS) {
    try {
      const matches = findAllRegexMatches(text, spec.regex);
      for (const m of matches) {
        const start = m.index;
        const end = start + m[0].length;
        // Do not overlap with an already-selected vague phrase
        if (vagueSpans.some((v) => spansOverlap(v, { start, end }))) {
          continue;
        }
        candidates.push({
          id: spec.id,
          category: spec.category,
          requirementLabel: spec.label,
          start,
          end,
          matchedText: text.slice(start, end),
          coversTopic: spec.coversTopic,
          priority: spec.priority,
        });
      }
    } catch {
      // Never skip other clear patterns if one fails
    }
  }

  // Prefer longer clear phrases first (e.g. "landing page" before "page", "payment gateway" before "payment")
  candidates.sort(
    (a, b) =>
      b.end - b.start - (a.end - a.start) ||
      b.priority - a.priority ||
      a.start - b.start
  );

  const selected: CandidateClearMatch[] = [];
  for (const cand of candidates) {
    if (selected.some((existing) => spansOverlap(existing, cand))) {
      continue;
    }
    selected.push(cand);
  }

  return selected.sort((a, b) => a.start - b.start);
}

/**
 * Pure browser-side, deterministic rule-based brief analyzer.
 * Zero AI/network calls: instantly detects vague English & Hinglish words/phrases,
 * clear concrete items (platforms, budgets, dates, counts, named features),
 * and missing project topics, with exact character offsets in the original text.
 */
export function analyzeBriefLocally(rawOriginal: string): Brief {
  const original = rawOriginal.trim();

  // 1. Detect all vague matches (exact character offsets, longest match wins)
  const vagueMatches = detectVagueMatches(original);
  const vagueSpans: TextSpan[] = vagueMatches.map((m) => ({
    start: m.start,
    end: m.end,
  }));

  // 2. Detect all clear matches (green highlights, non-overlapping with vague spans)
  const clearMatches = detectClearMatches(original, vagueSpans);

  // Track which of the 7 missing topics are already mentioned (clearly or vaguely)
  const coveredTopics = new Set<CoveredTopic>();
  for (const vm of vagueMatches) {
    if (vm.rule.coversTopic) coveredTopics.add(vm.rule.coversTopic);
  }
  for (const cm of clearMatches) {
    if (cm.coversTopic) coveredTopics.add(cm.coversTopic);
  }
  // Notice: "landing page" also specifies page count (1 page)
  if (/\blanding[\s\-]+page\b/i.test(original)) {
    coveredTopics.add("pages");
  }

  // Group identical normalized vague phrases so every occurrence highlights in amber
  // at its exact [start, end) offset while avoiding duplicate question cards
  const unclearByKey = new Map<string, Unclear>();
  const unclear: Unclear[] = [];

  for (const vm of vagueMatches) {
    const key = `${vm.rule.id}:${vm.matchedText.toLowerCase().replace(/\s+/g, " ")}`;
    const existing = unclearByKey.get(key);
    if (existing) {
      existing.occurrences = [
        ...(existing.occurrences ?? [{ start: existing.start!, end: existing.end! }]),
        { start: vm.start, end: vm.end },
      ];
      continue;
    }

    const item: Unclear = {
      id: `unc-${unclear.length + 1}-${vm.rule.id}`,
      quote: vm.matchedText,
      reason: vm.rule.reason,
      risk: vm.rule.risk,
      question: vm.rule.questionTemplate(vm.matchedText),
      clarification: "",
      optionChips: [...vm.rule.optionChips],
      start: vm.start,
      end: vm.end,
      occurrences: [{ start: vm.start, end: vm.end }],
      importance: vm.rule.importance,
      verified: true,
    };
    unclearByKey.set(key, item);
    unclear.push(item);
  }

  // Group identical clear phrases while preserving every exact span in occurrences
  const confirmedByKey = new Map<string, Confirmed>();
  const confirmed: Confirmed[] = [];

  for (const cm of clearMatches) {
    const key = `${cm.category}:${cm.matchedText.toLowerCase().replace(/\s+/g, " ")}`;
    const existing = confirmedByKey.get(key);
    if (existing) {
      existing.occurrences = [
        ...(existing.occurrences ?? [{ start: existing.start!, end: existing.end! }]),
        { start: cm.start, end: cm.end },
      ];
      continue;
    }

    const item: Confirmed = {
      id: `conf-${confirmed.length + 1}-${cm.category}`,
      requirement: cm.requirementLabel(cm.matchedText),
      quote: cm.matchedText,
      category: cm.category,
      start: cm.start,
      end: cm.end,
      occurrences: [{ start: cm.start, end: cm.end }],
      verified: true,
    };
    confirmedByKey.set(key, item);
    confirmed.push(item);
  }

  // 3. Detect missing topics (only if the text doesn't already mention them)
  const missing: Missing[] = [];
  for (const spec of MISSING_TOPICS) {
    try {
      if (coveredTopics.has(spec.topic)) continue;
      if (spec.mentionRegex.test(original)) continue;

      missing.push({
        id: spec.id,
        category: spec.category,
        prompt: spec.prompt,
        answer: "",
        resolved: false,
        optionChips: [...spec.optionChips],
        importance: spec.importance,
      });
    } catch {
      // Never skip remaining missing topics
    }
  }

  // 4. Build deliverables from confirmed items + TBC checkpoints
  const deliverables: Deliverable[] = [];
  for (const c of confirmed.slice(0, 6)) {
    deliverables.push({
      id: `del-c-${deliverables.length + 1}`,
      label: c.requirement,
      status: "CONFIRMED",
      done: false,
    });
  }
  for (const m of missing.slice(0, 4)) {
    deliverables.push({
      id: `del-m-${deliverables.length + 1}`,
      label: `${m.category} confirmed`,
      status: "TBC_CHECKPOINT",
      done: false,
    });
  }
  if (deliverables.length === 0) {
    deliverables.push({
      id: "del-1",
      label: "Project scope & delivery sign-off",
      status: "TBC_CHECKPOINT",
      done: false,
    });
  }

  // 5. Build ranked questions list (deadline, budget, platform first; max 7)
  const rankedQuestions: Array<{ id: string; text: string; importance: number }> = [
    ...unclear.map((u) => ({
      id: `q-${u.id}`,
      text: u.question || `What specifically do you mean by '${u.quote}'?`,
      importance: u.importance ?? 65,
    })),
    ...missing.map((m) => ({
      id: `q-${m.id}`,
      text: m.prompt,
      importance: m.importance ?? 50,
    })),
  ]
    .sort((a, b) => b.importance - a.importance)
    .slice(0, MAX_RANKED_QUESTIONS);

  const questions: Question[] = rankedQuestions.map((q) => ({
    id: q.id,
    text: q.text,
  }));

  return {
    original,
    confirmed,
    unclear,
    missing,
    deliverables,
    questions,
    mode: "rules",
  };
}
