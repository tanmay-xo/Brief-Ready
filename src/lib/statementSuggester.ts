export interface StatementSuggestion {
  id: string;
  text: string;
  tag: string;
  benefit: string;
  definedScore: number; // 1 to 5
}

export interface RefinementChip {
  id: string;
  category: "type" | "features" | "pages" | "budget" | "timeline" | "protection";
  label: string;
  addition: string;
}

export interface DefinitionChecklistItem {
  id: "type" | "features" | "scope" | "budget" | "timeline";
  label: string;
  defined: boolean;
}

export interface PredictiveWordChip {
  id: string;
  label: string;
  /** Complete resulting draft text if the user taps this chip */
  applyText: string;
}

export interface SmartComposePrediction {
  /** Exact suffix to render as inline ghost text immediately after the user's cursor (Tab accepts all) */
  inlineGhost: string;
  /** Exact suffix for just the next word / current word completion (ArrowRight accepts word) */
  nextWordGhost: string;
  /** Clickable next-word / next-phrase predictive chips */
  nextWordChips: PredictiveWordChip[];
}

export interface ProgressiveSuggestionResult {
  stageLabel: string;
  stageHint: string;
  definedCount: number;
  totalChecks: number;
  checklist: DefinitionChecklistItem[];
  suggestions: StatementSuggestion[];
  refinementChips: RefinementChip[];
  smartCompose: SmartComposePrediction;
}

type ProjectCategory =
  | "ecommerce"
  | "app"
  | "logo"
  | "landing"
  | "portfolio"
  | "booking"
  | "dashboard"
  | "website"
  | "unknown";

interface ParsedClientIntent {
  raw: string;
  trimmed: string;
  lower: string;
  isHinglish: boolean;
  prefix: string;
  category: ProjectCategory;
  niche: string | null;
  hasType: boolean;
  hasFeatures: boolean;
  hasScopeSize: boolean;
  hasBudget: boolean;
  hasTimeline: boolean;
  hasRevisionProtection: boolean;
}

const VAGUE_STOP_WORDS =
  /\b(modern|simple|clean|nice|good|beautiful|attractive|professional|premium|creative|unique|stylish|fast|quick|quickly|soon|asap|urgent|cheap|affordable|best|awesome|cool|great)\b/gi;

const PARTIAL_TRAILING_EXPANSIONS: Array<{
  pattern: RegExp;
  category: ProjectCategory;
  expansion: string;
}> = [
  { pattern: /\b(ecom|e-com|ecomm|online\s+st|sho)$/i, category: "ecommerce", expansion: "ecommerce website" },
  { pattern: /\b(mob|mobi|mobil|andr|flut)$/i, category: "app", expansion: "mobile app" },
  { pattern: /\b(log|bran|brandi)$/i, category: "logo", expansion: "logo" },
  { pattern: /\b(land|landi|landin)$/i, category: "landing", expansion: "landing page" },
  { pattern: /\b(port|portf|portfo)$/i, category: "portfolio", expansion: "portfolio website" },
  { pattern: /\b(book|booki|appoin|restau|bake|salo)$/i, category: "booking", expansion: "booking website" },
  { pattern: /\b(dash|dashb|admi|portl|softw)$/i, category: "dashboard", expansion: "dashboard web app" },
  { pattern: /\b(web|webs|websi|websit|sit)$/i, category: "website", expansion: "website" },
];

function expandPartialTrailingWord(trimmed: string): { expanded: string; partialCategory: ProjectCategory | null } {
  for (const rule of PARTIAL_TRAILING_EXPANSIONS) {
    if (rule.pattern.test(trimmed)) {
      const expanded = trimmed.replace(rule.pattern, rule.expansion);
      return { expanded, partialCategory: rule.category };
    }
  }
  return { expanded: trimmed, partialCategory: null };
}

function detectCategory(lower: string): ProjectCategory {
  if (
    /\b(ecommerce|e-commerce|online store|shop|store|cart|checkout|products?|sell online|clothing store|jewellery|jewelry|grocery|dukaan)\b/.test(
      lower
    )
  ) {
    return "ecommerce";
  }
  if (
    /\b(mobile app|android|ios|iphone|flutter|react native|app|delivery app|fitness app|chat app)\b/.test(
      lower
    )
  ) {
    return "app";
  }
  if (
    /\b(logo|brand|branding|brand identity|visiting card|business card|packaging|mascot|monogram|poster|flyer|banner)\b/.test(
      lower
    )
  ) {
    return "logo";
  }
  if (
    /\b(landing page|sales page|lead page|waitlist|launch page|single page|one page|funnel)\b/.test(
      lower
    )
  ) {
    return "landing";
  }
  if (
    /\b(portfolio|personal site|resume site|photographer|designer site|showcase|agency site)\b/.test(
      lower
    )
  ) {
    return "portfolio";
  }
  if (
    /\b(booking|appointment|salon|clinic|doctor|hotel|cafe|restaurant|bakery|gym|tutor|coaching|classes|event)\b/.test(
      lower
    )
  ) {
    return "booking";
  }
  if (
    /\b(dashboard|admin panel|crm|erp|saas|portal|inventory|analytics|web app|webapp|software)\b/.test(
      lower
    )
  ) {
    return "dashboard";
  }
  if (/\b(website|web site|site|webpage|web page)\b/.test(lower)) {
    return "website";
  }
  const { partialCategory } = expandPartialTrailingWord(lower);
  if (partialCategory) return partialCategory;
  return "unknown";
}

function extractNiche(trimmed: string): string | null {
  const match = trimmed.match(
    /\b(?:for|about|related to|for my|for our|for a|for an)\s+([a-zA-Z0-9][a-zA-Z0-9\s&-]{1,28}?)(?=\s+(?:with|in|under|within|by|budget|cost|price|pages?|screens?|need|want|that|which)|[,.!?]|$)/i
  );
  if (!match?.[1]) return null;
  const cleaned = match[1].trim().replace(/\s+/g, " ");
  if (cleaned.length < 2) return null;
  return cleaned;
}

function detectStarterPrefix(trimmed: string): string {
  const match = trimmed.match(
    /^(make me an?|build me an?|build an?|create me an?|create an?|design me an?|design an?|develop an?|i want an?|i need an?|we need an?|need an?|looking for an?|mujhe ek|humein ek|ek)\b/i
  );
  if (!match) return "Make me a";
  const rawPrefix = match[0].trim();
  // Capitalize first letter nicely if user started lowercase? Keep user's exact casing!
  return rawPrefix;
}

function normalizeSentenceJoin(base: string, addition: string): string {
  const cleanBase = base.trim().replace(/[,\s]+$/, "").replace(/\.$/, "");
  let cleanAdd = addition.trim();
  if (!cleanBase) return cleanAdd;

  // Avoid repeating "with ..., with ..." in consecutive clauses
  if (/\bwith\b[^,]*$/i.test(cleanBase) && /^with\s+/i.test(cleanAdd)) {
    cleanAdd = cleanAdd.replace(/^with\s+/i, "featuring ");
  }

  // Avoid ", with " directly after a short noun phrase like "make me a website"
  if (/^with\s+/i.test(cleanAdd) && !cleanBase.includes(",") && cleanBase.split(/\s+/).length <= 7) {
    return `${cleanBase} ${cleanAdd}`;
  }

  if (
    /^(with|for|including|featuring|budget|needed|launch|delivery|within|by|as a)\b/i.test(
      cleanAdd
    )
  ) {
    return `${cleanBase}, ${cleanAdd}`;
  }
  return `${cleanBase}, ${cleanAdd}`;
}

function ensurePeriod(text: string): string {
  const clean = text.trim().replace(/\s+/g, " ");
  if (!clean) return "";
  return /[.!?]$/.test(clean) ? clean : `${clean}.`;
}

function parseClientIntent(input: string): ParsedClientIntent {
  const trimmed = input.trim();
  const lower = trimmed.toLowerCase();

  const isHinglish = /\b(mujhe|chahiye|chahie|banao|banwana|ek|jaldi|sasta|jaisa|jaise|dukaan)\b/.test(
    lower
  );
  const category = detectCategory(lower);
  const niche = extractNiche(trimmed);

  const hasType = category !== "unknown";
  const hasFeatures =
    /\b(login|signup|sign up|auth|payment|upi|stripe|razorpay|cart|checkout|chat|booking|appointment|contact form|whatsapp|search|filter|admin|dashboard|tracking|notification|menu|gallery|blog|seo|analytics|cms|vector|source file|revisions?)\b/.test(
      lower
    );
  const hasScopeSize =
    /\b(\d+\s*(?:pages?|screens?|views?|sections?|concepts?|logos?|products?|revisions?|rounds?)|single page|one page|multi-page|ios and android|android and ios|web and mobile|mobile-friendly|responsive)\b/.test(
      lower
    );
  const hasBudget =
    /(?:rs\.?|inr|₹|\$|€|£|usd)\s*\d|\b\d+(?:,\d+)*\s*(?:rs|inr|rupees|dollars|k\b|lakh|lakhs)\b|\bbudget\s*(?:is|of|:|-)?\s*(?:rs\.?|₹|\$)?\s*\d/i.test(
      trimmed
    );
  const hasTimeline =
    /\b(\d+\s*(?:days?|weeks?|months?)|by\s+\d{1,2}\s*(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)|\d{1,2}\s*(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)|next\s+(?:week|month|friday|monday)|this\s+(?:week|month)|end of\s+(?:week|month)|timeline|deadline\s+\d)/i.test(
      lower
    );
  const hasRevisionProtection = /\b(revisions?|source files?|milestone|handover|testing|warranty|support)\b/.test(
    lower
  );

  return {
    raw: input,
    trimmed,
    lower,
    isHinglish,
    prefix: detectStarterPrefix(trimmed),
    category,
    niche,
    hasType,
    hasFeatures,
    hasScopeSize,
    hasBudget,
    hasTimeline,
    hasRevisionProtection,
  };
}

function fixArticle(prefix: string, nextWord: string): string {
  const startsWithVowel = /^[aeiou]/i.test(nextWord.trim());
  if (/\ban$/i.test(prefix) && !startsWithVowel) {
    return prefix.replace(/an$/i, (m) => (m[0] === "A" ? "A" : "a"));
  }
  if (/\ba$/i.test(prefix) && startsWithVowel) {
    return prefix.replace(/a$/i, (m) => (m[0] === "A" ? "An" : "an"));
  }
  return prefix;
}

function countScore(intent: ParsedClientIntent, extras: Partial<Record<"type" | "features" | "scope" | "budget" | "timeline", boolean>>): number {
  let score = 0;
  if (intent.hasType || extras.type) score++;
  if (intent.hasFeatures || extras.features) score++;
  if (intent.hasScopeSize || extras.scope) score++;
  if (intent.hasBudget || extras.budget) score++;
  if (intent.hasTimeline || extras.timeline) score++;
  return score;
}

function buildOpenEndedSuggestions(intent: ParsedClientIntent): StatementSuggestion[] {
  const basePrefix = intent.trimmed.length === 0 ? "Make me a" : intent.prefix;
  const isStarterOnly =
    intent.trimmed.length === 0 ||
    /^(make|build|create|design|develop|i want|i need|we need|need|looking for|mujhe|humein|ek)\b/i.test(
      intent.trimmed
    ) &&
      intent.trimmed.split(/\s+/).length <= 4;

  const p = (phrase: string) => {
    if (!isStarterOnly && intent.trimmed.length > 0) {
      return ensurePeriod(`${intent.trimmed} — ${phrase}`);
    }
    if (intent.isHinglish) {
      return ensurePeriod(`${basePrefix} ${phrase}`);
    }
    return ensurePeriod(`${fixArticle(basePrefix, phrase)} ${phrase}`);
  };

  return [
    {
      id: "open-website",
      tag: "Business Website",
      benefit: "Defines pages, features, budget & 2-week deadline",
      definedScore: 5,
      text: p(
        "5-page business website with mobile-friendly design, contact form, and WhatsApp button, budget Rs 20,000, needed in 2 weeks with 2 revision rounds"
      ),
    },
    {
      id: "open-ecommerce",
      tag: "Ecommerce Store",
      benefit: "Includes catalog, cart, UPI/card payment & fixed scope",
      definedScore: 5,
      text: p(
        "ecommerce website with product catalog, shopping cart, UPI/card payment, and order admin panel, budget Rs 35,000, needed in 3 weeks"
      ),
    },
    {
      id: "open-app",
      tag: "Mobile App",
      benefit: "Specifies Android/iOS, core features, budget & timeline",
      definedScore: 5,
      text: p(
        "Android and iOS mobile app with user login, live booking/order tracking, and payment integration, budget Rs 50,000, launch in 4 weeks"
      ),
    },
    {
      id: "open-logo",
      tag: "Logo & Branding",
      benefit: "Locks concept count, revisions & vector source files",
      definedScore: 5,
      text: p(
        "brand logo with 3 initial concepts, 2 revision rounds, and final SVG/PNG source files, budget Rs 8,000, needed in 5 days"
      ),
    },
  ];
}

function buildProgressiveRefinements(intent: ParsedClientIntent): StatementSuggestion[] {
  // Keep user's exact statement as the foundation and progressively enrich missing pieces
  const rawStripped = intent.trimmed.replace(/[,\s.!?]+$/, "");
  const rawBase = expandPartialTrailingWord(rawStripped).expanded;
  const nicheText = intent.niche ? ` for ${intent.niche}` : "";

  // Check if user only typed something short like "make me a website" or "make me a app"
  const wordCount = rawBase.split(/\s+/).filter(Boolean).length;
  const cleanedVagueBase = rawBase.replace(VAGUE_STOP_WORDS, "").replace(/\s+/g, " ").trim();
  const hasVagueWords = cleanedVagueBase.toLowerCase() !== rawBase.toLowerCase();

  const appendMissing = (
    base: string,
    opts: {
      scope?: string;
      features?: string;
      budget?: string;
      timeline?: string;
      protection?: string;
    }
  ): string => {
    let result = base;
    if (!intent.hasScopeSize && opts.scope) {
      result = normalizeSentenceJoin(result, opts.scope);
    }
    if (!intent.hasFeatures && opts.features) {
      result = normalizeSentenceJoin(result, opts.features);
    }
    if (!intent.hasBudget && opts.budget) {
      result = normalizeSentenceJoin(result, opts.budget);
    }
    if (!intent.hasTimeline && opts.timeline) {
      result = normalizeSentenceJoin(result, opts.timeline);
    }
    if (!intent.hasRevisionProtection && opts.protection) {
      result = normalizeSentenceJoin(result, opts.protection);
    }
    return ensurePeriod(result);
  };

  if (intent.category === "ecommerce") {
    return [
      {
        id: "ecom-starter",
        tag: "Starter Online Store",
        benefit: "Clear v1 store with payments & fixed budget",
        definedScore: 5,
        text: appendMissing(rawBase, {
          scope: "with 5 core mobile-friendly pages (Home, Shop, Product, Cart, Checkout)",
          features: "with product filters, UPI/card payment, and WhatsApp order support",
          budget: "budget Rs 25,000",
          timeline: "needed in 2 weeks",
          protection: "including 2 revision rounds",
        }),
      },
      {
        id: "ecom-full",
        tag: "Full Ecommerce + Admin",
        benefit: "Adds user login, inventory & order tracking",
        definedScore: 5,
        text: appendMissing(rawBase, {
          scope: "with up to 50 products across responsive pages",
          features: "with customer login, coupon codes, payment gateway, and admin order dashboard",
          budget: "budget Rs 40,000",
          timeline: "needed in 3 weeks",
          protection: "with full source handover",
        }),
      },
      {
        id: "ecom-fast",
        tag: "Quick Launch Catalog",
        benefit: "Fastest & budget-friendly MVP for testing demand",
        definedScore: 5,
        text: appendMissing(rawBase, {
          scope: "with 3 core catalog pages",
          features: "with product search, inquiry cart, and direct payment link",
          budget: "budget Rs 15,000",
          timeline: "needed in 10 days",
        }),
      },
    ];
  }

  if (intent.category === "app") {
    return [
      {
        id: "app-mvp",
        tag: "Focused App MVP",
        benefit: "Protects budget by locking v1 screens & core flow",
        definedScore: 5,
        text: appendMissing(rawBase, {
          scope: "for Android and iOS with 6 core screens",
          features: "with phone/email login, main user workflow, and push notifications",
          budget: "budget Rs 45,000",
          timeline: "needed in 4 weeks",
          protection: "including store submission support",
        }),
      },
      {
        id: "app-commerce",
        tag: "Ordering / Booking App",
        benefit: "Defines payments, live status & admin panel clearly",
        definedScore: 5,
        text: appendMissing(rawBase, {
          scope: "for Android and iOS with 8 screens",
          features: "with login, UPI/card payment, live order tracking, and simple admin panel",
          budget: "budget Rs 65,000",
          timeline: "needed in 6 weeks",
          protection: "with 2 milestone reviews",
        }),
      },
      {
        id: "app-android",
        tag: "Android-First Launch",
        benefit: "Lower initial cost before expanding to iOS",
        definedScore: 5,
        text: appendMissing(rawBase, {
          scope: "for Android with 5 core screens",
          features: "with user login, profile, and chat/support form",
          budget: "budget Rs 30,000",
          timeline: "needed in 3 weeks",
        }),
      },
    ];
  }

  if (intent.category === "logo") {
    return [
      {
        id: "logo-standard",
        tag: "Logo + Revisions",
        benefit: "Guarantees multiple concepts & editable source files",
        definedScore: 5,
        text: appendMissing(rawBase, {
          scope: "with 3 distinct concepts",
          features: "with color + black/white versions and SVG/PNG vector source files",
          budget: "budget Rs 8,000",
          timeline: "needed in 5 days",
          protection: "including 2 revision rounds",
        }),
      },
      {
        id: "logo-brandkit",
        tag: "Full Brand Starter Kit",
        benefit: "Adds typography, color palette & social media kit",
        definedScore: 5,
        text: appendMissing(rawBase, {
          scope: "with 3 concepts plus a mini brand guideline sheet",
          features: "with brand colors, font pairing, social media kit, and vector source files",
          budget: "budget Rs 15,000",
          timeline: "needed in 7 days",
          protection: "including 3 revision rounds",
        }),
      },
      {
        id: "logo-quick",
        tag: "Quick Minimal Logo",
        benefit: "Clear turnaround & fixed affordable price",
        definedScore: 5,
        text: appendMissing(rawBase, {
          scope: "with 2 clean logo options",
          features: "with transparent PNG and printable SVG source files",
          budget: "budget Rs 5,000",
          timeline: "needed in 3 days",
          protection: "including 1 revision round",
        }),
      },
    ];
  }

  if (intent.category === "landing") {
    return [
      {
        id: "landing-lead",
        tag: "Lead-Gen Landing Page",
        benefit: "Focused single page built for inquiries & conversions",
        definedScore: 5,
        text: appendMissing(rawBase, {
          scope: "with 5 responsive sections",
          features: "with lead capture form, testimonials, FAQ, and WhatsApp button",
          budget: "budget Rs 12,000",
          timeline: "needed in 7 days",
          protection: "including 2 revision rounds",
        }),
      },
      {
        id: "landing-launch",
        tag: "Product Launch Page",
        benefit: "Includes waitlist/checkout & analytics tracking",
        definedScore: 5,
        text: appendMissing(rawBase, {
          scope: "with 6 high-speed responsive sections",
          features: "with email waitlist/payment link, demo showcase, and SEO setup",
          budget: "budget Rs 18,000",
          timeline: "needed in 10 days",
          protection: "with mobile testing before launch",
        }),
      },
    ];
  }

  if (intent.category === "booking") {
    return [
      {
        id: "booking-standard",
        tag: "Service & Booking Site",
        benefit: "Covers menu/services, booking form & Google Maps",
        definedScore: 5,
        text: appendMissing(rawBase, {
          scope: "with 5 mobile-friendly pages",
          features: "with service/menu list, online booking form, gallery, and WhatsApp integration",
          budget: "budget Rs 20,000",
          timeline: "needed in 2 weeks",
          protection: "including 2 revision rounds",
        }),
      },
      {
        id: "booking-paid",
        tag: "Booking + Online Payment",
        benefit: "Reduces no-shows with advance slot payment",
        definedScore: 5,
        text: appendMissing(rawBase, {
          scope: "with 6 responsive pages and a booking calendar",
          features: "with time-slot selection, UPI/card advance payment, and email/WhatsApp confirmation",
          budget: "budget Rs 30,000",
          timeline: "needed in 3 weeks",
        }),
      },
    ];
  }

  if (intent.category === "dashboard") {
    return [
      {
        id: "dash-mvp",
        tag: "Web App / Dashboard MVP",
        benefit: "Locks roles, screens & milestone sign-off",
        definedScore: 5,
        text: appendMissing(rawBase, {
          scope: "responsive web app with 6 core screens",
          features: "with role-based login, data tables, search/filter, and CSV export",
          budget: "budget Rs 45,000",
          timeline: "needed in 4 weeks",
          protection: "with weekly milestone demos",
        }),
      },
      {
        id: "dash-portal",
        tag: "Client / Team Portal",
        benefit: "Adds notifications, reports & full code handover",
        definedScore: 5,
        text: appendMissing(rawBase, {
          scope: "web dashboard with Admin and User views",
          features: "with login, analytics charts, payment/invoice tracking, and email alerts",
          budget: "budget Rs 60,000",
          timeline: "needed in 5 weeks",
          protection: "including full source handover",
        }),
      },
    ];
  }

  if (intent.category === "portfolio") {
    return [
      {
        id: "port-clean",
        tag: "Showcase Portfolio",
        benefit: "Defines page count, project gallery & contact flow",
        definedScore: 5,
        text: appendMissing(rawBase, {
          scope: "4-page responsive portfolio (Home, Work, About, Contact)",
          features: "with filterable project gallery, resume download, and contact form",
          budget: "budget Rs 14,000",
          timeline: "needed in 10 days",
          protection: "including 2 revision rounds",
        }),
      },
      {
        id: "port-cms",
        tag: "Editable Portfolio + Blog",
        benefit: "Lets you add new projects anytime without a developer",
        definedScore: 5,
        text: appendMissing(rawBase, {
          scope: "5-page mobile-friendly website with easy CMS editor",
          features: "with case study pages, blog, SEO basics, and inquiry form",
          budget: "budget Rs 22,000",
          timeline: "needed in 2 weeks",
        }),
      },
    ];
  }

  // Default: Website or general typed statement
  const suggestions: StatementSuggestion[] = [
    {
      id: "web-business",
      tag: "Clear Business Website",
      benefit: "Turns your idea into concrete pages, budget & timeline",
      definedScore: 5,
      text: appendMissing(rawBase, {
        scope: "with 5 mobile-friendly pages (Home, About, Services, Work, Contact)",
        features: "with contact form, WhatsApp button, and basic SEO",
        budget: "budget Rs 20,000",
        timeline: "needed in 2 weeks",
        protection: "including 2 revision rounds",
      }),
    },
    {
      id: "web-ecom",
      tag: "Online Store / Payments",
      benefit: "Adds product catalog, cart & payment integration",
      definedScore: 5,
      text: appendMissing(rawBase, {
        scope: "with 6 responsive pages and product catalog",
        features: "with shopping cart, UPI/card payment, and order notifications",
        budget: "budget Rs 32,000",
        timeline: "needed in 3 weeks",
        protection: "with 2 revision rounds",
      }),
    },
    {
      id: "web-landing",
      tag: "Fast Single-Page Launch",
      benefit: "Budget-friendly v1 you can launch within 1 week",
      definedScore: 5,
      text: appendMissing(rawBase, {
        scope: "as a 1-page responsive landing page with 5 sections",
        features: "with lead inquiry form, social links, and fast mobile loading",
        budget: "budget Rs 12,000",
        timeline: "needed in 7 days",
      }),
    },
  ];

  // If the user already typed a rich sentence with vague words, offer a "Crystal-clear rewrite" option
  if (hasVagueWords && wordCount >= 5) {
    const cleanRewriteBase = cleanedVagueBase.replace(/[,\s.!?]+$/, "");
    suggestions.unshift({
      id: "vague-upgrade",
      tag: "Clearer Version",
      benefit: "Replaces vague words with specific, verifiable scope",
      definedScore: countScore(intent, {
        scope: true,
        features: true,
        budget: true,
        timeline: true,
      }),
      text: appendMissing(
        cleanRewriteBase || `Build a website${nicheText}`,
        {
          scope: "with 5 responsive pages and clean minimal layout",
          features: "with contact form and core user flow",
          budget: "budget Rs 20,000",
          timeline: "needed in 2 weeks",
          protection: "including 2 revision rounds before final sign-off",
        }
      ),
    });
  }

  return suggestions.slice(0, 3);
}

function buildRefinementChips(intent: ParsedClientIntent): RefinementChip[] {
  const chips: RefinementChip[] = [];

  if (!intent.hasScopeSize) {
    if (intent.category === "app") {
      chips.push({
        id: "chip-scope-app",
        category: "pages",
        label: "+ Android & iOS (6 screens)",
        addition: "for Android and iOS with 6 core screens",
      });
    } else if (intent.category === "logo") {
      chips.push({
        id: "chip-scope-logo",
        category: "pages",
        label: "+ 3 concepts & vector files",
        addition: "with 3 initial concepts and SVG/PNG vector files",
      });
    } else {
      chips.push({
        id: "chip-scope-pages",
        category: "pages",
        label: "+ 5 responsive pages",
        addition: "with 5 mobile-friendly pages",
      });
    }
  }

  if (!intent.hasFeatures) {
    if (intent.category === "ecommerce") {
      chips.push({
        id: "chip-feat-ecom",
        category: "features",
        label: "+ Cart & UPI/card payment",
        addition: "with product catalog, cart, and UPI/card payment",
      });
    } else if (intent.category === "app") {
      chips.push({
        id: "chip-feat-app",
        category: "features",
        label: "+ Login, payment & tracking",
        addition: "with user login, payment, and live status tracking",
      });
    } else if (intent.category === "logo") {
      chips.push({
        id: "chip-feat-logo",
        category: "features",
        label: "+ Color & monochrome versions",
        addition: "with color, black/white versions, and social media kit",
      });
    } else {
      chips.push({
        id: "chip-feat-web",
        category: "features",
        label: "+ Contact form & WhatsApp",
        addition: "with contact form, WhatsApp button, and basic SEO",
      });
    }
  }

  if (!intent.hasBudget) {
    const budgetText =
      intent.category === "logo"
        ? "budget Rs 8,000"
        : intent.category === "app"
        ? "budget Rs 45,000"
        : intent.category === "ecommerce"
        ? "budget Rs 30,000"
        : "budget Rs 20,000";
    chips.push({
      id: "chip-budget",
      category: "budget",
      label: `+ ${budgetText}`,
      addition: budgetText,
    });
  }

  if (!intent.hasTimeline) {
    const timeText =
      intent.category === "logo"
        ? "needed in 5 days"
        : intent.category === "app"
        ? "needed in 4 weeks"
        : "needed in 2 weeks";
    chips.push({
      id: "chip-timeline",
      category: "timeline",
      label: `+ ${timeText}`,
      addition: timeText,
    });
  }

  if (!intent.hasRevisionProtection) {
    chips.push({
      id: "chip-revisions",
      category: "protection",
      label: "+ 2 revision rounds included",
      addition: "including 2 revision rounds and full file handover",
    });
  }

  return chips.slice(0, 4);
}

export function appendRefinementToDraft(currentDraft: string, addition: string): string {
  const trimmed = currentDraft.trim();
  if (!trimmed) return ensurePeriod(addition);
  return ensurePeriod(normalizeSentenceJoin(trimmed, addition));
}

const WORD_COMPLETION_LEXICON: Array<{
  word: string;
  continuation?: string;
  priority: number;
}> = [
  // Project types & platforms
  { word: "website", continuation: "with 5 responsive pages, contact form, budget Rs 20,000, needed in 2 weeks.", priority: 100 },
  { word: "ecommerce", continuation: "website with product catalog, shopping cart, UPI/card payment, budget Rs 35,000, needed in 3 weeks.", priority: 99 },
  { word: "mobile", continuation: "app for Android and iOS with 6 core screens, login, budget Rs 45,000, needed in 4 weeks.", priority: 98 },
  { word: "landing", continuation: "page with 5 responsive sections, lead form, budget Rs 12,000, needed in 7 days.", priority: 97 },
  { word: "portfolio", continuation: "website with 4 responsive pages, project gallery, contact form, budget Rs 14,000, needed in 10 days.", priority: 96 },
  { word: "dashboard", continuation: "web app with role-based login, tables, search/filter, budget Rs 45,000, needed in 4 weeks.", priority: 95 },
  { word: "booking", continuation: "website with 5 mobile-friendly pages, online booking form, budget Rs 20,000, needed in 2 weeks.", priority: 94 },
  { word: "logo", continuation: "with 3 initial concepts, 2 revision rounds, SVG/PNG source files, budget Rs 8,000, needed in 5 days.", priority: 93 },
  { word: "branding", continuation: "kit with logo, color palette, typography, and social media assets, budget Rs 15,000, needed in 7 days.", priority: 92 },
  { word: "application", continuation: "for Android and iOS with user login and core workflow, budget Rs 45,000, needed in 4 weeks.", priority: 91 },
  { word: "shopify", continuation: "store with product catalog, cart, payment gateway, budget Rs 30,000, needed in 2 weeks.", priority: 90 },
  { word: "wordpress", continuation: "website with 5 editable pages, contact form, basic SEO, budget Rs 18,000, needed in 10 days.", priority: 89 },
  { word: "restaurant", continuation: "website with menu, online table booking, gallery, and WhatsApp button, budget Rs 20,000, needed in 2 weeks.", priority: 88 },
  { word: "clinic", continuation: "website with doctor profiles, appointment booking, and WhatsApp support, budget Rs 22,000, needed in 2 weeks.", priority: 87 },
  { word: "business", continuation: "website with 5 mobile-friendly pages, contact form, budget Rs 20,000, needed in 2 weeks.", priority: 86 },
  { word: "online", continuation: "store with product catalog, cart, and UPI/card payment, budget Rs 35,000, needed in 3 weeks.", priority: 85 },
  { word: "android", continuation: "and iOS mobile app with 6 core screens, budget Rs 45,000, needed in 4 weeks.", priority: 84 },
  // Starters
  { word: "build", continuation: "a 5-page responsive website with contact form, budget Rs 20,000, needed in 2 weeks.", priority: 83 },
  { word: "make", continuation: "me a 5-page business website with contact form, budget Rs 20,000, needed in 2 weeks.", priority: 82 },
  { word: "create", continuation: "a 5-page responsive website with contact form, budget Rs 20,000, needed in 2 weeks.", priority: 81 },
  { word: "design", continuation: "a clean brand logo with 3 concepts and 2 revision rounds, budget Rs 8,000, needed in 5 days.", priority: 80 },
  { word: "develop", continuation: "a mobile app for Android and iOS with 6 screens, budget Rs 45,000, needed in 4 weeks.", priority: 79 },
  { word: "need", continuation: "a 5-page business website with contact form, budget Rs 20,000, needed in 2 weeks.", priority: 78 },
  { word: "want", continuation: "a 5-page business website with contact form, budget Rs 20,000, needed in 2 weeks.", priority: 77 },
  { word: "looking", continuation: "for a freelancer to build a 5-page website, budget Rs 20,000, needed in 2 weeks.", priority: 76 },
  { word: "redesign", continuation: "my existing 5-page website to be mobile-friendly, budget Rs 18,000, needed in 2 weeks.", priority: 75 },
  // Features & scope words
  { word: "responsive", continuation: "5-page website with contact form and WhatsApp button", priority: 74 },
  { word: "mobile-friendly", continuation: "pages with contact form and basic SEO", priority: 73 },
  { word: "payment", continuation: "gateway integration (UPI/card) and order notifications", priority: 72 },
  { word: "payments", continuation: "via UPI/card and automated order confirmation", priority: 71 },
  { word: "whatsapp", continuation: "button and instant inquiry form", priority: 70 },
  { word: "contact", continuation: "form, WhatsApp button, and Google Maps", priority: 69 },
  { word: "admin", continuation: "dashboard to manage orders, users, and content", priority: 68 },
  { word: "login", continuation: "with email/phone OTP and user profile", priority: 67 },
  { word: "authentication", continuation: "for customers and admin users", priority: 66 },
  { word: "checkout", continuation: "with shopping cart and UPI/card payment", priority: 65 },
  { word: "catalog", continuation: "with search, filters, and shopping cart", priority: 64 },
  { word: "tracking", continuation: "with real-time status updates and notifications", priority: 63 },
  { word: "notifications", continuation: "via email and WhatsApp", priority: 62 },
  { word: "appointment", continuation: "booking calendar with slot confirmation", priority: 61 },
  { word: "revisions", continuation: "rounds included before final handover", priority: 60 },
  { word: "revision", continuation: "rounds and full source file handover", priority: 59 },
  { word: "features", continuation: "like user login, contact form, and admin panel", priority: 58 },
  { word: "pages", continuation: "(Home, About, Services, Work, Contact)", priority: 57 },
  { word: "screens", continuation: "for Android and iOS with clean navigation", priority: 56 },
  // Commercial & timeline terms
  { word: "budget", continuation: "Rs 20,000, needed in 2 weeks with 2 revision rounds.", priority: 72 },
  { word: "deadline", continuation: "in 2 weeks with 2 revision rounds.", priority: 71 },
  { word: "timeline", continuation: "of 2 weeks with weekly progress updates.", priority: 70 },
  { word: "needed", continuation: "in 2 weeks with 2 revision rounds.", priority: 69 },
  { word: "delivery", continuation: "within 2 weeks including full source handover.", priority: 68 },
  { word: "within", continuation: "2 weeks with 2 revision rounds.", priority: 67 },
  { word: "including", continuation: "2 revision rounds and full source file handover.", priority: 66 },
  { word: "deliverables", continuation: "with source files and deployment support.", priority: 65 },
  { word: "weeks", continuation: "with 2 revision rounds.", priority: 64 },
  { word: "days", continuation: "with 2 revision rounds.", priority: 63 },
  // Hinglish helpers
  { word: "mujhe", continuation: "ek 5-page business website chahiye, budget Rs 20,000, 2 weeks mein.", priority: 75 },
  { word: "chahiye", continuation: "with 5 responsive pages, contact form, budget Rs 20,000, needed in 2 weeks.", priority: 74 },
  { word: "dukaan", continuation: "ke liye ecommerce website with catalog, UPI payment, budget Rs 30,000, 3 weeks mein.", priority: 73 },
  { word: "banwana", continuation: "hai with 5 mobile-friendly pages, budget Rs 20,000, needed in 2 weeks.", priority: 72 },
];

function extractFirstWordToken(ghost: string): string {
  if (!ghost) return "";
  const match = ghost.match(/^(\s*\S+\s?)/);
  return match ? match[1] : ghost;
}

function buildMissingContinuation(intent: ParsedClientIntent): string {
  const parts: string[] = [];

  if (!intent.hasScopeSize) {
    if (intent.category === "app") {
      parts.push("for Android and iOS with 6 core screens");
    } else if (intent.category === "logo") {
      parts.push("with 3 concepts and SVG/PNG source files");
    } else if (intent.category === "landing") {
      parts.push("with 5 responsive sections");
    } else {
      parts.push("with 5 mobile-friendly pages");
    }
  }

  if (!intent.hasFeatures) {
    if (intent.category === "ecommerce") {
      parts.push("product catalog, shopping cart, and UPI/card payment");
    } else if (intent.category === "app") {
      parts.push("user login, push notifications, and core workflow");
    } else if (intent.category === "booking") {
      parts.push("online booking form, gallery, and WhatsApp button");
    } else if (intent.category === "dashboard") {
      parts.push("role-based login, data tables, and CSV export");
    } else if (intent.category === "logo") {
      parts.push("color and monochrome versions");
    } else {
      parts.push("contact form and WhatsApp button");
    }
  }

  if (!intent.hasBudget) {
    const budget =
      intent.category === "logo"
        ? "budget Rs 8,000"
        : intent.category === "app"
        ? "budget Rs 45,000"
        : intent.category === "ecommerce"
        ? "budget Rs 35,000"
        : "budget Rs 20,000";
    parts.push(budget);
  }

  if (!intent.hasTimeline) {
    const timeline =
      intent.category === "logo"
        ? "needed in 5 days"
        : intent.category === "app"
        ? "needed in 4 weeks"
        : "needed in 2 weeks";
    parts.push(timeline);
  }

  if (parts.length === 0 && !intent.hasRevisionProtection) {
    parts.push("including 2 revision rounds and full file handover");
  }

  if (parts.length === 0) return "";

  const first = parts[0];
  const rest = parts.slice(1);
  if (rest.length === 0) return `${first}.`;

  // Connect seamlessly: if first doesn't start with preposition and second is features, join with ", "
  const joined = [first, ...rest].join(", ");
  return `${joined}.`;
}

function formatSmartJoin(rawInput: string, continuation: string): string {
  const cleanCont = continuation.trim();
  if (!cleanCont) return "";

  const endsWithSpace = /\s$/.test(rawInput);
  const trimmedRight = rawInput.trimEnd();
  const lastWord = (trimmedRight.match(/([a-zA-Z0-9'-]+)[,.!?]*$/)?.[1] ?? "").toLowerCase();
  const firstContWord = (cleanCont.match(/^([a-zA-Z0-9'-]+)/)?.[1] ?? "").toLowerCase();

  // Avoid duplicate boundary word ("with with", "for for", "budget budget", "in in")
  let adjusted = cleanCont;
  if (lastWord && firstContWord && lastWord === firstContWord) {
    adjusted = cleanCont.slice(firstContWord.length).trimStart();
    if (!adjusted) return "";
  }

  // Avoid ", with" if raw already ends with comma or conjunction
  const endsWithCommaOrPrep = /(?:,|\b(?:with|for|and|in|by|of|to|a|an|ek|my|our|rs\.?|inr|₹|\$))$/i.test(
    trimmedRight
  );

  let prefix = endsWithSpace ? "" : " ";
  if (
    !endsWithCommaOrPrep &&
    /^(budget|needed|launch|delivery|including)\b/i.test(adjusted) &&
    !trimmedRight.endsWith(",") &&
    !trimmedRight.endsWith(".")
  ) {
    prefix = endsWithSpace ? ", " : ", ";
    if (endsWithSpace) {
      // Don't create " , " — simply keep space without awkward leading comma
      prefix = "";
    }
  }

  return `${prefix}${adjusted}`;
}

function buildChipApplyText(rawInput: string, phrase: string, replacePartialWord: boolean): string {
  if (replacePartialWord) {
    const replaced = rawInput.replace(/([a-zA-Z0-9'-]+)$/, phrase);
    return `${replaced} `;
  }
  const trimmed = rawInput.trimEnd();
  if (!trimmed) return `${phrase} `;
  const sep = /\s$/.test(rawInput) ? "" : " ";
  return `${rawInput}${sep}${phrase} `;
}

export function getSmartComposePrediction(
  rawInput: string,
  intentArg?: ParsedClientIntent,
  topSuggestionText?: string
): SmartComposePrediction {
  const empty: SmartComposePrediction = {
    inlineGhost: "",
    nextWordGhost: "",
    nextWordChips: [],
  };

  if (!rawInput || rawInput.trim().length === 0) {
    return empty;
  }

  // Don't predict if the user just ended with terminal punctuation
  if (/[.!?]\s*$/.test(rawInput)) {
    return empty;
  }

  const intent = intentArg ?? parseClientIntent(rawInput);
  const endsWithSpace = /\s$/.test(rawInput);
  const trimmed = rawInput.trimEnd();
  const lowerTrimmed = trimmed.toLowerCase();

  // 1. If the user is actively typing a partial word (no trailing space)
  if (!endsWithSpace) {
    const partialMatch = rawInput.match(/([a-zA-Z][a-zA-Z-]{1,20})$/);
    if (partialMatch) {
      const partial = partialMatch[1];
      const partialLower = partial.toLowerCase();
      const beforePartial = rawInput.slice(0, rawInput.length - partial.length);
      const prevWord = (beforePartial.trimEnd().match(/([a-zA-Z]+)$/)?.[1] ?? "").toLowerCase();

      // Match against lexicon for words that strictly extend what the user typed
      const lexiconMatches = WORD_COMPLETION_LEXICON.filter(
        (entry) =>
          entry.word.startsWith(partialLower) &&
          entry.word.length > partialLower.length
      ).sort((a, b) => {
        // Boost words that fit the preceding word context
        const aBoost =
          (prevWord === "an" && /^[aeiou]/.test(a.word) ? 30 : 0) +
          (prevWord === "a" && !/^[aeiou]/.test(a.word) ? 20 : 0) +
          ((prevWord === "with" || prevWord === "and") && a.priority <= 74 ? 25 : 0);
        const bBoost =
          (prevWord === "an" && /^[aeiou]/.test(b.word) ? 30 : 0) +
          (prevWord === "a" && !/^[aeiou]/.test(b.word) ? 20 : 0) +
          ((prevWord === "with" || prevWord === "and") && b.priority <= 74 ? 25 : 0);
        return b.priority + bBoost - (a.priority + aBoost);
      });

      if (lexiconMatches.length > 0) {
        const best = lexiconMatches[0];
        const wordRemainder = best.word.slice(partial.length);

        // Build contextual tail after completing the word
        const simulatedIntent = parseClientIntent(`${beforePartial}${best.word}`);
        const dynamicTail =
          simulatedIntent.hasType &&
          (simulatedIntent.hasBudget || simulatedIntent.hasTimeline || simulatedIntent.hasFeatures)
            ? buildMissingContinuation(simulatedIntent)
            : best.continuation ?? buildMissingContinuation(simulatedIntent);

        const tail = dynamicTail ? ` ${dynamicTail}` : "";
        const inlineGhost = `${wordRemainder}${tail}`;
        const nextWordGhost = `${wordRemainder} `;

        const chips: PredictiveWordChip[] = lexiconMatches.slice(0, 4).map((m) => ({
          id: `pred-word-${m.word}`,
          label: m.word,
          applyText: buildChipApplyText(rawInput, m.word, true),
        }));

        return { inlineGhost, nextWordGhost, nextWordChips: chips };
      }

      // If the user finished a full known word (exact match, no trailing space yet),
      // predict the next phrase cleanly with a leading space!
    }
  }

  // 2. Context-aware next-word & Smart Compose continuation (after a complete word or space)
  let predictedPhrase = "";
  let chipCandidates: string[] = [];

  if (/^(?:i|we)$/i.test(lowerTrimmed)) {
    predictedPhrase = "need a 5-page business website with contact form, budget Rs 20,000, needed in 2 weeks.";
    chipCandidates = ["need a website", "want an ecommerce store", "need a mobile app", "want a logo"];
  } else if (/(?:^|\s)(?:i|we)\s+(?:need|want|would\s+like)$/i.test(lowerTrimmed) || /^(?:make|build|create|design|develop|need|want)(?:\s+me)?$/i.test(lowerTrimmed)) {
    predictedPhrase = "a 5-page business website with contact form, budget Rs 20,000, needed in 2 weeks.";
    chipCandidates = ["a website", "an ecommerce store", "a mobile app", "a landing page"];
  } else if (/(?:^|\s)looking$/i.test(lowerTrimmed)) {
    predictedPhrase = "for a 5-page business website with contact form, budget Rs 20,000, needed in 2 weeks.";
    chipCandidates = ["for a website", "for a mobile app", "for an ecommerce store", "for a logo"];
  } else if (/(?:^|\s)(?:mujhe|humein)$/i.test(lowerTrimmed)) {
    predictedPhrase = "ek 5-page business website chahiye, budget Rs 20,000, 2 weeks mein.";
    chipCandidates = ["ek website", "ek ecommerce store", "ek mobile app", "ek logo"];
  } else if (/(?:^|\s)(?:a|an|ek|looking\s+for\s+a|looking\s+for\s+an|need\s+a|want\s+a|build\s+a|make\s+me\s+a)$/i.test(lowerTrimmed) && !intent.hasType) {
    const wantsVowel = /\ban$/i.test(lowerTrimmed);
    predictedPhrase = wantsVowel
      ? "ecommerce website with product catalog, cart, UPI/card payment, budget Rs 35,000, needed in 3 weeks."
      : "5-page business website with contact form, budget Rs 20,000, needed in 2 weeks.";
    chipCandidates = wantsVowel
      ? ["ecommerce store", "online booking site", "Android & iOS app", "admin dashboard"]
      : ["website", "mobile app", "landing page", "logo"];
  } else if (/(?:^|\s)for$/i.test(lowerTrimmed)) {
    const rest = buildMissingContinuation(intent);
    predictedPhrase = rest ? `my business ${rest}` : "my business.";
    chipCandidates = ["my business", "my online store", "my restaurant", "my clinic"];
  } else if (/(?:^|\s)for\s+(?:my|our|a|an)$/i.test(lowerTrimmed)) {
    const rest = buildMissingContinuation(intent);
    predictedPhrase = rest ? `business ${rest}` : "business.";
    chipCandidates = ["business", "online store", "restaurant", "startup"];
  } else if (/(?:^|\s)(?:with|including|featuring)$/i.test(lowerTrimmed)) {
    if (intent.category === "ecommerce") {
      predictedPhrase = "product catalog, shopping cart, and UPI/card payment, budget Rs 35,000, needed in 3 weeks.";
      chipCandidates = ["product catalog", "shopping cart", "UPI/card payment", "admin panel"];
    } else if (intent.category === "app") {
      predictedPhrase = "user login, live order tracking, and push notifications, budget Rs 45,000, needed in 4 weeks.";
      chipCandidates = ["user login", "live tracking", "UPI/card payment", "push notifications"];
    } else if (intent.category === "logo") {
      predictedPhrase = "3 initial concepts, 2 revision rounds, and SVG/PNG source files, budget Rs 8,000, needed in 5 days.";
      chipCandidates = ["3 initial concepts", "2 revision rounds", "SVG/PNG source files", "brand color kit"];
    } else if (intent.category === "booking") {
      predictedPhrase = "online booking calendar, service menu, and WhatsApp confirmation, budget Rs 20,000, needed in 2 weeks.";
      chipCandidates = ["booking calendar", "WhatsApp confirmation", "UPI advance payment", "service gallery"];
    } else {
      predictedPhrase = "5 mobile-friendly pages, contact form, and WhatsApp button, budget Rs 20,000, needed in 2 weeks.";
      chipCandidates = ["5 responsive pages", "contact form", "WhatsApp button", "online payments"];
    }
  } else if (/(?:^|\s)and$/i.test(lowerTrimmed)) {
    if (intent.category === "app") {
      predictedPhrase = "push notifications, budget Rs 45,000, needed in 4 weeks.";
      chipCandidates = ["iOS support", "push notifications", "admin panel", "online payments"];
    } else if (intent.category === "ecommerce") {
      predictedPhrase = "UPI/card payment, budget Rs 35,000, needed in 3 weeks.";
      chipCandidates = ["UPI/card payment", "order tracking", "admin dashboard", "WhatsApp support"];
    } else {
      predictedPhrase = "WhatsApp button, budget Rs 20,000, needed in 2 weeks.";
      chipCandidates = ["WhatsApp button", "contact form", "online payments", "2 revision rounds"];
    }
  } else if (/(?:^|\s)budget(?:\s+(?:is|of|around))?$/i.test(lowerTrimmed)) {
    const amt =
      intent.category === "logo"
        ? "Rs 8,000"
        : intent.category === "app"
        ? "Rs 45,000"
        : intent.category === "ecommerce"
        ? "Rs 35,000"
        : "Rs 20,000";
    predictedPhrase = intent.hasTimeline
      ? `${amt} with 2 revision rounds.`
      : `${amt}, needed in 2 weeks.`;
    chipCandidates = ["Rs 15,000", "Rs 25,000", "Rs 50,000", "$500"];
  } else if (/(?:^|\s)(?:rs\.?|inr|₹)$/i.test(lowerTrimmed)) {
    const amt =
      intent.category === "logo"
        ? "8,000"
        : intent.category === "app"
        ? "45,000"
        : intent.category === "ecommerce"
        ? "35,000"
        : "20,000";
    predictedPhrase = intent.hasTimeline ? `${amt} with 2 revision rounds.` : `${amt}, needed in 2 weeks.`;
    chipCandidates = ["15,000", "25,000", "50,000", "1,00,000"];
  } else if (/(?:^|\s)(?:needed|delivery|deadline|timeline|launch)$/i.test(lowerTrimmed)) {
    predictedPhrase = "in 2 weeks with 2 revision rounds.";
    chipCandidates = ["in 1 week", "in 2 weeks", "in 3 weeks", "in 1 month"];
  } else if (/(?:^|\s)(?:in|within)$/i.test(lowerTrimmed)) {
    predictedPhrase = "2 weeks with 2 revision rounds.";
    chipCandidates = ["7 days", "2 weeks", "3 weeks", "1 month"];
  } else if (/(?:^|\s)by$/i.test(lowerTrimmed)) {
    predictedPhrase = "end of this month with 2 revision rounds.";
    chipCandidates = ["next Friday", "end of this month", "15 days", "next month"];
  } else {
    // Check if the top matching statement naturally starts with what the user already typed
    if (
      topSuggestionText &&
      topSuggestionText.toLowerCase().startsWith(lowerTrimmed) &&
      topSuggestionText.length > trimmed.length + 2
    ) {
      const exactRemainder = topSuggestionText.slice(trimmed.length);
      const inlineGhost = endsWithSpace ? exactRemainder.replace(/^\s+/, "") : exactRemainder;
      const nextWordGhost = extractFirstWordToken(inlineGhost);
      const missingChips: string[] = [];
      if (!intent.hasScopeSize) missingChips.push(intent.category === "app" ? "for Android & iOS" : "with 5 pages");
      if (!intent.hasFeatures) missingChips.push(intent.category === "ecommerce" ? "with UPI/card payment" : "with contact form");
      if (!intent.hasBudget) missingChips.push(intent.category === "app" ? "budget Rs 45,000" : "budget Rs 20,000");
      if (!intent.hasTimeline) missingChips.push("needed in 2 weeks");
      if (missingChips.length < 4 && !intent.hasRevisionProtection) missingChips.push("with 2 revision rounds");

      return {
        inlineGhost,
        nextWordGhost,
        nextWordChips: missingChips.slice(0, 4).map((label, idx) => ({
          id: `pred-ctx-${idx}-${label}`,
          label,
          applyText: buildChipApplyText(rawInput, label, false),
        })),
      };
    }

    // General missing-piece continuation
    predictedPhrase = buildMissingContinuation(intent);
    if (!intent.hasType) {
      chipCandidates = ["website", "ecommerce store", "mobile app", "logo"];
    } else {
      if (!intent.hasScopeSize) {
        chipCandidates.push(
          intent.category === "app"
            ? "for Android & iOS"
            : intent.category === "logo"
            ? "with 3 concepts"
            : "with 5 pages"
        );
      }
      if (!intent.hasFeatures) {
        chipCandidates.push(
          intent.category === "ecommerce"
            ? "with cart & UPI payment"
            : intent.category === "app"
            ? "with login & tracking"
            : "with contact form"
        );
      }
      if (!intent.hasBudget) {
        chipCandidates.push(
          intent.category === "logo"
            ? "budget Rs 8,000"
            : intent.category === "app"
            ? "budget Rs 45,000"
            : "budget Rs 20,000"
        );
      }
      if (!intent.hasTimeline) {
        chipCandidates.push(intent.category === "logo" ? "needed in 5 days" : "needed in 2 weeks");
      }
      if (!intent.hasRevisionProtection && chipCandidates.length < 4) {
        chipCandidates.push("with 2 revision rounds");
      }
    }
  }

  const inlineGhost = formatSmartJoin(rawInput, predictedPhrase);
  const nextWordGhost = extractFirstWordToken(inlineGhost);
  const nextWordChips: PredictiveWordChip[] = chipCandidates.slice(0, 4).map((label, idx) => ({
    id: `pred-next-${idx}-${label}`,
    label,
    applyText: buildChipApplyText(rawInput, label, false),
  }));

  return {
    inlineGhost,
    nextWordGhost,
    nextWordChips,
  };
}

export function getProgressiveSuggestions(input: string): ProgressiveSuggestionResult {
  const intent = parseClientIntent(input);

  const checklist: DefinitionChecklistItem[] = [
    { id: "type", label: "Project type", defined: intent.hasType },
    { id: "scope", label: "Size / platform", defined: intent.hasScopeSize },
    { id: "features", label: "Key features", defined: intent.hasFeatures },
    { id: "budget", label: "Budget", defined: intent.hasBudget },
    { id: "timeline", label: "Deadline", defined: intent.hasTimeline },
  ];

  const definedCount = checklist.filter((c) => c.defined).length;
  const totalChecks = checklist.length;

  let stageLabel = "Start typing to shape your brief";
  let stageHint =
    "Pick a full statement below or keep typing — predictions complete your next word as you type.";

  if (intent.trimmed.length === 0) {
    stageLabel = "Popular clear project starter";
    stageHint =
      'Start typing (e.g. "make me a...") for live Smart Compose predictions, or use this quick starter.';
  } else if (!intent.hasType) {
    stageLabel = "Matching statement";
    stageHint =
      "Press Tab to accept the grey Smart Compose completion, or click the matching statement below.";
  } else if (definedCount < 3) {
    stageLabel = `Matching ${intent.category === "unknown" ? "project" : intent.category} statement`;
    stageHint =
      "Press Tab to complete inline or tap a predicted next phrase as you type.";
  } else if (definedCount < 5) {
    stageLabel = "Almost fully defined";
    stageHint =
      "Press Tab to finish the remaining detail or tap a predicted phrase below.";
  } else {
    stageLabel = "Well-defined brief";
    stageHint =
      "Your statement already covers project type, scope, features, budget, and deadline. Ready to check!";
  }

  const rawSuggestions = !intent.hasType
    ? buildOpenEndedSuggestions(intent)
    : definedCount >= 5
    ? []
    : buildProgressiveRefinements(intent);

  const refinementChips =
    intent.trimmed.length > 0 ? buildRefinementChips(intent) : [];

  const smartCompose = getSmartComposePrediction(
    input,
    intent,
    rawSuggestions[0]?.text
  );

  // Keep the #1 matching statement grammatically seamless when the user is
  // mid-word ("bui", "Build a web") or ends on a connector ("for my ", "with ", "budget ")
  const endsMidWord =
    input.length > 0 &&
    !/\s$/.test(input) &&
    smartCompose.inlineGhost.length > 0 &&
    /^[a-zA-Z0-9]/.test(smartCompose.inlineGhost);
  const endsWithConnector =
    /\b(for|my|our|your|a|an|the|with|and|or|to|of|in|by|within|around|budget|price|cost|rs|inr|usd|needed|need|want|make|build|create|design|develop|ek|liye|mera|meri|chahiye|banana|banwana)\s*$/i.test(
      input
    );

  let suggestions = rawSuggestions;
  if (
    input.trim().length > 0 &&
    smartCompose.inlineGhost.length > 0 &&
    (endsMidWord || endsWithConnector)
  ) {
    const seamlessText = `${input}${smartCompose.inlineGhost}`
      .replace(/\s+/g, " ")
      .trim();
    const firstTag = rawSuggestions[0]?.tag ?? "Smart Compose Match";
    const firstBenefit =
      rawSuggestions[0]?.benefit ??
      "Completes your current sentence with clear scope, budget & timeline";
    const remaining = rawSuggestions.filter(
      (s) => s.text.toLowerCase() !== seamlessText.toLowerCase()
    );
    suggestions = [
      {
        id: `smart-match-${intent.category}`,
        tag: firstTag,
        benefit: firstBenefit,
        definedScore: 5,
        text: seamlessText,
      },
      ...remaining.slice(0, 2),
    ];
  }

  return {
    stageLabel,
    stageHint,
    definedCount,
    totalChecks,
    checklist,
    suggestions,
    refinementChips,
    smartCompose,
  };
}
