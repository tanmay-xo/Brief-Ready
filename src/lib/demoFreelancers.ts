import type { Brief, ProjectStage } from "../types/brief";
import { analyzeBriefLocally } from "./ruleDetector";

export type BriefProjectType = "website" | "app" | "logo";

export type BriefDeliveryStatus = "Sent" | "Viewed" | "Accepted" | "Declined";

export interface DemoFreelancer {
  id: string;
  name: string;
  pronoun: "her" | "him" | "them";
  skills: string[];
  briefTypes: BriefProjectType[];
  budgetRange: string;
  availability: string;
}

export interface RankedDemoFreelancer {
  freelancer: DemoFreelancer;
  isGoodMatch: boolean;
  matchedTypes: BriefProjectType[];
}

export interface LocalSentBrief {
  id: string;
  title: string;
  clientName: string;
  freelancerId: string;
  freelancerName: string;
  freelancerPronoun: "her" | "him" | "them";
  status: BriefDeliveryStatus;
  stage: ProjectStage;
  brief: Brief;
  sentAt: string;
  viewedAt?: string;
  decidedAt?: string;
  updatedAt: string;
  freelancerQuestions: Array<{ id: string; text: string; createdAt: string }>;
}

export const DEMO_FREELANCERS: DemoFreelancer[] = [
  {
    id: "fl-riya",
    name: "Riya Sharma",
    pronoun: "her",
    skills: ["Websites", "Ecommerce"],
    briefTypes: ["website"],
    budgetRange: "Rs 15,000 – 80,000",
    availability: "Available this week",
  },
  {
    id: "fl-arjun",
    name: "Arjun Mehta",
    pronoun: "him",
    skills: ["Mobile Apps", "Android & iOS"],
    briefTypes: ["app"],
    budgetRange: "Rs 35,000 – 1,50,000",
    availability: "Available from Monday",
  },
  {
    id: "fl-neha",
    name: "Neha Kulkarni",
    pronoun: "her",
    skills: ["Logos", "Branding"],
    briefTypes: ["logo"],
    budgetRange: "Rs 5,000 – 30,000",
    availability: "Available immediately",
  },
  {
    id: "fl-sam",
    name: "Sam Dsouza",
    pronoun: "him",
    skills: ["Websites", "Landing Pages"],
    briefTypes: ["website"],
    budgetRange: "Rs 10,000 – 50,000",
    availability: "Available in 2 days",
  },
];

const LOCAL_SENT_BRIEFS_KEY = "briefready_local_sent_briefs_v1";

/**
 * Infers the brief's project type(s) (website / app / logo) from the original text,
 * confirmed phrases, and any client-confirmed answers.
 */
export function detectBriefTypes(brief: Brief): BriefProjectType[] {
  const combined = [
    brief.original,
    ...brief.confirmed.map((c) => c.quote),
    ...brief.unclear.map((u) => u.clarification),
    ...brief.missing.map((m) => m.answer),
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();

  const types: BriefProjectType[] = [];

  if (/\b(logo|logos|branding|brand\s+identity|brand\s+kit)\b/.test(combined)) {
    types.push("logo");
  }

  // Treat "web app" / "webapp" as website; standalone "app", "mobile app", "android", "ios" as app
  const withoutWebApp = combined.replace(/\bweb[\s\-]*app(?:lication)?\b/g, " ");
  if (/\b(mobile\s+app|android|ios|flutter|react\s+native|app)\b/.test(withoutWebApp)) {
    types.push("app");
  }

  if (
    /\b(website|websites|web[\s\-]*app(?:lication)?|landing\s+page|e[\-\s]?commerce|online\s+store|shopify|wordpress|web\s+portal|saas)\b/.test(
      combined
    )
  ) {
    types.push("website");
  }

  return types;
}

/**
 * Returns the 4 demo freelancers marked with `isGoodMatch` when their skills
 * match the brief type, with Good Matches sorted first.
 */
export function rankDemoFreelancersForBrief(brief: Brief): RankedDemoFreelancer[] {
  const detected = detectBriefTypes(brief);
  const detectedSet = new Set<BriefProjectType>(detected);

  return DEMO_FREELANCERS.map((freelancer, originalIndex) => {
    const matchedTypes = freelancer.briefTypes.filter((t) => detectedSet.has(t));
    return {
      freelancer,
      isGoodMatch: matchedTypes.length > 0,
      matchedTypes,
      originalIndex,
    };
  })
    .sort((a, b) => {
      if (a.isGoodMatch !== b.isGoodMatch) return a.isGoodMatch ? -1 : 1;
      if (b.matchedTypes.length !== a.matchedTypes.length) {
        return b.matchedTypes.length - a.matchedTypes.length;
      }
      return a.originalIndex - b.originalIndex;
    })
    .map(({ freelancer, isGoodMatch, matchedTypes }) => ({
      freelancer,
      isGoodMatch,
      matchedTypes,
    }));
}

export function findDemoFreelancerById(id: string | null | undefined): DemoFreelancer | null {
  if (!id) return null;
  return DEMO_FREELANCERS.find((f) => f.id === id) ?? null;
}

export function matchDemoFreelancerFromAccount(
  name?: string | null,
  email?: string | null
): DemoFreelancer | null {
  const hay = `${name ?? ""} ${email ?? ""}`.toLowerCase().trim();
  if (!hay) return null;
  for (const f of DEMO_FREELANCERS) {
    const firstName = f.name.split(" ")[0].toLowerCase();
    if (hay.includes(f.name.toLowerCase()) || hay.includes(firstName)) {
      return f;
    }
  }
  return null;
}

function buildSeedDemoBriefs(): LocalSentBrief[] {
  const now = Date.now();
  const twoHoursAgo = new Date(now - 2 * 60 * 60 * 1000).toISOString();
  const twoDaysAgo = new Date(now - 48 * 60 * 60 * 1000).toISOString();
  const oneDayAgo = new Date(now - 24 * 60 * 60 * 1000).toISOString();

  // Seed 1: Incoming "Sent" brief ready for the judge to open, inspect, export PDF, or accept
  const bakeryRaw =
    "Build a 5-page ecommerce website for my bakery with product catalog, cart, and UPI payment. Launch in 2 weeks with Rs 25,000 fixed budget.";
  const bakeryBrief = analyzeBriefLocally(bakeryRaw);
  bakeryBrief.missing = bakeryBrief.missing.map((m, idx) =>
    idx < bakeryBrief.missing.length - 1
      ? {
          ...m,
          resolved: true,
          answer:
            m.category.toLowerCase().includes("content")
              ? "Client will supply menu copy and 30 product photos 48 hours before kickoff."
              : m.category.toLowerCase().includes("acceptance")
              ? "Mobile + desktop responsive check and 1 live test UPI order before final sign-off."
              : "Confirmed in kickoff brief — 50% upfront, 50% on staging sign-off.",
        }
      : m
  );
  bakeryBrief.deliverables = bakeryBrief.deliverables.map((d, idx) =>
    idx < bakeryBrief.deliverables.length - 1 ? { ...d, status: "CONFIRMED" } : d
  );

  // Seed 2: Active "Accepted" brief so the Freelancer Earnings Dashboard starts populated
  const clinicRaw =
    "Create a 6-page responsive website for our dental clinic with appointment booking form, doctor profiles, and WhatsApp button. Budget Rs 42,000, launch by next month.";
  const clinicBrief = analyzeBriefLocally(clinicRaw);
  clinicBrief.unclear = clinicBrief.unclear.map((u) => ({
    ...u,
    clarification: "Clean clinical aesthetic with high-contrast typography and fast mobile load.",
  }));
  clinicBrief.missing = clinicBrief.missing.map((m) => ({
    ...m,
    resolved: true,
    answer:
      m.category.toLowerCase().includes("content")
        ? "Clinic provides doctor headshots, services list, and domain access on Day 1."
        : m.category.toLowerCase().includes("acceptance")
        ? "All 6 pages tested on mobile + booking form emails verified by clinic manager."
        : "Rs 42,000 fixed (40% deposit, 60% on launch) — 2 revision rounds included.",
  }));
  clinicBrief.deliverables = clinicBrief.deliverables.map((d) => ({
    ...d,
    status: "CONFIRMED",
  }));

  const riya = DEMO_FREELANCERS[0];
  return [
    {
      id: "seed-brf-bakery-01",
      title: "5-page bakery ecommerce website with UPI checkout",
      clientName: "Ananya Verma (Demo Client)",
      freelancerId: riya.id,
      freelancerName: riya.name,
      freelancerPronoun: riya.pronoun,
      status: "Sent",
      stage: "MATCHED",
      brief: bakeryBrief,
      sentAt: twoHoursAgo,
      updatedAt: twoHoursAgo,
      freelancerQuestions: [],
    },
    {
      id: "seed-brf-clinic-02",
      title: "6-page dental clinic website with appointment booking",
      clientName: "Dr. Kabir Malhotra (Demo Client)",
      freelancerId: riya.id,
      freelancerName: riya.name,
      freelancerPronoun: riya.pronoun,
      status: "Accepted",
      stage: "IN_PROGRESS",
      brief: clinicBrief,
      sentAt: twoDaysAgo,
      viewedAt: twoDaysAgo,
      decidedAt: oneDayAgo,
      updatedAt: oneDayAgo,
      freelancerQuestions: [],
    },
  ];
}

export function loadLocalSentBriefs(): LocalSentBrief[] {
  try {
    const raw = window.localStorage.getItem(LOCAL_SENT_BRIEFS_KEY);
    if (raw === null) {
      const seeded = buildSeedDemoBriefs();
      saveLocalSentBriefs(seeded);
      return seeded;
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed as LocalSentBrief[];
  } catch {
    return [];
  }
}

export function saveLocalSentBriefs(items: LocalSentBrief[]): void {
  try {
    window.localStorage.setItem(LOCAL_SENT_BRIEFS_KEY, JSON.stringify(items));
  } catch {
    // Ignore storage quota or private browsing errors
  }
}

export function createLocalSentBrief(params: {
  brief: Brief;
  freelancer: DemoFreelancer;
  clientName: string;
}): { record: LocalSentBrief; all: LocalSentBrief[] } {
  const now = new Date().toISOString();
  const cleanOriginal = params.brief.original.trim();
  const title =
    cleanOriginal.length > 56
      ? `${cleanOriginal.slice(0, 56).trim()}…`
      : cleanOriginal || "Client Project Brief";

  const record: LocalSentBrief = {
    id: `local-brf-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    title,
    clientName: params.clientName || "Client",
    freelancerId: params.freelancer.id,
    freelancerName: params.freelancer.name,
    freelancerPronoun: params.freelancer.pronoun,
    status: "Sent",
    stage: "MATCHED",
    brief: params.brief,
    sentAt: now,
    updatedAt: now,
    freelancerQuestions: [],
  };

  const existing = loadLocalSentBriefs();
  const all = [record, ...existing];
  saveLocalSentBriefs(all);
  return { record, all };
}

export function updateLocalSentBriefStatus(
  id: string,
  nextStatus: BriefDeliveryStatus
): LocalSentBrief[] {
  const now = new Date().toISOString();
  const existing = loadLocalSentBriefs();
  const updated = existing.map((item) => {
    if (item.id !== id) return item;
    // Never downgrade Accepted/Declined back to Viewed
    if (
      nextStatus === "Viewed" &&
      (item.status === "Accepted" || item.status === "Declined" || item.status === "Viewed")
    ) {
      return item;
    }

    const nextStage: ProjectStage =
      nextStatus === "Accepted"
        ? "IN_PROGRESS"
        : nextStatus === "Declined"
        ? "DRAFT"
        : item.stage;

    return {
      ...item,
      status: nextStatus,
      stage: nextStage,
      viewedAt: nextStatus === "Viewed" || item.viewedAt ? item.viewedAt ?? now : undefined,
      decidedAt:
        nextStatus === "Accepted" || nextStatus === "Declined" ? now : item.decidedAt,
      updatedAt: now,
    };
  });

  saveLocalSentBriefs(updated);
  return updated;
}

export function markLocalSentBriefCompleted(id: string): LocalSentBrief[] {
  const now = new Date().toISOString();
  const existing = loadLocalSentBriefs();
  const updated = existing.map((item) => {
    if (item.id !== id) return item;
    return {
      ...item,
      status: "Accepted" as const,
      stage: "DELIVERED" as const,
      decidedAt: item.decidedAt ?? now,
      updatedAt: now,
    };
  });
  saveLocalSentBriefs(updated);
  return updated;
}

export function appendLocalSentBriefQuestion(id: string, questionText: string): LocalSentBrief[] {
  const now = new Date().toISOString();
  const existing = loadLocalSentBriefs();
  const updated = existing.map((item) => {
    if (item.id !== id) return item;
    const nextQ = {
      id: `flq-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      text: questionText,
      createdAt: now,
    };
    return {
      ...item,
      status: item.status === "Sent" ? ("Viewed" as const) : item.status,
      viewedAt: item.viewedAt ?? now,
      updatedAt: now,
      freelancerQuestions: [...item.freelancerQuestions, nextQ],
      brief: {
        ...item.brief,
        questions: [...item.brief.questions, { id: nextQ.id, text: questionText }],
      },
    };
  });
  saveLocalSentBriefs(updated);
  return updated;
}

export function formatBriefConfirmationCopy(record: LocalSentBrief): string {
  switch (record.status) {
    case "Sent":
      return `Brief sent to ${record.freelancerName}. Waiting for ${record.freelancerPronoun} to accept.`;
    case "Viewed":
      return `${record.freelancerName} viewed your brief. Waiting for ${record.freelancerPronoun} to accept.`;
    case "Accepted":
      return `${record.freelancerName} accepted your brief!`;
    case "Declined":
      return `${record.freelancerName} declined this brief. You can pick another freelancer below.`;
  }
}
